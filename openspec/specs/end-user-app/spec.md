<!-- antislop: allow-file passive-voice -->
# end-user-app

## Purpose

The participant-facing web application (the app area of `packages/web`) for the people who
*do the work* a process describes: log in, see the tasks assigned to them
across every process, fill in a step's form and submit it, and start a new
process. A separate product from the admin/developer area (out of scope
here). Four screens — Login, My tasks (inbox), Task, Start a process — over a
small hand-written History-API routing hook, talking to the engine only
through the HTTP wrapper. Step forms render through the shared `form-ui`
package, so what an author previews in the editor's Player is what a
participant gets. The Task screen also shows a comment thread and an
attachment list with an upload control. Out of scope for v1: case history
view, notifications, and a dedicated `groups` assignment filter (distinct
from `Step.assignment.candidates`, which already matches by an actor's id
or any of their roles — see `instance-query`).
## Requirements
### Requirement: Login screen authenticates against POST /auth/login

The shell, not the app area, SHALL provide the one login screen collecting
email and password and submitting them to `POST /auth/login` (see the
`unified-shell` capability). On success it SHALL persist the returned session
to `localStorage` and navigate to the area the actor's roles select, which for
an actor holding no reserved role is the app area's my-tasks screen (`/app`).
On failure it SHALL display a generic login failure and persist no token.

The app area SHALL NOT carry a login screen of its own.

#### Scenario: Successful login navigates to the inbox

- **WHEN** a participant submits valid credentials on the login screen
- **THEN** the returned session is persisted to `localStorage` and the browser
  navigates to `/app`

#### Scenario: Failed login persists no token

- **WHEN** a user submits credentials `POST /auth/login` rejects
- **THEN** the login screen displays a generic login failure and `localStorage`
  holds no token

### Requirement: Routing is a hand-written History-API hook covering six routes

The app area SHALL implement `/app`, `/app/tasks/:instanceId`, `/app/start`,
`/app/started` and `/app/involved`, with `/login` owned by the shell. It SHALL
do so through the shell's one small hand-written History-API hook, with no
routing library dependency.
Task URLs SHALL be directly shareable and bookmarkable.

The area's own matcher and path builder SHALL work in paths relative to the
`/app` prefix. They SHALL NOT know the prefix themselves. The shell strips it on
the way in and prepends it on the way out.

#### Scenario: Navigating to a task URL directly loads that task

- **WHEN** a user loads `/app/tasks/:instanceId` directly (for example via a
  bookmarked or shared URL) with a valid session
- **THEN** the app area renders that instance's task screen without first
  passing through the inbox

#### Scenario: The area matcher never sees the prefix

- **WHEN** the browser is at `/app/tasks/inst_x`
- **THEN** the app area's matcher receives `/tasks/inst_x`, unchanged from what
  it matched before the consolidation

#### Scenario: No routing library is a dependency

- **WHEN** `packages/web/package.json` dependencies are inspected
- **THEN** no routing library (for example `react-router`) appears among them

#### Scenario: The started-cases URL is directly loadable

- **WHEN** a participant loads `/app/started` directly with a valid session
- **THEN** the app area renders the started-cases screen, without first passing
  through the inbox

#### Scenario: The took-part URL is directly loadable

- **WHEN** a participant loads `/app/involved` directly with a valid session
- **THEN** the app area renders the took-part screen, without first passing
  through the inbox

### Requirement: Any 401 response returns the user to /login

The app SHALL treat a `401` response from any API call as an invalid session:
it SHALL discard the persisted token and navigate to `/login`. The app SHALL
NOT track the token's remaining lifetime client-side; a `401` is the sole
signal that a session has ended.

#### Scenario: A 401 anywhere in the app redirects to login

- **WHEN** any API call made by the app receives a `401` response
- **THEN** the app discards the persisted token and navigates to `/login`

#### Scenario: No client-side expiry check runs

- **WHEN** a persisted token is nearing or past its lifetime
- **THEN** the app performs no client-side expiry check and reacts only to a
  `401` response

### Requirement: My tasks screen lists the caller's inbox via scope=mine

The my-tasks screen (`/`) SHALL issue `GET /instances?scope=mine&limit=200`
and SHALL NOT send any client-derived actor id (e.g. `assignedTo=<my-id>`) —
the server resolves "mine" from the authenticated actor, so a later
group-based assignment extension stays entirely server-side. Each row SHALL
show the process label, step label, waiting time since the current step was
entered, and whether the task is unclaimed or claimed by the current user.

#### Scenario: The inbox request carries scope=mine, not an explicit actor id

