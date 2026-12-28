<!-- antislop: allow-file synonym-rotation em-dash passive-voice sentence-length run-ons -->
# Decisions: open questions and deferrals

Forward-looking counterpart to `docs/current-state.md`, which describes what
exists. This file holds open questions, decisions not yet built, accepted
risks with nothing to build, the open findings of past code reviews and
design audits, and refused simplifications. The reasoning behind a decision
that has since shipped lives in `docs/decisions-archive.md`. A change that
builds a decided entry below moves that entry into the archive, word for
word. `ROADMAP.md` carries stage-by-stage status.

## Open questions (still need a decision before building the relevant part)
- The formal expression context is pinned (`src/cel/check.ts`): `instance`
  `{id, status, transitionSeq, currentStepId}`, `actor` `{id, roles}`. Both are
  deliberately minimal; widen when the engine surfaces a concrete need.
- `checkUnknownKeys` (`src/schema/compile.ts`) needs the raw authored body,
  and the studio holds only the Zod-stripped result of
  `authoredProcessBody.safeParse(draft).data`, so the studio's checks rail
  holds that check back for a draft's whole session (`unknownKeysHeldBack`,
  `validation-sequence-module`). A tolerant walk over the raw draft — one
  that survives an unknown key rather than stripping it before the walk ever
  runs — would close that gap and let the studio run the check live. No
  follow-up change tracks this yet.
- No NDJSON/JSONL export exists for the instance history and event audit
  trail, and none is built. `HistoryEntry` and `InstanceEvent` rows
  (`process-contract.md`'s "audit backbone") are already flat, independent
  per-instance records, one row per entry in the `history_entries` table —
  the shape NDJSON is built for, unlike the process definition itself, which
  stays one JCS-hashed document nested by `id` and never becomes NDJSON.
  `historyByInstance` and `selectInRange` (`src/engine/reporting.ts:125` and
  `:108`) fully materialize a date range into memory today before returning a
  JSON array. A range above 20000 instances answers 400, so the buffer has a
  ceiling. Worth building when stage 27's reporting-app (cycle time,
  bottlenecks, SLA) needs a downloadable or streamable export, or when a
  `selectInRange` result set gets large enough that the in-memory buffering
  is a measured problem, not speculatively before either happens. Needs its
  own `reporting-app` spec delta when it lands.

  The same buffer-then-return shape holds for `listOutbox`
  (`src/engine/admin-queries.ts:117`), an append-only delivery log the same
  way the history table is: one row per delivery attempt, no nested
  structure. An admin "download the outbox" debugging export is the same
  NDJSON shape as the history export above and would land in
  `admin-operations-api` when built, on the same trigger: a concrete
  downloadable-export ask, not a speculative one.

  `migrateInstances` (`src/engine/migration.ts:567`) is the weaker case.
  It already keyset-paginates instances and buffers outcomes into one
  in-memory `MigrationResult` (`migrated`/`skipped`/`conflicted`/`failed`
  id arrays), not a per-instance record stream, and nothing today asks for
  a per-instance migration report. If an admin-facing "why did instance X
  land in `failed`" report is ever requested, that reason string does not
  exist yet either: `migrateOne`'s catch block in `migrateInstances`
  classifies failures into the four buckets by id only, and a
  per-instance NDJSON report would need it to carry a reason alongside
  each id. Do not build this ahead of that ask.
- An item list, the repeating sub-table an expense claim needs: five lines,
  each holding a date, an amount and a category. The flat `data` object keyed
  by `fieldId` cannot hold that, and the definition contract promises that
  flatness. Under a sub-table CEL sees `dyn` and the generated columns find
  nothing. An author who needs it today declares `pos1_betrag`, `pos2_betrag`
  and further keys by hand, so the ceiling is whatever number they pick in
  advance. `openspec/changes/archive/2026-08-30-field-model-type-format-control/field-model-redesign.md` records this as S1 and assigns it
  change 4, which depends on `field-model-type-format-control`. Nothing is
  designed yet, and the open question is what shape holds the rows without
  breaking CEL, the generated columns and instance migration at once.
- Which `instances.body` keys become real columns. The table holds
  `instance_id`, `transition_seq`, `body`, `resolve_state`,
  `resolve_claimed_at`, `cancel_sweep_state`, `next_timer_at`, `created_at`,
  `redacted_at` and `kind`. Six generated columns read body keys:
  `process_id`, `version`, `status`, `current_step_id`, `started_by` and
  `started_at`. Every other field of `Instance` lives inside the jsonb.
  Three expression indexes cover keys no column carries:
  `instances_claimed_by_idx` over `assignment.claimedBy`,
  `instances_candidates_idx` (GIN) over `assignment.candidates` and
  `instances_parent_idx` over `parent.instanceId`. `instances_retention_idx`
  reads `currentStepEnteredAt` and falls back to `started_at`. Four plain
  btrees sit over generated columns: `instances_selection_col_idx` over
  `process_id`/`version`/`status`, `instances_current_step_col_idx`,
  `instances_started_by_col_idx` and `instances_started_idx` over
  `started_at`. All of them live in `initSchema` (`src/engine/store.ts`).

  Change 1 (2026-08-30) promoted six of those keys into generated columns and
  left the three indexes over them in expression form. Change 3
  (`rebuild-instance-expression-indexes`, 2026-09-01) rebuilt those three onto
  the columns and moved the reader predicates with them. The promotion entry
  below carries the numbers.

  Ten keys are standardized in the sense that matters here: the engine owns
  them, every instance carries them, and their shape never depends on a
  process version. Those are `processId`, `version`, `definitionHash`,
  `currentStepId`, `transitionSeq`, `status`, `startedAt`, `startedBy`,
  `currentStepEnteredAt` and `redactedAt`. Only `definitionHash` has no index
  of any kind today. `startedAt` has a generated column and a btree, and
  `currentStepEnteredAt` leads the retention index.
  `currentStepId` was the urgent one when this entry was written, because the
  aggregated data source below filters on it on every form render, every
  submission, every timer fire and every automatic transition, and it is the
  only filter that whole feature has. `instance-query-core` closed that on
  2026-08-27 with the expression index above, so what remains here is the
  column question, not a missing index.

  Three keys cannot follow. `data` belongs to a process version, `timers` is
  a variable-length array, and `assignment.candidates` is a list that wants
  the GIN index it already has whether it sits in jsonb or in a `text[]`.

  Look at `transition_seq` and `redacted_at` first when this is designed.
  Both already exist as a column AND as a body key, so the promotion pattern
  has a precedent here, and so does its hazard: two writers of one fact drift
  apart when a later write site forgets one of them. A Postgres generated
  column (`GENERATED ALWAYS AS (body->>'currentStepId') STORED`) avoids that
  hazard entirely — it is derived, never written, indexable, and it changes
  no write site. It costs the same disk the duplicate would cost and leaves
  `body` canonical, which the read path needs, since it parses the whole jsonb
  back into an `Instance`. Shrinking `body` is a separate and much larger
  question, and nothing today asks for it.
- Three more display-element shapes for the `view`: a chart, a read-only
  table and a markup block. `openspec/changes/archive/2026-08-30-field-model-type-format-control/field-model-redesign.md` records this
  as S2 and assigns it change 3, which shipped the first of five, the
  note (`field-model-view-note`, `ViewNote`/`ViewEntry` in
  `src/schema/definition.ts`). The remaining three wait on their own design:
  each is one more `ViewEntry` union member, and each needs its own decision
  of what config it carries (a table names which fields form its columns; a
  chart names a data source and an axis mapping; markup needs a decision on
  whether it accepts anything beyond plain text). Nothing is designed yet for
  any of the three.

  `field-model-redesign.md` also parked a fifth shape here, a tab panel.
  This change answers it with a view-level `tabs` list instead of the
  nesting `ViewEntry` member the record above described.
- `NotFoundError` is served as HTTP 500 where most APIs answer 404. The
  mapping sits at `src/http/errors.ts:100`, and the header comment at `:11-16`
  calls it the one exception carved out of the message-free fallback. The
  2026-08-01 code review rated it Medium as its ARCH-1: a request for a
  nonexistent instance raises the 5xx rate, so an alert built on that rate
  fires on a client typo. The archived design
  `openspec/changes/archive/2026-07-29-correct-api-error-responses/design.md`
  kept the mapping on purpose and closed with "Recorded as an open question".
  This entry is that record.

  The live spec pins the mapping at three sites.
  `openspec/specs/http-wrapper/spec.md:215` holds the status-table row,
  `http-wrapper/spec.md:242` the scenario that maps a typed not-found error
  to 500, and `http-wrapper/spec.md:1770` the attachment requirement. Moving
  to 404 is a contract change for every consumer plus a spec change at all
  three sites, so it needs its own OpenSpec change. Nothing here decides it.
- The `richtext` format. A multiline string is still a string, and nothing
  validates it differently, so `multiline` is a control. A `richtext` value is
  markup instead. That is what puts it on the `format` axis: a
  `notification.email` handler must know before it escapes the value.

  The member waits for a change of its own, because markup raises storage,
  sanitizing and editor questions. Markdown storage is the cheaper answer to
  the first of those. D7 and D20 of the record archived beside
  `field-model-type-format-control` state this.
- The `image` and `signature` formats. Both refine a `file`, and a `file` is
  opaque today: `JS_TYPE` maps it to `"any"` at `src/schema/definition.ts:438`.
  A format over an unbuilt type buys nothing. Both wait until a file field
  carries a value the engine can read. D20 of the record archived beside
  `field-model-type-format-control` states this.
- The `slider` and `stars` controls. Neither is a native HTML control, so each
  needs its own keyboard and screen-reader work. Nobody has asked for either.
  D21 of the record archived beside `field-model-type-format-control` states
  this.
- An `items` key for a typed list. A `list` holds strings today, and a list of
  numbers would add an `items` key that types the members. This differs from
  S1 above: S1 is a repeating sub-table of rows and columns, while `items`
  types the members of one flat list. Do not add the key until a process needs
  a list of something other than strings. D3 of the record archived beside
  `field-model-type-format-control` states this.
- S3, catalog scope. Reuse of one field across several processes raises a
  scoping question, and the catalog is per-process today. The record left it
  out of scope, and nothing is designed.
  `openspec/changes/archive/2026-08-31-field-model-person-format/proposal.md:85`
  cites the label and states no content. S3 of the record archived beside
  `field-model-type-format-control` states it.
- S4, hierarchical option sets. The record settled this one as a placement,
  and it opens no shape. A choice tree belongs to the data source that
  supplies the options, and not to the field that binds to that source. A
  change that builds one starts at the data source, never at `FieldDef`. S4
  of the record archived beside `field-model-type-format-control` states it.
- `THIRDPARTY.md:36` lists `postgres:16` as the deployment's database image,
  and `:44` repeats "the deployment pins 16". No tracked file states that
  pin: the devcontainer's Pod spec runs `postgres:latest`, the deployment
  runbook names no image, and the stack that does pin it lives
  untracked under `tmp/`. `scripts/thirdparty.ts` does not generate the
  container tables. Either the pin gets a tracked source or the row says
  where it comes from.
- Whether actor identities in the audit log (`actorId` in `history_entries`,
  claims, comments) are ever redactable is undecided.
  `docs/decisions-archive.md`'s Instance audit log entry records the reasoning.
- A subprocess-callable child's fields should stay inside its own
  `inputFields`. `.claude/rules/authoring-invariants.md` once stated that
  rule, but the code does not enforce it. Three sites read `inputFields`:
  `src/engine/definitions.ts:595-599`, `src/schema/compile.ts:471-473` and
  `:1154-1155`. Live specs stay silent on the rule too. Building it takes its own
  definition contract change.
- An assignment resolver can outlive its deadline while the row lock stays
  held. The submit path and the subprocess return both resolve an assignment
  on the locked transaction's connection. A resolver past its deadline leaves
  its query running there. Nobody has measured whether the commit then waits
  for it with the row lock held. `resolveStepAssignment`
  (`src/engine/registry.ts`) and `commitTransition`
  (`src/engine/transition.ts`) point here.
- The field `ActionOutcome.resolvedHandler` records the action type, and two
  texts promise more. The rule file `.claude/rules/process-contract.md:393`
  says the record holds "the actually-resolved handler build". The
  `http-wrapper` spec says the record carries "resolved handler builds"
  (`openspec/specs/http-wrapper/spec.md:952`). The outbox writes
  `resolvedHandler: row.action.type` (`src/engine/outbox.ts:164`).

  A deployment that changes a handler's code therefore leaves no trace in
  the record. Either a delivery records a build identifier, or both texts
  shrink to the type. A build identifier needs a source first: the `VERSION`
  file, a version each `HandlerDef` declares, or a hash of the handler
  module. The `action-handlers` spec asks only for `resolvedHandler` and does
  not mention a build (`openspec/specs/action-handlers/spec.md:64`).

  The stress test behind "Service operations bind by copy" found this on
  2026-12-17. A copied operation keeps its own id and version in the body, so
  its audit does not depend on this field. A registry handler's audit still
  does.

## Decided, not yet built (each needs its own OpenSpec change)
- **A non-studio surface for a pure Owner, and write-time eligibility
  validation on a list entry.** `process-access-roles` (shipped) named
  both as Non-Goals rather than open questions. Each needs its own
  separate change. A `system:owner` holder with no studio access has no
  screen today: the Access surface sits inside Studio, and reaching
  Studio at all still needs `requireAuthoring`. Such an Owner needs a
  dedicated, non-studio surface to manage a Reader list. Separately,
  `addAccessPrincipal` writes a principal onto a list with no check that
  the principal can use it: adding a plain user id to the Developer list
  does not confirm that user holds `DEVELOPER_ROLE`, the same
  read-time-filter-only pattern a group's own membership already
  follows. `test/process-access.test.ts` pins this choice as intended,
  a deliberate design point the tests confirm.
- **Archivo as the written face.** The Type section of
  `.claude/rules/design-language.md` names Archivo. `tokens.css` sets both
  `--font-heading` and `--font-body` to `system-ui, sans-serif`, and neither an
  `@font-face` rule nor a font link exists anywhere in `packages/web`, so the
  reader's OS supplies the face today and it differs per platform. The
  two-weight rule holds either way: 800 for a heading and a button label, 400
  for everything else, nothing between. Ten sites already break that rule
  with an off-spec weight; this file's own entry below names each one.
  Deferred 2026-09-02 — we do not need Archivo yet. When it lands, self-host
  the woff2: the build-time CSP is `default-src 'self'` with no `font-src`
  (`packages/web/csp.ts:22`), so a self-hosted file needs no CSP change
  and no `frontend-security-headers` delta, while a Google Fonts link would
  need `style-src` and `font-src` additions plus that delta. It changes the
  type of every screen in all four areas, so it needs its own OpenSpec change,
  a browser check, and a `DESIGN.md` refresh.
