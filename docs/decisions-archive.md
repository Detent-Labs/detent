<!-- antislop: allow-file synonym-rotation em-dash passive-voice sentence-length run-ons -->
# Decisions archive: reasoning behind shipped work

Historical counterpart to `docs/decisions.md`, which records what still
needs a decision, what is decided but not yet built, the open findings
of past code reviews and design audits, and refused simplifications. This
file holds the reasoning
behind a decision once the change that builds it ships, moved here word
for word from `docs/decisions.md`. `docs/current-state.md` describes the
system that resulted; this file explains why it took that shape.

<!-- antislop: allow trailing-negation -->
<!-- Why: the parenthetical names the archive's purpose against the alternative it is not, and the heading moved word for word from docs/decisions.md. -->
## Decided and built (kept for the reasoning, not for the work)
<!-- antislop: allow paragraph-length -->
<!-- Why: the entry's seven-sentence intro paragraph moved word for word from docs/decisions.md and stays undivided. -->
- **Instance audit log: a tamper-evident change record for field data.**
  Shipped in full. A design pass on 2026-08-25 settled the shape; the owner
  approved each piece in turn. All three changes landed and archived, in
  this order. Change 1 landed as `instance-audit-log-chain` — `89e4c70`
  implemented it, `9379091`/`f2631b6`/`7e003e8` corrected the design across
  review, `2b9b905`/`072b9e1` closed its verification gaps, and `591c6c4`
  archived it; its spec is `openspec/specs/instance-audit-log/spec.md`.
  The nightly checkpoint, once proposed as a third change, was struck
  2026-08-27 (see "Explicitly not the goal" below), vacating that slot.
  Change 2, `redactable-field-flag`
  (`openspec/changes/archive/2026-08-27-redactable-field-flag/`), shipped
  and archived 2026-08-27. Change 3, `instance-audit-log-view`
  (`openspec/changes/archive/2026-08-28-instance-audit-log-view/`), took
  the vacated slot and closed the readable-admin-view gap "Open,
  deliberately" named below: it adds the audit-entry read beside
  `verifyInstanceChain`, a `system:admin` route over each, and the instance
  <!-- antislop: allow trailing-negation -->
  <!-- Why: the bullet's closing sentence marks the two "Open, deliberately" items as accepted deferrals rather than outstanding work, moved word for word from docs/decisions.md. -->
  screen's own Audit Log section. Shipped and archived 2026-08-28. Nothing
  in this topic is left to build; the two items under "Open, deliberately"
  below are accepted deferrals, not open work.

  1. The table, the two triggers sharing one diff function, the
     `set_config` call at all six write sites, the hash chain, and
     `verify_instance_chain()`. The chain belongs here rather than in a
     later change: a row written without `prev_hash` and `hash` needs its
     chain computed after the fact, and a chain computed after the fact
     proves nothing about the window before it existed. Either the log is
     chained from its first row, or the first rows are decoration. Built:
     the trigger function is defined at `src/engine/store.ts:652` and
     `verify_instance_chain()` at `:697`; `verifyInstanceChain`, the
     TypeScript wrapper over that SQL function, is
     `src/engine/admin-queries.ts:337`.
  2. `FieldDef.redactable`, narrowing `redact_instance_fields()`'s field
     selection to the fields a process author marks redactable. This is the
     only piece change 1 left out: the salted `value_hash`, the definer
     redaction function, and the `redactInstance` rework all landed already.
     This one touches `FieldDef`, so it is a definition-contract change and
     carries that ceremony: the spec delta, the `examples/` sweep,
     `docs/authoring-guide.md`, and a test that rejects a violating input.
     Implemented 2026-08-27 as `redactable-field-flag`
     (`openspec/changes/archive/2026-08-27-redactable-field-flag/`), whose
     design.md settles
     three questions this entry left open: the instance's *currently
     pinned* version's catalog is the sole source of `redactable`, never
     the version active when a given audit row was written; a field id the
     audit log still holds but that catalog no longer declares stays
     unredacted through this path, an accepted opt-in limitation rather
     than a fail-safe default (see "Open, deliberately" below); and
     `redactable` places no restriction on `technical` — the two flags are
     independent, and only a `redactable` `group` field fails publish,
     mirroring `technical`'s own restriction on `group`.

  **The goal.** Every change to an instance's `data` leaves one readable
  record: which field, old value visible in clear text, who, when, from
  which write path. The record itself is complete by construction: the
  trigger fires on every write, so no site can omit a row. A reader with
  database access cannot alter or remove an entry without a later
  verification detecting it. Redaction of a field on request stays
  possible without breaking that verification, and it covers the field's
  whole history in one act, never a single step's value.

  Attribution is not complete the same way. A trigger sees `OLD` and `NEW`
  and nothing else, so the actor and the source reach it through a
  transaction-scoped setting each write path sets before its own statement
  — `SELECT set_config('detent.actor', $1, true)`, read back as
  `current_setting('detent.actor', true)`, whose second argument makes a
  missing setting return null instead of raising. A path that forgets
  writes a row with a null actor. That is a visible gap rather than a
  missing entry: the field change is still recorded, and a constraint or
  an operator query finds the unattributed rows. Nothing in `src/` sets a
  session variable today, so all six sites gain the call.

  **The design.**
  <!-- antislop: allow trailing-negation -->
  <!-- Why: the parenthetical names the row shape as a delta against the snapshot it is not, moved word for word from docs/decisions.md. -->
  - One table, `instance_audit`, one row per field change (a delta, not an
    instance snapshot): `instance_id`, `seq`, `transition_seq`, `field_id`,
    `op` (`set` | `redact`), `value`, `salt`, `value_hash`, `prev_hash`,
    `hash`, plus actor, timestamp, and `source` (instance creation, user
    submit, action writeback, subprocess return, migration, redaction). The
    two sequence columns count different things. `seq` orders field changes
    within the instance and carries the chain. `transition_seq` is copied
    from `NEW.transition_seq`, which the trigger already holds, and it is
    the join to `history_entries` and `instance_events` — both key on
    `(instance_id, transition_seq)` and both index it. Without that column
    there is no way to ask which step changed a field, and the "state after
    step 3" replay below has no boundary to replay to.
  - Two Postgres triggers on `instances`, one `AFTER INSERT` and one
    `AFTER UPDATE`, sharing one diff function, write the rows. The `INSERT`
    half is load-bearing: `createProcessInstance` inserts a row whose
    `body` already carries start-form data and seeded `FieldDef.default`
    values, so an update-only trigger would leave every field's first
    value out of the log and record the second write as the first `set`.
    On insert `OLD` is null and the diff is every key in
    `NEW.body->'data'`. The triggers place the log below all six
    body-writing sites (`store.ts`'s own `createInstance`, `transition.ts`,
    `outbox.ts`, `subprocess.ts`, `migration.ts`, `retention.ts`) and below
    any future seventh, which is the completeness argument. The diff
    function runs with the invoking role's own privileges, never
    `SECURITY DEFINER`; the app role never receives `UPDATE` or `DELETE` on
    the table in the first place — there is nothing to revoke — so the
    application can only append.
  - Hash chain per instance: each row's `hash` covers the row's metadata,
    its `value_hash`, and `prev_hash`. Verification runs in SQL, as a
    `verify_instance_chain(instance_id)` function beside the trigger. The
    trigger hashes with the built-in `sha256()` over Postgres's own
    `jsonb` rendering of the value, which is deterministic but is not
    RFC 8785: `jsonb::text` emits `{"a": 1}` where
    `src/schema/canonical-json.ts` emits `{"a":1}`. A verifier written in
    TypeScript would have to reproduce a Postgres formatting detail exactly
    and would break silently on the first value shape nobody tried, so it
    calls the SQL function rather than recomputing the digest. The chain
    catches an edited row that is not also followed by a full chain
    recompute; it does not catch the recompute itself (see "Explicitly not
    the goal" below).
  - Every row's `value_hash` is `H(salt || value)` with a per-row salt,
    from the first row this change writes — not gated on a field flag.
    `salt` comes from `pgcrypto`'s `gen_random_bytes`, which `initSchema`
    installs. `FieldDef.redactable` (change 2) narrows which fields a
    redaction request offers, a pure authoring-time signal; it changes no
    hashing behavior, since every row is already salted. The name
    deliberately states the treatment, not a legal category: no
    `personal`, no `gdpr`, no `pii`.
  - Redaction = append one `redact` row per field the instance's audit log
    holds an entry for, naming who, when, and why, then null `value` and
    `salt` in every prior row of that field, across the whole instance.
    The fingerprints stay, so every hash still verifies. One narrower
    check stops, by design: a redacted row's `value_hash` can no longer be
    checked against its `value`, because the value is gone. The chain
    still proves that the row was not inserted, reordered or edited.
    Nulling a prior row is itself an `UPDATE` on a table the app role
    holds no `UPDATE` on, so redaction is a `SECURITY DEFINER` function
    that appends the `redact` rows and nulls the priors in one place. That
    function is the deliberate hole in the append-only property and the
    piece an auditor will ask about, so keep it short enough to read in
    one sitting. `redactInstance`'s existing `data`-to-`{}` wipe stays; the
    definer function runs alongside it, not in place of it. The
    `data-retention` spec's sentence "history carries no field values, so
    it needs no redaction" stays true of `history_entries` and
    `instance_events`, which is what the delta spec says — it is the
    audit log, a third relation, that now holds field values and needs the
    redaction the sentence used to rule out entirely.

  **Explicitly not the goal.**
  - Not tamper-*proof*, tamper-*evident*: a superuser can rewrite rows,
    silence the trigger (`session_replication_role = replica`), or drop
    the table. `verify_instance_chain()` catches an edit that leaves
    `prev_hash`/`hash` stale, but the same DB access that rewrites a row can
    also recompute every `hash` after it, so the chain alone does not catch
    that. A nightly, externally-signed checkpoint would have caught a
    recomputed chain too; it was proposed as change 3 and struck 2026-08-27,
    because the signing key and the checkpoint's own storage have to live
    outside the database to mean anything — the same actor able to rewrite
    `instance_audit` could otherwise just re-sign a fresh checkpoint over
    the tampered chain — and this repo has no key store or
    secret-management convention to hang that on. Revisit once one exists.
  - Values in clear text on purpose. "Who was originally in this field"
    must be readable in the audit view without ceremony; an
    encrypt-at-rest variant (crypto-shredding, which would also have
    reached old backups) was considered 2026-08-25 and traded away for
    that readability. Consequence accepted by the owner: a backup taken
    before a redaction keeps the clear value until the backup itself
    expires — a rolling backup retention window is the answer, in ops
    documentation, not in this schema.
  - No full-instance snapshot per row. "State after step 3" is a replay of
    rows up to a `seq`, not a stored copy.
  - No key management. The salt is not a key; it exists so a nulled
    value cannot be recovered by brute-forcing `H(value)` over a small
    value space, and it dies with the value.
  - Not append-everywhere: `instance_comments` and `instance_attachments`
    stay outside this log and keep their delete-on-redaction handling.
    `instance_drafts` stays outside too, for a second reason beside that
    one: a participant's in-progress form data never passes through
    `instances.body`, so the trigger never sees it, and an uncommitted
    draft is not a change to field data. It keeps its own
    delete-on-redaction handling as well.

  **Open, deliberately.** Whether actor identities (`actorId` in
  `history_entries`, claim records, comment authors) are themselves ever
  redactable is a separate decision with a different retention logic —
  removing them guts the audit trail's central question. And a redaction
  request arrives as "this person's data", not as an instance id; finding
  every instance holding that person needs the cross-instance query
  machinery of the aggregated-data-source / reporting topics, which were
  still under design when this entry was written.

  A field id an instance's audit log still holds, but the currently pinned
  version's catalog no longer declares, stays unredacted through
  `redact_instance_fields`. `redactable-field-flag`'s design.md accepted
  this 2026-08-27 rather than defaulting an unresolvable field id to
  redactable, to keep `redactable` an opt-in signal rather than inverting
  it for the one case an author's intent is least knowable. Revisit if a
  concrete "I deleted a field I needed to redact" case shows up; do not
  build a fix ahead of one.

  A readable admin view over the audit log was the one open gap here.
  `instance-audit-log-view` (change 3, above) closed it: `GET
  /admin/instances/:id/audit` reads the log itself, keyset-paginated,
  and `GET /admin/instances/:id/audit/verify` exposes
  `verifyInstanceChain` (`src/engine/admin-queries.ts:337`), which
  <!-- antislop: allow trailing-negation -->
  <!-- Why: the sentence marks this route as newly reachable, against the "no caller" state it replaces, moved word for word from docs/decisions.md. -->
  previously had no caller anywhere in `src/http` or `packages/web`. The
  instance screen's Audit Log section renders both, so an operator now
  reads the log and its verified state through the product, not only by
  querying the database directly.
- **Aggregated data source: a field's options read from other instances.** A
  design pass on 2026-08-25 settled a shape, and a second pass the same day
  replaced it. Shipped 2026-08-29 as `instance-query-data-source`.

  **The goal.** A field's option list comes from the instances of another
  process. The worked case: a Laptop Inventory process holds one instance per
  device, and the step that instance stands on says where the device is — on
  the shelf, issued, in repair, retired. An onboarding step offers the devices
  whose own instance stands on the shelf step. The author configures it in a
  form, publish validates it, and no author writes CEL or SQL.

  **The design.**
  - A third data source registry type, `instance.query`, beside the existing
    `static` and `db.list`. A leaf handler like both of them: it reads, and it
    composes nothing.
  - The read this handler needs exists already in most respects, built for a
    different consumer since this entry was written. `instance-data-query`'s
    `queryInstances` (`src/runtime/api.ts:1868`, shipped 2026-08-27 as
    `instance-query-core`, now archived) filters instances by `processId`,
    `status`, `currentStepId`, `startedBy`, `claimedBy`, `excludeInstanceId`,
    `createdAfter`/`createdBefore` and a `dataWhere` list of field/operator/
    literal comparisons, and returns each match's `instanceId`, `version`,
    `data` and `redactedAt`. That covers every filter axis this design names
    but one: `dataWhere`'s right side is a scalar literal only
    (`instance-data-query`'s spec, "A right side SHALL be a scalar literal"),
    never a field of the reading instance. `instance.query`'s `resolve`
    substitutes the reading instance's field values into those comparisons
    itself, then calls `queryInstances` for the rest, rather than issuing its
    own SQL against `instances`.
  - The filter axis is `currentStepId`. `Instance.status` is the lifecycle
    (`running`, `completed`, `cancelled`, `faulted`), and every circulating
    laptop is `running` whichever step it stands on, so a status set answers
    the wrong question. The config names the target process, a set of step ids,
    a lifecycle status set defaulting to `running` alone, and a list of field
    comparisons whose right side is a literal or a field of the reading
    instance.
  - No set subtraction, which is what the second pass changed. The first pass
    put the pool in a `db.list` and removed the values other instances held,
    which needs either an `exclude` mode carrying a base-source reference or a
    fourth `set.difference` type. Both need one data source to resolve another,
    so both widen `DataSourceContext` with a resolver callback and add
    reference and cycle checks at publish. Putting the pool in a process
    retires all of that: an issued laptop is absent from the list because its
    own instance stands on the issued step, not because anything subtracted it.
    Do not re-propose the subtraction without a case whose universe is not
    itself a process.
  - An option's `value` is the source instance's id. Its `label` is a field of
    that instance, and its `attributes` are further fields, which
    `FieldDef.columnMapping` writes into the reading instance's own catalog
    fields. That path shipped in stage 29 and needs nothing new.
  - The id and the label copy are both stored, on purpose. The id survives a
    rename of the source: an asset tag corrected from `MBP-0041` to
    `LT-2024-0041` leaves the reference intact, and the picker shows the new
    tag for the same device. The copy survives the id: a cancelled source
    instance leaves a reference that resolves to nothing, and the frozen
    `MBP-0041` is then the only thing a reader has to go on. A field value
    alone was rejected on 2026-08-25 for two silent failures. A renamed source
    strands every holder of the old string. And nothing makes a plain field
    unique the way the `PRIMARY KEY (list_key, value)` of `data_list_values`
    makes a list value unique, so two identically tagged devices produce two
    options a submission cannot tell apart.
  - Every field `columnMapping` writes is `technical: true`. The engine
    resolves such a field readonly on every step regardless of the view, so the
    copy has exactly one writer, and a difference against the live value has
    exactly one cause.
  - `DataSourceContext` gains the reading instance, `{ id, processId, data,
    baseLocale }` — not the sibling `AssignmentContext.instance`'s own shape:
    that one is `{ id, startedBy, data }`. Each carries what its own
    dimension needs and nothing the other one does. The comparisons need
    `data` for their right side, the self-exclusion rule below needs `id`
    and `processId`, and wrapping a resolved label as `LocalizedText` needs
    `baseLocale`.
  - A query whose target is the reading instance's own process excludes that
    instance. A rule, not a config option: an instance's own contribution to an
    aggregate over its own process is never what a picker wants. `queryInstances`
    already carries an `excludeInstanceId` filter built for this same purpose in
    `instance-data-query`, so this rule costs `instance.query`'s handler nothing
    beyond passing its own reading-instance id through.
  - Publish validates every field and step reference against the union of the
    catalogs of the target's versions holding live instances, marking each
    reference with the versions carrying it and the instance count outside
    them. It reports rather than rejects, because `createProcessInstance`
    accepts an explicit `opts.version` and migration moves instances, so the
    population a publish-time check reads keeps moving after the check.
    Checking the latest version alone — what `validateProcessChaining` does for
    `process.start` — is right there because that action creates an instance at
    the latest version, and wrong here because this one reads instances across
    many.
  - Read authorization is the existing process-scoped `permission_grants`,
    checked at publish against the author.
  - Free SQL stays reachable, but only as a separate registry type against an
    external database, with the connection in operations config rather than in
    a process definition.

  **The missing half — closed.** Nothing moved the laptop's own instance from
  the shelf step to the issued step when a participant picked it, because no
  action type transitioned an instance that already existed: `process.start`
  created a new one, and the subprocess pair drove a new child. Shipped
  2026-08-29 as its own change, `instance-transition-action`: a fourth
  author-visible handler, `instance.transition`, alongside `http.request`,
  `notification.email` and `process.start`. Its config names the target
  process, a field of the acting instance holding the picked instance's id,
  and a manual path on the target's current step. It drives the target along
  that path as the system actor, appending an `instance.transitioned-by-action`
  event on the target that doubles as the redelivery guard. See its own
  design.md for the collision, redelivery and permanent-failure rules.

  **Explicitly not the goal.**
  - No SQL against the engine's own `instances` from any authoring surface. A
    query there would bypass tenancy, version pinning, and the redaction state
    of a value. `instance.query` is the only way in.
  - No CEL over foreign instances. The standing decision keeping CEL
    data-source-blind is not reopened here, and it closes one tempting shape: a
    guard cannot compare a frozen copy against its live source, because
    `src/cel/check.ts` registers a data source at no site and such a reference
    is a publish error.
  <!-- antislop: allow trailing-negation -->
  <!-- Why: the bullet opens by naming drift as information rather than the alarm it is not, moved word for word from docs/decisions.md. -->
  - Drift between a frozen copy and its live source is information, not an
    alarm. A fleet re-tagged on one Monday puts every instance that ever
    referenced a device into disagreement on Tuesday, and not one of them has a
    problem. Three states render differently, the same three-way rule the
    report builder below applies to an empty cell: the reference resolves and
    agrees, the reference resolves and disagrees (show both, neutrally), the
    reference does not resolve (this one is the fault).
  - No per-field export lists and no cross-process release lists. An author
    changing process A never has to republish and migrate process B. That was
    the owner's stated reason for rejecting both.
  - No per-instance visibility. Consequence accepted on 2026-08-25: an actor
    granted read on process B sees, through a data source, values from every B
    instance, including instances they could not open in the app.
  - No composite field value. `Literal` already admits an object, so a field
    holding `{ ref, display }` is contract-legal, but `FieldOption.value` is a
    string, and membership validation, the renderer and every CEL read of
    `data.<key>` assume a scalar. The pointer and its copies stay separate
    fields, and the convention binding them belongs in
    `docs/authoring-guide.md`. A migration that splits a pointer from its
    copies in practice is the evidence that would justify the composite.
  - The form is a small query language, and calling it "no-code" would be a
    false claim. What it buys over free SQL is field ids as stable anchors that
    publish can check, a layer that hides how instance data is stored, and a
    boundary that can be widened later but never narrowed once definitions
    depend on it.

  **Open, deliberately.**
  - `config-descriptor.ts` cannot generate this form — resolved by a
    hand-written form instead of teaching the module nested arrays. Its
    supported subset is flat — string, number, boolean, enum, string-array —
    and a nested object property falls back to the studio's raw JSON
    textarea. A list of field comparisons is exactly that shape, so
    `instance.query` ships its own form,
    `packages/web/src/areas/studio/panels/shared/InstanceQueryForm.tsx`, the
    second description beside the schema the module exists to prevent, taken
    deliberately.
  - A source instance the step filter excludes while a reader still holds it
    — resolved the same way `db.list` settled the analogous case: a value is
    deactivated, never deleted, so `heldValues` keeps resolving its label. A
    cancelled or retired source instance gets the same treatment:
    `src/engine/instance-query-source.ts:145-153` re-queries by
    `instanceIds` alone, with no step/status/comparison filter, and merges
    any held-only match after the offered list.
  - Two participants picking the same device — resolved by
    `instance-transition-action`. The collision surfaces where that change
    predicted: a second `instance.transition` delivery arriving at a target no
    longer on the path's source step, which the handler refuses permanently
    rather than retrying. A genuinely concurrent pair of deliveries that both
    find the target still on that step races inside the target's own
    optimistic-concurrency check instead; the loser is refused the same way.
    Either way one participant's device moves and the other's delivery
    dead-letters, naming the step the device stands on — a better failure than
    a silent duplicate, and still a post-commit one.
  - Per-instance visibility ("who may see instance 101") — decided 2026-09-01,
    after the options were written up and measured against a 200 000-instance
    fixture. Shipped as `instance-visibility-set`. The rule is an
    engine-maintained set of principals per instance, `instance_principals`,
    never a rule derived from the definition. The engine appends to it at four
    points: instance creation adds the starter, step entry adds the entered
    step's candidates, a claim or delegation adds the claimant, and a
    subprocess spawn copies the parent's set into the child. The definition
    contract gained nothing, so the `visibleTo` field sketched on 2026-08-25
    was not built.

    The set has three consumers. The first is a fourth scope value on the
    instance list, `GET /instances?scope=visible`. The second, since
    `instance-visibility-view` (2026-09-02), is the direct read:
    `loadInstanceForActor` admits a participant the set names unless a
    revocation stands, after the live-assignment test and never before it,
    so list and detail agree. The starter is not exempt from a revocation.
    The third, since `report-row-visibility` (2026-09-02), is the report
    builder: `executeReport` and `previewReportDraft` narrow per row through
    the same joined row set, and an `ADMIN_ROLE` caller skips the narrowing.
    A `read`-grant holder's `scope=all&processId` list stays process-wide,
    since that admission carries no result-set predicate; stage 40's open
    piece is where the list would follow. The
    aggregate views (cycle time, bottleneck, SLA) stay unfiltered permanently:
    an aggregate over a partly invisible population would either report a
    number the reader cannot reconcile or refuse to answer at all, and the
    process owner who reads them is not the audience the rule protects.

    An administrator revokes and grants per person per instance, gated by a
    fifth `Permission` value, `"visibility"`. A revocation names the person,
    never the principal they matched by, so revoking Anna leaves every other
    holder of her group untouched. A live assignment outranks a revocation at
    read time, so nobody is ever holding work they cannot open. No commit path
    ever clears a revocation, so a bulk migration cannot silently undo an
    operator's decision.

    The property that rested on the earlier answer survives untouched. Runtime
    resolution still needs no actor, because nothing in the engine reads the
    principal set. The timer, the outbox delivery, the automatic transition and
    the migration all commit exactly as before. Submission validation is
    unchanged: it still checks membership against the full resolved list, since
    the set narrows a query result and nothing else. A migration is the one
    step entry that appends nobody, because it carries the instance's existing
    assignment rather than resolving the target step's.
- **Instance data tables: a report builder over instance field values.** A
  design pass on 2026-08-25 settled the shape, in the same session as the
  two entries above. Shipped 2026-08-28 as `instance-data-tables`.

  **The goal.** A department builds a table of instances and reads their
  field values as columns. The worked case: HR lists every onboarding of
  the last twelve months with `new_employee`, `start_date` and
  `assigned_manager` as columns. The table is saved, named, and shared
  with the people who need it.

  **The design.**
  - The query half is the same one `instance.query` uses (target process,
    status, date range, field comparisons). Build it once, not twice. The
    output half differs: several fields become columns rather than one
    field becoming an option list.
  <!-- antislop: allow negation-habit -->
  <!-- Why: "carries no data payload" states what listInstances omits by design, moved word for word from docs/decisions.md. -->
  - `listInstances` deliberately carries no `data` payload, so this is a
    read beside it, not a widened version of it.
  - Column choices come from the **union** of the field catalogs of every
    version in range, each field marked with the versions that hold it. An
    instance spans versions over twelve months, and a backward-looking
    table is exactly the case that needs a field a later version dropped.
  - A cell is empty for three different reasons, and the three render
    differently: the field held no value, the field did not exist in that
    instance's version, and the value was redacted. One rendering for all
    three would make a reader draw wrong conclusions.
  - One computed column type, and only one: **merge**, which collects the
    first non-empty value from an ordered list of fields. It covers a
    value that moved between differently named fields across versions,
    for instances a migration plan never touched. Where two source fields
    both hold a value, the cell concatenates and marks the collision, and
    the editor counts the affected rows. Concatenating is ugly on purpose:
    overwriting produces a table that looks right and is wrong, which is
    the worse failure for a report. A merged column of mixed source types
    is text, so it sorts as text.
  - A saved report is a stored object with an `owner` and two principal
    lists, `viewers` and `editors`. Both hold actor ids and role or group
    names mixed, matched by the same `isEligibleCandidate` the assignment
    candidates already use. A personal report is not a mode: it is a
    report whose lists are empty. The owner cannot be removed from
    `editors`, so a delegate cannot lock out the person who built it.
  - Report visibility and process read grants **both** apply. A viewer
    without a `permission_grants` read on the target process gets an
    empty table. Sharing a report can therefore only narrow what someone
    already reads, never widen it, which is what makes an `anyone` share
    safe.

    The second half of that rested on a permission nothing carried yet.
    `Permission` (`src/auth/authorize.ts:78`) was `"publish" | "cancel" |
    "migrate"`, with no entry covering reading. A pass on 2026-08-25 priced
    a fourth one and found it additive rather than restrictive, because
    the bulk read was already closed: `src/http/routes.ts:481` ran
    `requireRole(actor, ADMIN_ROLE)` for `scope=all`, while `scope=mine`
    and `scope=started` justify themselves through the caller's own
    assignment or authorship and need no grant at all. So a `read`
    permission keeps `ADMIN_ROLE` as its short-circuit and lets a grant
    open one process to a non-admin, leaving an installation with no
    grant row every answer it had — the property the storage half
    shipped under. `listInstances`'s own docstring ("an unfiltered call
    returns every instance") describes the engine function, not the
    route above it, and reads as the opposite until the route is
    checked.

    Order settled 2026-08-25: the `read` permission first, as its own
    change against `authorization` and `instance-query`; the shared query
    core (see the aggregated-data-source entry above) second; this
    feature third. The cost of that order is that the first change this
    topic produces is not a table.

    That order did not hold on timing, though the sequence still landed.
    The shared query core landed 2026-08-27 as `instance-query-core`
    (archived; see `instance-data-query`'s spec) ahead of the `read`
    permission. `process-read-permission` has since applied:
    `Permission` (`src/auth/authorize.ts:78`) now admits `"read"`, mapped
    to `ADMIN_ROLE`, and `scope=all` routes through it when the request
    names a `processId`. `process-read-permission` shipped only the
    process-scoped `read` gate on `GET /instances`, not the report/table
    feature this entry describes; `instance-data-tables` closed that gap
    2026-08-28. The reporting-routes migration (`REPORTS_ROLE` → `read` on
    the three aggregate routes)
    `archive/2026-08-27-process-read-permission/proposal.md` scopes
    out stays its own later change — `instance-data-tables` did not fold it
    in either.

  **Explicitly not the goal.**
  - Not the three existing reporting views. Cycle time, bottleneck and
    SLA (`src/engine/reporting.ts`) compute over time and stay as they
    are. This is a different artifact that reads field values.
  - No expression language in the report editor. Merge collects values;
    it does not compute. Arithmetic, conditions and formatting rules are
    a second language beside CEL and are not built on speculation.
  - No aggregates, groupings or charts in the first shape. The owner's
    request was a table of instances and their values.
  - A report never grants data access. Rejected 2026-08-25 because it
    would turn sharing into permission delegation that no administrator
    sees in `permission_grants`.
  - No validation that blocks sharing a report with someone who lacks the
    process grant. Building a report for a viewer with no access to its
    source is an author mistake, not a case for the engine to prevent.
    A hint in the editor naming such a viewer is welcome; an error is not.
  - No as-of values. The table reads current values. Reading a value as
    of a past date becomes possible once the audit log above exists, and
    it is a later ask, not part of this.

  **Open, deliberately.** A download of the table (CSV for a department,
  NDJSON for a machine) is the obvious next request and is unbuilt; it
  meets the export question this file already records under Open
  questions. Sorting and filtering a table over field values reads
  `body->'data'` through expression paths with no index, the same shape
  `reporting.ts` already carries a note about for `startedAt`. That is
  where the owner's 2026-08-25 suggestion bites — promote the keys whose
  structure never changes (`processId`, `version`, `status`,
  `currentStepId`, `startedAt`, `startedBy`) out of `body` into real
  columns, retiring the expression indexes that stand in for them today.
  Which keys qualify, and the mechanism, are settled under its own entry
  below. The answer for this feature is that none of them unblock it:
  `data` is the key a report sorts and filters over, and `data` is the one
  key that can never be promoted, since its key set belongs to a process
  version.
- **Promoting standardized instance keys out of `body` into columns.** A
  design pass on 2026-08-25 settled which keys qualify, in the same session
  as the entry above, which asked for it. Change 1, the six scalars below,
  landed as `promote-instance-scalar-columns` (2026-08-30). Change 2 (the
  assignment pair, `parent.instanceId`, `currentStepEnteredAt`,
  `chainedFrom`, and a rebuild of the five expression indexes those and the
  six scalars share) took three commits and never reached `main`. A
  benchmark on 2026-09-01 rejected it. The team deleted those commits and
  their tag on 2026-09-12. Change 3, the rebuild of the three expression
  indexes no Change 2 column replaces, shipped 2026-09-01 as
  `rebuild-instance-expression-indexes`.

  **Change 2: built, measured, rejected.** The five columns bought no
  runtime. Numbers from the 2026-09-01 benchmark, 200,000 rows, median of
  nine `EXPLAIN (ANALYZE, BUFFERS)` runs after a warm-up:

  - Inbox predicate, an actor with rows: 1.336 → 1.323 ms. An actor without
    rows: 1.264 → 1.287 ms.
  - Plans matched node for node, at identical buffer counts and identical
    index sizes.
  - Heap 104 → 116 MB, about 63 byte per row, +11.6%.
  - 200,000 inserts 1852 → 1960 ms, +5.8%.

  The code of Change 2 no longer exists, on purpose. The store schema and the
  instance query have changed since then. A revival therefore starts from the
  current tree. The numbers above and the triggers below carry over.

  <!-- antislop: allow negation-habit -->
  <!-- Why: "needs no column Change 2 would add" states the rebuild's own requirement, moved word for word from docs/decisions.md. -->
  **Change 3: measured, worth building.** The rebuild pays, and it needs no
  column Change 2 would add.

  - `liveVersionCounts` 1.549 → 0.343 ms, because the column form allows an
    index-only scan.
  - Orphan scan 5.990 → 2.816 ms. Migration population scan
    2.568 → 1.548 ms.
  - The selection index's write surcharge drops from +24.8% to +17.1%, at an
    unchanged 1456 kB index size.
  - Dropping the three indexes outright is no option. Every query falls to a
    seq scan, 18 to 21 ms.
  - Narrowing them is no option either. `process_id` alone triples the
    migration scan, 1.548 → 4.771 ms.

  **Change 3 needs only the Change 1 columns.** A two-world run confirmed
  that. It applied Change 3 once against `main` and once against the
  Change 2 branch. The difference between the two sets of deltas sits
  between −0.018 and +0.185 ms. Runtimes ran from 0.05 to 5.9 ms. That is
  <!-- antislop: allow negation-habit -->
  <!-- Why: "it carries no sign" states the measured noise has no directional bias, moved word for word from docs/decisions.md. -->
  noise, and it carries no sign.

  Two counter-probes came back negative as well.

  - Postgres rejects an expression in an included column, so `INCLUDE` is
    genuinely column-only. It pays nothing while `listInstances` selects
    `body`, which keeps an index-only scan out of reach for the hottest
    read.
  - A composite spans one Change 1 key and one Change 2 key. In expression
    form it runs just as fast, 1.127 against 1.156 ms.

  **What would make Change 2 due after all.** Four named triggers, in
  descending order of sharpness.

  - The sharpest is a narrow projection that leaves out `body`. Every
    instance query selects `body` today, so an index-only scan stays out of
    reach and `INCLUDE` buys nothing. A summary query over `instance_id`,
    `process_id`, `status` and `claimed_by` reverses that. A covering
    `INCLUDE` index carries such a query whole, and no expression index
    copies that. Whoever writes one measures this question again.
  - A real foreign key on `parent.instanceId` needs the column. An
    expression index cannot carry a foreign key. The engine enforces that
    reference in application code today.
  <!-- antislop: allow trailing-negation -->
  <!-- Why: the bullet opens by naming which trigger applies, against the sharper ones it is not, moved word for word from docs/decisions.md. -->
  - Wide `candidates` lists make Change 2 more expensive, not more due. The
    benchmark gave every list two entries. A group of 200 members
    duplicates 200 entries per row, so 11.6% is a floor there.
  <!-- antislop: allow negation-habit -->
  <!-- Why: "the benchmark body carries no data" states the fixture's own shape, moved word for word from docs/decisions.md. -->
  - A `data`-heavy body cuts the other way. The benchmark body carries no
    `data`, so the fixed ~63 byte per row weigh heaviest there. Against a
    real body, 11.6% is the pessimistic bound.

  **The method trap.** Do not measure this schema casually.

  Every `ORDER BY` plus `LIMIT` query over `instances` flips between an
  index-scan plan and a sort plan. Small cost shifts are enough. That
  pathology appeared three times during the benchmark. Once it looked like a
  28-fold regression and was a heap-width artefact.

  Hold heap width, `VACUUM` state and hit count constant. Otherwise you
  measure the pathology instead of your question.

  **The goal.** A predicate over an instance key reads a plain column
  through a plain index. Eight expression indexes stood in for that before
  Change 1 (`instances_selection_idx`, `instances_claimed_by_idx`,
  `instances_candidates_idx`, `instances_parent_idx`,
  `instances_current_step_idx`, `instances_started_by_idx` — the last two
  added 2026-08-27 by `instance-query-core`, covering `currentStepId` and
  `startedBy` for the first time — plus the two the scheduler and the
  retention sweep own), and `(body->>'startedAt')` carried none at all.
  Change 1 gave it `instances_started_idx`, over the new generated
  `started_at` column, and rewrote `selectInRange` to use it
  (`src/engine/reporting.ts:87-104`); none of the other seven indexes
  changed.

  **The test a key has to pass.** Its structure is fixed by the runtime
  schema for every process and every version, never by a process author.
  `instance` (`src/schema/definition.ts:1157`) splits four ways under it.

  - Already a column, and still written into `body` as well:
    `instanceId`, `transitionSeq`, `redactedAt`. `redacted_at` is the
    precedent worth copying — one value in both places, the body
    unchanged as what `parseInstance` reads.
  - The six the entry above named: `processId`, `version`, `status`,
    `currentStepId`, `startedAt`, `startedBy`. Each is a scalar and each
    is somebody's predicate today. All six are the generated columns
    Change 1 added.
  - Standardized, outside that six, each already carrying an expression
    index or an in-memory filter: `assignment.claimedBy` and
    `assignment.candidates` (`AssignmentState` is
    `{candidates, claimedBy?, claimedAt?}` and nothing else, and the two
    carry the inbox predicate, the hottest read in the product),
    `parent.instanceId`, `currentStepEnteredAt` (the retention sweep
    filters it in memory over the reduced row set),
    `chainedFrom` (no index, no reader, and a report dimension the moment
    somebody asks which instances a process started).
  - Never: `data`, whose key set belongs to a process version. `timers`,
    an array the scheduler already reduces to the one scalar it needs in
    `next_timer_at`. `definitionHash`, structurally eligible and nobody's
    predicate anywhere.

  **The mechanism.** A Postgres generated column
  (`GENERATED ALWAYS AS ((body->>'processId')) STORED`) costs no
  application change and cannot drift from the body, which a dual write
  can. One constraint bounds it: the expression must be immutable, and
  `jsonb ->> text` is while `text::timestamptz` is not, since that cast
  reads `DateStyle` and `TimeZone`. So a timestamp key takes a generated
  `text` column instead. Every writer produces
  `new Date().toISOString()`, and ISO-8601 in UTC orders lexicographically
  the way it orders chronologically, so a text column still ranges and
  sorts correctly. Change 1 probed both claims directly against Postgres
  16.15: the `timestamptz` cast does raise "generation expression is not
  immutable", and the plain `text`/`integer` generation expressions do
  succeed.

  **The key stays in `body`.** Removing it would make `parseInstance`
  rebuild an `Instance` from a row plus a body at every read site in the
  engine, for no gain a promoted column does not already give.

  **Not a prerequisite for the report builder.** Its first shape filters
  by process and by date range, and the selection index plus
  `instances_created_idx` already cover both. `created_at` is an
  approximate double of `startedAt` — `DEFAULT now()` on the insert that
  writes the body a few milliseconds after the application clock stamped
  `startedAt`, and rows older than that column got `now()` at migration
  time, which orders that population among itself and nowhere near its
  real start. The one predicate this change cannot help is the one the
  report wants most, sorting and filtering over `body->'data'`, because
  `data` is the key that never qualifies.

  `instance-query-core` (2026-08-27) reaches the same two clocks from a
  different angle: it added `createdAfter`/`createdBefore` to the instance
  list read, bounding `instances.created_at` rather than `startedAt`. The
  cycle-time range above bounds `startedAt`; those filters bound
  `created_at`. One twelve-month question can therefore answer differently
  depending on which range a caller uses, and a later promotion of
  `startedAt` into a column inherits that question rather than closing it.
  The full column inventory is under Open questions, above.
- **"Long text" was rejected as a type and shipped as a control.**
  `field-catalog-redesign` listed the ten `baseFieldType` values under
  friendly names and stopped there, because the contract carried no multiline
  string variant. `tmp/Field Catalog Redesign/`, the Claude Design template
  that change realizes, showed a "Long text" entry the definition contract
  could not back. The rejection named the one thing that would reverse it:
  rendered behavior a `string` field cannot already express. Adding a type
  member was never the way to supply it.
  `field-model-type-format-control` supplies it as `control: "multiline"`,
  which renders a `<textarea>` over an ordinary `{"type": "string"}` field.
  The type enum gains no member, and only the renderer reads the key.
- **`FieldDef.default` now seeds an instance's initial data.**
  `field-catalog-redesign` shipped no editor for it and no runtime reader,
  since building one before the engine read the value would have shipped UI
  with no visible effect. `field-catalog-editor-rework` landed both:
  `createProcessInstance` (`src/runtime/api.ts`) fills a field's still-open
  slot from its catalog `default` — a `Literal` directly, an `Expression`
  through `src/cel/eval.ts::evalFieldMap` over the same stub `Instance` the
  seeding-in-progress `data` builds — before `validateSubmissionData` runs.
  The Values tab's Default-value zone writes the key. `submitAndTransition`
  never applies or re-checks a default; it seeds a fresh instance's data
  once, at creation, same as any other explicitly submitted value from that
  point on.
- **StyleX adopted as `packages/web`'s and `packages/form-ui`'s styling
  model.** `stylex-phase-0-tooling` installed the compiler, settled the
  token home in `packages/form-ui/src/tokens.stylex.ts`, gave `bun test` a
  stub-preload story, and migrated the shell header and register tab as the
  pilot. Full reasoning sits in that change's `design.md`, whose Migration
  Plan names the six-phase path: phase 0 (this change), then form-ui,
  shell/app/admin/reporting, studio non-canvas, canvas, and a cleanup phase
  that deletes the remaining hand-written area stylesheets. Each later
  phase is its own OpenSpec change against `web-styling`.

  Reopen triggers: two consecutive StyleX releases that each cost a build
  fix reopen the compiler-version decision (design.md's Risks).
  `unstable_moduleResolution.rootDir` alone resolved the form-ui-exported
  token module from `packages/web`, closing D8's one open question without
  the `aliases` option.

  Whether phase 2 splits into two changes is resolved: it does not.
  `stylex-phase-2-areas`'s own design.md D8 weighed phase 1's paid
  propose-review-apply-verify-archive overhead against paying it four
  times, once per area, for no independent-review benefit. Each area
  keeps its own commit boundary instead, so a mid-flight split would
  still cost little if the change proved unwieldy.

  Phase 1 (`stylex-phase-1-form-ui`) is done: `packages/form-ui`'s field
  renderer and `PathButtons` compile from StyleX, `form-ui.css` and its
  package export are gone, and `PathButtons` gained a `style` prop so a
  caller can extend its wrapper. Its own design.md introduced a pattern
  `web-styling` now states generally — a layout choice with a fixed set of
  outcomes is chosen among named styles in code, never read from a `data-*`
  attribute by a stylesheet — for phase 2 to build on rather than
  re-derive. Phases 2 through 5 remain: shell/app/admin/reporting, studio
  non-canvas, the canvas, and the cleanup phase that deletes the remaining
  hand-written area stylesheets.

  Phase 2 (`stylex-phase-2-areas`) is done: the shell's remaining nav
  wrapper and all four areas' stylesheets compile from StyleX now.
  `shell.css`, `app/app.css`, `admin/app.css` and `reporting/app.css`
  each carry only their D10/D11 literal reset block. `InstanceStatus`
  and `statusTone`'s closed unions became exhaustive `badgeTone`/
  `stampTone` lookups; `OutboxRow.status`'s open-ended string became a
  `Partial<Record<string, ...>>` lookup with the same no-op fallback the
  pre-migration CSS gave an unmatched status. Phases 3 through 5 remain:
  studio non-canvas, the canvas, and the cleanup phase that deletes the
  remaining hand-written stylesheets.

  Phase 3 (`stylex-phase-3-studio`) is done: every studio screen
  outside `canvas/` compiles from StyleX now. `app.css` carries only
  its `canvas/`-owned rules, the reduced-motion block, and
  `.studio-dialog::backdrop`, which stays literal permanently: every
  dialog still composes the `studio-dialog` class for that one rule,
  since `::backdrop` fails a real `@stylexjs/unplugin` build (design.md
  D12). Its own cleanup pass found the `.canvas-*` prefix was never
  the true phase 4 boundary (D14): five prefixed rules belonged to
  this phase's own `EditScreen.tsx`, and ten unprefixed rules belonged
  to `canvas/EditRail.tsx`. Phases 4 and 5 remain: the canvas, and the
  cleanup phase that deletes the remaining hand-written stylesheets.

  Phase 0's own Migration Plan row claimed `:popover-open` would see
  its first use in phase 3. That claim was wrong: phase 0 already used
  it for the shell account menu, and phase 2 reused it. `::backdrop`
  is the pseudo-element that saw genuine first use in phase 3, and
  design.md D12 is where its real-build failure is recorded.

  Phase 4 (`stylex-phase-4-canvas`) is done: `canvas/CanvasView.tsx`
  and `canvas/EditRail.tsx` compile from StyleX now. `app.css` carries
  only the reduced-motion block and `.studio-dialog::backdrop`.

  Two class names stay literal, by the change's own mandate.
  `canvas-node` backs `elementFor()`'s keyboard-focus `querySelector`.
  `panzoom-exclude` backs Panzoom's own exclude-class contract.
  `elementFor()`'s other two selectors moved off class qualifiers
  instead. A new `data-kind="edge"` attribute replaces the
  `.canvas-edge-group` qualifier. `.canvas-group-disclosure` dropped
  its own qualifier, since `data-group-id` was already unique.

  The change also closed `stylex-phase-3-studio`'s D2 deferral on
  `.canvas-group-name`. `EditScreen.tsx`'s group-rename label now
  reads its own compiled style. Both consumers of that shared class
  converted together.

  Phase 5 (`stylex-phase-5-cleanup`) is done, closing the six-phase
  migration. `shell.css` and the four areas' `app.css` files are gone.
  `global.css` now carries every rule they still held: the shell's
  `.shell`/`.shell > *` flex frame, one `prefers-reduced-motion` block,
  and `.studio-dialog::backdrop`. The reduced-motion block used to be
  four near-identical copies; three used `transition`/`animation: none`
  and the fourth, reporting's, used `animation-duration`/
  `transition-duration: 0.01ms`. One block, using reporting's technique,
  replaces all four, since nothing in the repo depends on the
  difference and the near-zero-duration form still lets a value applied
  through `transitionend` take effect.

  `.btn`/`.app-back` stay literal in `tokens.css` permanently: phase 2's
  D1 deferred their conversion to whichever phase converted the last
  file still writing that literal string, and no such phase followed.
  `openspec/specs/web-styling/spec.md` does not say so yet: it names
  `.app-back` nowhere, and the phase-5 paragraph with its scenario is a
  capability delta still owed by a change of its own.
  A dispatched sweep also corrected every literal-class citation this
  migration left stale in `.claude/rules/design-language.md`,
  `.claude/rules/ui-glossary.md` and six passages of
  `docs/current-state.md`. `packages/web/test/boundaries.test.ts` lost
  <!-- antislop: allow trailing-negation -->
  <!-- Why: the closing sentence states the risk is gone rather than merely unchecked, moved word for word from docs/decisions.md. -->
  its own class-collision test: a compiled StyleX class cannot collide
  across areas the way a hand-written one could, so the risk the test
  guarded is gone, not merely unchecked.

- **Subprocess cycles and unbounded CEL cost: SEC-1 and SEC-7 closed.** The
  change `add-publish-cycle-check-and-cel-deadline` shipped 2026-09-23. The
  owner ruled three points that day. A publish-time check and a runtime
  depth cap both stay, each backing the other. A process that calls itself
  is a cycle, and publish rejects it. CEL gets structural limits fixed at
  authoring time, never a runtime timer.

  Publish now rejects a body that reaches its own `processId` through
  subprocess references, comparing process ids rather than versions. This
  closes SEC-1. A `process.start` chain stays outside the check. It is
  fire-and-forget. A loop there is a legitimate pattern, such as a yearly
  renewal that starts next year's instance.

  The spawn handler also refuses a child once its parent already sits 16
  levels deep. That is a runtime backstop for a cycle the publish check
  missed.

  Every checked CEL site now holds a structural bound. It caps AST nodes at
  2,000 and parse depth at 64. It nests at most two comprehension macros.
  This closes SEC-7. The bound catches a nested-comprehension guard at
  publish, before it ever runs. Evaluation itself keeps no wall-clock bound,
  exactly as the owner ruled.

- **SEC-5: login rate limiting is per-process and in-memory.** Both windows
  are `Map`s in process memory (`src/auth/login.ts:54` and `:61`), marked
  `ponytail:` at `src/auth/login.ts:49`. That marker is the whole record: it
  states the shortcut, its ceiling and its upgrade path, and no ledger file
  and no push gate stand behind it. Risk: two replicas double every
  threshold, and a restart clears both windows. The review names the
  constraint a Postgres replacement must keep: one statement doing the check
  and the increment together. A tenant may run more than one engine process
  today; the runbook's "Running more than one engine process" section names
  the login limiter as the process-local exception.

  Decided 2026-09-23 (change `decide-security-findings-before-1-0`): build
  before 1.0. Shape: one table. One statement checks and increments
  together. Follow-up change: `postgres-login-rate-limit`.

  The change `postgres-login-rate-limit` shipped 2026-10-12 (the line anchors
  above are those of `37f11867`). It added one table in the
  tenant's own database and one upsert that checks and counts together. It
  also closed audit finding C-7.
- **SEC-2: no password floor on any write path.** `requireNonBlank` is the
  whole check on `POST /admin/users/:userId/password`
  (`src/http/admin-routes.ts:259`), and the route comment states the position
  at `:248`. `createUser` (`src/auth/users.ts:74`), `setPassword` (`:151`) and
  `setPasswordById` (`:247`) apply nothing either. Risk: a one-character
  password reaches storage for an account that may hold `system:admin`. The
  review recommends a length-only floor in `src/auth/users.ts`, shared by both
  routes and the CLI.

  Decided 2026-09-23 (change `decide-security-findings-before-1-0`): build
  before 1.0. Shape: a length-only floor of 15 characters in
  `src/auth/users.ts`, on every write path. NIST SP 800-63B sets 15 for a
  password-only factor and forbids composition rules. Follow-up change:
  `password-floor-and-self-rotation`.

  The change `password-policy` shipped 2026-12-17. It replaced the fixed
  15-character floor with a per-tenant policy that an operator sets. The
  defaults follow NIST SP 800-63B.
- **SEC-3: an account cannot rotate its own password.** `PATCH /account/me`
  accepts `displayName` and `locale` alone
  (`src/http/account-routes.ts:31`), and the file exposes two handlers,
  `handleGetAccount` (`:62`) and `handlePatchAccount` (`:113`). Every password
  write runs through `system:admin` or the recovery CLI. Risk: a holder who
  suspects their password is exposed must ask an operator, who then knows the
  new value. It shares `password-policy`, the policy check every password
  write already runs, so one change covers both.

  Decided 2026-09-23 (change `decide-security-findings-before-1-0`): build
  before 1.0. Shape: `POST /account/password` takes the current and the new
  password. The account screen gets a field for it. Follow-up change:
  `password-change-at-login`.

  The change `password-change-at-login` shipped 2026-12-17. The route
  `POST /account/password` takes the current and the new password. The profile
  page has a Password section for it. The change also added the login change
  step and the operator's password editor.
- **The glossary and the live spec name the Access tab differently.**
  `.claude/rules/ui-glossary.md` names it "Access tab", over
  `panels/AccessPanel.tsx`. `openspec/specs/studio-app/spec.md:4675`,
  `:4677` and `:4695` say "Access surface" instead, and so does the catalog
  comment at `packages/web/src/i18n/catalogs/studio.ts:1062`. This change
  leaves the spec and the comment as they stand. A spec sweep to match the
  glossary wants its own OpenSpec change.

  Resolved by `studio-six-tabs` on 2026-10-31: the spec names the Access view
  of the Settings tab, and so does the glossary.
- **Finding 28, drop `ConditionInput`'s `toggleVariant` prop.** Rejected
  2026-08-16. Each variant has a live caller. `panels/PathsPanel.tsx` passes
  `"disclosure"`, `panels/FieldCatalogPanel.tsx` passes `"link"`, and
  `panels/shared/BooleanOrExpressionInput.tsx` takes the `"link"` default.
  Dropping the prop changes what one of those sites renders.
  [`packages/web/src/areas/studio/panels/shared/ConditionInput.tsx`, the
  `toggleVariant` prop]

  Resolved by `studio-condition-sentence` on 2026-10-31: the change gave every
  condition site one presentation and dropped the prop.
- **A leaf field's label beside a key-less field derives `_2`.** The leaf
  label path, `FieldEditor::updateLabel` in `panels/FieldCatalogPanel.tsx`,
  builds its dedupe set with `""` in it. A label whose key derives empty,
  such as `!!!`, then takes `_2` instead of its own key. The group path
  already drops `""` (`draft/view-group-sync.ts`). A leaf key references
  nothing, so no view breaks.

  Resolved by `studio-form-editor-names-fields`: `labelChangePatch` drops `""`
  from its taken set, so a label beside a key-less field keeps its own key.
- **KEYS-1: the form editor still wraps a long key above 80rem.** Three
  columns leave the canvas 619px at 1300px
  (`screens/FormEditorScreen.tsx:169`). On "Submit the Exit Notification", 10
  of 59 canvas keys took two lines there. The last one wrapped at 1381px.
  Risk (Low): an author reads a long key broken mid-word from 1281px to
  about 1390px.

  Resolved by `studio-form-editor-names-fields`: cards print labels, and
  cards print no key, so the long-key wrap is gone.
- **NAMES-3: the focus falls to the page body at two moments.** It does so
  when the editor opens, and again when the breadcrumb leaves it. The old
  full-screen swap did the same, so this is no regression. A later pass can
  move the focus to the editor's heading on open, and to the tab or step page
  on leave.

  Resolved by `studio-form-editor-names-fields`: the editor's heading takes
  the focus on open, and the destination tab's button takes it on leave.
- **FIELDS-27: a key notice names no reader and a rename leaves them
  dangling.** The notice counts the expressions that read a key, names none
  and offers no jump to them. The "Used in" column beside it has a "Show on
  the canvas" pattern to copy. After a committed rename, the notice recomputes
  for the new key and drops to no readers. An expression that now reads a key
  no field has gets no message beyond the checks rail's unknown-variable
  result. The key input has no Escape revert and no pending hint while the
  typed text differs from the key. Risk (Medium): a rename silently strands
  every guard that read the old key.

  Upgrade entry: a "rename and rewrite readers" command can close all three
  gaps. A rewrite would reuse the traversal of `removeFieldAndReferences`.

  Resolved by `studio-field-key-follows-name`, except the pending hint: the
  key input moved into the field editor's Developer view with an Escape
  revert, a refusal under the input and a "Read by" zone. Every key change
  rewrites the readers and says how many. The pending hint stays open as
  KEYFOLLOW-1 in `docs/decisions.md`.
- **RAIL-6: the desktop rail is narrower than the phone rail.** The Steps tab
  gives the rail 18rem beside the step page, in `EditScreen.tsx`. Below 64rem
  the rail takes the full width and caps its height at 20rem.

  Resolved by `studio-step-accordion`: the rail beside the step page widened
  to 22rem.
- **RAIL-7: below 64rem the Steps tab nests three scroll boxes.** The rail
  stands over the step page, and the step page scrolls on its own
  (`panels/StepPage.tsx:45`). The tab body scrolls around both. Measured
  2026-09-24 at 400x800: the tab body scrolls 161px and the rail 352px. The
  step page scrolls 2698px inside a box 244px tall. Risk (Medium): a wheel
  or a swipe moves whichever box sits under it, and the step page shows
  244px at a time.

  Resolved by `studio-step-accordion`: below 64rem the step page gives up its
  own scroll box and scrolls with the tab body. Two scroll boxes remain, the
  rail and the tab body.
- **SENTENCE-7: a row wraps at 1440px.** The field select sizes to its
  longest label, so the value drops to a second line in the two-column step
  page. The joiner also indents every row after the first. Change 10's
  single column gives the row its width back.

  Resolved by `studio-step-accordion`: the step page stands in a single
  column, so a condition row takes the page's full width.
- **SELECTS-1: the steps rail still falls back to a step key.** An unnamed
  step reads its key in the rail. The step selects read "(unnamed step)".
  Change 10 (`studio-step-accordion`) owns the rail.

  Resolved by `studio-step-accordion`: the rail row reads `stepText`, so an
  unnamed step reads "(unnamed step)" there too.
- **SELECTS-2: the Previous and Next labels still fall back to a step key.**
  The step page foot prints the key of an unnamed neighbor. The Checks
  narrowing label does the same. Both live in `EditScreen.tsx`. Change 10 owns
  the page foot. Change 12 (`studio-checks-by-subject`) owns the Checks label.

  Resolved by `studio-step-accordion`, except the Checks label: the walk's
  Previous and Next read `stepText`. The Checks narrowing label became
  ACCORDION-4, resolved at the end of this file.
- **"Show on the canvas" names the Map tab's surface.** The field catalog's
  "Used in" rows read "Show on the canvas" (`fieldCatalog.showOnCanvas`),
  and the spec names the control by that string. The tab reads Map since
  `studio-six-tabs`. Change 5 (`studio-map-labels`) owns the Map's words
  and takes the rename, with the spec sentence in `studio-app`. The matrix
  row headers still print keys alone beside the Catalog's labels; change 11
  owns the matrix's words.

  Resolved by `studio-map-labels`, except the matrix: the control reads "Show
  on the map", and the key keeps its name. The matrix row headers stay open as
  MAPLABELS-10 in `docs/decisions.md`.
- **SENTENCE-3: the canvas edge label keeps a raw fragment's CEL text.** The
  form preview's path note does the same. Both read the shared clause keys
  for every other row. Change 5 owns the canvas and decides their wording.

  Resolved by `studio-map-labels`: both read `guardPhrase`, which never falls
  back to CEL. A raw row reads "a hand-written rule", and source that does not
  parse reads "a hand-written rule holds".
- **SELECTS-4: the canvas node's accessible name carries the step key.** A
  screen reader hears the key and not the label. Change 5 owns the canvas
  words.

  Resolved by `studio-map-labels`: the name reads the text the node prints,
  the kind phrase, the count of ways out and the stamp words. It has no step
  key.
- **ACCORDION-1: choosing the selected way out again on the canvas leaves
  Ways out closed.** The effect keys on `selectedPathId`, which does not move. Risk
  (Low): an author who closed Ways out must open it by hand.

  Resolved by `studio-map-labels`: a double-click on a way out bumps
  `waysOutRequest`, and the step page's effect keys on it too. Ways out then
  reopens for the way out already selected.
- **MAPLABELS-6: a double-click on the connect handle opens the step.** The
  hit circle sits inside the node's group, so its double-click bubbles to the
  node's handler. Each press on the handle also runs a connect gesture first.
  Risk (Low): an author who presses the handle twice lands on the Steps tab.

  Upgrade entry: stop the double-click's propagation on the hit circle in
  `canvas/CanvasView.tsx`, if the browser check shows the step page opening.

  Ruled by `studio-map-labels`: the handle belongs to the node. Its
  double-click opens the step, as the node's own does.

  Correction: the entry missed a write. Each press ran a full connect
  gesture, so a plain click wrote a way out to the step itself or added a
  new step. A double-click wrote two before the Steps tab opened. The risk
  was higher than Low. Fixed by `studio-map-labels`: a release under the
  click threshold writes nothing, the rule the waypoint handle follows.
- **MAPLABELS-7: a press on a way out's sentence leaves the roving stop
  behind.** A press on the line moves it, and a press on the sentence only
  selects. Enter after a sentence press then acts on the older stop. Risk
  (Low): the keyboard and the pointer disagree on the current way out.

  Upgrade entry: give the sentence's text block an `onPointerDown` that moves
  the stop to that path, as the line's handler does.

  Resolved by `studio-map-labels`: the text block's `onPointerDown` moves the
  stop to its way out, as the line's handler does.
- **DRAFT-1 (behaviour bug, own OpenSpec change): the header bar's Discard
  draft does nothing.** Choose it on a
  draft's process surface, then choose the dialog's own Discard draft: the
  dialog stays open, the draft survives, and the process list still lists it.
  The console reports no error. Measured 2026-09-12 at 1440px and at 420px,
  during a browser check for another change. The process list's own Discard
  button does work, through a native browser confirm. Risk (High): the studio
  has no undo, so an author who means to drop a draft keeps it, and the next
  session reads that draft as current work.
  Risk (Informational): a long label wraps on a wide screen and fits on a
  narrow one.

  A re-check on 2026-10-30 did not reproduce it. The entry stays open until a
  second check or a found cause closes it.

  Closed 2026-11-01 by a second check, on the production build at 1440px.
  Discard draft, now in the `⋮` menu, opened the dialog. Escape returned the
  focus to the `⋮` trigger. Confirming dropped the draft and landed on the
  process list, whose row then read "No draft". Measured twice. No cause
  was found.
- **CHANGES-5: the header bar's open `⋮` menu panel loses hit points to
  tab-body content.** Its panel sets `zIndex: 1`
  (`panels/ProcessHeaderBar.tsx:199`). The review measured this
  2026-09-13, identical with and without `visually-hidden-text-page-bounds`:
  at 1280x720 on the Field matrix tab, an `elementFromPoint` sweep lost 15
  of 36 hit points to the grid's sticky headers, which set `zIndex: 2` and
  `zIndex: 3` (`panels/FieldMatrixGrid.tsx:82`, `:97`). At 400x800 on the
  Canvas tab, the same sweep lost 5 of 30 hit points to the canvas toolbar,
  which sets `zIndex: 1` later in tree order (`canvas/CanvasView.tsx:84`).
  Neither element stood confirmed as the cause. Risk (Medium): a click
  meant for the open menu can land on tab-body content instead.

  Closed by `studio-header-two-rows`: the panel's `zIndex` rose to 4, above
  the matrix's sticky headers at 2 and 3. Measured 2026-11-01 on the
  production build, an `elementFromPoint` sweep of 48 points lost 0 over the
  field matrix at 1280x720 and 0 over the Map tab at 400x800.
- **The add-locale input has no label.** `panels/shared/ContentLocaleSwitcher.tsx`
  gives it a placeholder alone, "add locale (e.g. de)". `studio-six-tabs`
  moved it onto the Settings tab's Process view without changing it. The
  `/impeccable audit` of 2026-10-31 rates it P2. The critique proposes one
  "Languages" fieldset: "Written first in" as a select of language names,
  the added languages as ruled rows, "Add a language" as a labelled select.

  Closed by `studio-header-two-rows`: the add control takes the visible label
  "Add another language". Its refusal reads "That is not a language code. Try
  one such as de or fr-CH." with an alert role, and the input carries
  `aria-invalid` and `aria-describedby` while it stands. The critique's
  "Languages" fieldset stays unbuilt.
- **BAR-1: the process name input takes its placeholder as its name.** The
  input has no label (`panels/ProcessHeaderBar.tsx:794-796`). Its accessible name
  read "(untitled process)" while it held IT Offboarding. Risk (Medium): a
  screen reader announces an untitled process on every draft (WCAG 4.1.2).

  Closed by `studio-header-two-rows`: the input carries the accessible name
  "Process name".
- **SENTENCE-1: the rule builder keeps its CEL readout and toggle.**
  `panels/shared/RuleInput.tsx` still prints its "Writes" line and its CEL
  toggle. The Fields tab then holds two builders that read differently.
  Change 11 owns the rule builder and brings it to the sentence.

  Resolved by `studio-field-card` on 2026-11-01: `RuleInput.tsx` reads as a sentence under the builder. The CEL input stands in a closed Developer view, and the "Writes" line and the toggle are gone.
- **SENTENCE-4: the rule builder's other-field picker shows labels alone.**
  The shared `fieldOperand` drops the key, and it adds none of the condition
  picker's duplicate numbering. Two fields with one label then read the same
  there. Change 11 can number them, or show the field card's names.

  Resolved by `studio-field-card` on 2026-11-01: the rule builder's other-field picker prints labels and numbers repeated labels through `numberRepeats`, as the condition picker does.
- **SENTENCE-6: the divergent "Only ask this when" names no condition.**
  When the steps disagree, the zone names the steps and nothing else. The
  Developer view's CEL box stands empty. An author who builds a row then
  replaces conditions they cannot read. Change 11's field card can list
  each step's condition as a sentence.

  Resolved by `studio-field-card` on 2026-11-01: the Asked on section lists each step's condition as a sentence, so a divergent condition names every step that holds one.
- **NAMES-1: the Forms tab's legend says "Section" and the palette says
  "Group".** The form editor's palette names the kind "Group", as the Fields
  tab does. The Forms tab's legend still reads "Section" for the same group
  break. Change 11 owns the wording across the Fields tab and can settle which
  word wins.

  Resolved by `studio-field-card` on 2026-11-01: the Forms tab's legend reads "Group", the word the palette uses.
- **SELECTS-3: the Fields tab's data source select prints `ds.key ?? ds.id`.**
  The select shows a key where the step selects show a label. Change 11 owns
  the Sources view and can settle the wording.

  Resolved by `studio-field-card` on 2026-11-01: the field's source picker prints each source's name, or "(unnamed source)".
- **SELECTS-7: three more sites still fall back to a field key.** The
  contract's input and output checkboxes print `f.key ?? f.id`
  (`ContractPanel.tsx:67`, `:81`). The data source column map's target select
  prints a key (`FieldCatalogPanel.tsx:1124`). The usage list reads a step key
  (`draft/field-usage.ts:38`). Change 11 owns the Fields and Settings bodies.

  Resolved by `studio-field-card` on 2026-11-01: the contract's checkboxes print field labels, the column map's target select prints labels, and the Asked on rows read a step's label.
- **KEYFOLLOW-9: a "Read by" row offers no way to its condition.** The "Used
  in" rows carry "Show on the map", and a "Read by" row has no control.
  Risk (Low): an author opens the Steps tab and finds the way out by hand.

  Upgrade entry: change 11 (`studio-field-card`) gives each row a control that
  opens the section holding the condition.

  Resolved by `studio-field-card` on 2026-11-01: each Read by row with a place carries an "Open" command that lands on the place holding the condition.
- **KEYFOLLOW-11: at 1024px the field editor scrolls in a short band.** Below
  64rem the entity rail stacks above the editor. Measured on 2026-11-01 at
  1024x800, the editor scrolls inside a 225px box. The label and the "Read by"
  zone then stand about 1,060px apart. Risk (Low): the rewrite line and the
  conditions it counts never stand on screen together.

  Upgrade entry: changes 10 and 11 own the stacked layout, as `RAIL-7` records
  for the Steps tab.

  Resolved for the Steps tab by `studio-step-accordion`: below 64rem the step
  page scrolls with the tab body. The entry RAIL-7 now stands in
  `docs/decisions-archive.md`. The Fields tab half stays with change 11
  (`studio-field-card`).

  Resolved by `studio-field-card` on 2026-11-01: below 64rem the Fields tab stacks, and the field card scrolls with the Fields view body.
- **MAPLABELS-10: the field matrix's row headers print keys alone.** The
  Catalog view prints labels beside them. This half of the archived "Show on
  the canvas" entry stays open. Change 11 owns the matrix's words.

  Resolved by `studio-field-card` on 2026-11-01: the matrix's row header prints the field's label and a kind word, and its column header prints the step's label.
- **FIELDS-25: the effect half prints one step list twice.** "Only ask this
  when" and "Ask for this" each open with "Writes to:" and the full step list
  (`panels/FieldCatalogPanel.tsx:1023`, `:1061`). Measured 2026-09-24 at
  1300x900 on the group "Personal details": each list names all 12 steps and
  wraps to five lines. Risk (Low): each zone's own control sits below five
  lines of the same names.

  Resolved by `studio-field-card` on 2026-11-01: both scope notes went; the Asked on rows name the steps.
- **ACCORDION-4: the Checks narrowing label still falls back to a step key.**
  It lives in `EditScreen.tsx`. SELECTS-2's second half, now archived, said so.
  Risk (Low): an unnamed step reads its key there. Change 12 (`studio-checks-by-subject`)
  owns it.

  Resolved by `studio-checks-by-subject`: the label reads `stepTextMap`, so an
  unnamed step reads its number and never its key.
- **ACCORDION-6: a way out whose target step is gone heads its row "(no step
  yet)".** Its Leads to select still displays the first step, and picking
  that step writes nothing. The code lives in `panels/PathsPanel.tsx` and is
  older than this change. Risk (Medium): the select shows a target the draft
  lacks.

  Resolved by `studio-checks-by-subject`: `wayOutHeading` and the Leads to
  select read "(step removed)" when `path.to` names no step. The select holds
  that as a disabled option, and picking any step writes.
- **ACCORDION-9: a step-level check prints the validator's own text under a
  "ZOD" label.** A just-added step's name check lands on the masthead rather
  than under Name. Focus stays in the steps rail after "Add a step". Change 12
  owns the sentences. Risk (Medium): the first check a new step meets reads as
  machine output.

  Resolved by `studio-checks-by-subject`: a step's name check stands under
  Name as a sentence, and Add a step moves focus to the new step's Name input.
- **ACCORDION-12: the no-assignment warning draws a 2px rule in the refusal
  role.** The warning callout in `DESIGN.md` names a 3px rule in Advisory. The
  site is the `warning` style in `StepPage.tsx`, older than this change. Risk
  (Low): the warning reads as a refusal.

  Resolved by `studio-checks-by-subject`: the `warning` style in
  `StepPage.tsx` takes a 3px rule in `colors.advisory`. The exemption in
  `web-styling` narrows to the timers panel.
- **ACCORDION-14: two unnamed steps both read "(unnamed step)".** That holds in
  the steps rail, the walk and the removal dialog, while the selects number
  them. Risk (Low): an author cannot tell the two apart there.

  Resolved by `studio-checks-by-subject`: the walk and the removal dialog read
  `stepTextMap`, so two unnamed steps read their numbers. The rail keeps
  "(unnamed step)" beside its own number, which tells two apart.
- **MAPLABELS-5: the step page's guard heading reads "Only when".** The canvas
  reads "Only if", and so does the vocabulary table's row for a guard. The
  heading is `condition.onlyWhenHeading`. Risk (Low): one rule reads two ways
  on two tabs.

  Resolved by `studio-checks-by-subject`: `condition.onlyWhenHeading` reads
  "Only if", and the key name stays.
- **FIELDS-12: the Checks tab opens the Fields tab without the field.** A
  check row calls `openTabFromRow(tabForIssue(issue.entityType))`
  (`screens/EditScreen.tsx:1166`). That function takes a tab alone (`:891`),
  and `FieldsTab` accepts no selected field (`:1104`). The spec
  `studio-process-tabs` asks for that field to open selected
  (`openspec/specs/studio-process-tabs/spec.md:263-264`). Risk (Medium): the
  author lands on the Fields tab and must find the field in the entity rail.

  Resolved by `studio-checks-by-subject`: a check row's Fix selects the field
  on Fields, Catalog, and opens More where the check's zone asks. `fixCheck`
  carries the field through `fixRequest`.
- **FIELDS-8: check messages speak the engine's layers.** Measured 2026-09-13,
  the Fields tab showed `ZOD missing baseLocale ('en') entry` and
  `field key must match /^[a-z_][a-z0-9_]*$/ to be a valid CEL identifier`.
  A view entry naming an id no field carries — the shape an unfixed field
  removal left then, and a JSON-view edit can still write today — showed
  `view ref does not resolve: field_0fb5a2c4-0022-…`, an id the author can no
  longer look up. Adding an empty field raises the banner at
  `screens/EditScreen.tsx:967` before the author types. The banner reads
  `Draft is not yet structurally valid — CEL, registry, duration, and cross-process checks are held back until it is (see the Zod issues below)`
  (the banner now reads "Open Checks and fix this draft's structure, so every check can run."),
  and it pushes the page down 35px at 1400px and 99px at 900px. The messages
  come from `src/schema/definition.ts:1014`, `src/schema/compile.ts:612` and
  `src/schema/definition.ts:1095`, and the "ZOD" label from
  `panels/shared/IssueList.tsx:44`. Risk (Medium): an author reads Zod, CEL
  grammar and raw ids where a plain sentence belongs.

  Since `studio-fresh-draft-starts-clean` the process-name message reads a
  sentence, and the field-label part stays open. Since
  `studio-checks-by-subject` every such message reads a sentence at the spot
  and on the Checks tab. The "ZOD" label and the raw text stand in the row's
  Developer view alone.

  Resolved by `studio-checks-by-subject`: every such message reads a sentence
  at the spot and on the Checks tab, and the raw text stands in a Developer view.
  CHECKS-20 keeps the banner's push on the page.
- **CHECKS-1: a Fix on a JSON-surface sentence leaves the author on the JSON
  surface with no way back but the menu.** Several sentences end "Correct it
  in the JSON surface", and their Fix opens that surface and focuses its
  input. The surface replaces the six tab bodies. Risk (Medium): an author
  who has corrected the entry must find the `⋮` menu to return to the tabs.

  Upgrade entry: add a return control to `panels/JsonView.tsx`, or let
  `fixCheck` in `screens/EditScreen.tsx` remember the tab it left.

  Resolved by `studio-checks-by-subject`: a press on any tab leaves the JSON
  surface for that tab, and the check's sentence clears with it.
- **CHECKS-7: no test covers two refusal cases.** When a located issue gets a
  tier 4 answer, `describePublishRefusal` swaps in the refusal fallback. A
  contract sentence must also stay as it is. Risk (Low): a rewrite of either
  rule passes the suite.

  Resolved by `studio-checks-by-subject`: `studio-publishErrors.test.ts` covers
  the swap on a step and on the contract, with `checks.fallback.contract` behind it.

- **SENTENCE-2: a list clause is not good grammar.** It reads "The person's
  roles contains “manager”". The clause cannot know whether a label is
  plural. Change 16 revisits the phrasing of list clauses.

  Resolved by `studio-condition-builder-expansion` on 2026-11-02: the list
  clause puts the value first, as "“manager” is one of the person's roles".
  The sentence then conjugates nothing against the label.

## Closed by `studio-one-dialog-form`
- Studio's native `<dialog>` confirm dialogs do not fully hold a keyboard
  user inside them. `stylex-phase-3-studio`'s own task 11.5 keyboard walk
  found two gaps, both pre-existing and unrelated to that phase's CSS-only
  change: verified via the untouched JS in `panels/shared/confirmDialog.tsx`'s
  `useConfirmDialog` and `ProcessesScreen.tsx`'s `StartPickerDialog`.

<!-- antislop: allow trailing-negation -->
<!-- Why: the paragraph moved word for word from docs/decisions.md. -->
  First: Tab from the publish- and discard-confirm dialogs' focused Cancel
  button lands on `<body>`, not the Publish button before it in DOM order.
  `useConfirmDialog`'s own comment already names the cause candidate: three
  separate focus mechanisms race on open (an `autoFocus` prop, React 19's
  own commit-time `.focus()`, and `showModal()`'s native focusing steps),
  and the last of those three re-focuses the declining control after
  `showModal()` already ran. That late re-focus is the untested candidate
  cause: it may never register with the browser's own tab-order
  bookkeeping for the modal.

  The removal dialog (`panels/RemoveFieldDialog.tsx`) is a third consumer of
  the same hook. It shows the identical escape: forward Tab from its focused
  Cancel lands on `<body>`. Shift+Tab wraps correctly inside the dialog. Only
  the forward-Tab transition from Cancel breaks.

  Second: `StartPickerDialog` and `PromotionPreviewDialog` (`+ New
  process`, "Import a promoted version") call `showModal()` on mount with
  no cleanup. Escape and Cancel both close the dialog and drop focus to
  `<body>` instead of returning it to the button that opened it.
  `useConfirmDialog`'s own cleanup effect is the fix these two dialogs
  lack; neither component uses that hook.

  No follow-up change tracks this yet. It belongs to `studio-publish` or
  `spa-accessibility`, not `web-styling`: a CSS migration cannot cause or
  fix either gap.
- **The studio's three confirmation dialogs (Publish, Discard draft, Remove
  field) share presentation gaps.**
  - The heading takes the global `h2` Title role
    (`packages/web/src/shell/global.css:94-100`: 13.6px, weight 800,
    uppercase, slate), the least prominent text in the dialog, and renders an
    author's own label in capitals.
  - Cancel prints in the accent (`rgb(212, 43, 17)`), beside the
    accent-outlined destructive confirm.
  - The fact counts print in the written face, where `DESIGN.md` puts a
    figure in a column in mono.
  - The Publish dialog's `<code>` falls back to the browser's `monospace`.
  - At 420px the dialog spans the viewport with no gutter: the compiled
    `maxWidth: "34rem"` replaces the browser's own modal width cap.
  - Discard's heading is a statement, and Remove's is a question.
  - Publish and Discard have no `aria-describedby`.

  The change `remove-field-takes-its-references` found these in its
  2026-09-13 critique and audit. Name the fix: one `DESIGN.md` "Dialogs"
  decision, applied to all three dialogs.
<!-- antislop: allow negation-habit -->
<!-- Why: the entry moved word for word from docs/decisions.md. -->
- **The studio's six remaining `confirm()` prompts.**
  `studio-publish-gate-and-report` converted the two on the publish path to
  the application's own modal dialog, and the others stay:
  `packages/web/src/areas/studio/root.tsx:95`, `EditScreen.tsx`'s arrange gate,
  `ProcessesScreen.tsx`'s draft discard, `TemplatesScreen.tsx`'s template
  discard, and two in `FieldCatalogPanel.tsx`. Of these, `TemplatesScreen.tsx`'s template
  discard hardcodes English rather than reading the catalog. Its
  template-replace prompt (`TemplatesScreen.tsx:131`), outside the six, does
  too. The navigation prompt at `packages/web/src/areas/studio/root.tsx:95` is the odd one
  out: `studio-app` states the `confirm()`/`t()` pattern for it as a
  requirement, so converting it rewrites that requirement and every scenario
  under it. The other five belong to `studio-form-editor` and `studio-app`, and
  each carries its own facts, its own dialog copy and its own catalog keys.
  Deferred 2026-09-02, on capability ownership and effort, not on
  reversibility: two of the five discard server state and the studio carries no
  undo.
- **ACCORDION-17: the removal dialog's heading uppercases the step's name.**
  The global `h2` style does it. Its counts print outside mono, and labels and
  values share no baseline. The two dialogs it copies share all three. Change
  13 owns the one dialog. Risk (Low): the dialog reads unlike the register it
  confirms. `studio-checks-by-subject` leaves it: change 13 owns the dialog.
- **HEADER-7 (narrowed): the discard dialog prints the revision.**
  `studio-checks-by-subject` replaced the Publish dialog's blocked sentence
  and a refused publish's message with sentences. The server's text stands in
  a closed Developer view. Change 13 owns the discard dialog. Risk (Low): an
  author reads a revision number, a machine value.

  Upgrade entry: change 13 drops the revision. The string is in
  `i18n/catalogs/studio.ts`.
- **FIELDCARD-25: the Remove field dialog prints counts, not names.** It says
  "CEL expressions reading it". Change 13 owns the dialogs. Risk (Medium): an
  author removes a field without seeing what reads it.

  Upgrade entry: change 13's dialog work.
- **FIELDS-21: the live `studio-publish` requirement names a backdrop
  dismissal no dialog has.** Its "Publishing confirms in a modal dialog that
  names the version and its immutability" requirement names "a backdrop
  dismissal" among the close routes that return focus
  (`openspec/specs/studio-publish/spec.md:350`). A native modal has no such
  route. Measured on 2026-09-13: a backdrop click leaves the Publish and the
  Discard draft dialogs open. Risk (Low): the requirement asks for a route
  no dialog offers.

  Two fixes exist, each a change of its own: drop the route from that
  sentence, or add a deliberate backdrop dismissal (`closedby="any"`) to
  every studio confirmation dialog, with its focus return.
- **FIELDS-22: the kept-reference note names no location.** When a removal
  keeps a CEL read or a plugin setting, the dialog adds "CEL expressions and
  plugin settings keep their text." and "Check each one before you publish."
  (`panels/RemoveFieldDialog.tsx:192-193`). It names no expression and no
  setting, and no later screen lists them all
  (`openspec/specs/studio-app/spec.md:4527-4529`).
  A kept CEL read, or a kept `process.start` mapping value, surfaces later as
  an unknown-key result on the Checks tab.
  A kept `valueFromField` or `instanceIdField` setting fails the way FIELDS-17
  already describes.

  The step list the note leans on, "Used in", sits out of view when the
  author presses Remove field. Measured: its heading sat at -59px on one
  field and -190px on another, and the pane behind the open dialog stayed
  inert. The always-shown note's "step entry" is an internal word. The copy
  table of `remove-field-takes-its-references` fixed that wording
  (`openspec/changes/archive/2026-09-13-remove-field-takes-its-references/design.md:99`),
  so a rewrite needs the owner's sign-off too. Risk (Medium): the note tells
  the author to check references the dialog never lists.

  Name the routes: an advisory "kept reference" check, a
  `studio-checks-rail` change, or naming locations in the dialog directly,
  which reopens the owner's "counts only" choice from 2026-09-13.
- **NAMES-6: three screens still lose their `.btn` look.** Tools, Player and
  Versions write a literal `.btn` class beside `stylex.props`. The compiled
  class replaces it, so their back controls differ from the process surface's.
- **DIALOG-1: the step page's two dialogs can stand modal in a hidden tab
  body.** `panels/StepPage.tsx` mounts Remove this step and the kind switch.
  The Steps tab body stays mounted and takes `hidden` when another tab opens.
  The Fields tab's dialogs clear their pending state when their body hides, and
  these two do not. Risk (Low): a browser Back under an open dialog leaves a
  modal in a body nobody sees.

  Upgrade entry: pass `visible` into `StepPage` and clear `removing` and
  `pendingKind` in the render that hides it, as `EntityTabs.tsx` does for
  `pendingRemoval`.

## Closed by `studio-draft-autosave-and-save-points`
- **HEADER-4: Test lands on a Player whose two buttons differ.** The Player's
  filled create button runs the published version and its outlined one runs the
  draft. Nothing on the bar says which Test will run. Risk (Low): an author
  expects Test to run the draft and starts a case on the published version. The
  Player's two buttons stay open.

  Upgrade entry: name the two runs on the Player's buttons, or let Test open
  the draft run. The handler is `onPlayer` in `panels/ProcessHeaderBar.tsx`.

  Closed by `studio-draft-autosave-and-save-points`: the Player's filled
  button reads "Test this draft" and leads the row. The outlined one reads
  "Start a case from the published version".

- **The header reads "Unsaved changes" after a `PUT` that answered 200.**
  Observed on the studio edit screen. The path looks correct on the page: a
  defined save result makes `doSave` call `onSavedBodyChange(draft)`,
  `EditScreen.tsx` clones that body into `savedBody`, and `dirtyNow` compares
  the two by serializing both. So either something re-dirties the draft after
  the save, or the save returned nothing, and both readings need a
  reproduction. It is a dirty-state failure in `ProcessSurface`, not a publish
  failure: it shares no cause with the three defects
  `studio-publish-gate-and-report` fixed, and no file with them but
  `EditScreen.tsx`. Deferred 2026-09-02, at a cost of one wasted `PUT`: a
  permanently dirty draft makes the publish dialog always state its
  unsaved-changes sentence and always save first, which gives no wrong
  result.

  Closed by `studio-draft-autosave-and-save-points`: the e2e settle flow is
  green. A label, a drag, an Arrange and a JSON apply save exactly 4 times, and
  5 idle seconds add none. No write re-dirties the draft after an answer.

## Closed by `studio-first-steps-stay-calm`

- **START-3: the name sentence names no locale.** It misleads when
  `baseLocale` is not `en`. An author who typed an English name still reads
  "The process needs a name". Change 12's message map should carry the locale.

  Closed by `studio-first-steps-stay-calm`: D13 names the base language in both name sentences.

- **START-1: the name input is not tied to the name sentence.** The input has
  no `aria-describedby` and no `aria-invalid`. Its accessible name is its
  placeholder. Change 12 maps each message to its subject, so it should bind
  each message to its input.

  Closed by `studio-first-steps-stay-calm`: D12 ties the name input to its sentence.

- **CHECKS-11: the blocked Publish stays filled, and one label covers several
  issues.** Publish keeps its accent fill on a blocked draft. Its reason reads
  "Blocked by an open issue" over several. Risk (Medium): the primary action
  invites a press that cannot succeed.

  Closed by `studio-first-steps-stay-calm`: D7 draws a blocked Publish outlined, and a press opens Checks.

## Closed by the 2026-12-18 sweep

- **Two more components read a primitive directly instead of a role.**
  `packages/form-ui/src/FieldForm.tsx:205-206` sets a tab's issue stamp
  with `colors.refusal700` and `colors.paper50`, both primitives.
  `packages/web/src/areas/studio/canvas/CanvasView.tsx` set
  the terminal/initial stamp circle and its text with `colors.neutral900`,
  also a primitive. Neither site moved in a design change yet. Each is
  separate from the `#726e6e` entry above.

  Resolved for the canvas by `studio-map-labels`: the canvas stamp reads
  `colors.text` on `colors.surface`, and no `neutral900` read remains in
  `CanvasView.tsx`. The form-ui site stays open.

  Partly closed: the canvas half left `docs/decisions.md` on 2026-12-18. The
  form-ui stamp stays open there under its own entry.

- **FIELDS-13 (narrowed): two `docs/browser-checks.md` passages still walk
  a Values tab.** `.claude/rules/ui-glossary.md` already dropped the "field
  tabs" row this finding once named, since the field editor now has two
  halves and no tab set (`panels/FieldCatalogPanel.tsx:632-634`,
  `openspec/specs/studio-app/spec.md:3136-3138`), and it edits a field at any
  depth. `docs/browser-checks.md` once held two passages that described a
  Values tab that does not exist. Commit `5e17127e` rewrote them, and no
  Values tab remains in the file (checked 2026-12-18). Risk (Low): a browser check walks a
  control that is not there. The next change that touches this screen must
  rewrite both passages.

  Closed by commit `5e17127e`: no passage in `docs/browser-checks.md` names a
  Values tab, checked again 2026-12-18.

- **FORMS-19: ten buttons lose their `.btn` classes.** Each one sets a literal
  `className` and then spreads `stylex.props`, whose own `className` replaces
  it. Measured 2026-09-14, "← Back to processes" computes three compiled
  classes and no `btn`. Its ground reads `rgb(240, 240, 240)` in light and
  `rgb(107, 107, 107)` in dark, the browser's own button face. The form
  editor's pressed column option loses its box and weight the same way.
  - The `screens/EditScreen.tsx` back links now join their classes through
    `ghost` (`:1614`, `:1630`), since `ae610a01`. The other sites are
    `screens/FormEditorScreen.tsx:1332`, `:1402` and `:1418-1419`. The rest sit at
    `screens/VersionsScreen.tsx:263`, `screens/ToolsScreen.tsx:199`,
    `screens/PlayerScreen.tsx:349` and `screens/MigrationPlanScreen.tsx:281`.
  - Risk (Medium): the back link draws a gray box on every dark studio
    screen. The unpressed column option looks pressed. The fix joins the
    literal classes into the spread, as the strip's `ghost` helper does.

  Closed by commit `18c1f079` and the `ghost` helper: every back link spreads
  `ghost(styles.studioBack)`, and the column option spreads `btn(...)`. A
  scan on 2026-12-18 found no element that writes a literal `className`
  before a `stylex.props` spread.

- The pre-trim `docs/current-state.md` said the Runtime API Layer "has no
  assignment/claim enforcement". `requireSubmitAuthority` in
  `src/runtime/instances.ts:309` enforces both today, called from
  `submitAndTransition` and its sibling at `:336` and `:410`. The line was
  wrong as a statement of the present. Fixing it settled a question the
  document had never answered: whether it describes the tree as it stands,
  or collects dated stage records that stay true of their stage. Several
  other passages read as stage records. The 2026-09-09 audit deferred the
  fix on that ground. The change `trim-docs-weight` closes it. It replaces
  `docs/current-state.md` with a per-subsystem index that names no stale
  symbol claim and describes the tree as it stands.

  Moved 2026-12-18: `trim-docs-weight` closed it, and no passage under `docs/` repeats the claim.

- **TEST-1 (resolved by `widen-test-guards`): nothing asserted that every route
  refuses an uncredentialed request.** `test/http-route-auth.test.ts` reads the
  route table from `src/http/server.ts` and sends each row a request with no
  credential. Each route answers 401. A named exemption set holds
  `POST /auth/login` and `GET /ui-strings`.

  Moved 2026-12-18: `test/http-route-auth.test.ts` holds the check.

- **CQ-1 (resolved by `add-ci-audit-and-linter`): 81 dead `eslint-disable`
  directives, and no linter.** oxlint 1.85.0 now runs in `bun run check`,
  pinned as a dev dependency. The original count of 81 undercounted the
  total. oxlint found 92 dead directive lines, and all 92 are deleted.
  `--report-unused-disable-directives` fails the script on any new one.

  Moved 2026-12-18: the `lint` script runs oxlint with `--report-unused-disable-directives`. The pin has since moved past 1.85.0.

- **ARCH-1 (resolved by `split-runtime-api`): `src/runtime/api.ts` has grown
  to 2,673 lines.** The review
  measured 1,384 on 2026-08-18, itself up from 1,269 the pass before. It is
  still the largest source file in the repository. Next come
  `packages/web/src/areas/studio/canvas/CanvasView.tsx` (1,791),
  `src/schema/definition.ts` (1,428) and
  `packages/web/src/areas/studio/panels/FieldCatalogPanel.tsx` (1,356). Two
  test files run longer: `test/runtime-api.test.ts` holds 3,128 lines and
  `test/http.test.ts` holds 2,562. Risk: a reviewer reading one operation
  carries the whole file, and two agents editing it contend. The review's fix
  is a split into sibling modules re-exported from `api.ts`, so no import site
  changes. `api.ts` is now a 117-line barrel; `src/runtime/queries.ts`, the
  new largest module, holds 651 lines.

  Moved 2026-12-18: `src/runtime/api.ts` stands at 118 lines.

- **DEP-2 (resolved by `add-ci-audit-and-linter`): the CI workflow runs no
  `bun audit` step.** The `check` job now runs `bun audit
  --audit-level=high` right after `bun install`. A high or critical
  advisory fails the job. Dependabot still covers version drift alone.

  Moved 2026-12-18: `.github/workflows/check.yml` runs `bun audit --audit-level=high`.

- **RAIL-3 (resolved by `studio-focus-ring-clipping`): the rail clips its own
  focus ring.** The rail scrolls on its
  block axis, and a scroll container on one axis clips the other. The shell
  draws a 2px ring at a 2px offset, in `global.css`. Risk (Low): the ring's
  leading edge falls outside the rail's box and disappears.

  Moved 2026-12-18: `panels/StepsRail.tsx` pads the rail and its scroll by `focus.reach`.

- **RAIL-4 (resolved by `studio-steps-rail-drag-reorder`): a move control
  named no step.** Each one carried the icon alone, labelled "Move earlier"
  or "Move later", and every row repeated that pair. The grip that replaced
  both now carries an `aria-label` naming the step
  (`stepsRail.dragHandle`: "Reorder {step label}. Alt+Up or Alt+Down moves
  it."), so a screen reader reads a distinct name per row.

  Moved 2026-12-18: the grip's `aria-label` reads `stepsRail.dragHandle` with the step label.

- **FIELDS-4 (resolved by `studio-focus-ring-clipping`): the entity rail and
  the editor pane clip the focus ring.** This
  is RAIL-3 on the Fields tab. The shell's 2px ring at a 2px offset
  (`packages/web/src/shell/global.css:37`) loses its edge against both scroll
  boxes (`panels/EntityTabs.tsx:73`, `:86`). On the chosen entry the ring and
  the 3px current mark (`:128`) share one accent. Risk (Low): the ring still
  meets WCAG 2.4.7.

  Moved 2026-12-18: `panels/EntityTabs.tsx` pads both scroll boxes by `focus.reach`.

- **CHANGES-2 (resolved by `studio-focus-ring-clipping`): every tab body
  clips the edge of a focus ring.** The tab body
  scrolls and sets no inline padding (`screens/EditScreen.tsx:233`). The
  shell's 2px ring at a 2px offset (`packages/web/src/shell/global.css:37`)
  loses its edge against either side of that box. On the Changes tab it cuts
  the Expand all command's right edge, and at 400px the open command's left
  edge. The change list's row summary insets its own ring instead.
  This is RAIL-3 and FIELDS-4 on the tab body itself. Risk (Low): the ring
  still meets WCAG 2.4.7.

  Moved 2026-12-18: the tab body in `screens/EditScreen.tsx` pads by `focus.reach`.

- **ROW-1 (resolved by `studio-focus-ring-clipping`): the tab row clips a
  tab's focus ring at its top and bottom.** The
  row scrolls sideways (`panels/ProcessTabRow.tsx:44`), so it clips outside
  its padding box. Measured at 400px, the Forms tab's ring ran from y=288 to
  335.5. The row's padding box ran from 292 to 332. Both sides of the ring
  stay, 32px clear of the edge fade. This is CHANGES-2 on the tab row. Risk
  (Low): the ring still meets WCAG 2.4.7.

  Moved 2026-12-18: `panels/ProcessTabRow.tsx` pads the row by `focus.reach`.

## Closed by `page-language-follows-locale`

- **UISTR-4: the page language never follows the interface language.**
  `packages/web/index.html` fixes `<html lang="en">`, so a screen reader voices
  a German interface as English (WCAG 3.1.1, Level A). It reaches every
  screen. Risk (High): German users of assistive technology hear the wrong
  voice.

  Upgrade entry: the shell sets `document.documentElement.lang` on boot and on
  each language change. The fix belongs to `unified-shell`.

  Moved 2026-12-18: the shell writes the interface language to the root
  element's `lang` on every change, and the studio marks its English text.

## Closed by `close-write-path-authorization-gaps`

- **CLAIM-1: a candidate can claim a test instance it cannot open.** The
  function `loadInstanceForActor` (`src/runtime/internal.ts`) refuses a
  non-administrative candidate who did not start a test instance. The
  function `claimStep` (`src/engine/transition.ts`) admits any eligible
  candidate regardless. Both `authorization` and `instance-visibility-set`
  state that the engine never hands an actor a task it cannot open. This gap
  predates `test-instance-claim-bypass`, which neither widens nor closes it.
  One direction refuses such a claim; the other admits such a read.
  A delegate carries the same gap. `delegateClaim` never checks the
  target's candidacy. `loadInstanceForActor` admits that target only as the
  test instance's own starter or a `system:admin` holder.

  Since `close-instance-reads-on-write-paths`, a candidate who claimed such an
  instance and lost a double submission gets the opaque 403. A participant in
  the same race gets 409 `instance-not-running`. The reader rule asks
  `loadInstanceForActor`, which refuses that candidate.

  Moved 2026-12-18: a test instance admits only its starter and a `system:admin` holder to claim it or take its claim by delegation.

- **WRITE-1: the write routes still answer a caller who may not read with the
  instance's existence.** Claim, release and delegate answer 409
  `instance-not-running` for a finished instance. They answer 403
  `authorization` for an unknown instance id to a caller without `system:admin`,
  as the next paragraphs state. On a
  running instance, claim answers the typed 403
  `not-assigned`, `not-a-candidate` or `already-claimed`. Release and delegate
  answer `not-claimant`. Submit and form-draft save answer `not-claimed` or
  `not-claimant`.

  Each of those 403 types separates a running instance from a finished one.
  Claim, release and delegate check status before authority. The `runtime-api`
  requirement "An operation targeting a non-running instance is rejected at
  the boundary" sets that order. The owner ruled on 2026-10-11 to keep it.

  The task screen and the studio Player both read `not-claimed` and
  `not-claimant`. Closing those two types needs a web change in the app area
  and the studio area.

  The change `harden-http-error-surface` (audit finding C-17) shipped the
  answer for an unknown id. A caller without `system:admin` gets the opaque 403
  `authorization`, never a 404. That matches the answer submit, form-draft save
  and the visibility routes give an unknown id. A `system:admin` holder gets
  the `NotFoundError` answer. The typed refusals above still tell a caller that
  an instance exists, and WRITE-1 keeps that gap open.

  One difference stays by design. On a running instance, a revoked starter's
  cancel or assignment-less submit succeeds. The same call on a finished
  instance answers 403. The pair of answers tells the caller whether the
  instance runs. It never tells the caller the status.

  A revoked starter's refused cancel carries one of two texts. The text says
  "may not read" when the instance has finished. It says "may not cancel" when
  the running step is not cancellable. The refusal text therefore separates
  those two cases.

  Moved 2026-12-18: a caller who may not read the instance gets the opaque 403 `authorization` on every write refusal.

- **WRITE-2: a terminal step's leftover assignment still counts as live.** The
  function `liveAssignmentFragment` (`src/runtime/queries.ts`) and the function
  `loadInstanceForActor` (`src/runtime/internal.ts`) do not check the instance
  status. The function `toWriteResult` filters on a running instance, because a
  completed instance can keep an assignment. A revoked starter who is a
  candidate in a completed instance's leftover assignment therefore keeps the
  started-scope row and the record read.

  This predates `close-instance-reads-on-write-paths`. The direct read and
  `scope=visible` behave the same. That change spreads the behavior to the
  started scope and the record read. It makes no fix.

  Moved 2026-12-18: an assignment counts as live only while the instance runs, and `scope=mine` honors a revocation.

- **SUBMIT-1: the submit route's body goes to a writer who may not read.** The
  route `POST /instances/:id/submit` answers the full `Instance`. On
  2026-10-11 the owner ruled that body out of scope for
  `close-instance-reads-on-write-paths`. No follow-up change is planned yet.

  Moved 2026-12-18: submit answers the write result and no longer returns the instance.

## Closed by `guard-draft-shape-on-every-load`

- **LEAF-1: the guard checks containers only.** An object where a string
  belongs passes Apply and unmounts the studio on render. Take a
  `contract.outcomes` element that holds an object. `ContractPanel` renders it
  in `<span>{o}</span>`, and React throws. A `fields[].key` and a
  `LocalizedText` value that hold an object fail the same way. The `Shape`
  table skips the elements of a `"strings"` list and checks no leaf. A later
  change could add a checked-string kind and a union/leaf kind to `Shape`,
  then add rows. Anchors: the `Shape` table and its `ponytail:` comment in
  `src/schema/draft-shape.ts`,
  `packages/web/src/areas/studio/panels/ContractPanel.tsx`,
  `packages/web/src/areas/studio/draft/localized-text.ts`.

  Moved 2026-12-18: `src/schema/draft-shape.ts` checks each string leaf and `LocalizedText` value, and `guard-draft-shape-on-every-load` closed the gap.

<!-- antislop: allow paragraph-length -->
<!-- Why: the entry moved word for word from docs/decisions.md and stays undivided. -->
- **LOAD-1: three paths load a body with no guard, and the server stores one
  unchecked.** The guard runs only at Apply in the JSON surface. The reload in
  `useDraftToolbarActions` (`panels/DraftToolbar.tsx`) calls `replace` with the
  fetched body. The initial load in `EditScreen` (`screens/EditScreen.tsx`)
  reads `getDraft` and hands the record to the store. The stash restore in the
  same file, `restoreStash`, calls `replace` with the stored body. On the
  server, `saveDraft` (`src/engine/drafts.ts`) checks the envelope and keeps
  the body unparsed. A draft saved over HTTP with `"steps": {}` therefore
  crashes the studio when an author opens it. A later change could run
  `checkDraftShape` on each of the three paths and show the refusal in place of
  the crash. Whether the server should refuse such a body is a separate call.

  Moved 2026-12-18: `guard-draft-shape-on-every-load` runs the shape check on every load path, and `saveDraft` refuses a malformed body. A stored draft that fails the check opens a repair screen.

## Closed by `readable-draft-shape-refusals`

<!-- antislop: allow paragraph-length -->
<!-- Why: the entry moved word for word from docs/decisions.md and stays undivided. -->
- **REFUSE-1: the refusal reads poorly in the JSON surface.** The impeccable
  critique and audit ran on the production build. The error `<p>` in
  `panels/JsonView.tsx` sits below a 24-row textarea and the Apply row. At 1280
  by 720 its top is 14 pixels inside the viewport, and at 375 by 667 none of it
  shows. Apply looks like a no-op, and focus stays on Apply. The `<p>` has no
  `role="alert"` and the textarea has no `aria-invalid` or `aria-describedby`,
  so a screen reader hears nothing. `MigrationSpecEditor` sets both attributes,
  and `MigrationPlanScreen` uses `role="alert"`. A path longer than the box
  does not wrap at 320 pixels. `DESIGN.md` asks for a mono list at 12 pixels.
  `parseDraftText` now returns `issues`, so the list can be built. A stale error
  also stays after an edit. One change per screen should take these together.
  The owner ruled that this change makes no layout change.

  Moved 2026-12-19: a refused Apply lists its issues above the input, and `readable-draft-shape-refusals` closed the gap. Each row reads in the studio catalog's words, and each path is a button that selects its place. The count sentence announces each refusal, and the input carries `aria-invalid` and `aria-describedby`.

- **REPAIR-1: issue paths do not lead to the text.** The repair screen lists
  `workflow.steps[14].paths[2].guard` and the author traces it by hand. The
  textarea has no line numbers and no jump. A path could select its key.

  Moved 2026-12-19: a press on an issue's path selects its key in the text, on the repair screen and the JSON surface.

- **REPAIR-2: the issue copy speaks schema.** A present key reads "must be an
  array if present". An outcome name reads "must be a string". The author's
  word would read better.

  Moved 2026-12-19: each row reads the studio catalog's sentence for the issue's kind, in the author's words.

- **REPAIR-3: the textarea pushes the controls below the fold on phones.** At
  375 by 667 Apply sits about 500 pixels under the issues. Sizing the rows to
  the body would keep it near.

  Moved 2026-12-19: the input grows with its text between a 12-row floor and a viewport cap, so Apply stays near the issues.

## Closed by `harden-server-before-1-0`

This change built the three entries below. They moved word for word from
`docs/decisions.md`.

- **SEC-6: no ceiling on an instance's total attachment bytes.**
  `MAX_ATTACHMENT_BYTES` bounds one upload, 5 MiB by default
  (`src/http/routes.ts:86`, enforced at `:369`). `uploadAttachment`
  (`src/runtime/attachments.ts:44`) inserts the row without an aggregate. Risk: one
  credentialed actor can grow an instance's stored bytes without bound. The
  review puts this storage bound ahead of a general rate limit: one aggregate
  query at the existing enforcement point.

  Decided 2026-09-23 (change `decide-security-findings-before-1-0`): build
  before 1.0. Shape: a new variable `MAX_INSTANCE_ATTACHMENT_BYTES`. One
  `SUM` inside `uploadAttachment`'s transaction, under the instance row
  lock, so two concurrent uploads cannot both pass. Over the limit answers
  the same status as the per-file limit, 400 today (`RequestShapeError`,
  `src/http/routes.ts:370`, mapped at `src/http/errors.ts:93`). Follow-up
  change: `instance-attachment-byte-ceiling`.
- **SEC-9: a role reduction waits for the issued token to expire.**
  `src/auth/jwt.ts:170-177` checks `isActiveAccount` on every locally issued
  token and reads roles from the token's own claim, and the comment there
  points at the `admin-user-management` spec. Disabling an account ends its
  session at the next request, while removing one role leaves the old set
  effective until expiry, up to eight hours. Risk (Low): an operator who
  revokes `system:admin` from an account that stays active waits for that
  expiry.

  The per-request check, `isLiveSession` (`src/auth/users.ts:285`), reads the
  account's `disabled` flag and its session cutoff. Re-enabling the account
  therefore revives the old token with its old roles. One zero-code method is
  to keep the account disabled until its last issued token expires, up to
  eight hours, and then re-enable it. The next login issues the reduced set.
  A second method is an operator's password write, which ends the account's
  sessions at once. Neither method sits in an operator document today.

  Decided 2026-09-23 (change `decide-security-findings-before-1-0`): build
  before 1.0. Shape: for a token this engine issued, the per-request
  account read returns the roles too and replaces the token's claim; a
  token from an external issuer keeps its own. This reverses the
  `admin-user-management` rule "A role change does not reach an
  already-issued token." Follow-up change: `live-roles-for-local-tokens`.
- **`initSchema` takes no lock at startup.** `initSchema`
  (`src/engine/store.ts:76`) runs its `CREATE ... IF NOT EXISTS` statements
  with no lock, and the server calls it at startup
  (`src/http/server.ts:970`). Two processes that start together against a
  new or upgraded schema can race on those statements. One process that
  finishes startup first leaves the others no table to add. The runbook's
  "Running more than one engine process" section names the workaround
  today: start one process first, then start the rest only after it
  reports ready.

  Decided 2026-09-23 (change `decide-security-findings-before-1-0`): build
  before 1.0. Shape: an advisory lock around `initSchema`, which retires
  that runbook rule.

## Closed by `keep-readers-on-renamed-values`

This change built the four entries below. They moved word for word from
`docs/decisions.md`.

- **FIELDS-18: a reused key rebinds an old expression with no message.** A
  removal leaves every CEL expression that reads a removed field's key,
  since `fieldRemovalReach`'s `celReads` count and `removeFieldAndReferences`
  both stop at counting and keeping them. The checks rail then reports each
  one's key as unknown, the same way it reports any other guard reading a
  key no field holds. A field the author later adds with that same key
  resolves every such expression again: `data.<key>` becomes valid CEL,
  against a different field than the one that wrote it. No check compares a
  field's id across that gap, so the checks rail falls silent, and the
  rebind has no message of its own. Risk (Medium): an old guard or
  `validation.rule` reads a new field's value under an identity change
  nobody marked.
- **FIELDS-26: a changed option value leaves CEL comparisons on the old
  string.** A change or deletion of an option `value` on a field leaves every
  CEL comparison such as `data.priority == "high"` on the old string. The
  type check raises no error and the studio shows no message.
  The key follows its label until the first publish, and a key change
  rewrites the expressions that read the old key. That rewrite leaves this
  gap open on purpose, since finding a comparison needs a heuristic over CEL string literals, and that
  heuristic gives false positives. Risk (Medium): a guard stops matching after
  an option rename, and the path parks.

  Narrowed 2026-12-18: a choice a published version holds now keeps its
  stored value (`draft/publishedFields.tsx`'s `PublishedOptionValuesContext`).
  The gap stays open for a rename or deletion before the first publish, and
  FIELDCARD-1 records the same gap for a choice rename.

  Upgrade entry: extend the reader walk in
  `packages/web/src/areas/studio/draft/key-readers.ts` to report a string
  literal compared with the field.
- **KEYFOLLOW-10: a condition on a field no step asks for can never match.** The
  "Read by" section lists it like any other. Nothing says the field stays empty.
  Risk (Medium): a way out that waits on such a field never opens.

  Upgrade entry: compare `panels/readByRows.ts`'s rows with the "Used in"
  rows and add a sentence when no step asks for the field.
- **FIELDCARD-1: a choice rename moves no guard literal that compares the old
  value.** The stored value follows the name until the first publish. The
  rewrite covers the field's own `default` and nothing else. A guard such as
  `data.status == "open"` keeps the old literal. Risk (Medium): a rename
  before the first publish leaves a guard that never matches.

  Upgrade entry: rewrite the literals too, through the traversal that
  `removeFieldAndReferences` uses.

## Closed by `contract-signature-covers-reads`

This change built the two entries below. They moved word for word from
`docs/decisions.md`.

- **KEYFOLLOW-3: a child's key commit leaves its callers on the old key.** A parent
  reads `child.data.<key>`, and the rewrite reaches only the open draft. The
  hash `contractRef` covers field ids, so the signature stays and a
  `latest-at-spawn` binding keeps the child. Risk (Medium): that parent's guard
  then reads no match, and the path parks.

  Upgrade entry: when a published child's key commits, list the callers in
  `panels/FieldCatalogPanel.tsx` and rewrite their `child.data` reads.
- **KEYFOLLOW-12: a child's choice rename leaves its callers on the old value.**
  A parent guard such as `child.data.status == "open"` reads a contracted
  child's choice. The child's studio rewrites only its own draft. A rename
  there moves the child's comparisons, and the caller's literal keeps the old
  value. Risk (Medium): that guard reads no match, and the path parks.

  Upgrade entry: handle it with KEYFOLLOW-3. When a published child's choice
  value moves, list the callers and rewrite their `child.data` comparisons.

## Closed by `adopt-studio-steps-layout`

This change settled the entry below. It moved word for word from
`docs/decisions.md`. The first-step control now stands in the kicker row, and
the name line stands beside the step-kind picker.

- **ACCORDION-10: the masthead stands about 300px tall before the first
  header at 1440x900.** "Set as the process's first step" shows on every step
  but the first, end steps included. Change 14 owns the header rows. Risk
  (Low): the sections start a third of the way down the window.
  `studio-checks-by-subject` leaves it: the masthead's height and the
  first-step control's place need their own look.

## Closed by `keep-unfinished-condition-rows`

This change settled the entry below. It moved word for word from
`docs/decisions.md`. The final review of `fix-condition-and-path-builders`
(2026-10-12) recorded it, and "the change" in the entry means that one.

The entry suggests that a condition should stay as a whole while any row is
incomplete. `keep-unfinished-condition-rows` keeps each row's last finished
form instead: an unfinished row keeps the comparison it held when it was last
complete. This is option B in its `design.md`.

- **HOLD-1: an unfinished row in a condition of several rows writes a weaker
  condition.** Take a stored guard `A && B`, and let the author pick another
  operand for row A. `toCel` leaves the unfinished row out and writes `B` at
  once. The saved guard now admits more cases and can reroute an automatic
  path. The spec text "leave that row out" allows this, so the change kept
  it. A later change could hold the whole condition while any row is
  incomplete. Anchors: `commitDecision` and
  `toCel` in `packages/web/src/areas/studio/panels/shared/conditionLogic.ts`.

## Closed by `admin-users-name-column`

The OpenSpec change `admin-users-name-column` closed the design decision
below. It added a display-only Name column before Email on `/admin/users`. The
API already returns each account's resolved `displayName`: the stored name, or
the email when the stored value is `NULL`. An account without a stored name
shows its email in both columns on purpose. The TypeScript type `UserSummary`
omitted `displayName`, so the table showed emails alone.

The decision moved here word for word from `docs/decisions.md` to keep its
original record.

- **A Name column on the admin area's Users screen.** A brainstorming session
  settled the shape on 2026-08-23: a dedicated Name column before Email,
  display only, with no editor on the screen. The API side is already done.
  `GET /admin/users` returns the resolved `displayName`
  (`src/auth/users.ts:440`), and
  `openspec/specs/admin-user-management/spec.md:18` pins it in the list body.
  The web client drops the field: the `UserSummary` mirror omits it
  (`packages/web/src/areas/admin/api/types.ts:113-120`) and `UsersScreen.tsx`
  renders five columns (`:394`).

  Three files change. The mirror gains `displayName: string`, the screen gains
  a `<th>`, a per-row `<td>` and an em-dash placeholder on the create row, and
  the password editor row's `colSpan` grows from 5 to 6
  (`packages/web/src/areas/admin/screens/UsersScreen.tsx:609`). One catalog
  key, `users.colName`, lands in the en and de maps of
  `packages/web/src/i18n/catalogs/admin.ts:119` and `:391`, both reading
  "Name". The delta belongs to `admin-app`, and `admin-operations-api` stays
  unchanged, since the API already ships the field. Editing a name stays on
  the profile page and `PATCH /admin/users/:userId/name`.

  Out of scope: in-place editing on this screen, names in the manager cells,
  and a name input on the create row. The browser check is `/admin/users` with
  two accounts, one with a stored name and one whose row falls back to its
  email. Building it waits on the owner's go-ahead.

## Closed by `degraded-instance-submit-auth`

This change settled the entry below. It moved word for word from
`docs/decisions.md`. `submitAndTransition` now runs `requireSubmitAuthority`
right after reading the locked row, before body resolution, pin verification,
or step lookup. `requireSubmitAuthority` also refuses any non-starter without
`ADMIN_ROLE` on a `kind: "test"` instance, even if a corrupted row carries an
assignment.

- **DEGRADED-1: submit on a degraded running instance answers a stranger a
  500.** A running instance whose pinned body cannot load throws before
  `requireSubmitAuthority` (`src/runtime/instances.ts:366-371`). The throw is
  `NotFoundError` (no published body), `PinMismatch` or a plain error from an
  unknown step. None is a write refusal, so the reader check never sees it.
  A stranger with a valid instance id gets a 500 that names the process id and
  version.

  The flaw predates the change. It needs a corrupt store and a
  UUIDv4 id. Risk (Low): a stranger learns that the instance exists, plus its
  process id and version.

  Upgrade entry: route those load failures through the reader check, or
  answer them after the authority check. The fix belongs to `runtime-api`.

## Closed by `add-ci-security-scanning`

The OpenSpec change `add-ci-security-scanning` closed the review finding
below. `.github/workflows/check.yml` now runs a `codeql` job for JavaScript
and TypeScript (`build-mode: none`). It also runs a `gitleaks` job over full
git history using the SHA-256 checked MIT `gitleaks` `v8.30.1` binary.
`.gitleaks.toml` allowlists only four synthetic test fixtures with
`condition = "AND"`.

The entry moved here word for word from `docs/decisions.md`.

<!-- antislop: allow negation-habit -->
<!-- Why: the entry moved word for word from docs/decisions.md and stays verbatim. -->
- **DEP-1: CI runs no SAST and no secret scanning.**
  `.github/workflows/check.yml` is the only workflow, and it holds no CodeQL
  or `gitleaks` job. Dependabot covers version drift alone
  (`.github/dependabot.yml`). Risk: a committed credential or a code-level
  pattern reaches `main` unflagged. CodeQL is free for a public repository and
  adds one job.

## Closed by `rule-builder-accessibility`

The OpenSpec change `rule-builder-accessibility` settled the four rule builder
entries below. It moved `conditionJoiner` to `colors.textMuted` and
`segmentedOptionPressed` to `colors.accentOnMuted`. It replaced the `<label>`
around `RuleInput` with a `<div>` and `<span>` caption. It unified `RuleBuilder`
under one root container and reused `removeFocusIndex` for row removal. It also
named the value-field picker with `condition.valueField.label`.

The four entries moved here word for word from `docs/decisions.md`.

- **UNFINISHED-4: two texts in a rule row are hard to read.** The word "and"
  (`RuleBuilder.tsx:40`) and the pressed value switch (`:97`) measure 4.17:1 in
  light and 4.46:1 in dark. Risk (Medium): both miss WCAG 1.4.3 (AA).

  Upgrade entry: `colors.accentOnMuted` for the switch and slate for "and".

- **UNFINISHED-5: a click on the rule's sentence adds a row or moves the
  focus.** A `<label>` wraps the whole rule builder
  (`FieldValidationEditor.tsx:82-85`). With no row, "+ Add row" also takes the
  sentence into its accessible name. Risk (Medium): unwanted edits, and a
  wrong name for a screen reader (WCAG 1.3.1 and 4.1.2).

  Upgrade entry: a `<div>` for the `rule` key, as `PathsPanel.tsx` does for the
  guard.

- **UNFINISHED-6: "Remove row" in the rule drops the focus to the page body.**
  `removeRow` (`RuleBuilder.tsx:200`) moves no focus. Risk (Medium): a keyboard
  user starts again from the top (WCAG 2.4.3).

  Upgrade entry: reuse `removeFocusIndex` from `ConditionBuilder.tsx`.

- **UNFINISHED-7: the rule's field picker is named "(select a field)".** The
  accessible name of the second picker repeats its empty option
  (`RuleBuilder.tsx:300`). Risk (Low): a screen reader user cannot tell what
  the picker chooses.

  Upgrade entry: name it with `condition.valueField.label`.

## Closed by `surface-task-attachment-limits`

The OpenSpec change `surface-task-attachment-limits` settled the entry below.
`describeError` in `packages/web/src/areas/app/errors.ts` now handles
`"request-shape"` errors for attachment uploads. It maps the per-file refusal
to `error.attachmentTooLarge` and the per-case ceiling refusal to
`error.caseAttachmentLimit` in English and German. Any other `"request-shape"`
message stays on `error.generic`. Both server endpoints keep HTTP `400` with
`"request-shape"`.

The entry moved here word for word from `docs/decisions.md`.

- **HARDEN-1: the Task screen hides both attachment limits.** A 400
  `request-shape` answers an upload past `MAX_ATTACHMENT_BYTES` and one past
  `MAX_INSTANCE_ATTACHMENT_BYTES`. `describeError` in
  `packages/web/src/areas/app/errors.ts` has no case for it. The participant
  Task screen (`packages/web/src/areas/app/screens/TaskScreen.tsx`) then prints
  the generic "Something went wrong". The participant cannot tell a full
  instance from a failed upload.

  Owner ruling 2026-12-19: this change stays server work. Risk (Low): a
  participant retries an upload that can never pass.

  Upgrade entry: one UI change for `end-user-app`. It adds a sentence for
  each limit and the catalog keys in en and de.

## Closed by `studio-versions-and-import-strings`

This change settled both entries below. Both moved word for word from
`docs/decisions.md`. The process list now reads its import refusals and import
result line from the studio catalog. The Versions screen now loads the process
summary to name the process in its heading, routes Back to `/studio/processes`
when no draft exists, and reads all author-facing strings from the catalog.

- **The process list's literal strings.** The process list's table and
  toolbar read the studio catalog. Its import error and its import result
  line still print literals. The `ui-string-overrides` catalog rule stays
  unmet on that screen. No change covers the import error or the result
  line.
- **The Versions screen's dead end from the process list.** A process with no
  draft opens Versions from its name on the process list. The Versions heading
  never names the process. Its "Back to process" control opens the edit route,
  which then fails with "No draft exists for this process." The process list
  change left the Versions screen as it was. The old row's Versions button
  reached the same screen.

## Closed by `shell-skip-link-and-admin-filter-labels`

This change settled both entries below. Both moved word for word from
`docs/decisions.md`. `Chrome.tsx` now renders a localized focus-visible skip
link before `<header>` reading `"shell.skipToContent"` in English and German
and moving focus to `<main>` on activation. `InstancesScreen.tsx` now wraps
all four text filter inputs in visible `<label>` captions above each input
using their existing admin catalog keys and removes the redundant placeholders.

- **PAGELANG-2: the admin instance filters have a placeholder and no label.**
  The four text inputs in `areas/admin/screens/InstancesScreen.tsx:177-200`
  carry only `placeholder`. The browser names each input from it, and the
  visible hint goes once a value stands. Found by the audit on 2026-12-18.
  Risk (Medium): a filled filter no longer shows what it filters (WCAG 3.3.2).

  Upgrade entry: a visible `<label>` per input, or an `aria-label` from the
  same catalog key. The fix belongs to `admin-app`.
- **PAGELANG-3: no skip link leads past the header.** The shell renders no
  link to the main region (`shell/Chrome.tsx`). A keyboard user tabs through
  the register tab, the area nav and the account group on every screen.
  Found by the audit on 2026-12-18. Risk (Low): eight to ten extra Tab
  presses per screen in the admin area (WCAG 2.4.1).

  Upgrade entry: a first focusable "Skip to content" link in `Chrome.tsx`
  that targets each area's `<main>`. The fix belongs to `unified-shell`.

## Closed by `auth-bearer-unification-and-shell-role-refresh`

This change closed three open entries from `docs/decisions.md`. `src/auth/jwt.ts` now parses the `Authorization` header through one shared prefix helper and `bearerTokenOf`. `packages/web/src/shell/session.ts` adds `persistIfHeld` and `sameRoles`, and `hydrateSession` merges changed roles while keeping reference equality when fields match. `packages/web/src/api/client.ts` notifies `onForbidden` listeners on authenticated `403` answers. `packages/web/src/shell/App.tsx` refreshes account roles on route changes and `403` answers through `createAccountRefresher` and guards non-login session writes with `persistIfHeld`.

The three entries moved here verbatim from `docs/decisions.md`.

- **PWCHANGE-1: three copies of the Bearer parse.** The dispatcher
  (`hasBearer`, `tenantKeyOf`) and the resolver each parse the `Authorization`
  header beside `bearerTokenOf` in `src/auth/jwt.ts`. The three agree today.
  Risk (Low): one drifts and a request picks a tenant from one parse and a
  token from another.

  Upgrade entry: route all three through `bearerTokenOf`.
- **PWCHANGE-2: a tab can write the dead token back.** A tab that has not yet
  seen a rotation can persist its old token to storage, through hydration or a
  locale change in the gap. Risk (Low): both tabs end their session once at
  their next request, and the person signs in with the new password. No loop.

  Upgrade entry: have the persist paths in `App.tsx` re-read storage and skip
  the write when it holds the same actor's newer token.
- **HARDEN-2: the web shell keeps the login-time roles.** The shell reads the
  roles from the login response. The server now reads them from the account on
  every request. After a role removal, four sites still offer what the server
  refuses with 403:
  - the account menu's area switch (`shell/Chrome.tsx`)
  - the route guard (`shell/App.tsx`)
  - the studio area's nav (`areas/studio/root.tsx`)
  - the process list's controls (`areas/studio/screens/ProcessesScreen.tsx`)

  Owner ruling 2026-12-19: this change leaves the shell alone. The roles
  editor's caveat tells the operator about the gap. Risk (Low): the server
  refuses every action, so a stale menu grants nothing.

  Upgrade entry: refresh the roles from the server on each route change or
  after a 403. The fix belongs to `unified-shell`.

## Closed by `studio-first-step-and-header-bar-fixes`

The OpenSpec change `studio-first-step-and-header-bar-fixes` settled all four
entries below. `nextStepKey` now returns `""` directly when `newDerived === ""`.
`usePendingInput` now tracks `text` and `onCommit` in refs and commits an
unsettled non-empty name on unmount. `ProcessHeaderBar` now renders
`PublishReasonLine` on its own wrapping sub-row below `firstRow`, aligned right
above the bottom border and spanning `1 / -1` below `30rem`.

The four entries moved here word for word from `docs/decisions.md`.

- **FIRSTSTEP-1: a name with no Latin letter mints the key `_2`.** A base-locale
  name such as "审批" derives the empty key. Beside a sibling keyed `""` the
  dedupe then answers `_2`, and `_3` beside both. With no such sibling the key
  stays `""`. Measured 2026-12-18 through `newNamedStep`. Both routes that write
  a step's label meet it: a pending step's name and the step page's name line.
  Risk (Low): `Step.key` is format-free and nothing reads it, so the junk key
  only reads oddly in a Developer view.

  Upgrade entry: have `draft/deriveKey.ts::nextStepKey` return `""` without a
  dedupe when the derived key is empty, as `newNamedStep` already does for
  another content locale.
- **FIRSTSTEP-2: browser Back can drop a typed step name.** A change of the open
  tab clears a waiting pending step (`screens/EditScreen.tsx`). A press on a tab
  blurs the input first, so its name commits. Browser Back or Forward presses
  nothing. Where the browser fires no blur on a removed input, the typed name
  goes with no notice. Found by review on 2026-12-18. Risk (Low): the author
  types the name again.

  Upgrade entry: commit a typed, unsettled name in the unmount cleanup of
  `panels/shared/usePendingInput.ts`, by the blur rule of design decision D3.
- **FIRSTSTEP-3: Publish moves where its reason wraps the row.** The reason
  beside Publish keeps one line. At some widths it pushes the trailing cluster
  onto a second row, so Publish moves when the reason appears or clears.
  Measured 2026-12-18: Publish's top goes from 71 to 114 between 760 and 900px
  wide, and moves by 25 to 47px at 320 to 430px. From 480 to 700px and from
  1024px up it holds still. The move predates this change. Risk (Low): a
  pointer aimed at Publish can miss it as a check opens or clears.

  Upgrade entry: place the reason after the buttons below a width, or on its
  own line under the cluster (`panels/ProcessHeaderBar.tsx`, `publishReason`).
- **FIRSTSTEP-4: the permission reason scrolls the page sideways at 375px.**
  The reason "Needs the publish permission for this process" keeps one line
  (`whiteSpace: "nowrap"` in `publishReason`). At 375px it reaches 444px, and
  Test, Publish and the `⋮` trigger pass the viewport edge. Measured
  2026-12-18 for a developer without the publish permission. The style
  predates this change. Risk (Medium): on a phone the `⋮` menu sits off
  screen.

  Upgrade entry: let the reason wrap below a width, with the fix for
  FIRSTSTEP-3.

## Closed by `align-design-tokens-and-font-weights`

This change settled all three entries below. Five screens (`StartedScreen.tsx`,
`InvolvedScreen.tsx`, `OutboxScreen.tsx`, `InstancesScreen.tsx`, and
`InstanceScreen.tsx`) now read `colors.dormant` and `.impeccable/config.json`
drops its `#726e6e` ignore entry. `FieldForm.tsx` now reads `colors.refusal`
and `colors.surface` in `tabIssueStamp`. Ten written-face style declarations
across reporting screens and `MigrationPlanScreen.tsx` now use `800` or `400`,
while `fonts.mono` stamps and counts keep `600`. The separate dormant hover-wash
4.16:1 contrast note stays open in `docs/decisions.md`.

- **Five literal `#726e6e` sites want the new `colors.dormant` role.**
  `changes-tab-entity-change-list` gave the dormant tone a token,
  `--color-dormant` in `tokens.css` and `colors.dormant` in
  `tokens.stylex.ts`. Five call sites still write the hex literal instead:
  `packages/web/src/areas/admin/screens/OutboxScreen.tsx`,
  `InstanceScreen.tsx` and `InstancesScreen.tsx`, and
  `packages/web/src/areas/app/screens/InvolvedScreen.tsx` and
  `StartedScreen.tsx`. None moved in that change; it only added the role.
  `.impeccable/config.json`'s `design-system-color` ignore for `#726e6e`
  stays until all five move to the role.
- **The form-ui tab stamp reads two primitives instead of a role.**
  `packages/form-ui/src/FieldForm.tsx:205-206` sets a tab's issue stamp
  with `colors.refusal700` and `colors.paper50`. No design change moved it
  to a role yet. It is separate from the `#726e6e` entry above.
- **Ten sites set an off-spec weight on the written face.**
  `.claude/rules/design-language.md` allows only 800 and 400 there. Three
  sites set 500:
  `packages/web/src/areas/reporting/screens/BottleneckScreen.tsx:40`,
  `CycleTimeScreen.tsx:70` and `SlaScreen.tsx:41`. Four table headers set
  600: `BottleneckScreen.tsx:36`, `CycleTimeScreen.tsx:66`,
  `SlaScreen.tsx:37` and `ReportTable.tsx:57`.

  Two picker labels set 600: `ProcessPickerScreen.tsx:55` and
  `ReportsListScreen.tsx:66`. So does
  `packages/web/src/areas/studio/screens/MigrationPlanScreen.tsx:108`
  (`surfaceToggleTabSelected`). None moved in a design change yet; a later
  UI change would fix all ten. The `#726e6e` entry above tracks the same
  kind of drift.

## Closed by `draft-repair-and-json-input-fixes`

This change settled the eight entries below. All eight moved word for word from
`docs/decisions.md`. `EditScreen.tsx` now calls `followStashRevision` inside
`onRepaired` so a kept copy follows the repaired revision. `zodContainerPaths.ts`
now throws on unhandled Zod node types and walks every union member's shared
container children with deduplication. Empty key segments format as `""`, and
`DraftShapeIssueList.tsx` checks `issue.segments.length > 0`. `issueRange` clamps
EOF JSON syntax offsets to the last character, `revealIssueList.ts` clears sticky
headers and keeps focused Apply reachable on tall lists, and
`e2e/json-surface-refusal.e2e.ts` checks unclamped mid-draft scroll placement.

- **KEPT-1: a refused save point restore leaves a kept copy's revision behind.**
  A refused adoption skips `onRestored`, so `followStash` never moves the copy's
  revision. The repair Apply then bumps the revision again. A later restore of
  that copy ends in a false "changed elsewhere" conflict. It needs a standing
  notice and a malformed save point together, so it is rare. Entry point:
  `onRepaired` in `EditScreen.tsx` can write the copy's revision.
- **WALK-1: the schema walk stays silent on a zod node type it does not
  handle.** `packages/web/test/zodContainerPaths.ts` skips such a node, so a new
  kind in `processBody` gets no row in the comparison. Every kind in use today
  is handled. A throw on an unknown type closes the gap.
- **WALK-2: an object union merges one child per shared key.** For a key that
  several members share as a container, the walk follows the first member only.
  The one union today, `viewEntry`, has correct rows. A second union with
  differing children would pass unchecked.
- **READ-1: an unknown top-level key `""` prints a row with no path.** The
  list reads an empty path as "no place", so the row has no button. Its
  sentence then names no setting. Only a hand-typed empty key reaches it.
- **READ-2: a press on a missing final brace selects nothing.** The parser
  names the end of the text, so the caret lands there with no character to
  select. Entry point: `issueRange` in `panels/shared/DraftTextInput.tsx`.
- **READ-3: the reveal ignores a sticky header over the scroll pane.**
  `visibleSpan` in `panels/shared/revealIssueList.ts` measures each scrolling
  ancestor's box. A list head under a sticky header reads as in view.
- **READ-4: a list taller than the view still leaves Apply below it.** The
  reveal puts the list head at the top, and Apply then stays under the fold.
  It needs many issues on a short window.
- **READ-5: the scroll test cannot see a selection that lands too low.** The
  key in `e2e/json-surface-refusal.e2e.ts` sits near the end, so the scroll
  stops at its maximum. A key in the middle of the text, with a check on the
  scroll offset, closes the gap.

## Closed by `sweep-retired-ui-vocabulary-in-specs`

This change swept retired studio UI vocabulary from `openspec/specs/studio-app/spec.md`, `openspec/specs/studio-canvas/spec.md`, `docs/browser-checks.md`, and `packages/web/src/areas/studio/draft/createStep.ts`, updated the stale way-out key prose in `studio-canvas/spec.md` to match the row's Developer view, and added `packages/web/test/studio-retired-vocabulary.test.ts` to keep retired terms out.

The six entries moved here verbatim from `docs/decisions.md`.

- **`studio-canvas` still says "edit rail" in eleven lines.** The
  `studio-canvas-bar` change of 2026-09-10 declared "edit rail" the older word
  for the bar's add controls. The sync left the old word in place, since the
  delta stated no rule change for those requirements. A sweep of the stale
  word wants its own change, together with the entry below.

  The "palette" half closed with `studio-map-labels`: only an antislop
  comment at `openspec/specs/studio-canvas/spec.md:184` still holds the word.
- **Retired UI words still sit in live specs.**
  `openspec/specs/studio-app/spec.md:1436`, `:1470` and `:1575` still read
  "panels screen". `openspec/specs/studio-canvas/spec.md:1446-1650` still
  reads "ribbon", "steps register" and "configuration pane", `:3859` reads
  "inspector" and `:3907` reads "bench". `studio-canvas/spec.md:3957` names a
  `canvas/EditRail.tsx` that no longer exists. The same spec still names the
  step page's "Path to" section at `:1466`, `:3886`, `:3894` and `:3901`.
  The 2026-08 version of this entry also found the way out's key drawn in the
  masthead's mono treatment inside the row; the key sits in the row's
  Developer view now, and the spec sweep covers that prose too. A spec sweep
  wants its own OpenSpec change. Line numbers checked 2026-12-18.
- **`createStep.ts` calls the canvas add controls "the palette".** The retired
  word sits at `packages/web/src/areas/studio/draft/createStep.ts:9`.
  `.claude/rules/ui-glossary.md` keeps *palette* for the form editor's field
  list alone.
- **Browser-check entries name retired UI.** Twelve lines of
  `docs/browser-checks.md`, from `:152` to `:3144`, still name the
  configuration pane or the ribbon bar.
  `.claude/rules/ui-glossary.md` retired both words with the process surface.
- **Live specs still name the retired tabs.** The sync of `studio-six-tabs`
  rewrites only the requirements its delta names. The others still say
  "Canvas tab", "Field matrix tab" or "Paths tab". The line numbers below
  hold before that sync, and the sync shifts them. A spec sweep wants its own
  OpenSpec change.
  - In `openspec/specs/studio-app/spec.md`, five field matrix requirements
    say "Field matrix tab". They are the bulk toggles at `:2255` and the
    toolbar at `:2395`. The legend stands at `:2464` and `:2483`, and the
    empty result at `:4266`. The height stands at `:4338`, `:4353`,
    `:4358`, `:4365` and `:4371`.
  - In the same spec, the form editor's load requirement says "Canvas tab"
    at `:4965`.
  - In `openspec/specs/studio-canvas/spec.md`, "Canvas tab" stands at
    `:1115`, `:1146`, `:1154`, `:1161`, `:1172`, `:1179` and `:1190`. It
    also stands at `:1201`, `:1204`, `:1206`, `:1218`, `:1227`, `:1233` and
    `:1237`. The last seven sites are `:1276`, `:1357`, `:1436`, `:1623`,
    `:3055`, `:3066` and `:3160`.
  - In the same spec, "Paths tab" stands at `:273`, `:1623` and `:3030`.
- **The live specs still say "definition half".** Untouched `studio-app`
  requirements, such as the removal dialog's and the move requirement's
  scenarios, name the retired halves of the field editor. The sync of
  `studio-field-card` rewrites only the requirements its delta names. A spec
  sweep wants its own OpenSpec change.