- **WHEN** the my-tasks screen loads
- **THEN** it issues `GET /instances?scope=mine&limit=200` with no
  `assignedTo` parameter in the request

#### Scenario: A row shows process, step, waiting time, and claim state

- **WHEN** the inbox contains an instance parked on a step the current user
  is a candidate for
- **THEN** its row displays that instance's `processLabel`, `stepLabel`, the
  time elapsed since `currentStepEnteredAt`, and whether it is unclaimed or
  claimed by the current user

### Requirement: The inbox control bar filters, sorts, and groups client-side

The my-tasks screen SHALL provide a control bar to filter by process, sort by
waiting time / most recent / process, and group by process or ungrouped. All
three SHALL operate over the already-loaded set of rows with no additional
request, since a personal inbox is below the 200-row page limit in practice.

#### Scenario: Filtering by process narrows the visible rows

- **WHEN** a user selects a process in the filter control
- **THEN** only rows for that process remain visible, with no new request
  issued

#### Scenario: Sorting reorders the loaded rows

- **WHEN** a user selects a sort option
- **THEN** the visible rows reorder accordingly, computed from the already-
  loaded set

#### Scenario: Grouping by process clusters rows under process headers

- **WHEN** a user selects "group by process"
- **THEN** the visible rows render clustered under a heading per process

### Requirement: A returned cursor shows a load-more control with a stated scope caveat

If the inbox request returns a pagination cursor, the screen SHALL show a
"load more" control and SHALL state that client-side sort/filter/group apply
only to what has been loaded so far, rather than silently presenting a
partial page as a complete, correctly sorted set.

#### Scenario: A cursor triggers a load-more control

- **WHEN** `GET /instances?scope=mine&limit=200` returns a pagination cursor
- **THEN** the screen shows a "load more" control and a caveat that sorting
  applies only to the loaded rows

### Requirement: The inbox refetches on focus, on manual refresh, and after submission — never on a timer

The my-tasks screen SHALL refetch when the browser window regains focus, via
a visible refresh control, and after every successful task submission. It
SHALL NOT poll on a timer or subscription.

#### Scenario: Regaining window focus refetches the inbox

- **WHEN** the browser window regains focus while the my-tasks screen is open
- **THEN** the screen issues a fresh `GET /instances?scope=mine&limit=200`
  request

#### Scenario: No background polling occurs

- **WHEN** the my-tasks screen is open and the window keeps focus with no
  user action
- **THEN** no further inbox request is issued until focus changes, a manual
  refresh, or a submission occurs

### Requirement: Task screen opens with an explicit Claim step; submission (not field editing) is claim-gated

`GET /instances/:instanceId` SHALL render through `form-ui` with a **Claim**
button (`POST /instances/:id/claim`) when the task is unclaimed. The task
SHALL NOT be claimed merely by opening it — a user MUST be able to view
whether a task concerns them before claiming it. Field editability is
governed solely by `form-ui`'s own `readonly`/`required` handling of the
resolved view (see `form-ui`), independent of claim state — `TaskScreen.tsx`
passes no claim-derived disabled/readonly prop, so an unclaimed task's
non-readonly fields ARE typeable before claiming. What claim state actually
gates is submission: path-submit buttons only become active, sending
`POST /instances/:id/submit`, once the claim succeeds — `submitAndTransition`
itself requires the calling actor hold the claim on an assignment-bearing
step (`NotClaimedError`/`NotClaimantError`), so an unclaimed edit is
inert — typing does not persist anything until a submit the server would
accept.

The screen SHALL choose its claim controls from `assignment` on the loaded
instance view and the authenticated actor id. Five states cover every case:

| Assignment state | Claim controls |
|---|---|
| absent | none |
| present, unclaimed, actor is a candidate | Claim, enabled |
| present, unclaimed, actor is not a candidate | Claim, disabled, visible reason |
| present, claimed by another actor | Claim, disabled, visible reason |
| present, claimed by the actor | Release and Delegate-to |

The table applies to a running instance. The screen SHALL render no claim
control at all on an instance in any other status. Nothing forbids an
`assignment` on a terminal step, so a completed instance can still carry a
claim. Claim, release and delegate all refuse a non-running instance
(`InstanceNotRunningError`). Any control there would always fail.

The screen SHALL NOT display a claimant's actor id. The id identifies an
account, and it means nothing to a reader. The reason for a claimed task
therefore reports that another actor holds it, without naming them.

An absent `assignment` means the step declares none. Nothing exists to claim,
so the screen SHALL render no claim control at all. A disabled control would
state that the action exists, which is false.