- **Process-scoped permissions: the filter, the draft scope, and the
  `permissions` booleans.** A design pass on 2026-08-15 settled the shape;
  `ROADMAP.md` stage 40 carries it in full. The seam shipped 2026-08-15 as
  `process-scoped-permission-seam`, and the storage half shipped 2026-08-16
  as `process-scoped-permission-grants`. `can(actor, permission, processId,
  db)` and `requirePermission` sit in `src/auth/authorize.ts` over the
  `Permission` values the `authorization` spec lists: `publish`, `cancel`,
  `migrate`, `read` and `visibility`; `src/auth/grants.ts` holds the `permission_grants` table's SQL
  behind them, and three `system:admin`-gated routes administer a grant.
  Nobody was blocked by the seam alone, and no account gained or lost access
  the day storage landed: an installation that writes no grant row keeps
  every answer it had.

  Three pieces stayed open, each its own later OpenSpec change. Only the
  predicate form of the filter still is.

  The `scope=all` filter and the reporting aggregates turn a gate into a
  query predicate. That reaches `instance-query`, not `authorization`.

  Shape decided 2026-08-25, pulled forward by the instance-data-tables
  entry above, which depends on it. `Permission` gains a fourth member,
  `read`, with `ADMIN_ROLE` as its reserved short-circuit in the
  module-private `PERMISSION_ROLE`. `REPORTS_ROLE` stays what it is,
  "may use the reporting area", and does not become the short-circuit:
  area access and data scope are two questions, and one role answering
  both makes every later narrowing impossible. The three reporting
  aggregates (`handleReportingCycleTime`, `handleReportingBottleneck` and
  `handleReportingSla`, `src/http/reporting-routes.ts:161`, `:165` and
  `:169`) each already take a `processId`, so `requireRole(actor,
  REPORTS_ROLE)` there becomes the role plus `read` on that process.

  That file has grown since this was written. `instance-data-tables` put
  the saved-report routes beside the aggregates, so twelve handlers now
  gate on `REPORTS_ROLE`, not three. The report routes carry their own
  per-report `viewers`/`editors` check plus the process `read` grant, so
  they need no part of this migration. It stays scoped to the three
  aggregates above.

  Landed 2026-08-30 as `reporting-aggregate-read-permission`. The three
  aggregate routes now share `requireReportingAccess`
  (`src/http/reporting-routes.ts`), which runs `requireRole(actor,
  REPORTS_ROLE)` then `requirePermission(actor, "read", processId, db)`.

  The work is not the default. It is that a process-scoped grant cannot
  gate a query naming no process: `requireRole(actor, ADMIN_ROLE)` at
  `src/http/routes.ts:479` answers yes or no without one, and
  `requirePermission` needs one. Two answers exist.

  Keep it a gate, and
  `scope=all` without `ADMIN_ROLE` requires an explicit `processId`;
  that is cheap, and a report reads exactly one process, so it covers
  the case that pulled this forward. Or make it the predicate this
  paragraph originally named, restricting the result set to the granted
  processes. The first is built: with a `processId`, `src/http/routes.ts:476-477`
  runs the `read` gate, and without one `:479` keeps `ADMIN_ROLE`. The
  second waits for somebody asking for a list that spans processes, which
  nobody has. It is the one piece of this entry still open.

  A draft-scoped `"author"` permission would let an installation limit who
  sees and edits which draft. `drafts.process_id` is scopeable — it is the
  table's own key, named from `PUT /drafts/:processId`'s first save. That
  piece closed through the `process-access-roles` Developer list.

  The third piece closed 2026-08-19 as `scope-migration-plan-visibility`.
  The web areas reading `actor.roles` directly was framed as a gap across
  "the resource views," plural. An audit of every client-side role check in
  `packages/web` found it real in one place: the Studio Versions screen's
  "Plan migration" control. Publish and Cancel already rendered
  unconditionally and let the server's 403 carry the gate. `GET
  /drafts/:processId` now carries a `canPlanMigration` field, computed from
  the seam's own `can()`; the Versions screen reads it instead of a role.
  No general `permissions`-booleans framework landed — the audit found no
  second case that needed one.

  A directory group name is a principal, not a permission, and that decision
  is built, not pending: the identity provider is the authority on who
  someone is and which groups they hold, and the installation is the
  authority on what a group may do inside it. `claimToRoles`
  (`src/auth/jwt.ts:134`) passes an issuer's claim through verbatim, so
  `Actor.roles` needed no new shape. A grant maps a role string to a
  permission and a scope, `{ type: "process", config: { processId } }` the
  only type shipped. Encoding the scope into the grant's own name
  (`system:publish@proc_...`) was considered and dropped 2026-08-16: it would
  have inverted the split, making the directory admin the authority on this
  engine's own opaque ids, for an installation that never asked for it.
  `Actor.roles` stays a `string[]` of free text from either source;
  `auth_users.roles` stays a `TEXT[]`.

  `openspec/changes/archive/2026-08-27-process-read-permission/` has
  applied the `read` permission piece above: `src/auth/authorize.ts:85`'s
  `Permission` type now admits `read`, mapped to `ADMIN_ROLE`.
- **CEL-readable data-source results.** Runtime option-list resolution for
  `field.dataSource` is DONE (see `openspec/specs/data-source-resolution/`) — but `src/cel/check.ts`
  still registers a data source at no site (guards/output/transforms), so a CEL
  reference to one remains a publish error (`unknown variable`). Widening that is
  a separate, more consequential decision (an unresolvable reference there could
  only park a wait-state forever or throw mid-delivery); it stays deliberately
  out of scope until a concrete need for CEL-visible data-source values exists.

  Stage 29 tested that deferral and left it standing. `FieldDef.columnMapping`
  now writes a picked option's column attributes into ordinary catalog fields,
  before the transition commits, so a guard reads `data.<key>` as it always
  has. That is not a data source in the CEL context. The engine resolves the
  value, checks it against the target field's declared type, and writes it; CEL
  then reads a field, exactly as it does for a participant's own input. The
  unresolvable-reference hazard this row names never arises, because nothing
  CEL evaluates names a data source.
- **A data-source type whose resolution leaves the database.** Three types now
  ship: `"static"`, `"db.list"` and `"instance.query"` (see
  `openspec/specs/data-source-resolution/`). `"db.list"` reads two engine-owned tables;
  `"instance.query"` reads another process's instances through
  `queryInstances`. None leaves the engine's own Postgres, so none exercises
  a resolution deadline of its own — both reading types inherit the `Bun.sql`
  connection timeout, and `DataSourceHandlerDef.resolve` carries no deadline
  seam. The first type that reaches an outside service (e.g. an
  HTTP-backed data source) owns the timeout, cache and error semantics, which
  stay open questions not worth deciding speculatively. A deadline would widen
  `DataSourceContext`, the same additive move `heldValues` already made, so
  this is a deferral rather than a door that closes.
- **An assignment strategy whose resolution leaves the database.** Four
  strategies now ship: `"static"`, `"org.manager-of-starter"`, reading
  `auth_users.manager_user_id`, `"org.group-members"`, reading the
  `groups` store, and `"org.actor-from-field"`, reading the instance's own
  `data` and, for a `group_` value, that same store (see
  `openspec/specs/assignment-strategy-registry/`). None leaves the engine's own
  Postgres, so none exercises a network failure mode.
  The resolution deadline (`ASSIGNMENT_RESOLUTION_TIMEOUT_MS`, default 5000),
  the failure classification and the `assignment.unresolved` event all exist
  and already bound EVERY strategy. The first one reaching an outside
  directory inherits them rather than owning them. What it owns is its own
  retry and cache semantics, and whether a per-strategy deadline earns the
  granularity. A deferral, not a door that closes.

  This change closes the subprocess-return row-lock question: bounded by the
  deadline, not hoisted above the lock. A hoist needs an optimistic pre-read
  plus a sequence re-check. That re-check must still fall back to resolving
  under the lock when it fails. Hoisting makes the unbounded hold rarer
  without making it impossible. It also costs a second read of the parent
  row on every return delivery. Do not re-propose the hoist without a
  measurement showing the bounded hold is itself the problem.
- **The editor dock: three decisions that outlived it.** The dock shipped
  under `studio-editor-dock` (archived), and `studio-step-bench` deleted it.
  The process surface then replaced the edit screen under
  `studio-guided-surface`, so no strip stands below the tab body to hold a
  dock. Three decisions from that design pass outlive both the build log and
  the dock itself.
  - The Player stays rejected. Its reason was height, and a step form still
    needs more than a band gives. `screens/PlayerScreen.tsx` keeps its own
    route. Do not re-propose it as a tab without a design that answers the
    height.
  - Two candidates stay deferred, not rejected. Each one would be a tab on
    the process surface now, not a dock tab. A translation-coverage grid
    would map every `LocalizedText` against every locale and mark the gaps
    that the `baseLocale` invariant permits. A CEL scratchpad would evaluate
    an expression against the draft's field catalog through `cel/check`. The
    tab row is that list now, so neither one grew cheaper or dearer.
  - The process surface persists no per-author view state, deliberately. The
    open tab stands in the address; everything else lives in
    `ProcessSurface` component state, so it survives a selection change and
    resets on a reload. No view state claims a key in `saveState.layout`,
    and that blob is per-draft. One author's stored state would open for
    every author of the draft. A later "remember my view" requirement needs
    a per-author preference store, which no area has today.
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
- **The 21 failure renders outside the studio edit screen.**
  `packages/web/src` rendered 27 failure states with no alert role.
  `studio-publish-gate-and-report` fixed five, all in the edit screen's own
  chrome, and narrowed the `spa-error-reporting` requirement to that screen to
  match. `studio-checks-by-subject` fixed one more, the step page's child load
  error. The remaining 21 sit in the app, admin and reporting areas, on the
  studio's other screens, and in the panels the edit screen itself mounts. A
  later change sweeps them into the same `studio-error-banner` shape and widens
  that requirement back out. Deferred 2026-09-02: the sweep touches four areas
  and every one of their capability specs, and the measured defect sat on the
  publish path.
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
- **The hand-rolled router in `src/http/server.ts` reimplements
  `Bun.serve({ routes })`.** Finding 11 of the ponytail audit, verified at the
  code on 2026-09-10. The `Route` type sits at `src/http/server.ts:242`, `seg`
  at `:315` and `match` at `:348`. The OPTIONS branch at `:879-882` collects the
  allowed methods by filtering the same table. `Bun.serve` takes
  `{ fetch, port, maxRequestBodySize }` at `src/http/server.ts:981`, with no
  `routes` key. Two facts make the cut risky. `createServer` at `:567`
  returns the `fetch` function itself, and the test suite drives that return
  value directly. The per-request tenant resolve runs inside the dispatch
  path, at `:889-892`. The rewrite needs an OpenSpec change of its own; this
  entry records the finding and leaves its shape open.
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

  The dormant stamp also misses AA on a hovered row. Measured 2026-09-13 on
  the Versions screen's change list, it reads 4.51:1 at rest. On the ledger
  hover wash, `rgb(234, 233, 233)`, it reads 4.16:1. Every register row that
  carries a dormant stamp and washes on hover shares that gap. `DESIGN.md`
  pins `#726e6e`, so retuning the tone is a design change of its own.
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
- **The studio stays a desktop tool at phone width.** The owner decided
  this on 2026-09-13, as pick G2 of `studio-narrow-widths`. This entry
  replaces FORMS-15.
  - Measured that day at 400x800, before `forms-card-legend`, the Forms tab
    grid scrolled a 394px box over 1740px of cards. That change's final
    review put its two-line legend there at about 52px. The box then shrinks
    to about 342px.
  - Measured the same day, the process list table keeps its width at 480px
    and below. The page scrolls sideways to its action column. The audit of
    `process-list-create-once` found it.
  - Both stay: the studio targets a desktop, and the canvas and field matrix
    need the edit screen's fixed frame. A touch audience would reopen both.
  - This entry does not decide FORMS-18 in the Forms tab audits section. A
    200% zoom on a desktop window is no phone width.
- **SEC-5 (closed as `postgres-login-rate-limit`)**: see
  `docs/decisions-archive.md`.
- **Service operations bind by copy.** The owner decided this on 2026-12-17.
  Predictability outranks fix propagation.

  An operation describes one call to an outside service. It has three
  layers. The contract states inputs, outputs, their types and the outcomes.
  The implementation states the method, the path and the request template.
  It also states how a response maps to outputs and outcomes. The connection
  states the base URL, the credentials and the timeout.

  The studio keeps a library of operations. An author inserts one from the
  library. The contract and the implementation then sit in `ProcessBody` as
  a copy, and the engine never reads the library. The copy keeps the
  operation's id and version.

  So the `definitionHash` covers the whole outbound call. An exported body
  stays self-contained, and a hand-authored body can state the operation
  inline. The change that builds this decides one detail: the studio copies
  at insert, or the compile pass copies at publish.

  The connection stays outside the body. It is an operator object, and an
  operator can edit it without a publish. A token rotation or a new
  production URL must reach every process at once.

  A fix to an implementation reaches a running instance only through a new
  process version and a migration. The studio shows when the library holds
  a newer version than the copy. It offers to update every process that
  uses the operation.

  Rejected: a reference by id alone. A renamed output then writes nothing,
  and the instance waits at its wait-state with no error. A publish-time
  mapping check proves nothing about later runs. Two instances with one
  `definitionHash` could behave differently.

  Also rejected: a binding that pins the contract and floats the
  implementation, the way `latest-at-spawn` floats a subprocess child. It
  would let a fix reach running instances without a migration. The owner
  chose a deliberate publish for every change to an outbound call instead.
  The door stays open: a copied operation keeps its id and version, so a
  later change can read it as a pinned reference.

  Three parts come first. The `http.request` handler needs a CEL mapping
  from instance data into its URL and body (`src/handlers/http.ts`). A
  connection store replaces the `{ env }` header reference, the upgrade its
  `ponytail:` comment names. Each operation declares a response schema. The
  studio can then offer a picker for `Action.output`, and publish can
  type-check it. The CEL check registers `result` as `dyn` today
  (`src/cel/check.ts:142`).

  Open: whether a service call looks like a subprocess call in the studio.
  The contract would then take the shape of `ProcessContract`, and the
  subprocess mapping editor would serve both.

## Accepted risks (decided, nothing to build)

The owner accepted each finding below on 2026-09-23, unless its entry names
another date. Each has a reason and no build.

- **SEC-4: the session token lives in `localStorage`.** `browserStorage` reads
  the global at `packages/web/src/shell/session.ts:39`, `loadSession` reads
  the key at `:44`, and `persistSession` writes it at `:65`. Risk: any script
  running on the origin can read the bearer token. The review treats this as a
  decision rather than a defect: keep `localStorage` and record why, or move
  to a `Secure; HttpOnly; SameSite=Strict` cookie and pay a CSRF token on
  every mutating route. Either outcome belongs in an OpenSpec change.

  Accepted 2026-09-23 (change `decide-security-findings-before-1-0`): the
  built `index.html` sets `script-src 'self'` (`packages/web/csp.ts:23`).
  That blocks inline script and script from another origin. It does not
  block script that the app's own origin serves, such as a compromised
  bundled dependency.

  A bearer header is immune to CSRF. An integration authenticates with a
  bearer token anyway, so a cookie would add a second authentication path.
  That path needs a CSRF token on every mutating route. CORS would then run
  in credentials mode, and `CORS_ALLOWED_ORIGINS` loses the `*` value.

  A script that runs on the origin can read the token from `localStorage`
  and send it away. The attacker can then replay it from anywhere until it
  expires, up to eight hours (`TOKEN_LIFETIME_HOURS`,
  `src/auth/login.ts:25`). An `HttpOnly` cookie would stop that theft. It
  would still let such a script misuse the open session. The owner accepted
  this residual risk on 2026-09-23.
- **SEC-8: attachment `contentType` is caller-supplied and echoed on
  download.** The upload schema at `src/http/routes.ts:113` constrains it to
  `MIME_TOKEN_PAIR` (`:112`), and the download handler at `:394` returns it
  as `Content-Type` through `toBinaryResponse` (`src/http/server.ts:209`).
  Every binary response carries `X-Content-Type-Options: nosniff`, and
  `BINARY_ROUTES` gives this route `Content-Disposition: attachment`, so a
  stored `text/html` downloads rather than renders. Risk (Low): a later change that drops one of those layers turns a
  stored file into rendered content. The review's optional fix is an
  allowlist of upload types in place of the shape regex.

  Accepted 2026-09-23 (change `decide-security-findings-before-1-0`): three
  layers stop a stored file from rendering, starting with the download
  route's own bearer-header requirement, so a plain link cannot open it.
  The API response carries `X-Content-Type-Options: nosniff` and
  `Content-Disposition: attachment` (`src/http/server.ts:209-222`), guarded
  by `test/http-disposition.test.ts`. The SPA fetches the file and saves it
  through `<a download>`
  (`packages/web/src/areas/app/screens/TaskScreen.tsx:404-410`) and revokes
  the blob URL right after the click. The SPA's own CSP does not reach the
  download response. An allowlist would turn each new file type into a
  configuration change instead. Residual risk: the
  saved blob carries the caller's type and the app's origin, and a later
  inline preview of it would render stored HTML there and reopen SEC-8.
- **SEC-10: development defaults.**
  The Pod spec `scripts/dev-pod.sh` generates sets `ALLOW_INSECURE_DEV_AUTH`
  to `"1"` and `POSTGRES_PASSWORD` to `postgres`. Both serve a disposable
  local stack, the server prints `AUTH DISABLED` at startup
  (`src/http/server.ts:417`) whenever the first applies, and the production
  image in `deploy/engine.Dockerfile` inherits neither. Risk (Informational): a pod
  played from the generated spec outside the devcontainer runs with auth
  disabled. The review recorded it for completeness and recommends nothing.

  Accepted 2026-09-23 (change `decide-security-findings-before-1-0`): the
  production image inherits neither default. The server prints
  `AUTH DISABLED` at startup whenever the first one applies. Nothing reports
  the second.
- **WRITE-1 remainder: a revoked starter's write tells whether the instance runs.**
  On a running instance, a revoked starter's cancel or assignment-less submit
  succeeds. The same call on a finished instance answers 403. The pair of
  answers tells the caller whether the instance runs. It never tells the
  caller the status.

  Accepted 2026-12-18 (change `close-write-path-authorization-gaps`): a
  revocation narrows reads alone, by design (`instance-visibility-set`). A
  starter keeps the write authority the instance's own rules grant them.
  This was the difference WRITE-1 left.

## Open from the 2026-08-18 code review (each needs its own OpenSpec change)

<!-- antislop: allow trailing-negation -->
<!-- "Decided, not yet built" quotes an existing section heading verbatim. -->
Four items on the Prioritized Action List of
[`openspec/changes/archive/2026-08-18-code-review-record/CODE_REVIEW.md`](../openspec/changes/archive/2026-08-18-code-review-record/CODE_REVIEW.md)
stood open. CQ-1, ARCH-1 and TEST-1 are resolved, and DEP-1 stays open.
SEC-1 closed 2026-09-23 as `add-publish-cycle-check-and-cel-deadline`; see
`docs/decisions-archive.md`.
Each was re-checked against the tree on 2026-09-09. That review holds the
reasoning and the recommended fix. The owner decided the other five on
2026-09-23. See "Decided, not yet built" and "Accepted risks" above. This
section records that nothing else tracks the one still open.

- **DEP-1: CI runs no SAST and no secret scanning.**
  `.github/workflows/check.yml` is the only workflow, and it holds no CodeQL
  or `gitleaks` job. Dependabot covers version drift alone
  (`.github/dependabot.yml`). Risk: a committed credential or a code-level
  pattern reaches `main` unflagged. CodeQL is free for a public repository and
  adds one job.

<!-- antislop: allow trailing-negation -->
<!-- "Decided, not yet built" quotes an existing section heading verbatim. -->
The five findings below never reached the list above. Four are Low and one
was Informational, DEP-2, now resolved. SEC-7 closed 2026-09-23 as
`add-publish-cycle-check-and-cel-deadline`; see `docs/decisions-archive.md`.
Each was re-checked against the tree on 2026-09-10, and each entry carries
the anchor that holds today. The owner decided the other three on
2026-09-23. See "Decided, not yet built" and "Accepted risks" above. The
four Low ones stay open.
- **ARCH-2: `BINARY_ROUTES` is a hand-kept ledger.** The
  list sits at `src/http/server.ts:281`, and `test/http-disposition.test.ts`
  drives every declared entry. TEST-1 above covers the review's second
  ledger, the per-handler role checks. Risk (Low, narrowed): a binary route added and never
  declared ships without `Content-Disposition`, and no test notices. That
  one case is all that remains of the finding.
- **CQ-2: doc comments duplicate facts held elsewhere.** The header of
  `src/auth/authorize.ts` states which role admits which route at `:30-61`,
  while the route table in `src/http/server.ts` and each handler's own check
  are where that is true. Risk (Low): a rename in `src/http/server.ts` leaves
  the header wrong, and no gate covers it. The review's fix is to name where
  the route table lives instead of restating it.

  The `docs/current-state.md` half of this finding is closed. It used to
  repeat the same shape by listing exported symbols by hand. The change
  `trim-docs-weight` closes it: the file is now an index that names no
  exported symbol, so a rename breaks nothing there.
- **PERF-1: fixed 500 ms polling per tenant.** `src/engine/host.ts:384`
  runs `pollForever` for the outbox drain on a 500 ms loop wrapped in
  `eachTenant`, with the resolution and timer sweeps beside it at `:385` and
  `:386`. Risk (Low): at many tenants each cycle issues work proportional to tenant
  count whether or not any tenant holds a pending row. The review names a
  Postgres `LISTEN`/`NOTIFY` wake-up or one cross-tenant claim query as the
  replacement, once tenancy grows past a handful.
- **PERF-2: one query per refused permission check.** `can()` at
  `src/auth/authorize.ts:126` short-circuits on the global role before any
  query, so the common paths cost nothing. Risk (Low): a burst of refused requests
  from one actor issues one grant query each. The review calls it documented
  and correctly bounded, and recommends nothing.

## Open from the 2026-09-11 design audits (one OpenSpec change per screen)

Three changes ran `/impeccable critique` and `/impeccable audit` on 2026-09-11.
They are `steps-rail-rows-drop-summary-line` on the Studio Steps tab,
`destructive-buttons-show-the-accent` on the admin instance screen, and
`tighter-canvas-bar` on the Studio Canvas tab. Their browser walks found the
rest. Every item below sits outside the change that found it, and each was
recorded rather than fixed. The RAIL tags are local to this section.

- **RAIL-2: the reorder control is 26px wide.** `studio-steps-rail-drag-reorder`
  replaced the move buttons with one drag grip, in the `grip` style of
  `StepsRail.tsx`. That style pads an 18px icon by 4px on each side, the
  same sum the old `move` style used, and its declared 24px `minWidth`/
  `minHeight` floor never binds against that larger sum. Risk (Low), carried
  over unchanged: that width clears the 24px minimum target and misses the
  44px enhanced one.
- **RAIL-5: the issue badge marks severity by colour alone.** A blocker takes
  the refusal ink and an advisory the muted ink, in `StepsRail.tsx`. The
  label behind the count omits the severity. Risk (Medium): colour is the
  only carrier, which WCAG 1.4.1 refuses.
- **Nothing announces a canvas removal.** `deleteSelection`
  (`packages/web/src/areas/studio/screens/EditScreen.tsx:818`) clears the
  selection and says nothing. Risk: a screen-reader user hears no result after
  a removal (WCAG 4.1.3). The fix announces the removal in a polite live
  region. The canvas already holds one such region, which a removal can reuse.

  The focus half closed: `confirmRemoveSelection` (`:844-849`) now sets the
  pending focus on the open tab, so focus no longer drops to `<body>`.
- **The canvas node's focus ring draws dashed.** `nodeFocusRing` sets
  `stroke-dasharray: 5 4` (`packages/web/src/areas/studio/canvas/CanvasView.tsx:256`),
  while `design-language.md` asks for a solid 2px ring. Found in the
  `studio-canvas-keyboard-access` browser walk. The style predates that change.
  Risk: a dashed ring reads as not there yet.