That state is the one exception to the claim gate on submission stated above.
No claim exists to gate on. The screen SHALL therefore offer the path-submit
buttons directly, without a claim. `submitAndTransition` accepts a submission
there. It takes one from the instance starter or from a holder of
`system:admin`. Withholding the buttons would leave the task unfinishable
through the screen.

The screen SHALL name the reason in visible text whenever it disables Claim.
It SHALL NOT carry that reason in a `title` tooltip alone. A `disabled`
button suppresses pointer events. Touch devices have no hover. Assistive
technology skips disabled controls.

The screen's own candidate test governs presentation only. `claimStep` stays
the enforcement point, because a caller reaches
`POST /instances/:id/claim` without this screen.

The screen SHALL derive claim presentation from the loaded view on every
mount. It SHALL NOT seed that state to "unclaimed". A user who claims a task,
leaves the screen and returns therefore sees the claim they hold.

#### Scenario: Opening a task does not claim it

- **WHEN** a user opens `/tasks/:instanceId` for an unclaimed task
- **THEN** the form renders with a Claim button, and no claim request has
  been sent

#### Scenario: An unclaimed task's fields are visible and typeable, but not submittable

- **WHEN** a user opens `/tasks/:instanceId` for an unclaimed,
  assignment-bearing task and edits a non-readonly field
- **THEN** the input accepts the edit, but no path-submit action is
  available until the task is claimed

#### Scenario: Claiming enables submission

- **WHEN** a user clicks Claim and the claim succeeds
- **THEN** the form's path buttons become active submit actions

#### Scenario: A step with no assignment offers no claim control

- **WHEN** a user opens a task whose current step declares no `assignment`
- **THEN** the screen renders neither an enabled nor a disabled Claim
  control, and no `POST /instances/:id/claim` can originate from it

#### Scenario: A step with no assignment is submittable without a claim

- **WHEN** the instance starter opens a task whose current step declares no
  `assignment` and whose `availablePaths` is not empty
- **THEN** the screen renders the path-submit buttons as active actions,
  with no claim first

#### Scenario: A non-candidate sees why Claim is unavailable

- **WHEN** the instance starter opens an unclaimed, assignment-bearing task
  and is not a candidate on it
- **THEN** the screen renders Claim as disabled, next to visible text saying
  the task waits for another group
- **AND** that text names neither an actor nor a role

#### Scenario: A task another actor holds reports the claim without an id

- **WHEN** a user opens an assignment-bearing task that another actor has
  claimed
- **THEN** the screen renders Claim as disabled, next to visible text
  reporting that another actor holds it
- **AND** that text contains no actor id

#### Scenario: A non-running instance offers no claim control

- **WHEN** a user opens a completed or cancelled instance whose current step
  declares an `assignment` that still names a claimant
- **THEN** the screen renders no Claim, no Release and no Delegate-to control

#### Scenario: The reason survives without a pointer

- **WHEN** the screen disables Claim for any reason
- **THEN** the reason reads from the rendered text alone, with no hover and
  no pointer event

#### Scenario: Returning to a held task shows the claim

- **WHEN** a user claims a task, navigates to another screen, and reopens the
  same task
- **THEN** the screen renders Release and Delegate-to, and renders no Claim
  control

### Requirement: Release is available at any time; submitting returns to the list

`POST /instances/:id/release` SHALL be available from the task screen at any
time a claim is held. A successful submission SHALL navigate back to the
my-tasks screen without requiring an explicit release first, since the
step changes as part of the submission.

#### Scenario: Release drops the claim without submitting

- **WHEN** a user who holds the claim clicks Release
- **THEN** the claim is released and the form returns to its read-only,
  unclaimed presentation

#### Scenario: A successful submission returns to the inbox

- **WHEN** a user submits an available path successfully
- **THEN** the app navigates back to `/` with no separate release step
  required

### Requirement: Claimed tasks offer a Delegate-to action

The task screen SHALL offer a "Delegate to" control whenever the current
user holds the claim. It is a text input for a target actor id, plus a
submit action calling `POST /instances/:id/delegate`. On success the
form returns to its claimed presentation, with the new claimant
reflected. The current user can no longer submit or release the task,
once delegated away.

#### Scenario: The claimant delegates to another actor

- **WHEN** a user who holds the claim enters a target actor id and submits
  the Delegate-to control
- **THEN** `POST /instances/:id/delegate` is called and, on success, the
  claim moves to the named actor

#### Scenario: A delegated-away task no longer belongs to the delegator

- **WHEN** a user who just delegated their claim away re-opens the same
  task
- **THEN** the form reflects an unclaimed-by-them state, with no Release
  or path-submit action available to them

#### Scenario: The Delegate-to control is unavailable before claiming

- **WHEN** a user opens an unclaimed, assignment-bearing task
- **THEN** no Delegate-to control is shown until the task is claimed

### Requirement: Start-a-process screen creates on selection

`/start` SHALL issue `GET /processes` and list every process with a
published version by its `label` and `baseLocale`. Selecting a process SHALL
immediately call `POST /processes/:id/instances` and navigate to the created
instance's task screen — the app SHALL NOT render the initial step's form
before an instance exists.

#### Scenario: Selecting a process creates an instance and navigates to it

- **WHEN** a user selects a process on the start screen
- **THEN** `POST /processes/:id/instances` is called and, on success, the app
  navigates to `/tasks/:instanceId` for the newly created instance

### Requirement: A case's starter may discard it

The task screen SHALL offer a "Discard case" control that calls
`POST /instances/:id/cancel`. This control SHALL be available to the actor who
started the instance, consistent with the engine now authorizing a case's own
starter to cancel it in addition to `system:cancel-any`.

The control SHALL render only while the instance's `status` is `"running"`.
For a non-running instance, the screen SHALL render no Discard-case control
at all. That matches how the screen already hides Claim/Release/Delegate-to
for a non-running instance. Within a running instance, the control's enabled
state SHALL follow `InstanceView.canCancel` exactly. The screen SHALL NOT
re-derive whether the current actor may cancel from `startedBy` or from a
role on its own.

Where `canCancel` is `false`, the control SHALL render
disabled rather than disappear. A short explanation SHALL name why the actor
can no longer discard the case. That way, a starter who has used the control
before does not read its disappearance as a bug. Where `canCancel` is
`true`, the control SHALL behave exactly as before this change.

The explanation SHALL be visible text, never a `title` tooltip alone,
matching this screen's Claim-disabled state. The reason is the same. A
`disabled` button suppresses pointer events, touch devices have no hover,
and assistive technology skips disabled controls.

#### Scenario: The starter discards their own case

- **WHEN** the actor who started an instance clicks "Discard case" while
  `InstanceView.canCancel` is `true`
- **THEN** the screen calls `POST /instances/:id/cancel`, and it succeeds

#### Scenario: The control becomes disabled once the case is no longer cancellable

- **WHEN** the task screen opens a running instance whose
  `InstanceView.canCancel` is `false`
- **THEN** the "Discard case" control renders disabled, with a visible-text
  explanation of why, and issues no `POST /instances/:id/cancel` call

#### Scenario: The explanation survives without a pointer

- **WHEN** the "Discard case" control renders disabled
- **THEN** the reason it renders disabled is readable as visible text, never
  a `title` attribute alone

#### Scenario: A finished case shows no Discard-case control

- **WHEN** the task screen opens a completed or cancelled instance
- **THEN** it renders no Discard-case control, matching the existing
  claim-control precedent for a non-running instance

### Requirement: The app carries exactly one active locale, resolved with fallback

The shell SHALL hold exactly one active locale and pass it to every
`LocalizedText` resolution and to `form-ui`. Locale selection and persistence
SHALL live in `packages/web/src/i18n/`, shared by every area; the chrome string
catalogs SHALL stay per area. Process content SHALL resolve against the active
locale, falling back to the process's `baseLocale` when the active locale has
no entry. UI chrome strings SHALL be looked up from a catalog shaped `locale →
(key → text)`, shipping `de` and `en`. The initial locale SHALL come from
`navigator.language`; a header switcher SHALL change it and persist the choice.

Switching locale SHALL apply across areas, not per area.

The Task screen's step form is process content for this rule. A field's
`LocalizedText` label, and each of its option labels, SHALL resolve using
`InstanceView.baseLocale` as the fallback.

#### Scenario: Process content falls back to baseLocale

- **WHEN** a `LocalizedText` value has no entry for the active locale
- **THEN** it resolves using the process's `baseLocale` entry instead

#### Scenario: A task field label falls back to the process's base locale

- **WHEN** the Task screen renders a step whose field label has no entry for
  the participant's active locale
- **THEN** the label renders the process's `baseLocale` text rather than the
  field's raw `key`

#### Scenario: Initial locale comes from the browser

- **WHEN** the shell loads with no previously persisted locale choice
- **THEN** the active locale is derived from `navigator.language`

#### Scenario: The locale switcher persists a choice

- **WHEN** a user changes locale via the header switcher
- **THEN** subsequent loads use that chosen locale rather than
  `navigator.language`

#### Scenario: One locale choice spans the areas