- **A drop's refusal box sits at the release point.** It covers the target
  step's label while shown (`CanvasView.tsx`, the call in the drop handler).
  The `C` key's refusal hangs from the source step. Found in the
  `studio-canvas-keyboard-access` browser walk. The fix passes the source
  step's top centre for both.
- **The canvas bar's caret menu ignores the arrow keys.** The panel carries
  `role="menu"` (`packages/web/src/areas/studio/canvas/CanvasBar.tsx:399`), and
  ArrowDown leaves focus on its trigger. Risk: a screen reader announces a menu
  whose keys answer nothing (WCAG 4.1.2).
- **No key takes a selected step out of the draft.** Delete and Backspace on a
  selected node do nothing (`canvas/CanvasView.tsx`). A removal needs the
  pointer, or a Tab back to the canvas bar's own control.
- **CANVAS-1: at 400px the canvas clips the Arrange ring by 2px.** The
  canvas's own toolbar sits 8px inside the canvas, in one row that never
  wraps (`canvas/CanvasView.tsx:136`). The canvas clips at its padding edge,
  with `overflow: clip` (`:126`). Measured 2026-09-24 at 400x800: Fit to
  view, Rounded corners and Arrange fill the row, and Arrange's ring runs
  2px past the right edge. The canvas scrolls nothing, so the scroll-box
  rule of `studio-focus-ring-clipping` does not reach it. Risk (Low): the
  ring loses 2px on one side and still meets WCAG 2.4.7.
- **A field's border reads 1.32:1 in light and 1.64:1 in dark.** The 1px
  hairline sits at `packages/web/src/shell/global.css:70`. WCAG 1.4.11 asks 3:1
  of a boundary that identifies a control. `DESIGN.md`'s Inputs / Fields entry
  sets that hairline, so the call belongs to the design language.
- **Every `.btn` stands 36 to 37px tall, under the 44px touch target.** Its
  padding sits at `packages/web/src/shell/tokens.css:158`. The studio serves a
  desktop audience, so this one waits on a touch one.
- **`createStep.ts` calls the canvas add controls "the palette".** The retired
  word sits at `packages/web/src/areas/studio/draft/createStep.ts:9`.
  `.claude/rules/ui-glossary.md` keeps *palette* for the form editor's field
  list alone.
- **Cancel instance commits on one press, touches Refresh, and drops focus.**
  `doCancel` (`packages/web/src/areas/admin/screens/InstanceScreen.tsx:250`)
  asks nothing, while `doRedact` at `:262` confirms first. Cancel instance also
  ends where Refresh begins, a 0px gap that reads as one segmented control. The
  press disables the focused button, which the refresh then unmounts (`:357`),
  so focus drops to the document. Risk: one stray press cancels a running case.
- **The accent carries two meanings on the instance screen.** The RUNNING
  stamp's 2px outline and Cancel instance's 1px outline sit about 110px apart.
  `DESIGN.md`'s Stamp Rule and its Destructive entry each ask for theirs, so
  the tension sits in `DESIGN.md` itself.
- **`.btn-ghost` text falls under 4.5:1 on its own washes.** The field
  catalog's Remove field trigger carries it
  (`packages/web/src/areas/studio/panels/FieldCatalogPanel.tsx:1479`). Its
  accent text reads 4.53:1 at rest, 3.90:1 hovered and 3.45:1 pressed, in
  light. `destructive-buttons-show-the-accent` cleared the same shortfall for
  `.btn-destructive` with `--color-accent-on-muted`, and this one wants the
  same treatment. The dialogs' Cancel left the class with
  `studio-one-dialog-form`.
- **The field catalog's Remove field trigger has no destructive treatment.**
  `packages/web/src/areas/studio/panels/FieldCatalogPanel.tsx:1479` renders
  `btn btn-ghost` and opens `RemoveFieldDialog` instead. `DESIGN.md` asks that
  a destructive action stay outlined in the accent. The field catalog's
  trigger also reads "Remove field" on every entity, group included; its own
  dialog a moment later reads "Remove the group".

  Resolved in part by `studio-step-accordion`: Remove this step now draws
  outlined in the accent (`btn btn-secondary btn-destructive`,
  `packages/web/src/areas/studio/panels/StepPage.tsx:1106`) and opens
  `RemoveStepDialog` first. The field catalog's Remove field trigger stays open.
- **A span-1 card's label collapses to zero width in a two-column form.**
  Measured at 1440x900 on the form editor canvas: `cost_center` draws eleven
  letters down one column. The member row spends about 315px on Move up, Move
  down and Remove, which leaves the card 51px. Any span-1 card in a two-column
  form collapses, inside a group or not.
- **Creating a draft takes tens of seconds and shows no progress.** One
  measurement read 56.9s on the seeded `purchase_requisition` v3. Another
  watched eight `GET /drafts/<id>` polls answer 404 over 7.5s. The button
  disables for that whole wait, but nothing signals how much longer it runs.
- **Browser-check entries name retired UI.** Twelve lines of
  `docs/browser-checks.md`, from `:152` to `:3144`, still name the
  configuration pane or the ribbon bar.
  `.claude/rules/ui-glossary.md` retired both words with the process surface.
- **STEP-1: at 1280px a condition row's × remove control wraps onto its own
  line.** The overflow half closed: the "Only if" fieldset sets
  `minInlineSize: 0` (`panels/PathsPanel.tsx:162-164`). The history follows.
  The
  critique of `authoring-command-ink-advisory-role` measured it on
  2026-09-14. The IT Offboarding draft's first path had a condition row.
  - The "Only if" fieldset keeps the default `min-inline-size: min-content`
    (`panels/PathsPanel.tsx:332`). The row's field select takes its longest
    option's width, 647px (`panels/shared/ConditionBuilder.tsx:313`). The
    fieldset then ends at x=1028, past the Path to section's edge at x=863.
  - The On exit section covers the row's last 107px, its remove control
    included. At 1600px the row fits.
  - Risk (Medium): a pointer cannot reach the row's remove control at 1280px,
    and the dashed box runs under another section.
  - Measured again on 2026-11-02, after `studio-condition-builder-expansion`.
    At 1280px the operand select renders about 380px wide, and the row no
    longer overflows its column. In the 806px step column the × remove
    control wraps onto its own line at 1280px and at 1440px.
- **STEP-2: an empty condition row's hint links to no control.** The value
  input carries a placeholder and no `aria-describedby`
  (`panels/shared/ConditionBuilder.tsx:242`). Only the rows' list takes one
  (`:512`). Risk (Low): a screen reader may not read the hint with the input
  (WCAG 1.3.1). Unverified with a screen reader since the 2026-09-14 walk.

  The label half closed: one `<div>`, not a `<label>`, now holds the guard
  hint and the builder (`panels/PathsPanel.tsx:342-353`), so a click on the
  hint adds no row and the builder's buttons keep their own names.
- **STEP-3: three literal sizes sit off the type ramp.** The detector flagged
  them on 2026-09-14. The step page's `hint` sets written text at 0.8rem
  (`panels/StepPage.tsx:207`). A condition row's remove glyph sets 1.1rem
  (`panels/shared/ConditionBuilder.tsx:150`). The header bar's name sets 1rem,
  where the Headline role asks 1.25rem (`panels/ProcessHeaderBar.tsx:85`).
  - Four more flags on the step page mark mono machine values at 0.8rem.
    The Hierarchy in `DESIGN.md` allows that size for them.
  - Risk (Low): type drifts outside the roles `DESIGN.md` names.
- **STEP-5: a step's description takes a one-line input.** The masthead's
  description uses `LocalizedTextInput` (`panels/StepPage.tsx:1144`), which
  renders an `<input>`. Measured 2026-09-24 at 1300x900, IT Offboarding's
  first step holds an 857-character description. The 944px input shows
  about a sixth of it. Risk (Low): the author edits a paragraph through a
  slot one line tall.

## Open from the 2026-09-13 Fields tab audits (one OpenSpec change per screen)

The change `group-child-own-editor` ran a final code review, browser walks,
`/impeccable critique` and `/impeccable audit` on the Studio Fields tab on
2026-09-13. They found FIELDS-2 to FIELDS-14, and the change
`visually-hidden-text-page-bounds` fixed FIELDS-2. The change
`remove-field-takes-its-references` added FIELDS-15 to FIELDS-24 on the same
day, from its design, reviews, browser walks and audits. Every item below
sits outside the change that found it, and this section records it in place
of a fix. The `FIELDS-n` tags are local to this section; paths under
`panels/`, `draft/` and `screens/` start at `packages/web/src/areas/studio/`.

- **FIELDS-3: below 64rem a short window leaves the editor a strip.** The
  rail stacks above the editor, capped at 20rem (`panels/EntityTabs.tsx:90`).
  Measured 2026-09-13: the editor pane stands 105px tall at 900x720, and 18px
  at 420x720 with its heading cut off. Measured 2026-09-26 at 400x800, "+ Add
  field" raises the structural banner (CHECKS-20), and the pane shrinks to 8px. The new
  label input and its ring, 42px, then clip at both edges. No 2px rule
  separates the two scroll regions: the rail drops its right-hand border
  there (`:87`). Risk (Medium): the rail keeps its 20rem and the editor gets
  what remains.

  A placed check no longer raises the banner.
- **FIELDS-5: the Validation disclosure takes its count as its name.** Its
  `<summary>` prints `({carried.length})` alone
  (`panels/shared/FieldValidationEditor.tsx:77`). With no validation key
  carried, its accessible name reads "(0)". Risk (Low): a screen reader hears
  a bare count (WCAG 2.4.6).
- **FIELDS-6: the entity rail is a flat list of tab stops.** IT Offboarding's
  rail holds 51 entries plus "+ Add field". That makes 52 tab stops, with no
  arrow keys and no filter. Its landmark is a `nav` named "Editors"
  (`panelsScreen.railLabel`, `packages/web/src/i18n/catalogs/studio.ts:727`).
  An entry's check badge reads "1 issues" for one check
  (`panels/EntityTabs.tsx:338`), from the key `panelsScreen.issueMark`
  (`packages/web/src/i18n/catalogs/studio.ts:730`). Risk (Low): a keyboard
  user presses Tab up to 52 times to cross the rail.
- **FIELDS-7: the Fields tab's headings and checks lack structure.** The
  outline jumps from the header bar's `h1` to the field's `h3`. They sit at
  `panels/ProcessHeaderBar.tsx:856` and `panels/FieldCatalogPanel.tsx:1205`,
  with zone headings at `h4` (`:599`). A zone's check list (`:602`) sits above
  its controls, and neither `aria-invalid` nor `aria-describedby` ties a check
  to its control. The zone heading marks a check by colour alone (`:267`,
  `:599`). Risk (Medium): the heading levels skip, a check names no control,
  and colour alone marks a zone (WCAG 1.3.1 and 1.4.1).

  Since `forms-card-legend`, the Forms tab's card labels stand at `h2` under
  the header bar's `h1`. The repair matches that level or moves them with it.
- **FIELDS-9: a group's More still holds controls a group cannot use.** The
  field card shows a group the Default value and Validation parts, and a
  disabled Technical checkbox, all inside More
  (`panels/FieldCatalogPanel.tsx:1422-1433`). Risk (Low): a group offers
  three controls that do nothing for it.

  The group's own section looks the same for 18 fields and for none. Its one
  button reads "+ Add field to this group" (`:1336-1338`): it names no group,
  and a screen reader reads the "+". The 2026-09-13 walk also found that a
  nested field's editor names its group only in the move control's value;
  that part is unverified since.

  The larger half closed with the field card: a group no longer shows "Where
  values come from", "Show on the map" or the Read by section, and its "Fields
  inside this group" section stands before More (`:1334`). The rest needs the
  owner's call. The Non-Goals of `group-child-own-editor` keep "Validation"
  on a group's editor
  (`openspec/changes/archive/2026-09-13-group-child-own-editor/design.md:94`).
- **FIELDS-10: the field editor's type drifts from `DESIGN.md`.** Measured
  2026-09-13, the field's `h3` computes weight 700, where `DESIGN.md:324`
  allows 800 and 400. Its `panelHeading` style
  (`panels/FieldCatalogPanel.tsx:87`) sets no weight. Field labels compute
  14.4px, sentence case, in ink (`:102`), where the Label role is 11px
  uppercase tracked slate (`DESIGN.md:340`). Zone headings compute 14.4px at
  800 in ink (`panels/FieldCatalogPanel.tsx:257`), and none takes the Title
  role (`DESIGN.md:334`). The Remove field button
  (`panels/FieldCatalogPanel.tsx:1479`) is an accent ghost
  (`packages/web/src/shell/tokens.css:221`), and its text starts 5px right of
  the column's flush-left edge. Risk (Low): the field editor sets type outside
  the roles `DESIGN.md` names.
- **FIELDS-11: a nested plugin-typed field's length check lands on another field.**
  The engine's `collectPluginTypeSites` (`src/schema/compile.ts:715`) locates
  it as `fields[i].type.type`. There `i` is the flat `collectFieldsDeep` index
  (`:727`, over `src/schema/definition.ts:379`). The studio's `resolveLoc`
  (`draft/issues.ts:113`) reads `fields[i]` as a top-level index and follows
  `fields[i].fields[j]` chains (`:147`). The compile pass's other field-tree
  checks write that chain through `walkFieldsIndexed`
  (`src/schema/compile.ts:223`). Risk (Low): the check shows on an unrelated
  field or on the process. The fix touches `src/`.
- **FIELDS-14: `FieldsTab` walks the field tree once per rail entry.** Each
  call of `FieldsTab` walks the whole tree twice, in `flattenRailFields` and
  `flattenDraftFields` (`panels/EntityTabs.tsx:395`, `:396`). Each rail entry
  then walks it once more through `parentIdOf` (`:676`,
  `panels/fieldCatalogLogic.ts:494`), top-level entries included. Each entry
  also scans the whole check list for its badge count
  (`panels/EntityTabs.tsx:666`, `draft/panel-rail.ts:46`). For N entries
  that makes N + 2 tree walks and N scans of the check list. Risk
  (Informational): the cost grows with the square of the catalog's size and
  stays harmless at 51 entries.
- **FIELDS-16: two check messages call a removed field present.** A removal
  leaves a kept `org.actor-from-field` assignment setting that names the
  removed id, since `fieldRemovalReach` only counts a plugin setting
  (`draft/field-removal.ts`, the `pluginSettings` kind).
  `checkActorFromFieldReference` (`src/schema/compile.ts:524`) then reports
  the field as one that `does not declare format: "person"` (`:540`),
  wording that still assumes the field exists. A stored dangling view entry
  — the shape an unfixed field removal once left — reaches
  `checkViewGroupReferences`'s third clause (`src/schema/compile.ts:1015`)
  the same way. With no catalog parent left for the id, the check reports
  `the catalog holds this field at the top level` (`:1031`), naming a field
  the catalog no longer holds. Risk (Medium): both messages read as a field
  to fix, when the field is already gone.
- **FIELDS-17: two kept settings fail no check the draft ever runs.** A
  removal leaves a `valueFromField` or `instanceIdField` value that names a
  removed id, since both are plugin-config settings `fieldRemovalReach` only
  counts. `checkInstanceQueryValueFromField` (`src/engine/definitions.ts:228`)
  and `validateInstanceTransitionReferences` (`:424`) reject an unresolved
  one, but only `publishBody` calls them. The studio's own checks rail,
  `draft/validation.ts::runValidation` (`:84`), calls `validateStructure` and
  `validateReferences` alone, so neither check runs before publish. Risk
  (Medium): an author sees no warning from the checks rail before publish.