- **WHEN** a user changes locale under `/app` and then navigates to `/studio`
- **THEN** the chosen locale is already active there

### Requirement: Typed engine errors map to a legible, distinct UI treatment

The app SHALL map each of the following conditions to the stated behavior,
rather than a generic failure message:

| Condition | Behaviour |
|---|---|
| `AlreadyClaimedError` | Refresh the row; the task leaves the inbox |
| `NotACandidateError` | Explain the task is not assigned to this user |
| `NotClaimantError` / `NotClaimedError` | Prompt to claim, or report the claim was lost |
| `SubmissionValidationError` | Attach each issue to its field via `form-ui` |
| Concurrent transition (OCC conflict) | Reload the view and report the task moved on |
| `CollaborationDisabledError` | Reload the view and report the step no longer accepts new comments/attachments |
| `401` | Return to `/login` |

#### Scenario: AlreadyClaimedError removes the task from view

- **WHEN** a claim attempt fails with `AlreadyClaimedError`
- **THEN** the task screen refreshes and the task no longer appears as
  claimable by the current user

#### Scenario: NotACandidateError explains the mismatch

- **WHEN** a claim attempt fails with `NotACandidateError`
- **THEN** the app displays that the task is not assigned to this user

#### Scenario: A lost claim is reported distinctly from a normal prompt-to-claim

- **WHEN** a submit attempt fails with `NotClaimantError` or
  `NotClaimedError`
- **THEN** the app either prompts the user to claim the task or reports that
  the claim was lost, distinct from the initial unclaimed state

#### Scenario: A concurrency conflict prompts a reload

- **WHEN** a submission fails due to a concurrent transition (OCC conflict)
- **THEN** the app reloads the instance view and reports that the task moved
  on

#### Scenario: A collaboration-disabled error prompts a reload

- **WHEN** a comment or attachment submission fails with
  `CollaborationDisabledError` because the current step's config changed
  since the view loaded
- **THEN** the app reloads the instance view and reports that this step no
  longer accepts new comments or attachments

### Requirement: Task screen shows a comment thread with a post form

The task screen SHALL show a comment thread beside the field form,
fetched via `GET /instances/:id/comments`, listing each comment's
`actorId` and `createdAt`, oldest first. This thread SHALL be visible to
any actor who can open the task screen at all, independent of claim
state.

It SHALL provide a text box and a submit button. Submitting calls `POST
/instances/:id/comments` and, on success, refetches the thread. This
input SHALL show only when the instance view's `collaboration.comments`
is `true`. When it is `false`, the thread above still renders, with no
text box or submit button beside it. A note in their place explains
that the step does not accept new comments.

#### Scenario: Opening a task loads its comment thread

- **WHEN** a user opens `/tasks/:instanceId` for a task they may view
- **THEN** the screen issues `GET /instances/:id/comments` and renders the
  returned comments oldest first

#### Scenario: Posting a comment refreshes the thread

- **WHEN** a user submits non-empty text in the comment box
- **THEN** `POST /instances/:id/comments` is called and, on success, the
  thread refetches and shows the new comment

#### Scenario: The comment thread is visible before claiming

- **WHEN** a user opens an unclaimed, assignment-bearing task they are an
  eligible candidate for
- **THEN** the comment thread renders and accepts a new comment, with no
  claim required first

#### Scenario: The current step disables further comments

- **WHEN** a user opens a task whose instance view resolves
  `collaboration.comments` to `false`
- **THEN** the comment thread still renders, oldest first, but the text
  box and submit button are absent
- **AND** a note explains that the step does not accept new comments

### Requirement: Task screen shows attachments with an upload control

The task screen SHALL show an upload control beside the field form: a
file picker and a submit button. The button SHALL call `POST
/instances/:id/attachments` with the chosen file's name, MIME type, and
base64-encoded bytes. On success it SHALL refetch the attachment list.
This upload control SHALL show only when the instance view's
`collaboration.attachments` is `true`.

The task screen SHALL also show a list of the instance's attachments,
fetched via `GET /instances/:id/attachments`, each with a download
action. This list SHALL be visible to any actor who can open the task
screen at all, independent of claim state. That holds even when
`collaboration.attachments` is `false`: the list still renders, with no
upload control beside it, and a note in its place explains that the
step does not accept new attachments.

#### Scenario: Opening a task loads its attachment list

- **WHEN** a user opens `/tasks/:instanceId` for a task they may view
- **THEN** the screen issues `GET /instances/:id/attachments` and renders
  the returned list

#### Scenario: Uploading a file refreshes the list

- **WHEN** a user picks a file and submits the upload control
- **THEN** `POST /instances/:id/attachments` is called and, on success,
  the list refetches and shows the new attachment

#### Scenario: Downloading an attachment saves the file

- **WHEN** a user selects an attachment's download action
- **THEN** the screen fetches `GET
  /instances/:id/attachments/:attachmentId` with the user's auth header.
  It then triggers the browser's save dialog for the returned bytes.

#### Scenario: The attachment list is visible before claiming

- **WHEN** a user opens an unclaimed, assignment-bearing task they are an
  eligible candidate for
- **THEN** the attachment list and upload control show, with no claim
  required first

#### Scenario: The current step disables further attachments

- **WHEN** a user opens a task whose instance view resolves
  `collaboration.attachments` to `false`
- **THEN** the attachment list still renders, but the upload control is
  absent
- **AND** a note explains that the step does not accept new attachments

### Requirement: The task screen offers a Save control for unfinished input

The task screen SHALL show a **Save** control beside the claim and submit
actions. The same claim-gated condition that enables path-submit SHALL govern
it. Clicking Save SHALL send the participant's editable field values to
`PUT /instances/:instanceId/draft` without submitting and without advancing
the step. On success the screen SHALL show a saved confirmation that names the
save time.

#### Scenario: A claimant saves without submitting

- **WHEN** the claimant edits fields and clicks Save
- **THEN** the screen sends the editable values to the draft route, stays on
  the task, and shows a saved confirmation

#### Scenario: Save is unavailable when submission is unavailable

- **WHEN** a task's submission controls are unavailable (unclaimed, a
  non-candidate, or a non-running instance)
- **THEN** the screen offers no active Save control

### Requirement: The task screen restores a saved form draft on open

On open, the task screen SHALL seed editable fields from the draft's data when
the view carries a `draft`. Otherwise the screen SHALL seed them from the
instance's committed values. The screen SHALL also show a notice that a form
draft was restored, naming its save time. Readonly fields SHALL keep their
committed values.

#### Scenario: A saved form draft pre-fills the form

- **WHEN** a participant reopens a task whose view carries a draft for the
  current step
- **THEN** the editable fields show the draft's values and a notice states
  that a form draft was restored

#### Scenario: No form draft leaves the form on committed values

- **WHEN** a participant opens a task whose view carries no draft
- **THEN** the fields seed from the instance's committed values and no restore
  notice appears

### Requirement: A started-cases screen lists what the participant started

The app area SHALL carry a `/app/started` route and the screen behind it. The
screen SHALL list the instances the signed-in participant started, through
`GET /instances?scope=started`. It SHALL send no `startedBy` of its own.

The list SHALL carry every status, newest first, and SHALL name each row's
status. A participant asks this screen what became of a case they raised, and
a finished case is the common answer.

Each row's identifying content SHALL be a control that opens
`/app/tasks/:instanceId`, the screen that already exists. The row itself SHALL
carry no click handler.

The nav SHALL offer the screen beside My tasks and Start a process. Its
wording SHALL come from the app catalog, in every locale that catalog ships.

#### Scenario: The screen lists a case the participant started

- **WHEN** a participant who started an instance opens `/app/started`
- **THEN** the list carries that instance

#### Scenario: The screen carries a case assigned to somebody else

- **WHEN** a participant started an instance whose current step names another
  actor as its only candidate
- **AND** that participant opens `/app/started`
- **THEN** the list carries that instance, which their inbox does not

#### Scenario: The screen carries a finished case

- **WHEN** a participant started an instance that has since completed
- **AND** that participant opens `/app/started`
- **THEN** the list carries it, and names its status

#### Scenario: A row opens the task screen

- **WHEN** a participant activates a row's control
- **THEN** the browser goes to `/app/tasks/:instanceId` for that instance

#### Scenario: An empty result is stated in words

- **WHEN** a participant who has started nothing opens `/app/started`
- **THEN** the screen says so in words, rather than showing an empty table

#### Scenario: A failed load reads as a failure

- **WHEN** the listing request fails
- **THEN** the screen states the failure where the list would sit, and does
  not show an empty result instead

### Requirement: The app area's screens render from compiled styles

Every screen and component under `packages/web/src/areas/app/` SHALL
render from compiled component styles, reading `form-ui/tokens.stylex`.
`areas/app/app.css` SHALL carry no rule this migration covers. The
rendered result SHALL match the previous stylesheet declaration for
declaration.

A task's status stamp reads a closed, four-value status: open, settled,
dormant or refusal. On a multi-tone screen, the stamp SHALL pick its tone
from an exhaustive typed lookup, keyed on all four values. TypeScript
SHALL reject a lookup missing one. On a screen where every task shares
one tone by construction, the stamp MAY apply that tone directly,
unconditionally.