- **FIELDS-19: a label holding a `$` pattern breaks a sentence that fills
  it.** A string replacement to `String.prototype.replace` expands `$&`, `$$`,
  `$'` and `` $` `` instead of inserting the label as literal text. A label
  reading `Cost $&` turns into the literal text `Cost {field}` inside the
  rendered sentence. This change fixed the removal sentences. Both
  `removalAnnouncement` (`panels/fieldCatalogLogic.ts:589`) and the removal
  dialog's heading (`panels/RemoveFieldDialog.tsx:47`) pass a replacer
  function, `() => label`.

  The `packages/form-ui` site now passes a replacer too, in one pass:
  `tabSwitchAnnouncement` (`packages/form-ui/src/tabs.ts`), fixed by
  `fix-form-ui-empty-values`. The count below covers `packages/web/src` alone.

  Measured 2026-09-13, `packages/web/src` holds 54 `.replace("{` calls in 15
  files. Twelve pass a replacer function: the five removal fills, and seven in
  `panels/ChangeList.tsx`, `panels/ChangesView.tsx` and
  `screens/VersionsScreen.tsx`. The other 42 pass a string, in 10 files. Six
  calls split across lines, and two lines carry two calls each:
  `EntityTabs.tsx`'s move sentences (`:570`, `:571`). The grep
  `git grep -n '\.replace("{' -- packages/web/src` therefore matches 46 lines.

  Two helpers build the placeholder in a template literal, which that grep
  misses. The admin area's `tFill`
  (`packages/web/src/areas/admin/catalog.ts:17`) passes a string to
  `replaceAll`. The helper `fill` (`draft/changeSet.ts:172`) passes a replacer
  function. Risk (Low): one replacer function closes every site that still
  passes a string: `.replace("{field}", () => label)`.
- **FIELDS-20: a second identical move announces nothing.** `moveField`
  (`panels/EntityTabs.tsx:617`) writes its sentence straight into the shared
  live region (`:635`), a pattern that predates this change. `removeField`
  (`:591`) empties the region first and writes on the next animation frame
  instead. That step matters when one removal sentence repeats, since two
  different sentences announce without it. Two unnamed fields moved into the
  same group, one after another, still produce one sentence twice: the live
  region's text never changes, so a screen reader announces the first move
  and stays silent on the second. Risk (Low): one shared writer, emptying the
  region first, closes the gap for both sentences.
- **FIELDS-23: removing a group's last field leaves an empty group card.**
  Removing "Access Excel updated or prepared" on IT Offboarding left its
  group, "Permissions", with no field on 4 step forms. Its "How it will
  look" preview is an empty box, the Forms tab shows the same empty card,
  and Checks reads 0. Neither the dialog nor the announcement mentions the
  group. Risk (Medium): a participant meets an empty section after publish,
  with no signal to the author beforehand.

  Name the routes: count the emptied group as reach, with its own row and
  note, or add an advisory check for a step that shows a group with no
  field. Either needs a `studio-app` change.
- **FIELDS-24: Remove field sits flush against "+ Add field".** Measured at
  1440x900: Remove field `[344, 802, 101×37]`, "+ Add field"
  `[344, 839, 109×37]`, 0px apart; `panels/FieldCatalogPanel.tsx:283-293`
  draws the 2px rule above Remove field only. A field with no reach leaves
  on one press (`panels/EntityTabs.tsx:482-485`), and a freshly added field
  always has no reach. A double click removes a field, then opens the
  neighbour field's Data source select. Risk (Medium): a press meant for
  "+ Add field" can remove the field just configured, with no undo.

  Name the fix: separate the two commands, with spacing and a rule between
  them, or move Remove field into the field's own heading row.
- **FIELDS-28: the lock shows no notice while the base version loads or
  fails.** Until the base version body has loaded, a field with a non-empty
  key counts as published, so the label no longer sets its key. The notice
  needs a confirmed publication, so it shows nothing. A failed fetch keeps
  that state, and the error is swallowed. A new field in a draft with a base
  version then derives `a` from the first letter and freezes. The empty-key
  case still derives. Risk (Low): the key stops following the label with no
  message.

  Upgrade entry: surface the fetch state from
  `packages/web/src/areas/studio/draft/publishedFields.tsx` and show a loading
  or error sentence.

## Open from the 2026-09-13 Changes tab audit (one OpenSpec change per screen)

The change `changes-tab-entity-change-list` ran browser walks,
`/impeccable critique`, `/impeccable audit` and `web-design-guidelines` on
the Studio Changes tab and the Versions screen on 2026-09-13. Every item
below predates that change or belongs to another component. The `CHANGES-n`
tags are local to this section; paths under `panels/` and `screens/` start at
`packages/web/src/areas/studio/`.

- **CHANGES-3: the Versions screen scrolls sideways at 400px.** Its six-column
  table sits in no scroll box of its own (`screens/VersionsScreen.tsx`).
  Measured 2026-09-13 at 400px, the table reached x=441 and the page scrolled
  41px.

  The hash column prints a machine value in the written face. Most of
  the screen's text skips the studio catalog. That covers the heading, the
  back link, the column headers and the three commands under the table. It
  also covers Export and the loading, empty and no-difference lines. Risk
  (Medium): the page scrolls sideways, and a UI-string override cannot reach
  those strings.
- **CHANGES-4: no studio waiting line reaches a screen reader.** Each one is a
  plain paragraph with no live region. The Versions screen's two sit at
  `screens/VersionsScreen.tsx:301` and `:382`. The Changes tab and its
  `panels/ChangesView.tsx` retired with the six-tab row. The process surface, the
  Processes screen, the Tools screen and the migration plan screen draw
  theirs the same way. Risk (Low): a screen reader hears nothing while a
  body loads (WCAG 4.1.3).
- **CHANGES-6: the participant Task screen scrolls sideways at 400px.** The
  `visually-hidden-text-page-bounds` audit met it on the app area's Task
  screen. Its claim row sets `display: "flex"` with no `flexWrap`
  (`packages/web/src/areas/app/screens/TaskScreen.tsx:113`,
  `styles.taskActions`). A claimed step fills that row with Release, the
  delegate input, Delegate to, Save and Discard case.

  Measured 2026-09-13 at 400x800 on `purchase_requisition`'s Finance Review,
  Save ended at x=463 and Discard case at x=554. The page scrolled 154px
  sideways. Risk (Medium): a participant on a phone scrolls sideways to reach
  Save and Discard case.

## Open from the field-matrix-fill-height browser check (one OpenSpec change per screen)

The browser check for `field-matrix-fill-height` found two pre-existing
defects. That check is task group 3 in the change's archived `tasks.md`, and
`docs/browser-checks.md` keeps its steps. Neither defect is caused or worsened
by that change. The MATRIX tags are local to this section.

- **MATRIX-1: a short window traps the wheel below the tab body's end.**
  Measured 2026-09-13 at 1440x600, with the tab body scrolled to its end at
  scrollTop 156. Four wheel-ups over the grid's centre left the tab body at
  scrollTop 156. The grid's `overscroll-behavior: contain` stops the chain
  there, and no tab body area is left to wheel on. Shift+Tab still reaches
  the toolbar.
  - Not caused by `field-matrix-fill-height`. The old 32rem cap already
    trapped the tab body below a 753.5px window. The 24rem floor lowers
    that threshold to about 625.5px, narrowing the trap window instead of
    widening it.
  - A grid shorter than the floor has left blank tab body under its frame
    since `field-matrix-short-grid-frame`. A wheel there scrolls the tab
    body. On 2026-09-13, `laptop_inventory` at 1440x600 had the tab body at
    scrollTop 156. One wheel-up of 300 below its frame took scrollTop to 0,
    and three more held it there. A grid of 24rem or more still traps the
    wheel: `it_offboarding` held scrollTop 156 through four wheel-ups.
  - The same run used headed Chrome with classic 15px scrollbars. The tab
    body's own scrollbar stays a wheel and drag target there. On
    `it_offboarding` at 1440x600, two wheel-ups of 60 over it took scrollTop
    from 156 to 96, then 36. An 80px drag of its thumb took scrollTop from
    156 to 29.
  - A grid under 384px that also overflows sideways stays unmeasured, since
    `overscroll-behavior: contain` covers both axes.
  - Risk (Low): a keyboard user recovers with Shift+Tab. A mouse-only user
    under a 626px window needs the tab body's own scrollbar instead.
  - Fix: its own `/impeccable adapt` change.
- **MATRIX-2: the sticky field header column lets cell content show
  through on a sideways scroll.** Measured 2026-09-13 at 1280x900,
  scrollLeft 87. Letters of the first step header show at the corner's
  right edge. A first-cell checkbox paints over the `access_exc...` row
  header.
  - Not caused by this change. The row header computes `z-index: auto`
    against the corner's `zIndex: 3`. This change touched no width or
    stacking rule.
  - Risk (Low): a sideways scroll briefly shows a cell's content through a
    sticky header.

## Open from the 2026-09-13 Forms tab audits (one OpenSpec change per screen)

The change `forms-tab-form-strip` (PR #109) ran a final code review, a browser
check, `/impeccable critique` and `/impeccable audit` on the Studio Forms tab
on 2026-09-13. The browser check ran on the IT Offboarding draft at 1100x876.
Every item below sits outside that change, and this section records it in
place of a fix. The `FORMS-n` tags are local to this section; paths under
`panels/` and `screens/` start at `packages/web/src/areas/studio/`.

The owner answered three questions on 2026-09-13, on a mockup built from
IT Offboarding's real rows (`forms-tab-card-clarity`). Each card's open
control now carries `aria-labelledby`, joining its own id to the card's
heading's. Its accessible name therefore states the step. An empty card's
foot holds the control alone, and "No fields yet" stands once, in the
miniature's place. The card's count now excludes a group entry, stating
only the marks the miniature draws. The required count stands beside it.

- **FORMS-18: at 200% zoom the grid shows less than one card.** A 1100x876
  window at 200% zoom lays out at 550x438 CSS px. Measured 2026-09-13 at that
  size, the tab body stood 118px tall and the grid 94px. The header bar takes
  three rows above it, and the legend keeps 24px. Risk (Low): a reader with
  low vision scrolls a box shorter than one card. The fix belongs to the fixed
  frame every tab of the process surface shares.
- **FORMS-20: at 400px the form editor squeezes its canvas to 118px.** The
  field list keeps its column beside the canvas
  (`screens/FormEditorScreen.tsx`). Measured 2026-09-24 at 400x800 on
  "Submit the Exit Notification": the canvas pane scrolls 70px sideways. The
  form tab strip inside it stands 86px wide and shows about one tab. Risk (Medium): an author on a narrow window edits a form through a
  slot 118px wide.
- **FORMS-21: the form tab strip's open-tab mark sits clear of its own
  divider.** `FormTabStrip.tsx`'s `tabSelected` draws an inset shadow, `inset
  0 -2px 0` in the accent (`:80-83`). The strip's own `row` pads its block
  axis by `focus.reach`, 4px (`:36`, `studio-focus-ring-clipping`), so the
  mark sits 4px clear of the row's 2px bottom divider (`:41-43`) rather than
  flush on it. `studio-focus-ring-clipping` moved the process tab row's own
  open-tab mark to a `::after` bar flush on its divider (`ROW-1`), so the
  studio's two tab strips now draw the open-tab mark two different ways.
  This is a code reading; no browser run has confirmed it. Risk (Low): an
  author sees one selection mark on the tab row and a different one on the
  form tab strip below it.

## Open from the authoring-command-ink-advisory-role review (one OpenSpec change per screen)

The change `authoring-command-ink-advisory-role` ran its review on 2026-09-13,
and this section records what that review found outside the change. The TONE
tags are local to this section. Paths under `panels/` and `screens/` start at
`packages/web/src/areas/studio/`.

- **TONE-1 (narrowed): the timers panel draws a 3px rule that mixes
  refusal at 55%.** The `refusal` style (`panels/TimersPanel.tsx:56`) is the
  one rule left. `studio-checks-by-subject` brought the step page's `warning`
  block to the 3px advisory rule, as the header bar, the field catalog and the
  form editor draw it. It also removed the checks rail's `checksGroupHeldBack`
  rule.
  - Risk (Low): the timers panel's warning reads in a tone no other warning
    uses, so the tone stops telling a warning from a refusal there.
- **TONE-2: the advisory role sits close to two neighbours.** The change's
  critique measured it on 2026-09-14, on the Fields tab with `de` added.
  - In light, a field's callout rule (`#e25a40`) reads 1.39:1 against the
    entity rail's current mark (`#d42b11`). Their OKLab distance is 0.082.
    At 400px the header bar's callout rule and that mark share one left edge.
  - In dark, the advisory, refusal and accent on muted roles all resolve to
    `#ff9783`. A callout's rule and its refusal text then read 1.00:1. The
    empty form card's box matches the required mark's fill.
  - Risk (Low): the advisory tone reads as the accent in light and as refusal
    in dark. Shape, place and the callout's own sentence still tell the marks
    apart.

## Open from the studio-narrow-widths review (one OpenSpec change per screen)

The first review of `studio-narrow-widths` measured the shell header on a
replica in Chrome 152, on 2026-09-13. That change wraps the header and keeps
each area nav's buttons on one line. Its browser check, critique and audit
ran on 2026-09-14. The NAV, ROW and BAR tags are local to this section.
Paths under `panels/` and `screens/` start at `packages/web/src/areas/studio/`.

- **NAV-1: an area nav wider than its line still overflows the header.** The
  shared `nav` style never wraps its buttons
  (`packages/web/src/shell/navStyles.ts:13`).
  - On the replica, the English admin nav overflowed below about 900px. At
    600px the admin header overflowed by 297px, down from 610px before that
    change.
  - On the replica at 400px, the English app nav overflowed its own line by
    22px, as it did before. German labels widen both navs.
  - The browser check measured the real headers in 5px steps. The English
    admin nav overflowed from 895px, and the German one from 1090px. The
    reporting nav overflowed from 505px in English and 540px in German. The
    German app nav overflowed from 475px, and the English one fit at 400px.
  - A wrap of the nav's buttons restyles the app, admin and reporting
    headers. The owner picks its look on a mockup first.
  - Risk (Low): an actor in a narrow window scrolls the page sideways to
    reach a nav button.

## Open from type-data-comparison-literals (needs its own OpenSpec change)

The final review of `type-data-comparison-literals` (2026-10-12) found two gaps
that come from how two owner rulings meet. The tags LITERAL-1 and LITERAL-2
are local to this section.

- **LITERAL-1: the form writes a literal that publish rejects for a field with
  a format.** `TargetRef` carries the declared `type` and no `format`.
  `literalType` reads `type` alone, but `typeMatches` also checks the format.
  The studio form therefore writes `1.5` on an `integer` field. It writes free
  text on a `date`, `datetime`, `email` or `person` field. Publish rejects each
  with a located message that names the declared type, so the author meets the
  error at publish and not in the row. A later change could carry `format`
  into `TargetRef` and check it in the row. The report builder has no publish
  gate, by owner ruling. A format mismatch there matches nothing and reports
  nothing.

- **LITERAL-2: the form and the publish check read different versions.** The
  form takes the type from the newest published version that declares the
  field. Publish accepts a literal when any target version that holds a
  running instance admits it. Take a field declared `string` in version 1,
  which has running instances, and `number` in version 2, which has none yet.
  The form shows a number input and writes `5`. Publish rejects `5` with
  `(declared: string)`. The form cannot write `"5"`, so the author uses the
  JSON surface. Each half follows its own spec. A real fix needs an OpenSpec
  change that decides which version set the form reads.

- **LITERAL-3: the studio data source editor scrolls sideways at 390 px.** The
  browser check of the same change measured an inner `overflow-x: auto` box
  with a content width of 494 px against a client width of 358 px. The widest
  leaf is the target process select, whose options read
  `key (proc_<uuid>)`. `main` has the same option text, so the overflow
  predates the change. The rows the change added wrap at 494 px, not at the
  viewport, so a reason sentence and the comma hint sit off screen until the
  author scrolls the box. Capping the select and zeroing the fieldset
  `min-inline-size` in the live DOM did not narrow it, so the cause sits higher
  in the editor's layout. The fix belongs to a screen change under
  `studio-app`, with `/impeccable adapt`.

## Open from guard-draft-shape-on-every-load (small fixes, no spec change)

The final review and the browser check of `guard-draft-shape-on-every-load`
left small gaps. The tags are local to this section.
`readable-draft-shape-refusals` closed REPAIR-1 to REPAIR-3.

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
- **REPAIR-4: the banner may announce twice.** It carries `role="alert"` and
  takes focus on mount. Only a screen reader test settles which one to drop.
- **REPAIR-5: typed repair text leaves without a prompt.** Back to processes,
  the browser Back and a 401 drop the edits in the input. The stored body
  stays. The JSON surface asks first, and a 401 there keeps a copy. The owner
  recorded it as open on 2026-12-18.

Two findings from the same browser check predate this change. The studio
header overflows at 320 pixels: Templates ends at 346 pixels, and
`/studio/processes` shows the same. The Tools and Templates header buttons
carry a literal `undefined` in their class attribute. The field border
contrast of 1.33:1 stays systemic, under SELECTS-11.

## Open from readable-draft-shape-refusals (small fixes, no spec change)

The final review and the browser check of `readable-draft-shape-refusals`
left small gaps. The tags are local to this section.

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

The browser check found three faults that predate this change. On the JSON
surface, Apply sits flush against the input. On the repair screen at 1280 by
800, Apply sits below the fold on open. The repair banner takes focus with no
visible ring.

## Open from fix-form-ui-empty-values (needs its own OpenSpec change)

The final review of `fix-form-ui-empty-values` surfaced one gap outside that
change's scope. The CLAIMVIEW tag is local to this section.

- **CLAIMVIEW-1: a viewer who cannot claim sees inputs that accept typing.**
  A viewer who is no candidate, or whose step another actor claimed, sees
  editable inputs. The Task screen shows neither Save nor a path button.
  `formIsReadonly` ignores claim state on purpose. The `end-user-app` spec
  makes field editability independent of claim state, and finding F-8 kept
  that rule. Covering the case needs a spec change and a third note cause.

## Open from cut-studio-render-cost (needs its own OpenSpec change)

The change cut the Fields-tab keystroke from 17.0 to 19.5 ms down to 6.6 to
9.3 ms. The owner's budget was 4 ms, and it is unmet. The RENDER tag is local
to this section.

- **RENDER-1: validation runs synchronously on every keystroke.** It costs
  about 3.4 ms of the sync commit, in `DraftProvider`'s `useMemo`. The budget
  cannot hold while that stays. Deferring it with `useDeferredValue` lets the
  check results, the Checks badge and the publish gate read a draft one render
  old. A change needs a `studio-app` delta and a test that Publish never reads
  stale results.
- **RENDER-2: two more bodies could take the same hold.** `ContractPanel`
  takes no props and `PathsView` takes `draft` as a prop. Neither has a
  measured cost. Profile them before adding the hold.
- **RENDER-3: the new load paths read thin.** The Arrange failure banner says
  "Something went wrong" and offers no retry. Arrange shows nothing while its
  library loads. The loading line has no `role="status"`, names no screen, and
  the form editor's loading line sits 16 px left of the editor. All five are polish
  from the `/impeccable audit`, and none loses work.

## Open from studio-fresh-draft-starts-clean (needs its own OpenSpec change)

The change's final review parked three findings. `studio-first-steps-stay-calm`
closed two of them, and START-2 stays. The START tag is local to this section.

- **START-2: an unavailable Publish shows a dim focus ring.** The shared
  `.btn` rule sets 0.45 opacity on `aria-disabled`, so the ring drops to about
  2:1 contrast. A fresh draft no longer meets it, since `studio-first-steps-stay-calm`
  stopped dimming the no-step and blocked looks. Only the permission case
  keeps `aria-disabled`. The fix belongs in the shared `.btn` rule.

## Open from studio-six-tabs (needs its own OpenSpec change)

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

- **The Settings tab's Access view still speaks the engine's words.** The
  `/impeccable critique` of `studio-six-tabs` (2026-10-31) found Access asking
  for `user_xxx or group_xxx`. `studio-field-card` moved the sources and the
  contract into the author's words. No change in stage 64 owns the access
  lists. The critique's sketch: a picker over users and groups by display
  name.
- **Forced colors drop the open mark on every tab strip.** Under
  `forced-colors: active` the sub-row's inset `box-shadow` and the tab
  row's `::after` bar both vanish, and weight 800 stays the only cue. The
  audit of 2026-10-31 counts eight sites with the same technique. A fix
  draws the mark with a border or an outline, which forced colors keep.

## Open from studio-condition-sentence (needs its own OpenSpec change)

The change made the condition builder read as a sentence. It left ten
points to later changes. Its critique and audit of 2026-10-31 raised the
last six. The SENTENCE tag is local to this section.

- **SENTENCE-5: a boolean `!=` row reads "Approved is not yes".** The `ne`
  clause takes the value word "yes" or "no" from the value select. The phrase
  is stiff but exact. A later wording pass can give booleans their own pair
  of clauses.
- **SENTENCE-8: the unparseable notice does not name the fault.** It says
  the condition cannot show as rows and points to the Developer view. The
  parse message itself never shows, and "+ Add row" goes with the rows.
- **SENTENCE-9: the joiner explains itself in a tooltip alone.** Its flip
  changes every row at once, and a screen reader hears only "and" or "or".
  Each row's controls take the names "field", "operator" and "value", the
  same in every row. The status notice mounts with its text already in
  place, so a screen reader may skip it.
- **SENTENCE-10: "+ Add row" keeps the focus after the press.** The new
  row's field select would be the next thing an author sets.
- **SENTENCE-11: the Ways out hint repeats the empty sentence.** "Leave it
  empty to always offer this way out" stands above "No condition yet: this
  always matches." One of the two can go.

## Open from studio-form-editor-names-fields (needs its own OpenSpec change)

The change named fields on the form editor's cards and stood the editor under
the tab row. It left seven points to later changes. The NAMES tag is local to
this section.

- **NAMES-2: an unnamed card offers no selection beside its input.** A card
  with an empty label keeps its name input and offers no strip. The input says
  what to do, and the Fields tab still edits the field. This needs its own
  change.
- **NAMES-4: a minted key can stay its kind's name.** The key lock counts a
  base version that has not loaded as published, and a failed fetch never
  loads. On such a process, naming a new field "Amount" keeps the key
  `number`. The Fields tab's own add mints an empty key and still derives one.
- **NAMES-5: naming in a non-base content locale leaves the base label.** A
  name typed in German lands in `de` alone. The base-locale label keeps the
  kind's name, so an English participant reads "Date". No translation warning
  fires, since the base entry has text.
- **NAMES-7: "Put this field on a step" leaves the editor onto Steps.** The
  form editor opens on the Steps tab, and leaving it lands on the step page.
  The author reaches the Fields tab's open field again only by hand.
- **NAMES-8: browser Back out of the form editor drops the focus.** The
  breadcrumb and a tab press move the focus. The browser's own Back moves
  none, so the focus falls to the page body. The archived NAMES-3 fix covers
  only the first two exits.

## Open from studio-selects-show-labels (needs its own OpenSpec change)

The change made the step page's selects print labels and made derived keys
transliterate umlauts. It left sixteen points to later changes. The final
review and the design audit raised SELECTS-7 to SELECTS-16. The SELECTS tag is
local to this section.

- **SELECTS-5: the migration plan form keeps its key and label choices.** No
  change is planned. A migration maps instance data by key, so its spec asks
  for both.
- **SELECTS-6: a key derived before this change stops following its label.**
  A draft keyed `pr_fung` no longer counts as derived. A rename of "Prüfung"
  leaves that key alone. The change accepts this, since nothing is deployed.
- **SELECTS-8: three letters still split a derived key.** The letters ı, đ and
  þ have no decomposition, so `transliterate` drops them. A later change extends
  the letter map.
- **SELECTS-9: the time-limit and mapping rows keep unstyled literal classes.**
  The class names `timer-row` and `mapping-row` have no rule. Their captions
  stand beside the controls. This needs its own change.
- **SELECTS-10: CEL inputs stand beside the field-map selects.** They sit
  outside a Developer view. These are stage 27's low-code sites. This needs
  its own change.
- **SELECTS-11: the field border contrast already has an entry.** The audit
  measured 1.33:1 again. The 2026-09-11 design audits section holds the entry,
  "A field's border reads 1.32:1 in light and 1.64:1 in dark".
- **SELECTS-12: the arrow glyph renders small in the fallback face.** The
  `system-ui` stack draws "→" below the text size. It lasts until Archivo
  ships.
- **SELECTS-13: a target another row holds shows disabled with no reason.**
  A field-map select greys that option out. No text says another row holds it.
- **SELECTS-14: the "How it ended" select lists outcome names as typed.** Each
  option prints the contract's outcome name. No label stands in for it.
- **SELECTS-15: a studio select stands 37 to 40px tall.** That is under the
  44px touch target. The studio serves a desktop audience, so this stays a
  note, as the `.btn` height entry does.
- **SELECTS-16: the guide states the umlaut rule in one place only.** The
  form editor's paragraph in `docs/authoring-guide.md` says how a derived key
  reads umlauts. The rule covers process, step and way-out keys too. The Path
  section does not repeat it. A later guide edit moves the note to a shared
  place.
- **SELECTS-17: no test covers the add-way-out target reset.** The
  `studio-canvas` scenarios say "+ Add a way out" stays disabled with no target
  chosen, and the target select resets after an add. `PathsPanel.tsx` does
  both. No test pins either.
- **SELECTS-18: the operand picker counts repeats on untrimmed labels.** The
  field-map selects trim a label before they count it. A label with a trailing
  space then counts apart in the picker alone.

## Open from studio-field-key-follows-name (needs its own OpenSpec change)

The change let a field key follow its label until the first publish. It also
rewrote every reader on a key change and added the "Read by" zone. It left
eleven points to later changes. The critique and the audit of 2026-11-01
raised the last four.

- **KEYFOLLOW-1: the key input shows no pending hint while the typed text differs
  from the key.** The typed text commits on blur or Enter. Until then nothing
  says the key has not changed. `FIELDS-27` named this gap, and the change
  closed the rest of that entry. Risk (Low): an author types a key, moves on
  and believes it took effect.

  Upgrade entry: show a hint in `panels/FieldCatalogPanel.tsx` while the typed
  text differs from `field.key`.
- **KEYFOLLOW-2: an index read stays on the old key after a rename.** A source such
  as `data["amount"]` is not a member read, so the rewrite and the reader count
  skip it. The checks rail reports the old key as unknown. Risk (Low): a
  hand-written guard strands after a rename, and the rail names it.

  Upgrade entry: extend `rewriteFieldRead` and `keyReaderSites` in
  `draft/key-readers.ts` to match an index with a string literal.
- **KEYFOLLOW-4: the form editor rewrites readers on a rename and shows no rewrite
  line.** Both screens share `draft/fieldLabel.ts::writeFieldLabel`. Only the
  Fields tab counts the rewrites. Risk (Low): an author renames in the form
  editor and never learns that conditions moved.

  Upgrade entry: count the readers before the write in
  `screens/FormEditorScreen.tsx` and show the line the Fields tab shows.
- **KEYFOLLOW-5: a "Read by" row for a step form names a shared step label
  plainly.** A way-out heading numbers the same label. Two steps called
  "Review" read alike in a form row and apart in a way-out row. Risk (Low): an
  author cannot tell which of two same-named steps a form row means.

  Upgrade entry: number a repeated step label in `panels/readByRows.ts`, as
  `optionText.ts::wayOutHeading` does.
- **KEYFOLLOW-6: closing the Developer view hides a pending key refusal and the
  typed text.** The refusal and the text live in the key input's state. A
  closed `<details>` hides both and keeps them. Risk (Low): an author reopens
  the view later and finds a refusal for text they forgot.

  Upgrade entry: clear the typed text when `panels/FieldCatalogPanel.tsx`
  closes the Developer view.
- **KEYFOLLOW-7: the empty-prior-label rule releases a hand-committed key once a
  base label appears.** A field with a hand-committed key and an empty label
  keeps that key while a condition reads it. The first label that derives a
  key then moves the key and its readers. Risk (Low): a key an author set by
  hand follows a label typed later.

  Upgrade entry: bind `priorEmptyHeld` in
  `panels/fieldCatalogLogic.ts::nextFieldKey` to `keyFollowsLabel` as well.
- **KEYFOLLOW-8: the rewrite line counts the conditions and names none.** It
  reads "Updated 1 condition." under the label. The rewritten rows stand in
  the "Read by" zone, in the other half of the editor. Risk (Low): an author
  must search for what moved.

  Upgrade entry: name up to three places in the line, and mark the rewritten
  rows in `panels/FieldCatalogPanel.tsx`.

## Open from studio-step-accordion (needs its own OpenSpec change)

The change folded the step page's sections into one accordion. Its task
reviews, its browser check, its design critique and its technical audit left
the points below. Each one falls outside the change's scope. The ACCORDION
tag is local to this section. `adopt-studio-steps-layout` closed ACCORDION-10,
now in `docs/decisions-archive.md`.

- **ACCORDION-2: the check badge names itself on a span with no role.** Its
  `aria-label` sits on a generic element in `StepsRail.tsx` and `StepPage.tsx`
  alike. Risk (Medium): ARIA 1.2 prohibits that name, and a screen reader may
  drop it.
- **ACCORDION-3: the badge style and the blocker rule live in two places.**
  `StepsRail.tsx` with `stepRailRow.ts`, and `StepPage.tsx`, each keep a copy.
  Risk (Low): a fix to one copy leaves the other behind.
- **ACCORDION-5: a kind switch can bring back a hidden open section.** The page
  stores the open section across the switch. Risk (Low): the section shows
  again when the author switches back.
- **ACCORDION-7: the header's washes run flush to the text.** The header sets
  `paddingInline: 0`. The hover wash and the open header's ledger wash both end
  at the text's edge. Risk (Low): each wash reads as clipped.
  `studio-checks-by-subject` leaves it: a visual detail with no bearing on
  checks.
- **ACCORDION-8 (narrowed): a plugin strategy's form prints schema-key
  labels.** Who acts draws it through `PluginEnvelopeEditor`, and its "Edit as
  JSON" switch stands outside a Developer view. This needs its own change. Risk
  (Medium): an author meets machine words where the guided vocabulary promises
  plain ones. `studio-checks-by-subject` leaves it: the plugin envelope editor
  needs its own change.
- **ACCORDION-11 (narrowed): the capped steps rail keeps its overscroll
  rule.** Its `overscroll-behavior: contain` keeps a wheel over the rail from
  reaching the page at its end. The rule comes from `DESIGN.md`.
  `studio-checks-by-subject` fixed the other half: the rail scrolls the
  current row into view with `block: "nearest"`. Risk (Medium): the page
  stops scrolling under the pointer.
- **ACCORDION-13: Ways out opens every way out at once.** Whether its rows fold
  one at a time is an owner question. Risk (Low): a step with many ways out
  stands long when open. `studio-checks-by-subject` leaves it: whether Ways out
  folds its rows needs a design pass.
- **ACCORDION-15: the steps rail reorders only by drag or Alt+Arrow.** No
  press-to-move control stands in for the drag (WCAG 2.5.7), and the grip
  measures 26px. Both are older than this change. Risk (Medium): a pointer
  user who cannot drag has no way to reorder. `studio-checks-by-subject`
  leaves it: a press-to-move control needs its own change.
- **ACCORDION-16: at 1366x768 and 1100x800 the Steps tab nests three scroll
  boxes.** The cause is the `minHeight: 36rem` that `stepsTab` keeps, older
  than this change. Risk (Low): a wheel scrolls the wrong box first.
  `studio-checks-by-subject` leaves it: section 8 of
  `openspec/changes/archive/2026-10-30-studio-fresh-draft-starts-clean/studio-ui-concept.md`
  left it out, as M14.

## Open from studio-map-labels (needs its own OpenSpec change)

The change made every mark on the Map read as a word or a sentence. Its
design's Non-Goals and its task reviews left the points below. The removal
focus drop, the caret menu's arrow keys and the Delete key stayed out of
scope too. Their entries stand under the 2026-09-11 design audits. The
MAPLABELS tag is local to this section.

- **MAPLABELS-1: the canvas bar's words still read like machine output.** The
  reachability report prints "unconnected" (`canvas.unconnected`), and the
  step-kind menu keeps its own words. Risk (Low): the bar reads in a different
  voice from the canvas under it.
- **MAPLABELS-2: a group box prints its step count in mono.** The count reads
  a number and "steps" (`canvas.groupStepCount`). A count is not a value the
  engine matches. Risk (Low): the mono face marks something it does not mean.
- **MAPLABELS-3: a way out's default label reads "Source → Target".** The
  canvas names a new way out after its two steps. A shorter default would
  need its own wording rule. Risk (Low): a long step name makes a long label.
- **MAPLABELS-4: a condition that mixes a readable row with a raw one reads
  awkwardly.** It reads "Only if Amount is greater than 1,000 and a
  hand-written rule", the builder's own phrase. Risk (Low): the sentence is
  exact and stiff.
- **MAPLABELS-8: the stamp's compiled style repeats four sizes as literals.**
  StyleX cannot read a constant imported from `canvas/mapWords.ts` at build
  time. The `stamp` style in `CanvasView.tsx` writes the rule, both paddings
  and the line height by hand. A test reads the style from source
  and pins each literal to its constant. Risk (Low): a new size needs two
  edits, and the test catches a missed one.
- **MAPLABELS-9: a node with both stamps and a long outcome draws a tall
  stamp.** Each stamp takes half the width. "End: escalated_to_management"
  then wraps over four lines and stands 58 units tall. Risk (Low): the
  stamp can cover a step drawn close above.
- **MAPLABELS-11: in a 60-unit gap a sentence can cover an arrowhead or a
  handle.** Arrange leaves 60 units between columns. A straight way out across
  that gap leaves no box that clears both the source's handle and the
  target's arrowhead. The sentence then covers the smaller of the two, and the
  handle still draws above it. Risk (Medium): on a tight map a mark hides part
  of a word. A wider Arrange gap is the fix, and it changes auto layout.
- **MAPLABELS-12: a manual way out shows no words on the Map.** A guardless
  manual line, such as Approve or Reject, has no sentence. Its name
  stands only in its accessible name. The design critique asked for the name
  on the line. Risk (Medium): the Map does not say which choice a line is.
  Showing every name trades for density, the owner's call.
- **MAPLABELS-13: at fit zoom the Map's text draws small.** A sentence reads
  about 8px and a stamp about 7px on a large draft at 1440 wide. At 420 wide
  the handle's target falls under 24px. Risk (Low): the studio is a desktop
  tool by decision, and zoom restores the size.
- **MAPLABELS-14: a sentence's host widens Fit to view.** Each host stands 96
  units tall, six lines, whatever the sentence holds. A short sentence at the
  graph's edge then adds blank room to the frame. Risk (Low): the frame comes
  out a little loose.

## Open from studio-header-two-rows (needs its own OpenSpec change)

The change cut the header bar to back, name, state, Test, Publish and the `⋮`
menu. It moved the content-locale switcher and the machine values to Settings
and the Publish dialog. It left the seven points below to later changes. The
HEADER tag is local to this section.

- **HEADER-1: the publish findings list prints raw references.** Each line
  reads "Stale reference in <id>: <field> (...)", with a data source id or a
  location in the body. Design principle 2 keeps such a value behind a
  Developer view. The change moved the list under the bar and left its words
  alone. Risk (Medium): an author reads an id and a field key in plain view,
  and the line names no step or field label.

  Upgrade entry: print the data source's label and the field's label in the
  sentence, and keep the raw reference in a Developer view. The strings are
  `headerBar.findingPrefix` and its neighbours in `i18n/catalogs/studio.ts`.
- **HEADER-2: a process key follows the name after a publish.** The name input
  rewrites the key on every keystroke while the key still matches the
  derivation from the name. A field's key stops following at its first
  publish (`studio-field-key-follows-name`). Risk (Low): an author who
  renames a published process changes a key that an outside caller may read.

  Upgrade entry: add a published check to the `shouldAutoDeriveKey` call in
  `panels/ProcessHeaderBar.tsx`, reading the base version it already holds.
- **HEADER-5: a publish with no changes promises the next version.** The dialog
  names the next version, closes silently and mints nothing. The dialog's
  Changes row already says so. Risk (Low): an author reads "Next version" as a
  promise.

  Upgrade entry: print the version only while the Changes row lists a change,
  or turn the confirm into a notice. The dialog is `PublishConfirmDialog` in
  `panels/ProcessHeaderBar.tsx`.
- **HEADER-6: the `⋮` trigger announces a popup it does not behave as.** It
  carries `aria-haspopup` with no menu role and no arrow keys. Risk (Low): a
  screen reader promises a menu and the keyboard offers a plain disclosure.

  Upgrade entry: drop `aria-haspopup`, or build the menu role with arrow-key
  navigation. The trigger is in `panels/ProcessHeaderBar.tsx`.
- **HEADER-8: the Developer view's version and hash survive only while the
  process surface stays mounted.** After a publish in this session, the Process
  view's Developer view shows the published version and the definition hash.
  Pressing Versions in the `⋮` menu unmounts the process surface, so returning
  shows no hash. The Versions screen prints both values. Risk (Low): an author
  who returns from Versions finds no hash in the Developer view.

  Upgrade entry: hold the session's last publish above the process surface, so
  a remount still reads it. The Developer view is in
  `panels/ProcessSettingsPanel.tsx`.

## Open from studio-field-card (needs its own OpenSpec change)

The change drew the selected field as one card in sections. It left thirty
points to later changes. The FIELDCARD tag is local to this section.

On 2026-11-01 the critique scored the card 25/40 (Acceptable) and the audit
15/20 (Good). The CSP blocked the overlay again. FIELDCARD-13 to FIELDCARD-27
come from those two reports.

- **FIELDCARD-2: a Read by "Open" on a form-flag condition stops one press
  short.** It lands on the form editor. The flag's CEL stands in the strip's
  Developer view, one press further. Risk (Low): an author opens the field's
  Developer view by hand.

  Upgrade entry: pass the entry's id with the target and open the strip's
  Developer view on arrival.
- **FIELDCARD-3: the form editor has no `fields` origin.** After a Read by
  "Open" on a form flag, leaving the editor returns to Steps. Risk (Low): the
  author walks back to the Fields tab.

  Upgrade entry: add `fields` to the form editor's origin tabs, as NAMES-7
  asks.
- **FIELDCARD-4: after a Read by "Open" on another field's rule, More opens
  and nothing scrolls it into view.** Risk (Low): the opened fold can stand
  below the visible band.

  Upgrade entry: scroll the More summary into view in the effect that opens
  it.
- **FIELDCARD-5: "+ Add field" stands after the card, outside it.** Risk
  (Low): the control belongs to no card section.

  Upgrade entry: move the control into the card or into the entity rail.
- **FIELDCARD-6: the Fields view body is one padded scroll box around all
  three views.** Risk (Low): a view no longer owns the scroll box around its
  own content.

  Upgrade entry: give each view its own scroll box in `FieldsTabViews.tsx`.
- **FIELDCARD-7: More's summary holds an `h4`.** A screen reader may announce
  the heading and the disclosure as two things. The phrasing is unverified.
  Risk (Low): an unclear name for the fold.

  Upgrade entry: run a screen reader pass, and drop the heading if it reads
  twice.
- **FIELDCARD-8: the card's tests pin several behaviours by source text.**
  They match strings in `FieldCatalogPanel.tsx` instead of driving the
  rendered card. The matrix badge test reads a slice of the grid's source too.
  The `openPlace` dispatch in `EditScreen.tsx` had no test at all. The pure
  `placeAction` now covers its three outside kinds. The `field` kind stays an
  effect the tests pin at the source. Risk (Medium): a rename or a refactor
  breaks them with no behaviour change.

  Upgrade entry: render the card in a test and assert on the output.
- **FIELDCARD-9: `FieldCatalogPanel.tsx` is about 1,520 lines.** The card,
  its sections and the rail logic share one file. Risk (Low): every card
  change reviews against the whole file.

  Upgrade entry: split the sections into `panels/fieldCard/`, one file per
  card section.
- **FIELDCARD-10: a hand-set choice value under an empty name follows the next
  name.** An empty value counts as derived. Risk (Low): an author who types a
  value first, then a name, loses the typed value.

  Upgrade entry: mark a hand-set value apart from an empty one.
- **FIELDCARD-11: the badge grid no longer shares a pixel edge with the
  checkbox columns.** The word badges are wider and size to their words. Only the slot order aligns.
  Risk (Low): a badge stands off the checkbox column it toggles.

  Upgrade entry: size the matrix columns to the widest badge.
- **FIELDCARD-12: `DefaultValueEditor`'s forced-open details can drift from
  its state.** The details element opens while the default is an expression.
  Its own state catches up at the next prop change. Risk (Low): the fold shows
  open or closed against what the author last chose.

  Upgrade entry: hold the open state in the editor and derive the forced case.
- **FIELDCARD-13: the envelope editor on Where values come from renders
  unstyled.** The class `.plugin-envelope` of `PluginEnvelopeEditor` has no
  rule. Its labels sit inline, and its JSON area stands 66px tall in the body
  face. The audit rated it P1, and it predates this change. Risk (Medium): an
  author meets a raw form inside the guided view.

  Upgrade entry: give `panels/shared/PluginEnvelopeEditor.tsx` compiled
  styles, with the label above the control.
- **FIELDCARD-14: the authoring commands and a choice's Remove stand 33px
  tall.** The 44px target size is out of reach. WCAG 2.5.8 passes, and the
  studio is a desktop tool. Risk (Low): a touch press misses the command.

  Upgrade entry: raise the block padding of the card's `command` style.
- **FIELDCARD-15: the matrix checkboxes are 13px.** Risk (Low): a pointer
  press misses the box.

  Upgrade entry: size the cell checkbox in `panels/FieldMatrixGrid.tsx` to
  1rem, inside its 1.75rem track.
- **FIELDCARD-16: a mixed badge differs from an off badge by color alone.**
  The "Already on" count stands only in the accessible name. Risk (Medium): an
  author who cannot tell the colors apart reads a mixed column as off.

  Upgrade entry: print a mark or the count on the mixed badge in
  `panels/FieldMatrixGrid.tsx`.
- **FIELDCARD-17: repeated commands lack row context in their names.**
  "Open the form", "Show on the map" and "Open" repeat on every row. A matrix
  column header's accessible name runs to about 250 characters. Risk (Medium):
  a screen reader lists identical commands, and a long name per header.

  Upgrade entry: add the row's step or place to each command's `aria-label`.
  Move the header's bulk sentences into `aria-describedby`.
- **FIELDCARD-18: a blank matrix cell has no accessible name.** Its dash is
  `aria-hidden`. Risk (Low): a screen reader announces an empty cell.

  Upgrade entry: name the cell with a catalog sentence that says the form
  lacks the field.
- **FIELDCARD-19: at 420x800 the view body gets 394px.** The header bar, the
  tab row and the sub-row take the rest. Risk (Low): a narrow window shows a
  small part of the card at once.

  Upgrade entry: let the sub-row scroll with the view body below 30rem.
- **FIELDCARD-20: no `h2` stands between the header bar's `h1` and the card's
  `h3`.** Risk (Low): a screen reader's heading list skips a level.

  Upgrade entry: give each tab body an `h2`, visually hidden where the tab row
  already names it.
- **FIELDCARD-21: the sub-row scrolls sideways at 420px with no edge fade.**
  Each of its tabs takes `tabIndex` 0, with no roving tabindex. Risk (Low): an
  author misses a view past the edge, and Tab stops on every view.

  Upgrade entry: reuse the tab row's edge fade and roving tabindex in
  `shell/SubRow.tsx`.
- **FIELDCARD-22: the Kind picker lists 17 flat options.** It mixes value and
  control in one list. The entry "custom (plugin)" stands outside a Developer
  view. Risk (Medium): an author scans a long list of near twins.

  Upgrade entry: group the options by value with `<optgroup>`, and move the
  custom entry into a Developer view.
- **FIELDCARD-23: the Validation editor inside More prints raw keys.** It
  reads min, max, rule and a "(2)" summary. The Default value input carries
  the caption "value". `studio-field-validation-form` and the default editor
  keep their own words for now. Risk (Medium): machine words stand inside the
  guided card.

  Upgrade entry: a later change rewords
  `panels/shared/FieldValidationEditor.tsx` and the default editor's caption.
- **FIELDCARD-24: the "base locale" chip beside Name is a machine chip.** It
  shows on a process with one locale too. Risk (Low): an author reads a
  machine word that says nothing.

  Upgrade entry: hide the chip while the process has one locale.
- **FIELDCARD-26: a Read by row prints "A hand-written rule." for a guard the
  builder cannot read.** An example is
  `data.quantity * data.unit_price >= 10000.0`. Risk (Low): the row names its
  place and says nothing about the rule.

  Upgrade entry: the arithmetic rows deferral under "Open from
  studio-condition-builder-expansion" below.
- **FIELDCARD-27: both entity rails carry the accessible name "Editors".** The
  Catalog view's rail and the Where values come from view's rail share it.
  Risk (Low): a screen reader user cannot tell the two apart.

  Upgrade entry: name each rail after its view in `panels/EntityTabs.tsx`.
- **FIELDCARD-28: removing a choice leaves a default naming its value.** A
  hand edit of a stored value and a name-driven move carry the default along.
  The removal in `removeChoice` leaves it. Risk (Low): the default names a
  choice the field no longer offers.

  Upgrade entry: clear the matching default in `FieldCatalogPanel.tsx`'s
  `removeChoice`, in the same mutation.
- **FIELDCARD-29: two seams lack a test of their own.** The provider path of
  `usePublishedOptionValues` for a version mismatch has no test. The export
  `DataSourceRow` exists for its test alone. Risk (Low): a regression in the
  mismatch path stays unseen.

  Upgrade entry: test the mismatch in `draft/publishedFields.tsx`, and test
  `DataSourceRow` through `DataSourcesPanel`.
- **FIELDCARD-30: More's heading takes the refusal tone for three checks
  only.** A default, validation or mapping check turns it. A key or technical
  check prints outside More, per D5. Risk (Low): an open More reads clean while
  its key input holds a check.

  Upgrade entry: decide in a later change whether those two checks turn the
  heading too.
- **The live specs still say "definition half".** Untouched `studio-app`
  requirements, such as the removal dialog's and the move requirement's
  scenarios, name the retired halves of the field editor. The sync of
  `studio-field-card` rewrites only the requirements its delta names. A spec
  sweep wants its own OpenSpec change.

## Open from studio-checks-by-subject (needs its own OpenSpec change)

The change grouped the Checks tab by subject and printed one sentence at
every placement. Its task reviews left the points below. The CHECKS tag is
local to this section. Paths under `panels/`, `draft/` and `screens/` start at
`packages/web/src/areas/studio/`.

- **CHECKS-2: the same-output sentence on an end step reads the step form.**
  An end step draws no When left list, so `draft/checkSentence.ts` names no
  section for `checks.action.sameOutput` there. Risk (Low): the sentence says
  to look at the step and names no list.
- **CHECKS-3: two functions walk the step's action positions.**
  `sectionOfOutputTarget` repeats the walk that `sectionByEntityId` makes, in
  `panels/sectionIssues.ts`. Risk (Low): a new action position needs two
  edits, and a missed one parts the sentence from its landing.
- **CHECKS-4: the `line` flag in `panels/ChecksRail.tsx` means the Before
  publishing subject.** The name says nothing of that. Risk (Low): a reader
  takes the flag for the held-back state.
- **CHECKS-5: the subject heading reads `fonts.heading`, and the field card's
  Title heading resets to `fonts.body`.** Both take the Title style from
  `DESIGN.md`. Risk (Low): the two Title headings read different font roles.
- **CHECKS-6: the 3px exclusion in `studio-guidedSurfaceStyle.test.ts` strips
  the whole `warning` block.** The test reads `StepPage.tsx` with that block
  cut out. Risk (Low): a second weight inside the block passes the test.
- **CHECKS-8: no test shows `errorDetail` clearing with the error.**
  `panels/DraftToolbar.tsx` and `panels/ProcessHeaderBar.tsx` hold both.
  Risk (Low): the server's old text could stand under a new refusal.
- **CHECKS-9: the held-back line says "the rows above" with no row above.** A
  narrowed list with no row on its step reaches it while another step holds
  checks back. So does a compiling draft whose registry has not loaded.
  Risk (Low): the spec's sentence reads false there, and a third key would repair
  it.
- **CHECKS-10: a sentence at the spot gives directions to where the author
  stands.** One key serves the row and the placement, so a step page reads "Under
  Who acts" inside Who acts. Risk (Low): the words read as a misplaced pointer.
- **CHECKS-12: the Time limit section prints a raw unreadable length.** A length
  the panel cannot read lands there, and the row shows the stored text. Risk
  (Medium): the author reads a machine value where a sentence belongs.
- **CHECKS-13: a key check offers no one-press repair.** The Fix focuses the key
  input, and the author types a new value. Risk (Low): a reserved or empty key
  could take a suggestion from the step's name.
- **CHECKS-14: below 64rem the checks rail is a small scroll box.** The rail
  caps with the tab body, so a long list scrolls in a short box. Risk (Medium):
  two scrollbars compete on a narrow window.
- **CHECKS-15: labels drift on Time limit and the field card.** A section's name
  and a label on its body can differ from a sentence's word. Risk (Low): a
  sentence points at a word the place does not print.
- **CHECKS-16: the step page's Developer summary stands 17px tall.** An audit
  measured it under the 24px target size. The row's summary stands clear of
  other targets. Risk (Low): a pointer user has a narrow target on More.
- **CHECKS-17: no "next check" walk.** After a Fix, the author returns to the
  Checks tab for the next row. Risk (Low): a long list costs two presses a row.
- **CHECKS-18: a JSON landing does not select the location.** Focus stands in
  the input with the caret at the start, and the sentence names no line. Risk
  (Medium): the author searches a long body by eye.
- **CHECKS-19: a row's ZOD label and its two location forms.** The Developer view
  prints the source in capitals, and a location reads `steps[0]` or
  `workflow.steps[0]`. Risk (Low): a developer reads one place as two.
- **CHECKS-20: the structural banner pushes the page down.** Measured 2026-09-13,
  it adds 35px at 1400px and 99px at 900px, on every tab but Checks. Risk
  (Low): the tab row jumps as a check opens or clears. A placed check no
  longer raises the banner.

## Open from studio-one-dialog-form (needs its own OpenSpec change)

The change put every studio confirmation in one dialog form. It left six points
to later changes. The DIALOG tag is local to this section.

- **DIALOG-2: a busy dialog announces nothing.** A confirm disables both
  controls while its request runs, and the focus falls to the body or the
  dialog. Only the confirm's label changes. Risk (Low): a screen reader hears
  silence until the refusal's alert or the close.

  Upgrade entry: a polite live region inside `StudioDialog` that follows `busy`.
- **DIALOG-3: Remove this step counts where Remove field names.** FIELDCARD-25
  names the field dialog alone, so Remove this step, Remove data source and the
  kind switch keep their counts. Risk (Low): an author must leave the dialog to
  learn which ways out lead to the step.

  Upgrade entry: a `sites` list on `stepRemovalReach`, printed through
  `DialogNames`.
- **DIALOG-4: no dialog carries `alertdialog`.** Every dialog takes the native
  `dialog` role, the destructive ones too. Risk (Low): a screen reader does not
  mark a removal as more urgent than a choice.

  Upgrade entry: a `role` on `StudioDialog`, set where the confirm is
  `DestructiveConfirm`.
- **DIALOG-5: an import's refusal keeps server text in the alert.** The import
  preview prints the located `describeCaughtError` lines in its `role="alert"`
  paragraph. `environment-promotion` asks for that located detail. The header
  bar's Publish moves the same text into a closed Developer view, so the two
  refusals disagree. A CEL check message can quote source. Risk (Medium): an
  author reads a location or CEL outside a Developer view.

  Upgrade entry: reuse `describePublishRefusal` in `ProcessesScreen.tsx`, with a
  delta on `environment-promotion`.
- **DIALOG-6: a browser Back under Arrange or Restore leaves the dialog open.**
  `EditScreen.tsx` mounts both above the tab row, so a Back keeps them over the
  next tab. A confirm still acts correctly. Risk (Low): the question stands over
  a tab the author did not ask it on.

  Upgrade entry: clear `arrangeAsked` and `restoreAsked` in the render that
  changes the address, as the canvas bar's remove dialogs do on a hide.
- **DIALOG-7: `activeControl()` reads `body` where a press does not focus a
  button.** Safari and Firefox on macOS leave the focus in place on a mouse
  press. The opener ref then holds `body`, so a decline returns the focus nowhere.
  The act itself stays right. Risk (Low): a mouse user on those browsers loses
  their place after a decline.

  Upgrade entry: read `event.currentTarget` where a handler has the event.
- **DIALOG-8: Remove steps says nothing when the first step leaves.** The
  single-step dialog says "The first remaining step takes its place".
  `RemoveStepsDialog` prints no such note, while the start marker moves when the
  first step is among those removed. Risk (Low): an author learns of the new
  start only after the confirm.

  Upgrade entry: a `reach.isInitial`-style fact on the selection and one catalog
  sentence.

## Open from studio-draft-autosave-and-save-points (needs its own OpenSpec change)

The change made the draft save itself and added save points. It left the
points below to later changes. The AUTOSAVE tag is local to this section.

- **AUTOSAVE-1: a lost answer, then a hand-revert, leaves the server ahead of the
  screen.** A save commits and its answer is lost, on the network or behind a
  gateway's 502, 503 or 504. A restore's lost answer no longer belongs here: it
  reads the stored draft and adopts it. The author then
  types the text back to the last saved version. The draft reads clean, so the
  state line reads saved and an exit asks nothing, while the stored draft holds
  the lost text. Publish would mint that text. Risk (Medium): an author publishes
  a body the screen no longer shows.

  Upgrade entry: when the draft turns clean while `unconfirmed` holds a pair,
  read the stored draft once and adopt or resend. The effect is in
  `panels/DraftToolbar.tsx`, the comparison in `screens/draftAutosaveLogic.ts`.
  The next change the author makes heals it.
- **AUTOSAVE-2: a 401 under a standing restore notice drops the change made
  under it.** The stash has one slot, and the kept copy stays. The change typed
  after the notice appeared goes, by design. Risk (Low): the kept copy is the
  larger piece of work, and the lost change is a few edits.

  Upgrade entry: a second slot in `draft/draftStash.ts`, or a merge of the two
  copies. The rule is `stashOnUnauthorized` in `screens/EditScreen.tsx`.
- **AUTOSAVE-3: a browser Back during a backoff keeps a copy only in the tab.**
  The unmount writes the stash to the tab's `sessionStorage`. Closing that tab
  loses the copy. Risk (Low): the author who closes the tab after a Back during
  a failing network loses the change.

  Upgrade entry: write the copy to `localStorage` under the actor's key, in
  `draft/draftStash.ts`, and expire it.
- **AUTOSAVE-4: a restore offers no preview.** The design left out a diff of a
  save point against the draft. Risk (Low): the restore keeps the current work
  as a point, so a wrong restore is reversible. An author still restores to
  learn what the point holds.

  Upgrade entry: a diff through `describeChanges` in the restore dialog of
  `panels/SavePointsPanel.tsx`.
- **AUTOSAVE-5: Try again loses its focus landing where `blur` fires on removal.**
  The focus rule reads a ref that Try again's `blur` clears. A browser that fires
  `blur` when a focused button leaves the page clears the ref first, and the
  state line then takes no focus. Only Chromium was measured. Risk (Low): a
  keyboard user in another browser loses their place after a healed retry.

  Upgrade entry: clear the ref on `blur` only while the control still stands in
  the document, in `panels/ProcessHeaderBar.tsx`.
- **AUTOSAVE-6: a browser Back or a 401 drops unapplied JSON with no question.**
  Unapplied text asks at every exit `askLeave` guards. A browser Back bypasses
  that rule, and a dead session asks nothing, so the text goes. The stash holds a
  draft and no raw text. Risk (Low): the author loses typed JSON that no Apply
  took, after the state line read "Unsaved changes" throughout.

  Upgrade entry: a text slot in `draft/draftStash.ts`, offered when the JSON
  surface next opens. The report is `onUnappliedJsonChange` in
  `screens/EditScreen.tsx`.
- **AUTOSAVE-7: the Player prints a healthy run in the refusal box.** A run that
  started correctly stands in `studioConflict`, a 2px box in refusal text. Risk
  (Medium): the last thing an author sees after a good test reads as a failure.

  Upgrade entry: a plain line with the step name and a status stamp, in
  `screens/PlayerScreen.tsx`.
- **AUTOSAVE-8: the Player prints raw instance ids and "Instance access".** The
  run's line holds the instance id and step key, and the frame's legend reads
  "Instance access". Neither stands in a Developer view. Risk (Low): an author
  meets machine words the rest of the studio keeps from them.

  Upgrade entry: move the id and Open by id into a Developer view, in
  `screens/PlayerScreen.tsx`, and take the words from the catalog.
- **AUTOSAVE-9: the Player stands three filled primaries together.** Test this
  draft, Claim and Submit all fill once a run is open. Risk (Low): starting a run
  and working one carry equal weight on one screen.

  Upgrade entry: keep Claim or Submit as the one primary after a create, and step
  Test this draft down to secondary, in `screens/PlayerScreen.tsx`.
- **AUTOSAVE-10: the focus falls to the body after a Player create.** Both create
  buttons take a native `disabled` during their request, which drops the focus.
  Risk (Medium): a keyboard user restarts from the top after each new run.

  Upgrade entry: move the focus to the new run's status line on arrival, in
  `screens/PlayerScreen.tsx`.
- **AUTOSAVE-11: a new Player run says nothing.** A create replaces the open run
  with no status line, and the record pane looks the same. Risk (Medium): a screen
  reader hears nothing, and a sighted author sees only an id change.

  Upgrade entry: a `role="status"` line naming the new run, in
  `screens/PlayerScreen.tsx`.
- **AUTOSAVE-12: Test takes a second press to start anything.** The header bar's
  Test opens the Player, and Test this draft then starts the run. Design D11 kept
  this, since a test instance is a real instance whose actions run. Risk (Low): one
  more press on the most common way to try a draft.

  Upgrade entry: let `onPlayer` in `screens/EditScreen.tsx` ask for a run, and let
  the Player open with it.
- **AUTOSAVE-13: Start a case names no version.** The outlined button makes a real
  case in one press, and a never-published draft gets no reason beside it. Risk
  (Medium): real participants see a case the author took for a test.

  Upgrade entry: "Start a case from v2" in `player.startCase`, with an unavailable
  state and a reason where no version stands, in `screens/PlayerScreen.tsx`.
- **AUTOSAVE-14: Ctrl+S falls to the browser's save dialog.** The process surface
  binds no save key, so an author from another tool gets the browser's page dialog.
  Risk (Low): a stray dialog, and no work is at stake.

  Upgrade entry: a `keydown` handler that calls `preventDefault` and `flush`, on the
  screen in `screens/EditScreen.tsx`. It should state "Saved" where nothing waits.
- **AUTOSAVE-15: the JSON surface holds the body and no layout.** The refused save's
  banner sends an author there to copy their work. The copy loses unsaved step
  positions, since the layout stands outside the body. Risk (Low): the definition
  survives, and a step sits where it last saved.

  Upgrade entry: a read-only layout block beside the text in `panels/JsonView.tsx`,
  or a banner sentence that names the loss, in the catalog's
  `draftToolbar.saveFailedRefused`.

## Open from studio-condition-builder-expansion (needs its own OpenSpec change)

The change gave the condition builder groups, field values and date order. It
left the ten points below to later changes. The CEL input covers the first
four until a builder row does.

- **An emptiness check.** "Is empty" and "has a value" have no row. An
  unwritten field raises, so `data.x == ""` matches nothing when nobody wrote
  the field. The correct form needs `has()` and words of its own.
- **A literal list.** "Status is one of Approved, Pending" has no row. A group
  of "or" rows covers it today.
- **Negation of a group or of a whole condition.** Only a list row negates, as
  "does not include". The text `!(a || b)` reads as a hand-written rule.
- **Text operators.** "Starts with" and a substring "contains" have no row.
- **Ordering over a date-time.** Its stored text may carry seconds and a zone
  offset, so lexical order is not calendar order. The CEL check offers no
  zone-normalised comparison. A date-time row offers "is" and "is not" alone.
- **Folding the rule builder onto the condition builder.** The rule builder
  keeps its own model, and it is now the narrower of the two. Refused
  simplification 11 below names the fold.
- **A picker over the known roles for `actor.roles`.** The value is free text
  today. A typo publishes a guard that never matches.
- **Moving an existing row into a group.** A new group starts with a fresh
  row. To put an existing row inside, an author removes it and builds it again.
- **Arithmetic rows.** A guard such as
  `data.quantity * data.unit_price >= 10000.0` has no row. It reads as a
  hand-written rule, the case FIELDCARD-26 above records.
- **A literal of the wrong type.** A literal the builder can convert to the
  operand's type still reads as a finished row. On a date, the publish check
  rejects a stored `data.d > 5`, and the row reads "D is after 5". The next
  action that writes turns it into `data.d > "5"`. The check accepts that text,
  which compares as text, so no date before the year 5000 matches. An action
  that writes nothing new leaves the stored text alone. A literal the builder
  cannot convert now keeps its text until the author replaces it.

  An older fault touches that kept text. `serializeAst` in `src/cel/check.ts`
  prints a double of 1e21 or more as `1e+21.0`, and `parseAst` rejects that
  text. It shows in a raw row, such as `data.amount * 2.0 > 1e30`. It also
  shows in a kept literal, such as `data.count > 1e30` on a whole number. Risk
  (Low): an edit of another row writes a condition that fails the publish check.

  Upgrade entry: `serializeAst`.

  On a whole-number field, the publish check accepts an ordering with a decimal,
  such as `data.count > 1.5`. The builder cannot write it, so the row stands
  dashed and asks for a value although the condition is valid. The row was
  dashed before too; the change only keeps the text. Open for the owner: should
  such an ordering read as a raw row, or keep the controls and the dash?

  Upgrade entry: `readLeaf` in `conditionLogic.ts` and `readRuleRow` in
  `ruleLogic.ts`.

The critique and the audit of 2026-11-02 left the observations below. Each one
waits for an owner ruling or for the change it names.

- **The Map clamps a long grouped sentence at six lines.** A cut at a clause
  boundary, with the full text in the accessible name, is `studio-canvas`
  work.
- **The add commands take two styles.** At the top level "+ Add row" and
  "+ Add group" keep the ghost accent. Inside a group, "+ Add row to this
  group" takes the slate authoring command.
- **A group added to an empty builder reads back flat.** Its one finished row
  writes bare, so the next read shows a plain row.
- **Each keystroke commits to the draft.** A value input writes through the
  autosave on every key. So an author who deletes `1000` with Backspace writes
  100, 10 and 1 on the way, and the row then holds `1`. Selecting the text and
  deleting it holds `1000`. The draft text already behaved this way. Since
  `keep-unfinished-condition-rows`, an unfinished row also keeps that last value
  beside other rows.

  A raw rule row does the same (`RuleBuilder.tsx`). Emptying
  its CEL input with Backspace leaves the last fragment in the stored rule. One
  example is `data.amount > 5.0 && (d)`, under an empty input. The publish check
  rejects that fragment. Before this change, the emptied row left the rule.
- **The × remove control wraps alone at 1280px and at 1024px.** It stands on
  a line of its own under the row's other controls.
- **Row 0 has no gutter.** Its controls sit left of the later rows' controls,
  which follow the joiner.
- **The value placeholder reads 4.12:1 in light and 3.60:1 in dark.**
- **The incomplete flag has no `aria-describedby` link.** A screen reader
  hears the row's controls without it.
- **Rows repeat the names field, operator and value.** SENTENCE-9 above
  records it.
- **The operand switch keeps a pair between operands of one shape alone.**
  Arrowing from a number field through a text field and back still resets the
  operator and the value.

## Open from studio-who-acts-fixes (needs its own OpenSpec change)

The change repaired the Who acts section and left four points to a later change.

- **WHOACTS-1: no studio control edits `allowedGroups`.** The group picker
  keeps the list for a group step. A process with no group step has no way to
  declare one. Risk (Medium): a bare person field then offers nobody, and a
  participant meets a plain text input for the id.

  Upgrade entry: an `allowedGroups` editor on the Settings tab's Access view.
- **WHOACTS-2: a bare person field offers nobody on a body with no
  `allowedGroups`.** "Add a person field" can create one. The
  unwritten-field warning covers the first stall only. Risk (Medium): the
  participant meets a plain text input and may type any well-formed id.
- **WHOACTS-3: the kind switch to a call keeps `assignment`.** The step then
  has no Who acts section, and every who-acts sentence aims at the JSON
  surface. Risk (Low): a stale assignment stays on the step. Removing it on
  the switch is the cleaner end.
- **WHOACTS-4: the unwritten-field check says nothing applies a default.**
  `checkUnwrittenTechnicalFields` and its comment in `draft/view-flags.ts` say
  so, while `src/runtime/instances.ts:197` does apply one. Risk (Low): a
  defaulted technical field may read as unwritten.

## Open from ui-strings-screen-fixes (needs its own OpenSpec change)

The change repaired the UI-strings screen and left six points to a later change.

- **UISTR-1: the admin area nav overflows a narrow window.** It holds eight
  buttons in a flex row that does not wrap. It measured 906px at a 390px window
  on 2026-12-16. Every admin page therefore scrolls sideways on a phone. The
  `unified-shell` requirement "The header wraps at every width" permits it
  today. Risk (Medium): an operator on a phone reaches the right-hand areas
  only by a sideways scroll. The document measured 1128px wide at 390px with a
  German interface.

  Upgrade entry: a wrapping or collapsing nav in
  `packages/web/src/shell/navStyles.ts`. The fix belongs to `unified-shell`.
  It reaches every area, since all of them share that nav.
- **UISTR-2: no admin editor asks before the operator leaves it with unsaved
  input.** The area nav, the account menu and the browser Back button all
  discard it. The UI-strings screen asks on an area or locale switch only. The
  data list detail screen shares the gap. Risk (Medium): an operator loses
  typed input with no warning.

  Upgrade entry: one shared leave guard for the admin editors, covering the
  shell navigation and the browser Back button.

- **UISTR-3: Enter in an override does not save.** The table and the footer
  sit outside a form. A keyboard operator who edits row 5 tabs past every row
  to reach Save. Risk (Medium): slow keyboard editing across a long list.

  Upgrade entry: wrap the table and footer in a `<form onSubmit>` in
  `UiStringsScreen.tsx`.
- **UISTR-5: focus falls to the document after a save.** The Save button
  disables itself while it saves. A keyboard operator loses their place, after
  a failed save too. Risk (Medium): the operator tabs from the top again.

  Upgrade entry: keep the button focusable with `aria-disabled` and a guard
  in `save`, or restore focus to it afterwards.
- **UISTR-6: the placeholder reads at low contrast.** It repeats the shipped
  wording in the user agent's grey, at 4.12:1 in the light scheme and 3.60:1 in
  the dark one. No `::placeholder` rule exists. Risk (Medium): grey is the only
  cue that separates "no override" from a typed override.

  Upgrade entry: a global `::placeholder` rule in
  `packages/web/src/shell/global.css` that uses the muted text token.

  Still open, and global (2026-12-27). The participant comment box shares the
  grey. The steps rail filter sets its own placeholder color.
- **UISTR-7: the column headers scroll away, and the slice is not in the
  address.** Mid-list in 1223 studio rows, nothing names the override column.
  Area, locale and search stay out of the URL, so a reload or Back opens
  `shell` again. Risk (Low): extra scrolling and a lost view.

  Upgrade entry: a sticky `th` at 40rem and wider, and `area`, `locale` and
  `q` mirrored into the search params.

## Open from password-policy (needs its own OpenSpec change)

The browser audit of `password-policy` (2026-12-17) surfaced two gaps outside
that change's scope. The PWPOLICY tag is local to this section.

- **PWPOLICY-1: the policy view's two checkboxes are 13px native boxes.** The
  label row carries the pointer target. This is the same class as FIELDCARD-15.
  Risk (Low): the target meets WCAG 2.5.8 only through the label row.

  Upgrade entry: pad the label row to 24px or more, or enlarge the box, in
  `PasswordPolicyView.tsx`.
- **PWPOLICY-2: stored defaults never read as "Defaults apply" again.** Once an
  operator saves any policy, even one equal to the defaults, the status line
  reads "Saved by ...". No UI deletes the stored row. An operator cannot tell
  stored defaults from untouched defaults at a glance. Risk (Low): a test
  tenant stays dirty and the status text misleads.

  This is a product question, so the owner decides. Either Restore defaults
  plus Save deletes the row, or the status text says the stored policy equals
  the defaults.

## Open from password-change-at-login (needs its own OpenSpec change)

The audit of `password-change-at-login` (2026-12-17) surfaced two gaps outside
that change's scope. The PWCHANGE tag is local to this section.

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

## Open from studio-first-steps-stay-calm (needs its own OpenSpec change)

The change's review parked one finding. The FIRSTSTEP tag is local to this
section.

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

## Open from page-language-follows-locale (needs its own OpenSpec change)

The change set `<html lang>` from the interface language. It left authored
text unmarked everywhere. Its audit found two older gaps beside it. The
PAGELANG tag is local to this section.

- **PAGELANG-1: authored text has no `lang` of its own.** Every site that
  prints authored text can print a language other than its region's.
  Under `.shell lang="en"`, the process surface prints text in the content
  locale. Sites: `canvas/CanvasView.tsx`, `screens/FormEditorScreen.tsx`,
  `panels/StepPage.tsx`, `panels/PathsPanel.tsx`, `panels/TimersPanel.tsx`
  and `panels/FormTabStrip.tsx`, plus the label inputs.

  `TemplatesScreen.tsx` resolves template labels in the interface locale
  through `templateDisplayName` and `localizedText`. The process list in
  `ProcessesScreen.tsx` prints base-locale labels. `panels/FormPreview.tsx`
  and `panels/FieldCatalogPanel.tsx` pass the content locale to `FieldForm`.
  Both previews are inert.

  The participant's `areas/app/screens/TaskScreen.tsx` and `StartScreen.tsx`
  print authored text through `resolveText` under the root language. They
  are not inert, so a follow-up starts there. `localizedText` returns the
  first non-empty entry when the wanted locale has none. `resolveText` falls
  back to the base locale. Neither tells the caller which language it printed.
  Risk (Medium): a screen reader voices a German label in the interface voice,
  or the reverse.

  Upgrade entry: `localizedText` and `resolveText` return the locale they used.
  Each site sets `lang` on the label's element. The fix belongs to
  `authored-content-localization`.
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

## Open from close-write-path-authorization-gaps (needs its own OpenSpec change)

The change routed every write refusal through the reader check. Its final
review found one path it left open. The DEGRADED tag is local to this section.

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

## Open from harden-server-before-1-0 (needs its own OpenSpec change)

The change closed three findings. It left two gaps in the web UI. The
HARDEN tag is local to this section.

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

## Open from adopt-studio-steps-layout (needs its own OpenSpec change)

The change's last re-review derived one finding and did not reproduce it. The
RAILPRESS tag is local to this section.

- **RAILPRESS-1: a press on the step page can be lost in a narrow window.**
  Below 64rem the rail stands above the step page, capped at 20rem. With one or
  two steps, the rail is shorter than the cap once an open name commits. The
  step page then moves up during a press on it. The press on rail rows and add
  controls has a guard (`panels/StepsRail.tsx`); the step page has none. The
  foot and the cap predate the change. Risk (Low): the author presses again.

  Upgrade entry: confirm it in a browser first. Then hold the commit until the
  release, or hold the rail's height.

## Open from keep-readers-on-renamed-values (needs its own OpenSpec change)

The change closed four findings. It left one stale premise in a live spec, and
its browser check found three gaps. The READERS tag is local to this section.

- **READERS-1: the checks rail says the engine applies no `default`.** The live
  requirement "The rail reports an unwritten technical field" in
  `openspec/specs/studio-checks-rail/spec.md` states that nothing in the
  engine applies a `default` to `instance.data`. The function
  `checkUnwrittenTechnicalFields` in
  `packages/web/src/areas/studio/draft/view-flags.ts` follows that premise.
  `applyFieldDefaults` (`src/runtime/fields.ts`) seeds every unset field from
  its `default` at instance start. The rule still reports a technical field
  whose only writer is a `default`. Risk (Low): the rail raises a warning for
  a field that holds a value.

  Upgrade entry: decide whether a `default` exempts a technical field. Then
  align the requirement and the check, with the Read by section's writer
  rule from this change.

- **READERS-2: a choice rename announces and rewrites on every keystroke.**
  The Name input of a choice commits per keystroke, as the field label does.
  Typing "Under review" gave 11 announcements in the rewrite line's polite
  region. Each partial value moved the guard's literal on the way. The final
  draft is right. Risk (Medium): a screen reader user hears a stream of counts.

  Upgrade entry: commit the derived value on blur, as the "Stored value" input
  does, or announce only after a typing pause.

- **READERS-3: an advisory check shows in the refusal tone on the field card.**
  The new "Worth a look" check prints in slate on the Checks tab. The field
  card's Choices heading and the entity rail badge show it in red.
  `CardSection` and `EntityTabs` ignore the severity, which predates this
  change. Risk (Low): the card overstates a hint as a blocker.

  Upgrade entry: pass the severity to both, and pick the tone from it. The
  badge's accessible name "1 issues" (`EntityTabs.tsx`) needs its plural there
  too.

- **READERS-4: a commit in the Choices Developer view confirms off screen.**
  The rewrite line stands under the field's label, as design D7 places it. At
  1280 by 720 it sits 242px above the visible area after a "Stored value"
  commit. The polite region still announces. Risk (Low): a sighted author sees
  no confirmation.

  Upgrade entry: repeat the sentence beside the Choices zone, or scroll the
  line into view on commit.

## Open from contract-signature-covers-reads (needs its own OpenSpec change)

The change made the contract signature cover what a caller reads. It also gave
the subprocess section a binding line and "Call the newest version". It left
four gaps, and its browser check found three more. The CALLS tag is local to
this section.

- **CALLS-1: the cross-process check and the `child` operands read a hand-loaded
  child.** The checks and the condition builder take the child body an author
  loads by hand (`loadedChildren` in `draft/store.tsx`). They never read the
  bound version, which `calls` already holds. Risk (Medium): a call to a
  process nobody loaded gets no cross-process check, and its `child` operands
  stay empty.

  Upgrade entry: feed `boundChildren` from `calls` into `runValidation`'s
  `loadedChildren` argument and into `childOperands` in
  `panels/shared/conditionLogic.ts`.

- **CALLS-2: the studio reads each version list once per mount.** The
  provider in `draft/callFetch.ts` fetches a called process's versions on
  first sight and never again. A version published during the session shows
  after a reload. Until then the binding line names an older newest version.
  Risk (Low): "Call the newest version" stays absent, or adopts a stale newest
  version.

  Upgrade entry: refetch the list when the Steps tab opens, or on a timer.
  Drop the cached entry in `draft/callFetch.ts` to force the read.

- **CALLS-3: an adoption counts no `inputMapping` key the newest version
  drops.** The result region counts `child.data` reads in path guards and
  `outputMapping` values. An `inputMapping` key that names a field the newest
  version no longer takes in shows only as the row's marked entry. Only
  publish refuses it. Risk (Low): an author adopts a version and learns of
  the dropped key at publish.

  Upgrade entry: count those keys in `draft/adoptContract.ts`'s plan and add a
  sentence to the result region.

- **CALLS-4: a body read that always fails retries on every draft change.**
  `resolveCalls` in `draft/callFetch.ts` drops a failed read and asks again
  on the next draft change. A pinned version that does not exist answers 404,
  so each keystroke sends one request. The step's status note flips between
  failed, loading and failed. The chaining fetch behaves the same way. Risk
  (Low): needless requests and a flickering note while the pin stays wrong.

  Upgrade entry: tell a 404 apart from a network failure in
  `draft/callFetch.ts`. Keep a 404 until the process id or version changes,
  and retry a network failure with a backoff.

- **CALLS-5: the stale-read sentence contradicts the line before it.** A press
  that moves nothing reads "No condition needed a change." Then a second
  sentence says a condition reads a value the newest version does not give
  back. Both print in plain ink. Risk (Low): the author reads the first
  sentence and misses the broken read.

  Upgrade entry: print the stale sentence in the warning tone, and drop the
  first sentence when the stale count is above zero.

- **CALLS-6: a failed body read offers no Retry.** The failed sentence says a
  change to the draft tries again. No control retries the read, and the
  command has no undo either. Risk (Low): the author edits the draft to force
  a retry.

  Upgrade entry: add a Retry command beside the failed sentence in
  `panels/SubprocessSpecEditor.tsx`.

- **CALLS-7: the hand-loaded child's legend prints a code name, and the picker
  lists the process itself.** The legend of the CALLS-1 file input reads
  "cross-process check (checkSubprocessChildRefs)" (`steps.crossProcessLegend`).
  The process picker also offers the parent as its own child, which publish
  then refuses as a cycle. Both predate this change. Risk (Low): a machine
  word on screen, and a choice that can never publish.

  Upgrade entry: give the legend author's words, or retire the input with
  CALLS-1. Leave the open process out of the picker's list.

## Open from keep-unfinished-condition-rows (needs its own OpenSpec change)

The design check of `keep-unfinished-condition-rows` (2026-12-28) found the
gaps below. A held row is an unfinished row whose earlier comparison still
counts. UNFINISHED-4 to UNFINISHED-7 are older faults of the rule builder, and
one follow-up change fits them. Short file names stand under
`packages/web/src/areas/studio/panels/shared/`. The UNFINISHED tag is local to
this section.

- **UNFINISHED-1: a row's flag can read as "this row does not count", or ask for
  the wrong thing.** A held row and a row never finished both show "Needs a ...
  before it is written." (`ConditionBuilder.tsx:290`, `RuleBuilder.tsx:315`).
  A `1.5` on a whole-number field shows in the input while the flag asks for a
  value. In the rule builder, a row with an empty field picker asks for a value.
  The condition builder uses `condition.incompleteField` there.

  The change left the UI strings alone on purpose, as its proposal says. Open
  for the owner: a second flag for a held row, such as "Needs a value. Until
  then its earlier comparison counts." Risk (Medium): an author publishes and
  believes that the held comparison is out.

  Upgrade entry: `LeafItem` in `ConditionBuilder.tsx` and the flag in
  `RuleBuilder.tsx`.

- **UNFINISHED-2: the held sentence says that the condition stays while it
  changes.** A finished row beside the held one, or a press on "and", changes
  the condition at once. The sentence also says "the row" when several are
  unfinished. The delta specs of the change quote this wording, so a new
  text needs a spec change. Risk (Low): the
  author doubts that the other edit counted.

  Upgrade entry: `condition.sentence.held` in
  `packages/web/src/i18n/catalogs/studio.ts`.

- **UNFINISHED-3: a built row can read as "a hand-written rule".** A literal of
  the wrong type keeps its raw text as the last form, and the sentence cannot
  name it (decision D5 of the change's design). This happens after a field
  changes from Text to Whole number. Risk (Low): the sentence hides the value,
  and only the Developer view shows it.

  Upgrade entry: print the stored literal in the clause, from
  `unwritableRow` in `conditionLogic.ts`.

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

- **UNFINISHED-8: a screen reader hears neither the changed sentence nor the
  flag.** Neither sentence stands in a live region (`ConditionInput.tsx:263`,
  `RuleInput.tsx:145`). The rule's row list also has no description
  (`RuleBuilder.tsx:217`). "The incomplete flag has no `aria-describedby` link"
  above records the flag for the condition builder. No screen reader ran. Risk
  (Medium): the user misses that the old comparison counts (WCAG 4.1.3 on a
  strict reading).

  Upgrade entry: describe the value control with the flag. Put the sentence in a
  polite live region that waits for a typing pause.

- **UNFINISHED-9: the page reads as finished while a row is unfinished.** The
  Ways out header keeps its Done mark, the header bar says "Saved" and Checks
  counts nothing. The mark does not read the rows (`panels/StepPage.tsx:579`
  draws it). Risk (Low): the author leaves the dashed row behind.

  Upgrade entry: leave out the Done mark while a row is unfinished.

- **UNFINISHED-10: the rule prints `==` and `!=` where the condition builder
  uses words.** See `RuleBuilder.tsx:267`. "Folding the rule builder onto the
  condition builder" above covers the fold without naming this. Risk (Low): an
  author must read operator signs.

  Upgrade entry: that fold, or the condition builder's operator words.

- **UNFINISHED-11: two sizes in the rule builder sit off the type ramp.**
  `RuleBuilder.tsx:82` sets 0.8rem and `:107` sets 1.1rem. STEP-3 above names
  only the condition builder's glyph. Risk (Low): type drifts outside the roles
  `DESIGN.md` names.

  Upgrade entry: use the roles of `DESIGN.md`.

## Refused simplifications (kept so the next sweep does not re-propose them)

Each entry below names a cut somebody proposed, the reason a reviewer refused
it, and the measurement or citation that refused it. The record exists so the
next over-engineering sweep does not price the same cut twice. It came out of
the ponytail audits of 2026-07-26 through 2026-08-18. Every path was re-checked
against the tree on 2026-09-10. A line number appears only where no symbol
identifies the site: gate script lines, test assertions and spec lines. A dated
count is history and stays as measured.

Entries 1 to 9 come from the 2026-08-16 survey. Entries 10 to 45 are the
deliberate refusals, all of them. Entries 46 to 50 come from the library
audit of 2026-09-10.

1. Five dependencies each earn their place. `@dagrejs/dagre` drives a layered
   layout with group-collapse. `@panzoom/panzoom` backs the canvas transform.
   The `lucide-react` imports named 17 icons on 2026-08-16, and the package
   tree-shakes. `jose` covers remote JWKS. Both `zod` and
   `@marcbachmann/cel-js` are load-bearing. `immer` already left the tree.
2. Extracting `packages/form-ui` further stayed refused. Its `react-dom` and
   `zod` peers are both real. The call `renderToStaticMarkup` runs in its
   tests, and `resolveLocalizedText` pulls zod transitively through
   `packages/form-ui/src/locale.ts`. The package measured 535 lines over eight
   files on 2026-08-16, with two consumers. That is still no shared-package
   proposal.
3. Hand-rolls that a platform feature would replace were checked and found
   absent. `crypto.randomUUID`, `Intl.NumberFormat` and `<dialog>` with
   `showModal()` already sit where a hand-roll would.
4. Collapsing `src/tenancy/` was refused. It is 360 lines over four files, and
   each of `connections.ts`'s four injected dependencies has a test passing
   something else. Its pool map carries the `ponytail:` marker naming the
   missing eviction.
5. Shortening the gate scripts was refused. Their length is comments recording
   measured traps.
6. Deleting an unused example was refused. On 2026-08-16 the directory held
   four `examples/*.json` files, referenced 176, 44, 25 and 23 times across
   docs, seed, specs and compose. It holds nine today.
7. Deleting unreferenced CSS classes was refused. On 2026-08-16 template
   literals built the `admin-badge-*`, `app-stamp-*` and `studio-diff-*`
   names, so a selector grep missed them on purpose. Those literals have since
   left the tree, and the reasoning stays: a class a grep cannot find is a
   class to check by hand.
8. Replacing `packages/web/src/areas/studio/canvas/` with a graph library was
   refused. The directory stays hand-rolled SVG.
9. The route table in `src/http/server.ts` holds four `req.method ===`
   comparisons today. Finding 11, recorded under
   "Decided, not yet built" above, is the one open question over it, and it
   asks about a platform feature rather than duplication.
10. **Finding 2, an all-or-nothing recipient rule over `nodemailer`.** Declined
    2026-08-18. Its only public send entry bundles the RCPT check with the
    message transfer. The library proceeds to `DATA` once it accepts any
    recipient. No configuration restores the rule the spec requires.
    [`src/handlers/notification-email.ts`; the requirement "Every recipient
    is accepted before the message is sent" in
    `openspec/specs/notification-email-action-handler/spec.md`]
11. **Finding 5, merge `RuleInput` into `ConditionInput`.** Rejected
    2026-08-16. A `git diff --no-index` run that day reported 51 insertions
    and 84 deletions over the two files, then 267 combined lines. The default
    operand has no counterpart on a path guard. Since
    `studio-condition-builder-expansion`, both builders compare against a
    field. The merge stays refused. Folding the rule builder's model onto the
    condition builder's is a separate deferral, recorded in that change's
    entry above. [`packages/web/src/areas/studio/panels/shared/RuleInput.tsx`
    and `ConditionInput.tsx` beside it]
12. **Finding 22, `Intl.NumberFormat` for `formatDuration`.** Rejected
    2026-08-16. The test file
    `packages/web/test/reporting-reportingLogic.test.ts:90-110` pins 13
    strings across `en` and `de`, among them `"4.5 s"` and `"5,5 Std"`. The
    formatter renders `"4.5 sec"` and `"5,5 Std."` instead.
    [`packages/web/src/areas/reporting/screens/reportingLogic.ts`,
    `formatDuration`]
13. **`Intl.RelativeTimeFormat` for `waitingLabel`.** Rejected 2026-08-05, after
    surviving five scans as a finding. Four tests in
    `packages/web/test/inboxLogic.test.ts` pin `"5m"`, `"3h"`, `"2d"` and
    `"just now"`. Narrow style renders `"5 min. ago"`, and no style renders
    `"5m"`. Re-file it as a design change, never as a standard-library swap.
    [`packages/web/src/areas/app/screens/inboxLogic.ts`, `waitingLabel`]
14. **A shared changed-file collector for `prose.sh` and `whitespace.sh`.**
    Rejected 2026-08-05. Only `prose.sh` runs `git diff --name-status -M`, and
    it does so to read a renamed file's baseline at its old path.
    [`scripts/gates/prose.sh:90`, `scripts/gates/whitespace.sh:55`]
15. **Delete the unused registry seams.** Rejected. That set is
    `devHeaderResolver`, the action `Registry`, the `DataSourceRegistry`, the
    `AssignmentRegistry`'s multi-strategy handlers, `exampleRegistry.ts` with
    `RegistryPanel.tsx`, and `Action.execution`'s reserved enum. The enum has
    since narrowed to `async` (`tighten-publish-contract-checks`). `CLAUDE.md`
    records the reserved enum and the dev-header seam as v1 boundaries, and
    the registries as the plugin seam. The two studio files have
    since left the tree on their own change, on 2026-08-18; the rest stand.
16. **Delete `Action.execution` specifically.** Rejected on a second ground. It
    sits inside `ProcessBody`, so removing it moves the `definitionHash` of
    every stored body carrying it. The field `definitionStatus` sits outside the
    body, so it does not.
17. **Replace the `migrateInstances` and `findOrphanKeys` keyset loop.**
    Declined 2026-07-26. [`src/engine/migration.ts`]
18. **Collapse `requireRole` and the role constants.** Rejected. The call sites
    ask about genuinely different roles. [`src/auth/authorize.ts`,
    `requireRole`]
19. **Reduce `checkAndRecordAttempt`'s parameters.** Rejected. Tests exercise
    each with different values. The signature read `(map, email, now)` when
    the cut was proposed; it has since grown a `maxAttempts` and a `capacity`
    parameter. [`src/auth/login.ts`, `checkAndRecordAttempt`]
20. **Collapse the two `ActorResolver` implementations.** Rejected. Both
    `src/auth/jwt.ts` and `src/auth/resolve.ts` are real implementations.
21. **Collapse the i18n catalogs into one.** Rejected. The JSON contract is
    multi-locale by construction, and the app area ships a real `de` in
    `packages/web/src/i18n/catalogs/app.ts`. Finding 20 cuts unused keys
    instead.
22. **Drop `optionText`'s `if (!attributes) return label` guard.** Rejected
    2026-08-16. The `attributes` parameter types as `Record<...> | undefined`,
    and `Object.values(undefined)` throws a `TypeError`. Only the guard's
    sibling was dead, the `parts.length === 0` branch, and that branch is cut.
    [`packages/form-ui/src/FieldForm.tsx`, `optionText`]
23. **Finding 39, merge `isGroup` and `isGroupField`.** Rejected 2026-08-16.
    Both bodies read `field.field.type === "group"`. The only module both call
    sites import at runtime is `types.ts`, which emits no JavaScript and
    reaches them through `import type`. Hosting the predicate there turns a
    type-only module into a runtime one, for three duplicated lines.
    [`packages/form-ui/src/FieldForm.tsx`, `isGroup`;
    `packages/form-ui/src/submit.ts`, `isGroupField`]
24. **Finding 9, delete `parseJsonb` as dead.** Rejected. A separate
    `parseJsonb` exports from `src/engine/host.ts`. `src/http/admin-routes.ts`
    names it on six lines, and `test/data-list-columns.test.ts` imports it. It
    returns `undefined` on a parse error, where the `src/engine/drafts.ts`
    export the `templates.ts` mapper shares lets that error throw.
25. **Finding 9, merge `toTemplate` and `toDraft`.** Rejected. The two map
    different columns. One question stays filed and unresolved: does `Bun.sql`
    ever hand back raw text on the `drafts` and `templates` columns? A negative
    answer kills the string guard and ten further inline sites.
    [`src/engine/templates.ts`, `toTemplate`; `src/engine/drafts.ts`,
    `toDraft`]
26. **Finding 26, a shared `requireAnyRole(actor, ...roles)`.** Rejected
    2026-08-16. The comment above `requireAuthoring` in
    `src/http/studio-routes.ts` rejects it and names one specific pair on
    purpose. `requireStudioRead`, in the same file, binds to the same rule by
    reference. The three helpers also raise three different messages, each
    naming its own role set. [`src/http/admin-routes.ts`,
    `requireDataListRead`]
27. **Finding 39, merge `requireNonBlank` and `requireString`.** Rejected
    2026-08-16. They differ three ways. `requireNonBlank` rejects
    `!value.trim()` and returns the untrimmed value, because trimming a password
    would store a secret the operator never typed. `requireString` rejects
    `raw.length === 0` and bounds the result at `MAX_KEY_LENGTH`. The messages
    differ too, `must not be empty` against `is required`. The input `"   "`
    passes `requireString` today and would fail a merged rule.
    [`src/http/admin-routes.ts`, `requireNonBlank` and `requireString`]
28. **Finding 54, inline `resolveBaseLocaleChange`.** Declined 2026-08-18. It
    exports on purpose: `studio-processHeaderLogic.test.ts` drives it as a pure
    function, and `ProcessHeaderBar` has no DOM test harness. The extraction is
    the only way to reach the base-locale sync regression it guards.
    [`packages/web/src/areas/studio/screens/processHeaderLogic.ts`]
29. **Finding 39, inline `resolveActor(req, resolver, db)`.** Rejected
    2026-08-16. Its body is one line, `resolver(req.headers, db)`. The command
    `git grep -o 'resolveActor(' -- src | wc -l` prints 22, the declaration
    among them. The archived change `2026-08-05-dedup-server-helpers` created
    the helper by collapsing four copies, and the doc comment above it says
    so. Inlining would reverse that change to save three lines.
    [`src/http/routes.ts`, `resolveActor`]
30. **Finding 39, inline `accountName.ts` into `Chrome.tsx`.** Rejected
    2026-08-16. The file is 15 lines with one call site, and it carries its own
    three-case test. Inlining moves the logic into a React component, so those
    three cases need a render to reach. The test then dies or grows a renderer.
    The change `2026-08-16-ponytail-cleanup-fetch-hooks-and-imports` declined
    finding 37 on this same ground. [`packages/web/src/shell/accountName.ts`]
31. **Finding 39, derive `onGoToArea` and `onGoToProfile` from the `go` prop.**
    Rejected 2026-08-16. Two derivations exist, not one. Each of the four area
    roots builds its own href as `/${a}`. The file `shell/App.tsx` passes
    `areaHref(a, "/")` at both of its `onGoToArea` sites, and `Chrome` serves
    both callers. [`packages/web/src/shell/App.tsx`]
32. **Finding 39, merge `listComments` and `listAttachments`.** Rejected
    2026-08-16. The two differ in path segment and in return type, a comment
    page against an attachment page. A merged function needs a type parameter
    and a segment argument, and would run longer than the pair it replaces.
    [`packages/web/src/areas/app/screens/TaskScreen.tsx`, the two `await`
    call sites]
33. **Finding 8, cut the 45-line comment above `armStepTimers`.** Rejected
    2026-08-16. The block states facts: totality, the CEL evaluation contract,
    and a magnitude bound from a real overflow analysis. None of it is process
    history, which is what the comment rule targets.
    [`src/engine/duration.ts`, the doc comment above `armStepTimers`]
34. **Finding 24, a generic `NamedError` base class.** Rejected 2026-08-16.
    Only `RequestShapeError` and `NotFoundError` are name-only.
    `InstanceNotRunningError` and `InstanceRunningError` each carry
    `instanceId` and `status` as readable state, and a caller distinguishes
    outcomes on it. A shared base would drop that state.
    [`src/errors.ts`, the four classes named]
35. **Finding 27, delete `BINARY_ROUTES`.** Rejected 2026-08-16. The
    requirement "`BINARY_ROUTES` declares every route that returns stored
    bytes" in `openspec/specs/http-wrapper/spec.md` names it. Its own comment
    says a person keeps the list in sync by hand, since no static walk of
    `routes` can derive it. Deleting it deletes a spec requirement written
    after a measured `/admin/*` route collision.
    [`src/http/server.ts`, `BINARY_ROUTES`]
36. **Finding 29, cut four thin delegates in `src/cel/eval.ts`.** Rejected
    2026-08-16 for two of the four. The function `buildTransformContext`
    re-keys the context against the source catalog rather than delegating. The
    comment on `buildOutputContext` explains why its namespace stays separate
    from the guard context. The other two, `evalTransforms` and `evalFieldMap`,
    are genuine delegates and stay a finding.
    [`src/cel/eval.ts`, the four functions named]
37. **Finding 34, dedupe the two pagination helper sets.** Rejected 2026-08-16
    as a whole. The comments above `MAX_LIST_LIMIT` in `src/runtime/internal.ts`
    and in `src/engine/admin-queries.ts` both call the duplication deliberate.
    The first reads "the numbers agree today by coincidence, not by contract."
    Only `Page<T>` is an unexplained duplicate, and it stays a possible future
    finding.
38. **Finding 35, `Map.groupBy` for `groupMs`.** Rejected 2026-08-16. It would
    replace nine lines, and it needs `tsconfig.json`'s `lib` raised from
    `ES2022` to `ES2024` repo-wide. That blast radius is disproportionate.
    [`src/engine/reporting.ts`, `groupMs`]
39. **Finding 40, drop `JwtResolverConfig.localRolesClaim`.** Rejected
    2026-08-16. A call at `test/auth-jwt.test.ts:121` passes
    `localRolesClaim: "groups"`. The `?? "roles"` fallback inside
    `jwtResolver` is a default rather than dead code. [`src/auth/jwt.ts`,
    `JwtResolverConfig.localRolesClaim`]
40. **Finding 41, drop ten `src/` exports whose only importer is a test.**
    Rejected 2026-08-16. A test importer is an importer, and `export` is how the
    test reaches the symbol. The ten are `singleTenantSource`,
    `parseExpression`, `projectInstance`, `managerOfStarterStrategyDef`, the
    pair `InvalidTenantKey` and `TenantKeyTaken`, `checkDbReady`,
    `clientAddressOf`, `parseAuthIssuers`, `MAX_OVERRIDE_VALUE_LENGTH` and
    `countUiStringOverrides`. Two symbols with no importer at all,
    `checkTemplateKey` and `SUPPORTED_LOCALES`, lost their `export` instead.
41. **Finding 14, a copy-pasted `tFill`.** Rejected 2026-08-16. Only
    `areas/admin/catalog.ts` declares `tFill`, and only
    `areas/reporting/catalog.ts` declares `tCount`. The bodies differ: `tFill`
    walks `Object.entries(values)` with `replaceAll`, and `tCount` runs one
    `replace` on `{n}`. Each has one declaration, so neither is duplication.
42. **Finding 17, four area clients declare `listProcesses`.** Rejected
    2026-08-16 as a dedup. Three of the four agree exactly. The reporting
    area's version reads a different route, `/reporting/processes`, and
    unwraps `{processes}` from the body. It stayed its own function.
    [`packages/web/src/areas/reporting/api/client.ts`]
43. **Finding 17, `getInstanceRecord` is byte-identical.** Not a refusal: a
    correction, kept because the claim recurs. The two bodies differed by one
    local name, `query` against `params`, so "byte-identical" did not hold.
    The merge still landed, in the archived change
    `2026-08-17-ponytail-web-client-catalog-dedup`.
44. **Finding 17, route three types through the engine's exports map.**
    Rejected 2026-08-16. `HistoryEntry` reaches `packages/web` through the
    `./schema` entry. Of the three types named, `VersionSummary` lives in
    `src/engine/definitions.ts` and `InstanceRecordElement` in
    `src/runtime/record.ts`, files that map does not publish, and
    `InstanceRecordPage` has no engine declaration at all. Widening the engine
    package's public surface is an engine decision, and a `packages/web`
    refactor does not get to make it. The three moved to
    `packages/web/src/api/types.ts` instead.
45. **Finding 13, the `useFail(onUnauthorized, setError, describe)` signature.**
    Rejected 2026-08-16. That shape misses `shell/ProfilePage.tsx`, whose two
    sites answer with `setLoadFailed(true)` and `setSaveFailed(true)`. The
    shipped shape is `useFail(onUnauthorized, onError)`, taking the failure
    handler itself. Further sites, `TaskScreen.tsx` and `PlayerScreen.tsx`
    among them, kept their own ladder and share only the `is401` predicate.
    [`packages/web/src/shell/useFail.ts`]
46. **Replace the SMTP client with nodemailer.** Rejected 2026-09-10.
    `nodemailer` 10.0.3 runs under Bun 1.3.11 and delivers to Mailpit. It
    still cannot serve here. Its connection sends `DATA` once any recipient
    is accepted, and reports the rest as rejected. No option turns that off.
    The spec forbids a partial delivery, because a transient retry would then
    send a second copy to every accepted address. That rule stays. The wire
    code stays with it. [`src/handlers/notification-email.ts`,
    `openspec/specs/notification-email-action-handler/spec.md`, "Every
    recipient is accepted before the message is sent"]
47. **Route through `Bun.serve({ routes })`.** Rejected 2026-09-10. The
    hand router is `seg`, `match` and one loop, about 25 lines. The rest of
    the dispatch stays under either router: the navigation check before the
    match, the tenant handle per request, the preflight derived from the
    table, and the binary exit. Bun's router derives no preflight. It also
    answers only through a listening server, so the 16 suites that call
    `createServer` with a bare `Request` would each need a port.
    [`src/http/server.ts`]
48. **Parse CLI arguments with `node:util.parseArgs`.** Rejected 2026-09-10.
    Both CLIs take positionals only, and `parseArgs` hands the same array
    back under `positionals`. The four scripts read one `process.argv` entry
    each. Nothing shrinks. [`src/auth/cli.ts`, `src/tenancy/cli.ts`]
49. **Format durations with `Intl.DurationFormat`.** Rejected 2026-09-10.
    The formatter renders every non-zero field. It cannot print `5.5 h`, and
    German comes out as `Std.`, against the catalog's `Std`. The largest-unit
    selection stays hand-written either way. [`formatDuration`,
    `packages/web/src/areas/reporting/screens/reportingLogic.ts`]
50. **Move the web area's fetching onto TanStack Query.** Deferred
    2026-09-10, undecided. The tree holds 88 `useEffect` fetches and 49
    loading flags across the four areas. A query cache would earn its place
    only through invalidation after a mutation. That is the stale-UI defect
    class the browser check exists for. Revisit when that class recurs.
    Until then the hand-written clients stay.