#### Scenario: A migrated screen keeps its look

- **WHEN** a browser renders a migrated app-area screen
- **THEN** its computed layout, spacing, color and border equal the values
  the deleted stylesheet declared

#### Scenario: A task's stamp picks its tone from the exhaustive lookup

- **WHEN** the "Cases I started" or "Cases I took part in" screen renders
  tasks in more than one status
- **THEN** each stamp's tone matches its status through the lookup, with
  the same visual result the deleted stylesheet produced

#### Scenario: The My-tasks screen applies one tone directly

- **WHEN** the My-tasks screen renders a claimed and an unclaimed task
- **THEN** both stamps render in the same open tone
- **AND** this matches the deleted stylesheet, whose
  `.app-stamp-mine`/`.app-stamp-open` rule was already one shared
  declaration

### Requirement: A took-part screen lists the cases a participant reached

The app area SHALL carry an `/app/involved` route and the screen behind it.
The screen SHALL list the instances the signed-in participant may see, through
`GET /instances?scope=visible`. It SHALL send no actor id of its own. The
`instance-visibility-set` capability owns which instances that scope returns.

The screen answers a question the other three do not. My tasks names what
awaits this participant now. Cases I started names what they raised. This one
names every case they reached. That covers a case they raised, one they held,
and one they were only ever a candidate on.

The list SHALL carry every status, newest first, and SHALL name each row's
status. A case a participant took part in is commonly finished by the time
they look for it.

The screen SHALL show a row the way the started-cases screen shows one.
Same identifying control, same status stamp and tone, same date. It SHALL
reuse that screen's view model rather than carry a second one. A participant
who learned one list has learned the other.

Each row's identifying content SHALL be a control that opens
`/app/tasks/:instanceId`. The row itself SHALL carry no click handler.

The nav SHALL offer the screen beside My tasks, Start a process and Cases I
started. Its wording SHALL come from the app catalog, in every locale that
catalog ships.

#### Scenario: The listing request carries scope=visible and no actor id

- **WHEN** the screen loads
- **THEN** it issues `GET /instances?scope=visible` with no `assignedTo` and
  no `startedBy` parameter

#### Scenario: A former candidate finds a finished case

- **WHEN** a participant was a candidate on a step an instance has since left
- **AND** that instance has since completed
- **THEN** the screen lists it and names its status

#### Scenario: A case the inbox dropped stays on this screen

- **WHEN** an instance the participant took part in has moved to a step that
  assigns somebody else
- **THEN** My tasks does not carry it and this screen does

#### Scenario: A case the participant never reached is absent

- **WHEN** an instance names no principal the participant matches
- **THEN** the screen does not list it

#### Scenario: A revoked case is absent

- **WHEN** an administrator has revoked the participant from an instance
- **AND** that participant holds no claim and no candidacy on its current step
- **THEN** the screen does not list it

#### Scenario: A row opens the task screen

- **WHEN** a participant activates a row's control
- **THEN** the browser goes to `/app/tasks/:instanceId` for that instance

#### Scenario: An empty result is stated in words

- **WHEN** a participant who has reached nothing opens the screen
- **THEN** the screen says so in words, rather than showing an empty table

#### Scenario: A failed load reads as a failure

- **WHEN** the listing request fails
- **THEN** the screen states the failure where the list would sit, and does
  not show an empty result instead

### Requirement: The app area's screens cap their content column at 61rem

Every app-area screen SHALL center its content in a column capped at
61rem. The cap holds regardless of viewport width. On a narrower
viewport, the column shrinks with it, down to the screen's own side
padding.

#### Scenario: A wide viewport still keeps the column capped

- **WHEN** a participant opens an app-area screen on a viewport wider than
  61rem
- **THEN** the screen's content column renders at 61rem, centered in the
  available width

#### Scenario: A narrow viewport shrinks the column below the cap

- **WHEN** a participant opens an app-area screen on a viewport narrower
  than 61rem
- **THEN** the screen's content column shrinks with the viewport, down to
  the screen's own side padding

### Requirement: The started-cases screen omits a case the participant lost sight of

The started-cases screen SHALL list what `GET /instances?scope=started`
returns, as the requirement "A started-cases screen lists what the participant
started" states. The scope withholds an instance from its starter while a
revocation names that starter. A claim, or a candidacy on an unclaimed step,
overrides the revocation. `instance-visibility-set` states both rules.

The screen SHALL show no row, no placeholder and no notice for a withheld
case. A row that names the case, its status or its step would tell the
participant what the revocation hides. A click on that row would end in a 403.

#### Scenario: A revoked case has no row

- **WHEN** an administrator revokes a participant from an instance the
  participant started
- **AND** the participant has no claim and no candidacy on its current step
- **AND** the participant opens `/app/started`
- **THEN** the list has no row for that instance

#### Scenario: A revoked case with a live assignment keeps its row

- **WHEN** an administrator revokes a participant from an instance the
  participant started
- **AND** the participant holds the claim on its current step
- **AND** the participant opens `/app/started`
- **THEN** the list carries that instance

#### Scenario: A participant who revoked nothing sees every other case

- **WHEN** an administrator revokes a participant from one of three instances
  the participant started
- **AND** the participant opens `/app/started`
- **THEN** the list carries the other two instances

### Requirement: The task screen is read-only when it offers no submit

The task screen SHALL pass `formIsReadonly(view)` to `FieldForm` as `readonly`.
A case that is not running opens with every input disabled.
So does a running step with no available manual path.
The screen SHALL offer no Save control then, and `PathButtons` draws nothing.
An unclaimed task with an available path stays editable.

#### Scenario: A completed case opens read-only

- **WHEN** a participant opens a completed case from "Cases I started"
- **THEN** every input stays disabled
- **AND** the screen offers no Save control and no path button

#### Scenario: A wait-state without a manual path is read-only

- **WHEN** a participant opens a running case whose step has no available manual path
- **THEN** every input stays disabled and the screen offers no Save control

#### Scenario: A step with a path stays editable

- **WHEN** a participant opens a running case whose step has an available path
- **THEN** the non-readonly inputs accept input

### Requirement: A read-only form states its reason

When the form is read-only, the task screen SHALL put one muted note above the form.
The note takes the style of the form-draft notice.
It names the cause: a case that is not running, or a step with no available path.
The English and German catalogs each carry one whole sentence per cause.

#### Scenario: A case that is not running gets its note

- **WHEN** a participant opens a cancelled case
- **THEN** the note says the case is not running

#### Scenario: A step without a path gets its note

- **WHEN** a participant opens a running case whose step has no available manual path
- **THEN** the note says no action is available on this step yet

#### Scenario: An editable form has no note

- **WHEN** a participant opens a running case whose step has an available path
- **THEN** the screen has no read-only note

### Requirement: A saved form draft keeps a cleared field cleared

On open, the task screen SHALL seed an editable field from the draft if the draft has its key.
A draft value of `null` counts as a value.
The field stays cleared, and the committed value does not return.

#### Scenario: A draft that cleared a field restores it cleared

- **WHEN** a participant clears an optional field that holds 120, clicks Save, and reopens the task
- **THEN** the field is empty and 120 stays gone
- **AND** a submit from that state sends `null` for the field

#### Scenario: A field the draft omits keeps the committed value

- **WHEN** the saved form draft has no key for a field
- **THEN** the field seeds from the committed value

### Requirement: Task screen reports attachment size limits distinctly

A `400` `request-shape` error from attachment upload can name two size limits. The Task screen SHALL distinguish a per-file rejection from a per-case ceiling rejection. It SHALL show a distinct localized message from the app catalog in English and German for each limit. Any other `request-shape` message SHALL show the localized generic error message. The screen SHALL never print raw server text for a `request-shape` error.

#### Scenario: A per-file rejection shows the per-file message in English

- **WHEN** an attachment upload receives `400` `request-shape` with the server per-file decoded limit message
- **AND** the active locale is English
- **THEN** the Task screen displays the English `error.attachmentTooLarge` sentence

#### Scenario: A per-file rejection shows the per-file message in German

- **WHEN** an attachment upload receives `400` `request-shape` with the server per-file decoded limit message
- **AND** the active locale is German
- **THEN** the Task screen displays the German `error.attachmentTooLarge` sentence

#### Scenario: A per-case ceiling rejection shows the per-case message in English

- **WHEN** an attachment upload receives `400` `request-shape` with the server instance ceiling message
- **AND** the active locale is English
- **THEN** the Task screen displays the English `error.caseAttachmentLimit` sentence

#### Scenario: A per-case ceiling rejection shows the per-case message in German

- **WHEN** an attachment upload receives `400` `request-shape` with the server instance ceiling message
- **AND** the active locale is German
- **THEN** the Task screen displays the German `error.caseAttachmentLimit` sentence

#### Scenario: An unrecognized request-shape message falls back safely

- **WHEN** the Task screen receives `400` `request-shape` with any other server message
- **THEN** the Task screen displays the localized `error.generic` sentence
- **AND** the screen prints no raw server message text
