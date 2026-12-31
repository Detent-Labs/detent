# studio-app Specification

## Purpose

The developer's frontend, the studio area of `packages/web`: a workspace package mirroring
the app area of `packages/web`'s shape (React 18, Vite 6, own build/typecheck, a hand-written
History-API routing hook, the shell's one session as the `unified-shell`
capability states it, and the unsaved-draft copy in `sessionStorage` as the
area's only browser storage), reusing the existing login mechanism, with a role-aware shell, a
process list merging published and draft state, and the panel editing
surface (originally carried over from `packages/editor`, now deleted, and
independent of it since) wired to the draft routes instead of
file persistence — reaching the engine exclusively through the HTTP wrapper
at runtime and through the package's `exports` map at compile time only. See
the `process-drafts` capability for the server-side store and routes this
frontend calls, and the `authorization` capability for the `system:developer`
role its shell checks (presentationally) and every studio route enforces
(authoritatively).

## Requirements

### Requirement: Studio is a workspace package that reaches the engine only through its two sanctioned boundaries

Studio SHALL live at `packages/web/src/areas/studio`, inside the one workspace
package that produces a browser bundle (see the `unified-shell` capability). It
SHALL reach the running system at **runtime** exclusively through the HTTP
wrapper — never the database, never an engine module invoked in-process against
live state — and it SHALL import from the engine at **compile time** only
through the package's `exports` map (`workflow-engine/schema`,
`/schema/compile`, `/cel/check`, `/engine/registry-check`), which is what makes
live validation a pure frontend feature with no endpoint behind it.

Routing within the area SHALL stay a pure matcher and path builder over paths
relative to the `/studio` prefix, driven by the shell's one History-API hook,
with no router dependency. Studio SHALL NOT import from another area's
directory, and SHALL NOT modify `packages/form-ui`.

#### Scenario: No direct data access

- **WHEN** `packages/web/src/areas/studio` is inspected for imports
- **THEN** it imports no database client and no engine module by deep path,
  only the exports-map entry points and its own HTTP client

#### Scenario: No cross-area import

- **WHEN** the studio area's sources are inspected
- **THEN** nothing under it imports from another area's directory

### Requirement: The shell routes to Tools and Player alongside the process list

The studio area SHALL offer navigation to `/studio/tools` (see the
`studio-tools` capability) and to a per-process Player at
`/studio/processes/:processId/play` (see the `studio-player` capability),
reachable the same way the process list already is — behind the shell's
`system:developer` presentational check, with every route it calls enforcing
the role authoritatively.

#### Scenario: Tools is reachable from the shell

- **WHEN** an authenticated actor holding `system:developer` uses the studio
  area's navigation
- **THEN** a link to `/studio/tools` is present and renders the Tools screen

#### Scenario: Player is reachable from a process's edit context

- **WHEN** an authenticated actor holding `system:developer` opens a process
- **THEN** a link to that process's Player screen is present

<!-- antislop: allow synonym-rotation -->
<!-- A MODIFIED header cannot change, so the header keeps the base words. -->

### Requirement: A draft saves itself after each change

The studio SHALL send `PUT /drafts/:processId` about 1200 milliseconds after the
last change to an open draft's body or layout. A run of changes with no pause SHALL
still save within 10 seconds. At most one such request SHALL run at a time.

Any write to the layout counts as a change. A layout with the same values in another
key order SHALL NOT count as one. Reading a draft SHALL send no save. No tab, screen
or bar SHALL carry a Save control.

#### Scenario: A label saves after a pause

- **WHEN** an author changes a field's label and stops typing
- **THEN** one `PUT /drafts/:processId` carries the change
- **AND** the state line reads "Saved just now" after the answer

#### Scenario: Moving a step saves too

- **WHEN** the developer drags a step and changes nothing else
- **THEN** one `PUT /drafts/:processId` carries the new layout

#### Scenario: A long run of typing still saves

- **WHEN** an author types for longer than 10 seconds with no pause
- **THEN** a save runs before the typing ends

#### Scenario: A change during a save saves next

- **WHEN** an author changes the draft while a save request runs
- **THEN** a second request carries that change after the first answers

#### Scenario: Opening a draft sends nothing

- **WHEN** an author opens a draft and reads every tab
- **THEN** no `PUT /drafts/:processId` leaves the browser
- **AND** the draft's revision and saved-by entry do not move

#### Scenario: The same layout in another key order sends nothing

- **WHEN** a save answers with the layout's values in another key order
- **THEN** the state line reads as saved and no further request leaves

### Requirement: A failed save says so and offers Try again

Any save failure but a 401 or a 409 SHALL raise a banner under the
header bar, stamped "Not saved". The banner SHALL say that the latest changes stay in
the tab, unsaved. The caught text SHALL stand in a closed Developer view. The banner
SHALL carry a "Try again" control, and the state line SHALL read "Unsaved changes".

A successful save SHALL remove this banner. It SHALL leave a banner another act
raised.

#### Scenario: A failed save keeps the work and says so

- **WHEN** a save answers 500
- **THEN** the banner stands with "Try again"
- **AND** the state line reads "Unsaved changes"
- **AND** the draft keeps the change

#### Scenario: A save leaves another act's banner standing

- **WHEN** Arrange's layout library fails to load and a later change saves
- **THEN** the Arrange banner still stands

<!-- antislop: allow synonym-rotation -->
<!-- Why: a failed save, a validation issue and an HTTP error are three things here. -->
#### Scenario: A clean draft clears the failure

- **WHEN** a save fails and the author then takes the change back by hand
- **THEN** the banner leaves and the state line reads as saved

### Requirement: A refused save points to the JSON surface

A refused save's banner SHALL say that trying again may not help and name the JSON
surface. The JSON surface SHALL hold the draft as the tab holds it.

#### Scenario: A refused save points to the JSON surface

- **WHEN** a save answers 400 and the author opens the JSON surface
- **THEN** the banner reads "Your latest changes stay in this tab, unsaved. The server refused them, so trying again may not help. To keep them, copy the text from the JSON surface."
- **AND** the surface's text holds the change no save took

### Requirement: A failed save retries where an answer may heal

A network failure or a 5xx answer SHALL retry by itself after 5, 15 and 30 seconds,
then every 60 seconds. The banner SHALL say so. Any other answer SHALL wait for the
next change or for Try again. A later change SHALL start the ordinary pause.

#### Scenario: A lost connection heals by itself

- **WHEN** a save fails on the network and the connection then returns
- **THEN** a later retry succeeds with no press
- **AND** the banner leaves and the state line reads "Saved just now"

#### Scenario: A refused save waits

- **WHEN** a save answers 400
- **THEN** no further request leaves until the author changes the draft or presses
  "Try again"

#### Scenario: A hung save counts as a failed one

- **WHEN** a save request has no answer after 30 seconds
- **THEN** the banner stands and the retry runs

### Requirement: Leaving the draft saves first

Every control that navigates away from an open draft SHALL save a waiting change
first and ask no question. That holds for the header bar's back control, Test and
Versions offer, and the `⋮` menu's Versions and Player. It holds for the groups link,
the area nav, and the account menu's area switch, profile entry and logout.

<!-- antislop: allow synonym-rotation -->
<!-- Why: Discard draft, Remove and a stored copy's deletion each keep their own verb. -->
A change made during that wait SHALL save too. A second exit pressed during the wait
SHALL replace the first. A confirmed discard SHALL navigate with no save.

#### Scenario: A clean draft navigates at once

- **WHEN** an author with no change waiting chooses a control the rule covers
- **THEN** the screen navigates immediately and sends no request

#### Scenario: A waiting change saves, then the screen leaves

- **WHEN** an author changes a label and presses the back control within the pause
- **THEN** one `PUT /drafts/:processId` carries the change
- **AND** the process list opens after its answer, with no dialog

#### Scenario: Two exits run one navigation

- **WHEN** an author presses the back control, then Tools, during that wait
- **THEN** the Tools screen opens and the process list does not

#### Scenario: Discarding the draft raises no leave prompt

- **WHEN** the developer moves a step, chooses Discard draft and confirms the dialog
- **THEN** the screen navigates to the process list
- **AND** no leave dialog opens and no save request follows the discard

### Requirement: An exit asks only after a failed save

When the save before an exit fails, or a conflict stands, the control SHALL ask in the
studio's dialog form. The dialog SHALL say the latest changes could not reach the
server. Confirming SHALL navigate and drop them. Canceling SHALL leave the author on
the draft with every change kept. No automatic save SHALL run while the dialog stands.
Text the JSON surface has not applied asks first, with no save (`studio-json-view`).

#### Scenario: A failed save asks first

- **WHEN** an author presses the back control and the save answers 500
- **THEN** the dialog says the latest changes could not reach the server
- **AND** canceling keeps the author on the draft with the change

#### Scenario: A conflict asks first

- **WHEN** a conflict stands over a change that has not landed, and an author presses
  the back control
- **THEN** the dialog opens and no save request leaves

#### Scenario: A conflict on a clean draft leaves with no question

- **WHEN** a save point act answered 409 on a clean draft, and an author presses the
  back control
- **THEN** the process list opens with no dialog

#### Scenario: Confirming the dialog drops the change

- **WHEN** an author confirms that dialog
- **THEN** the screen navigates and the draft on the server lacks the change

#### Scenario: A retry waits behind the dialog

- **WHEN** a save failed on the network and the dialog stands past the retry's time
- **THEN** no request leaves until the author answers the dialog

### Requirement: The browser's prompt stands while a change has not landed

While a change has not landed, closing the tab or reloading SHALL raise the browser's
own leave prompt. A `401` answer SHALL end the session with no dialog and no leave
prompt. A Back or Forward step between entries of this page SHALL raise no prompt. It
SHALL send a waiting change once where no failure, conflict or notice stands. It
SHALL otherwise keep a copy where none stands.

#### Scenario: Closing the tab while a change waits prompts

- **WHEN** an author changes a label and closes the tab within the pause
- **THEN** the browser raises its leave prompt

#### Scenario: Closing the tab on a saved draft raises nothing

- **WHEN** the state line reads as saved and an author closes the tab or reloads
- **THEN** the browser raises no leave prompt

#### Scenario: Browser Back within the pause still saves

- **WHEN** an author changes a label and presses the browser's Back within the pause
- **THEN** one `PUT /drafts/:processId` carries the change

#### Scenario: Browser Back during a backoff keeps a copy

- **WHEN** a save failed on the network and an author presses the browser's Back
- **THEN** the tab's copy holds the change
- **AND** a later visit to that draft shows the notice

#### Scenario: Browser Back after a discard sends nothing

- **WHEN** an author confirms the discard and then presses the browser's Back
- **THEN** no `PUT /drafts/:processId` leaves

### Requirement: A save keeps a layout change made while it runs

A successful save SHALL adopt the answer's revision. It SHALL adopt the
answer's layout only when the developer changed no layout during the request.
A layout change made during the request SHALL stay in the editor, and a later
save SHALL carry it. A save that answers 409 SHALL leave the current layout as it is.

#### Scenario: A drag during a running save survives the answer

- **WHEN** the developer drags a step while a save request runs and the save
  then succeeds
- **THEN** the step stays at its new position
- **AND** a second save carries that position after the answer

#### Scenario: A conflict does not roll the layout back

- **WHEN** the developer drags a step while a save request runs and the save
  then answers 409
- **THEN** the step stays at its new position
- **AND** the conflict message appears

### Requirement: A session that ends with unsaved changes keeps the draft

A request may answer 401 while no copy stands for that actor and process. The
studio SHALL then store an unsaved draft in the tab's `sessionStorage`. The copy holds the body, layout and revision. Its key
holds the actor id and the process id. The session SHALL still end as the
session requirement states, even when the write fails.

#### Scenario: A 401 on save keeps the work

- **WHEN** the developer has an unsaved change and a save answers 401
- **THEN** the login screen appears
- **AND** the copy exists for that actor and process

#### Scenario: A clean draft stores nothing

- **WHEN** a request from a draft with no unsaved change answers 401
- **THEN** the studio writes nothing to storage

<!-- antislop: allow synonym-rotation -->
<!-- Why: stop is a verb here; Cancel elsewhere in this file names a control. -->
#### Scenario: A failed write does not stop the logout

- **WHEN** the unsaved draft is too large for the storage quota and a save
  answers 401
- **THEN** the login screen appears

### Requirement: A kept copy waits for the author's answer

When the same actor reopens a draft with a differing copy, a notice SHALL offer two
controls. A malformed copy gets one. "Restore unsaved changes" puts the stored body and layout in the editor,
keeps the stored revision and deletes the copy. "Discard them" deletes the copy too.

A restore over a change made since the draft opened SHALL ask first, saved or not.
Both controls SHALL wait while a save or publish runs. Discarding the draft SHALL
delete the copy.

#### Scenario: The same actor can restore after logging in again

- **WHEN** the actor logs in again and opens the draft that has a copy
- **THEN** a notice offers "Restore unsaved changes" and "Discard them"
- **AND** restoring puts the stored body and layout in the editor
- **AND** a save carries them after the pause

#### Scenario: A copy equal to the loaded draft shows no notice

- **WHEN** the actor opens a draft whose body and layout equal the copy
- **THEN** no notice appears

#### Scenario: Restoring over newer changes asks first

- **WHEN** the developer changes the draft while the notice shows and then
  chooses "Restore unsaved changes"
- **THEN** the screen asks for confirmation before it replaces the draft

#### Scenario: Restoring after this tab saved asks first

- **WHEN** the author saved a change here under the notice, by naming a save point,
  and chooses "Restore unsaved changes"
- **THEN** the screen asks for confirmation before it replaces the draft

#### Scenario: A restored draft saved against a moved revision conflicts

- **WHEN** someone else saved the draft after the copy existed, and the
  developer restores the copy
- **THEN** the save answers 409 and the conflict message appears
- **AND** the draft on the server keeps its content

#### Scenario: Another actor sees no notice

- **WHEN** a different actor logs in on the same tab and opens that draft
- **THEN** no notice appears

#### Scenario: Restoring deletes the copy

- **WHEN** the developer chooses "Restore unsaved changes"
- **THEN** no copy remains for that actor and process

#### Scenario: Choosing "Discard them" deletes the copy

- **WHEN** the developer chooses "Discard them"
- **THEN** the notice closes
- **AND** a later visit to that draft shows no notice

#### Scenario: Discarding the draft deletes the copy

- **WHEN** the developer discards the draft that has a copy
- **THEN** no copy remains for that actor and process

#### Scenario: The notice waits for a running save

- **WHEN** a save or publish is running and the notice shows
- **THEN** the screen disables both buttons until the answer arrives

### Requirement: A standing notice holds the automatic saves

While the notice stands, no automatic save SHALL run. A change made then SHALL stay in
the tab, and the state line SHALL read "Unsaved changes". An exit, a Publish, or naming
or restoring a save point still saves that change. The copy SHALL then stay. Its revision SHALL
follow that save, so a later restore can still land. Answering the notice SHALL let
the saves run.

A 401 SHALL keep that copy and drop the change made under the notice.

#### Scenario: A change under the notice sends nothing

- **WHEN** the notice shows and the author changes a label
- **THEN** no save leaves after the pause
- **AND** the notice still stands and the state line reads "Unsaved changes"

#### Scenario: Answering the notice lets the saves run

- **WHEN** the author changed a label under the notice and chooses "Discard them"
- **THEN** a save carries the change after the pause

#### Scenario: An exit under the notice keeps the copy

- **WHEN** the notice shows, the author changes a label and presses the back control
- **THEN** a save carries the change and the process list opens
- **AND** a later visit to that draft shows the notice

#### Scenario: A copy restores after an exit under the notice

- **WHEN** an exit under the notice saved a change, and the author later restores
  the copy
- **THEN** the editor holds the copy and a save carries it with no conflict

#### Scenario: A 401 under the notice keeps the copy

- **WHEN** the notice shows, the author changes a label, and a request answers 401
- **THEN** the stored copy still holds what the notice offered

### Requirement: The Save points view lists a draft's save points

The Settings tab's Save points view SHALL hold one input, "Name this save
point", and a "Save this point" control.
The draft's save points SHALL stand under them. A row SHALL
print the name, who saved it and how long ago, with Restore and Remove. An empty list
SHALL say so in a sentence. No key, id, revision or hash SHALL print on the view.

The view SHALL fetch its list each time it turns visible. A failed fetch SHALL report
where the rows would stand.

#### Scenario: A return visit reads the rows again

- **WHEN** an author leaves the view and comes back to it
- **THEN** the list reads the server's rows again, and their ages move

#### Scenario: A draft with no save point says so

- **WHEN** an author opens the view on a draft with none
- **THEN** a sentence says no save points exist yet

#### Scenario: The view prints no machine value

- **WHEN** an author reads the view
- **THEN** no key, id, revision or hash prints on it

### Requirement: A save point row's commands stay quiet

Restore and Remove SHALL take the authoring command style, so Remove reaches the accent
only in its dialog.

#### Scenario: A row's commands stay quiet

- **WHEN** an author reads a row
- **THEN** Restore and Remove print as authoring commands, with no accent
- **AND** an unavailable Restore carries `aria-disabled="true"` and draws dimmed

### Requirement: An empty status line takes no room

The Save points view's status line SHALL stay mounted for the live region. While empty it
SHALL take no room.

#### Scenario: An empty status line leaves no gap

- **WHEN** no act has printed a status
- **THEN** the rows stand one column gap under the form

### Requirement: Naming a save point holds what the author sees

A press on "Save this point" SHALL save a waiting change first. A failed save SHALL
stop the act, leave the banner standing and say so at the input. A 409 SHALL raise the
conflict banner. An empty name SHALL print a sentence at the input and send no request.
Another refusal SHALL print at the input.

A successful create SHALL clear the input, add the row and say so in a status line.
The focus SHALL stay in the input. A create that reaches the bound SHALL move it to
the bound's sentence.

#### Scenario: Naming a save point

- **WHEN** an author types "Before the review step" and presses "Save this point"
- **THEN** a row reads "Before the review step" and who saved it, just now
- **AND** the input is empty and holds the focus

#### Scenario: A failed save stops a create at the input

- **WHEN** an author presses "Save this point" and the waiting change's save answers 500
- **THEN** the input prints "This save point cannot hold your latest changes until they save. Try again above."
- **AND** the name stays typed and no create request leaves
- **AND** the sentence leaves when a timed retry succeeds

#### Scenario: A standing conflict says nothing at the input

- **WHEN** a conflict stands over a dirty draft and an author presses "Save this point"
- **THEN** the conflict banner stands, the name stays typed and no create request leaves

#### Scenario: A waiting change lands in the save point

- **WHEN** an author changes a label and at once saves a point
- **THEN** the draft's save lands first
- **AND** restoring that point later brings the label back as typed

#### Scenario: An empty name asks for a name

- **WHEN** an author presses "Save this point" with an empty input
- **THEN** a sentence at the input asks for a name
- **AND** no request leaves

#### Scenario: A create whose answer never arrives shows its row

- **WHEN** a create commits and its answer never arrives
- **THEN** the sentence prints at the input, and the list reads the server's rows again

#### Scenario: A refused create prints at the input

- **WHEN** a create answers 500
- **THEN** the reason prints at the input and the name stays typed

#### Scenario: The last create moves the focus to the bound's sentence

- **WHEN** a create brings the draft to the bound
- **THEN** the bound's sentence holds the focus

### Requirement: The Save points view states the engine's bound

At the bound the list states, the view SHALL replace the form with a sentence naming
that bound. Restore SHALL carry `aria-disabled="true"` and keep its focus, and Remove
SHALL stay available. A remove at the bound SHALL land the focus on the input that
returns. A refetch SHALL keep the rows on screen until its answer.

#### Scenario: The bound replaces the form

- **WHEN** a draft holds the most save points the engine admits
- **THEN** a sentence names that bound in place of the form
- **AND** Remove stays available

#### Scenario: A remove at the bound lands on the input

- **WHEN** an author removes a point at the bound
- **THEN** the form returns and its input holds the focus

### Requirement: Restoring a save point asks first and names what it kept

Restore SHALL open the studio's dialog form, headed "Restore “{name}”?", with the
confirm "Restore". The dialog SHALL name who saved the point and when. It SHALL
say that the draft goes back and that the current work becomes a save point.

Confirming SHALL save a waiting change, then restore. The editor SHALL hold the
restored draft, clean, and no save SHALL follow. A status line SHALL name both points.
The focus SHALL return to that row's Restore. A malformed body opens the repair
screen.

#### Scenario: The dialog says what a restore does

- **WHEN** an author opens the Restore dialog
- **THEN** its note reads "The draft goes back to this point. Your work as it stands now becomes a save point, so you can come back to it."

#### Scenario: A restore brings the old draft back

- **WHEN** an author confirms the restore of a point whose label differs from the
  draft's
- **THEN** the step page and the map print the point's content
- **AND** the state line reads as saved and no `PUT` follows

#### Scenario: A restore can come undone

- **WHEN** an author restores a point and then restores the point it kept
- **THEN** the draft holds the work it held before the first restore

#### Scenario: A restore over a moved draft conflicts

- **WHEN** another tab saved the draft, and an author confirms a restore here
- **THEN** the dialog closes and the conflict banner stands
- **AND** the draft on the server keeps its content

#### Scenario: A failed save stops the Restore dialog

- **WHEN** an author confirms a restore and the waiting change's save answers 500
- **THEN** the dialog stays open and prints "Detent cannot restore yet, because your latest changes have not saved. Cancel and press Try again, then restore."
- **AND** no restore request leaves
- **AND** the sentence leaves when a timed retry succeeds

#### Scenario: A standing conflict closes the Restore dialog

- **WHEN** a conflict stands over a dirty draft and an author confirms a restore
- **THEN** the dialog closes, the conflict banner stands and no restore request leaves

#### Scenario: A refused restore prints in the dialog

- **WHEN** a restore answers 500
- **THEN** the dialog stays open and prints the reason inside itself

#### Scenario: A stale row refetches

- **WHEN** a restore or a remove answers 404
- **THEN** the dialog closes and the list reads the server's rows again
- **AND** the focus lands on the name input

#### Scenario: A restore retires the Versions offer

- **WHEN** the header bar offers Versions after a publish, and an author restores a point
- **THEN** the offer leaves

#### Scenario: A restore at 49 points needs a Remove to come undone

- **WHEN** an author restores a point on a draft holding 49
- **THEN** the kept point is the fiftieth and Restore stands unavailable
- **AND** a press on Remove makes Restore available again

### Requirement: A kept point's name stays flat

The kept point's name SHALL read "Before restoring “{name}”". A name that already reads
that way SHALL stay as it is, so two points may share a name.

#### Scenario: Repeated restores keep a flat name

- **WHEN** an author restores a point named "Before restoring “A”"
- **THEN** the point it keeps reads "Before restoring “A”" too

### Requirement: A restore whose answer never arrives reads the stored draft

A restore whose answer never arrives SHALL read the stored draft under the same time limit. A
revision past the one the restore carried SHALL land as a restore, in the same way.
Otherwise the dialog SHALL print the reason. The list SHALL read the server's rows again
in both cases. A malformed restored body SHALL open the repair screen.

#### Scenario: A restore whose answer never arrives still lands

- **WHEN** a restore commits and its answer never arrives
- **THEN** the editor holds the restored draft, clean, and the status line names both points
- **AND** no conflict banner stands

#### Scenario: A restore that never arrived stays in its dialog

- **WHEN** a restore's request fails on the network and the stored revision has not moved
- **THEN** the dialog stays open and prints the reason
- **AND** the list reads the server's rows again

### Requirement: A running save point request holds the rows' controls

A row's Restore and Remove SHALL stand unavailable while a save point request runs.
A second request then cannot move the revision the first one carries.

#### Scenario: A running request holds the rows' controls

- **WHEN** a save point request runs
- **THEN** each row's Restore and Remove stand `aria-disabled`, and a press starts nothing

### Requirement: Removing a save point asks first

Remove SHALL open the studio's dialog form, with the heading "Remove “{name}”?" and the
confirm "Remove". Its note SHALL read "This save point goes for good. The draft stays as
it is." A refusal SHALL print inside the open dialog. After a remove, the status line
SHALL read "Removed “{name}”." and the focus SHALL land on the name input.

#### Scenario: Removing a point

- **WHEN** an author confirms the removal of a point
- **THEN** the row leaves and the focus stands on the name input
- **AND** the status line names the point that went

### Requirement: Discarding a draft confirms in a modal dialog

<!-- antislop: allow sentence-length trailing-negation -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
The Discard draft entry in the header bar's `⋮` menu SHALL confirm in a modal
dialog of the application's own, not in the browser's `confirm()` prompt. The dialog SHALL
take the treatment `studio-publish` fixes for the publish dialog. That means
the native `dialog` element opened with `showModal()`, an accessible name
through `aria-labelledby`, and a platform cancel read as a decline. It also
means the initial focus that requirement fixes. Picking the entry closes the menu,
so every close route SHALL return the focus to the `⋮` trigger.

<!-- antislop: allow negation-habit -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
Here the confirming control destroys the draft, and the studio carries no undo.
So the declining control SHALL hold the initial focus, and the destructive one
SHALL NOT. Document order alone puts the destructive control first.

The dialog SHALL state the process it will drop the draft of. It SHALL print
no revision. It SHALL state that the published versions stay. It SHALL state
that only the unpublished draft goes. That last sentence is the one fact a
developer needs. It SHALL also state that the draft's save points go with it.

<!-- antislop: allow synonym-rotation -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
Declining SHALL leave the draft untouched and SHALL send no request. A
discard the engine refuses SHALL render its reason inside the open dialog.
The publish dialog reports a refusal the same way.

#### Scenario: Discarding confirms with the facts first

- **WHEN** the developer chooses Discard on an open draft
- **THEN** a modal dialog opens naming the process, with no revision
- **AND** it states that the published versions stay
<!-- antislop: allow passive-voice -->
<!-- Fixed Gherkin THEN/AND grammar; the clause is structurally passive. -->
- **AND** no discard request is sent until the developer confirms

#### Scenario: Declining keeps the draft

- **WHEN** the developer cancels that dialog, or dismisses it with Escape
<!-- antislop: allow passive-voice -->
<!-- Fixed Gherkin THEN/AND grammar; the clause is structurally passive. -->
- **THEN** no request is sent and the draft stays open, unchanged

#### Scenario: Confirming discards the draft

- **WHEN** the developer confirms that dialog
- **THEN** the engine drops the draft and the screen leaves for the list,
  exactly as it does today

#### Scenario: A refused discard reports inside the dialog

- **WHEN** the discard request fails
- **THEN** the dialog stays open and renders the reason inside itself

#### Scenario: The destructive control never holds the opening focus

- **WHEN** the discard dialog opens
- **THEN** the declining control holds the focus
- **AND** the Discard draft control does not hold it

#### Scenario: Closing the dialog returns focus to the menu trigger

- **WHEN** the developer closes the discard dialog by any route that keeps the draft
- **THEN** focus stands on the `⋮` trigger
- **AND** focus does not drop to the document body

#### Scenario: The dialog names the save points

- **WHEN** the discard dialog opens
- **THEN** it says the draft's save points go with it

#### Scenario: A discard waits for a running save

- **WHEN** a save request runs while the discard dialog stands
- **THEN** both controls stand disabled until that save answers
- **AND** no save leaves while the dialog stands

### Requirement: One dialog form serves every studio confirmation

Every question the studio asks before an act SHALL stand in its one dialog form. No module of the studio area SHALL call the browser's `confirm()` prompt. Only the browser's own leave prompt on a tab close or a reload stays native. Every `dialog` element in the studio area SHALL render through that one form.

The control `Remove this way out` stays dialog-free.

#### Scenario: No native prompt remains in the studio

- **WHEN** a test scans every source file of the studio area, comments aside
- **THEN** no file calls `confirm(`
- **AND** only the one dialog component writes a `dialog` element or calls `showModal`

#### Scenario: A former prompt takes the dialog form

- **WHEN** an author presses Arrange on a draft with a hand-placed step
- **THEN** a modal dialog of the studio's own opens
- **AND** no browser prompt appears

#### Scenario: Removing a way out asks nothing

- **WHEN** an author presses Remove this way out
- **THEN** the way out leaves the draft
- **AND** no dialog opens

### Requirement: A dialog reads as one form

A dialog SHALL read top to bottom: a heading, its facts, its notes, then its controls. The heading SHALL print an author's label in the capitals the author typed. A confirmation's heading SHALL be a question.

A fact SHALL pair a term and a value on one baseline. A count SHALL print in mono. A value SHALL print no key, id or hash outside a closed Developer view. A data source's name and a template with no label print their key, since each has no other name.

#### Scenario: A heading keeps the author's capitals

- **WHEN** the removal dialog opens for the step "Prüfung by Finance"
- **THEN** the heading reads "Remove “Prüfung by Finance”?" in those capitals

#### Scenario: A count prints in mono

- **WHEN** the removal dialog for a step counts two ways out leading here
- **THEN** the figure 2 prints in the mono face
- **AND** its term and the figure share a baseline

#### Scenario: A choice is the one heading that is no question

- **WHEN** the start picker opens
- **THEN** its heading reads "Start a new process"

### Requirement: A dialog's controls keep one order and one look

A dialog SHALL close with its confirming control, where it has one, and then Cancel. Cancel SHALL take the secondary button, in ink. A destructive confirm SHALL stay outlined in the accent. Publish and an import's Publish here SHALL stay the one filled primary action. Cancel SHALL hold the opening focus unless the dialog commits nothing, as the start picker does.

#### Scenario: Cancel takes no accent

- **WHEN** the removal dialog opens
- **THEN** Cancel prints in ink inside a divider border
- **AND** the confirming control stands before it, outlined in the accent

#### Scenario: Enter on an opening dialog declines

- **WHEN** any dialog that commits an act opens and the author presses Enter
- **THEN** the dialog closes and the act does not run

#### Scenario: The start picker opens on its first choice

- **WHEN** the start picker opens
- **THEN** "Empty process" holds the focus

### Requirement: A long dialog keeps its controls in view

A dialog SHALL stay inside the viewport with a gutter at every width. A body longer than the dialog SHALL scroll inside it. The controls SHALL stay in view from the moment it opens. The heading SHALL stand in view when the dialog opens, by keyboard or by pointer. A refusal SHALL scroll into view when it appears.

A list of more than eight names SHALL print its first five. A disclosure SHALL fold the rest and say how many it holds.

#### Scenario: A narrow viewport keeps a gutter

- **WHEN** a dialog opens at 420px wide
- **THEN** at least 16px of the page shows on each side of it

#### Scenario: A long list leaves the heading and Cancel on screen

- **WHEN** a dialog whose body is longer than the dialog opens by keyboard at a short viewport
- **THEN** the heading and Cancel both stand in view on open
- **AND** the arrow keys scroll the body with Cancel focused

#### Scenario: A long list folds

- **WHEN** the removal dialog for a group names 18 fields inside it
- **THEN** five names print, with a closed disclosure reading "and 13 more"
- **AND** opening it prints the other 13

### Requirement: Each confirmation names its act

A confirmation's heading SHALL name the act, and its confirming control SHALL name the same act. Neither SHALL read "OK" or "Continue". A confirmation SHALL use no contract word its author would not meet elsewhere.

#### Scenario: Leaving a draft

- **WHEN** an author presses the back control and the save of the latest change fails
- **THEN** a dialog reads "Leave this draft?" with the control "Leave without saving"
- **AND** the body says Detent could not save the latest changes
- **AND** declining returns the focus to the back control and keeps the changes

#### Scenario: Arrange

- **WHEN** an author presses Arrange on a hand-placed draft
- **THEN** a dialog reads "Arrange every step?" with the control "Arrange"

#### Scenario: Restoring over newer changes

- **WHEN** an author with unsaved changes chooses "Restore unsaved changes"
- **THEN** a dialog reads "Replace your current changes?" with the control "Replace them"

<!-- antislop: allow synonym-rotation -->
<!-- Why: an option is a field's choice; a setting here is a dialog's own word for what a kind or the Technical marker clears. -->
#### Scenario: A kind change that drops a setting

- **WHEN** an author changes the field "Due date" from the kind Date to the kind Number
- **THEN** a dialog reads "Change “Due date” from Date to Number?" with the control "Change kind"
- **AND** it says the new kind cannot keep how this field checks its value
- **AND** declining leaves the field and the select on the old kind

#### Scenario: Checking Technical

- **WHEN** an author checks Technical on a field whose entries carry three required or read-only settings
- **THEN** a dialog reads "Mark “Reference” as technical?" with the control "Mark as technical"
- **AND** it counts 3 settings it clears
- **AND** declining leaves the checkbox clear and the draft unchanged

#### Scenario: Deleting a template

- **WHEN** a curator presses Delete on the template "Approval"
- **THEN** a dialog reads "Delete “Approval”?" with the control "Delete template"
- **AND** no request goes out until the curator confirms

#### Scenario: Replacing a template

- **WHEN** a curator creates a template over the existing key of "Approval"
- **THEN** a dialog reads "Replace “Approval”?" with the control "Replace template"

### Requirement: Discarding from the process list takes the discard dialog

A row's Discard draft SHALL open the same dialog as the header bar's entry. A refused discard SHALL render its reason inside the open dialog. A declined dialog SHALL return the focus to the row's control. After a confirmed discard, the focus SHALL stand on the row's name link. It SHALL stand on Import when the row has left.

#### Scenario: A refused discard stays in the dialog

- **WHEN** an author confirms a row's discard and the engine refuses it
- **THEN** the dialog stays open and prints the reason inside itself

#### Scenario: The focus survives a discard

- **WHEN** an author confirms the discard of a process with a published version
- **THEN** the row's name link holds the focus
- **AND** the focus does not stand on the document body
<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->

### Requirement: Studio authenticates with the existing login and session mechanism

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
Studio SHALL NOT authenticate at all. The shell owns the one login screen and
the one session under one storage key (see the `unified-shell` capability), and
the studio area sends that session's token as the bearer credential on every
request. Any `401` from any studio request SHALL discard the stored session and
return the user to `/login`, the same handling every other area gets. Studio
SHALL NOT introduce a new authentication mechanism, token format, or credential
store, and SHALL NOT hold a storage key for the session. Its only browser
storage is the draft copy, one `sessionStorage` entry per actor and process. The
requirement "A session that ends with unsaved changes keeps the draft" states it.

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
An actor already signed in elsewhere in the shell SHALL reach `/studio` with no
second sign-in.

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: A successful login opens the shell

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** an actor holding `system:developer` submits valid credentials
- **THEN** the session is persisted and the process list is reachable at
  `/studio`

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: An expired session returns to login

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** any studio request answers 401
- **THEN** the stored session is cleared and the login screen is shown

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: No second sign-in

<!-- antislop: allow sentence-length run-ons passive-voice -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** an actor already signed in under another area navigates to `/studio`
- **THEN** no login screen appears

### Requirement: An authenticated actor without the developer role sees an explanatory empty state

The shell SHALL read the roles the login response carries. When the account
holds none of `system:developer`, `system:author` and `system:templates`, the
shell SHALL render an explanatory screen. That screen SHALL state that the
account lacks studio access. The shell SHALL NOT redirect to `/login`, because
the credentials are valid. It SHALL NOT render a partly populated screen.

An account holding `system:templates` alone SHALL enter the area and reach
the templates screen only. Every other studio screen SHALL refuse it and
SHALL state which role the account lacks.

An account holding `system:author` alone SHALL enter the area. It SHALL reach
the process list, the editor, the versions screen, the migration screen and
the player. The tools screen and the templates screen SHALL refuse it. Each
SHALL state which role the account lacks.

This client-side check only decides what the shell renders. Every studio route
SHALL stay gated server-side whatever the browser decides. Whether an
author's action on the migration screen succeeds for a given process is a
`studio-migration-planning` question, not this requirement's. See that
capability for the scoped `migrate` grant that governs it.

#### Scenario: A participant account learns why studio is empty

- **WHEN** an actor holding no studio role logs in to studio
- **THEN** an explanatory empty state renders
- **AND** the shell renders neither the login screen nor any process or draft
  data

#### Scenario: A curator enters the area and reaches one screen

- **WHEN** an actor holding only `system:templates` logs in to studio
- **THEN** the templates screen renders
- **AND** the process list refuses and names the missing role

#### Scenario: An author enters the area and reaches the process list

- **WHEN** an actor holding only `system:author` logs in to studio
- **THEN** the process list renders

#### Scenario: An author reaches the migration screen for any process

- **WHEN** an actor holding only `system:author` opens a process's
  migration screen
- **THEN** the migration screen renders, whether or not a `migrate` grant
  admits that process

#### Scenario: The frontend check is not the control

- **WHEN** a client that skipped the shell check calls a draft route directly
- **THEN** the server still answers 403

### Requirement: The process list shows draft and published state per process

The `/processes` screen SHALL list one row per process on the actor's own
Developer or Owner list, per the `process-access-roles` capability. An actor
holding `ADMIN_ROLE` SHALL see every process instead.

`GET /processes` SHALL stay unfiltered. Two other readers need the full
list: the participant's Start-a-process screen and the operator's pickers.
The route `GET /drafts` narrows to the actor's Developer list on its own,
per the `process-drafts` capability. The `/processes` screen SHALL read the actor's
own Developer- and Owner-listed process ids. It SHALL narrow its combined
rows to that set in the browser.

Each row SHALL name its process by its label, in the process's base locale.
Where a draft exists, the draft's label SHALL win over the published one. A
process whose label yields no text SHALL read "Untitled process". The rows
SHALL sort by that name.

The name SHALL be a link. On a row with a draft it SHALL open the draft. On a
row without one it SHALL open the Versions screen.

Where a draft exists, the row SHALL say who last saved it and how long ago.
It SHALL name that person by display name. Where a published version exists,
the row SHALL print its version number and its age. A column with nothing to
print SHALL say so in words.

Outside its Developer view, the row SHALL print no key and no process id. It
SHALL print no account id, no revision and no hash either. Each row SHALL
hold a Developer view, closed on open. It SHALL print the key, the process
id, the draft revision and the published hash. It SHALL also print the id
of the account that last saved the draft.

The screen SHALL offer two actions: create a new process, and import a
promoted version. A row SHALL offer creating a draft when it has none, and
discarding the draft when it has one. A row with both a draft and a
published version SHALL also offer Versions. Discarding SHALL need a
confirmation that names the process by its name. It SHALL call
`DELETE /drafts/:processId`, leaving published versions untouched.

The import action SHALL be a secondary button that opens the file chooser.
The native file input SHALL stay hidden.

#### Scenario: A never-published process appears

- **WHEN** a draft exists for a process with no `definitions` rows
- **THEN** the row prints the draft's name and its saved-by line
- **AND** the Published column reads "Not published yet"

#### Scenario: A published process with no draft appears

- **WHEN** a process has published versions and no draft
- **THEN** the row prints the published name and "v<N> · <time> ago" for the
  latest version
- **AND** the Draft column reads "No draft"
- **AND** the row offers creating a draft rather than opening one

#### Scenario: Discarding removes only the draft

- **WHEN** an author confirms discard for a process with published versions
- **THEN** the draft's saved-by line disappears from the row and the
  published version still renders

#### Scenario: A process outside the actor's lists stays hidden

- **WHEN** an actor holds `system:developer`
- **AND** the actor is on process A's Developer list but not process B's
- **AND** both processes have published versions
- **THEN** the list shows process A's row
- **AND** the list omits process B's row

#### Scenario: An admin sees every process

- **WHEN** an actor holding `ADMIN_ROLE` opens `/processes`
- **THEN** the list shows every process, regardless of that actor's own
  Developer or Owner lists

#### Scenario: The saved-by line names the person

- **WHEN** an account whose display name is "Demo Superuser" saved a draft
  three days ago
- **THEN** the Draft column reads "Saved by Demo Superuser, 3 days ago"
- **AND** the account id appears nowhere outside the row's Developer view

#### Scenario: A save from an account outside the directory names no one

- **WHEN** the draft list reports no display name for the account that saved
  a draft two hours ago
- **THEN** the Draft column reads "Saved 2 hours ago"

#### Scenario: The draft's name wins over the published one

- **WHEN** a process publishes the label "Laptop Inventory"
- **AND** its draft renames it to "Laptop Pool"
- **THEN** the row reads "Laptop Pool"

#### Scenario: A process with no label reads as untitled

- **WHEN** a fresh draft's label is `{}`
- **THEN** the row reads "Untitled process"

#### Scenario: The name opens the draft

- **WHEN** an author activates the name of a row with a draft
- **THEN** the studio opens that draft
- **AND** the name is an `<a href>` that carries the draft's own address

#### Scenario: The name of a row without a draft opens Versions

- **WHEN** an author activates the name of a row with no draft
- **THEN** the studio opens that process's Versions screen
- **AND** the row offers no separate Versions button

#### Scenario: The Developer view holds the machine values

- **WHEN** an author opens a row's Developer view
- **THEN** it prints the key and the process id in the mono face
- **AND** it prints the draft revision where a draft exists
- **AND** it prints the full published hash where a version exists
- **AND** it prints the saving account's id where a draft exists

#### Scenario: The import control is one secondary button

- **WHEN** an author opens the process list
- **THEN** "Import a promoted version" is a secondary button
- **AND** activating it opens the file chooser
- **AND** the screen has no visible native file input

#### Scenario: The discard confirmation names the process

- **WHEN** an author discards the draft of the process named "Laptop Pool"
- **THEN** a dialog reads "Discard this draft?" and its Process fact reads
  "Laptop Pool"

### Requirement: A new process mints a prefixed id client-side in one write

Creating a process SHALL mint a `proc_` id in the browser as
`${prefix}_${crypto.randomUUID()}`, a UUIDv4. It SHALL parse that id through
the contract's branded id schema, the path every other entity kind uses. It
SHALL write the row with one `PUT /drafts/:processId` at `revision = 0`.
There SHALL be no create-then-save round trip and no server-side id. The
`/processes` screen SHALL offer the action only to an actor holding
`CREATE_ROLE`, as a presentational check.

#### Scenario: A new process is one round trip

- **WHEN** an author holding `CREATE_ROLE` creates a new process
- **THEN** the browser issues exactly one `PUT /drafts/:processId`, with
  `revision` 0, and the process id carries the `proc_` prefix

#### Scenario: The screen hides the create action without the create role

- **WHEN** an actor holds `system:developer` but not `CREATE_ROLE`
- **THEN** the `/processes` screen offers no create-new-process action

#### Scenario: The create role check is presentational alone

- **WHEN** a client skips the screen and sends `PUT /drafts/:processId` for
  an actor without `CREATE_ROLE`
- **THEN** the write path's own check answers, per `process-drafts`

### Requirement: The empty choice seeds every list empty

Creating SHALL first offer a choice of starting body. The picker SHALL list
the templates the account may read. The empty choice SHALL seed every list
in place and empty. A template start SHALL seed that template's body and
layout. A process seeded from a template SHALL claim no base version,
because a template is no published version.

#### Scenario: The empty choice seeds every list empty

- **WHEN** an author creates a new process and picks the empty choice
- **THEN** the draft body holds `key` as an empty string, `label` as an
  empty object, and `baseLocale` as `"en"`
- **AND** it holds `fields` as an empty array and `workflow.steps` as an
  empty array
- **AND** it has no `workflow.initialStep` and no other key

#### Scenario: A fresh empty draft reports one gap alone

- **WHEN** the engine's own structural validation reads the body the empty
  choice seeds
- **THEN** it reports exactly one Zod issue, the missing
  `workflow.initialStep`

#### Scenario: The template choice seeds body and layout

- **WHEN** an author creates a new process from a template
- **THEN** the draft holds that template's body and layout
- **AND** the draft has no base version

#### Scenario: An author with no readable template still creates a process

- **WHEN** an author creates a new process while no template exists
- **THEN** the picker offers the empty choice and states that no template
  exists

### Requirement: Creating a draft for a published process starts from the latest published version

Creating a draft from the process list SHALL seed the draft body from the
process's latest published version. The studio SHALL read that body through
the published-version route before it writes the draft. It SHALL send the
result as the new draft's body, at `revision = 0`.

The published-version route returns the compiled body. A draft holds the
authored shape. The studio SHALL therefore strip the content the compile
pass injects before it writes the draft. That content is the reserved
cancel-sink step and, for a contracted process, the reserved cancel outcome
in `contract.outcomes`. The studio SHALL strip nothing else.

The write SHALL declare the version it seeded from as the draft's
`baseVersion`. The Versions screen compares the draft against it.

The seeded draft SHALL have no stored layout. The canvas places steps that
have no recorded position, so a seeded process renders without one.

Creating a draft for a process with no published version SHALL write a body
declaring `baseLocale: "en"` and nothing else. It SHALL declare no base
version. Creating a new process SHALL keep both of those.

Publish requires `baseLocale`. The seed is the only place the structural
panels can supply it before the author has typed anything. The chosen value
matches the fallback every other studio reader already applies to a draft
that declares no base locale.

When the read of the published version fails, the studio SHALL report the
error and SHALL NOT write a draft. An empty draft must not silently replace
the seeded one. The process list would then show a draft the author never
authored.

#### Scenario: A published process seeds its draft

- **WHEN** a draft is created for a process with a published version
- **THEN** the stored draft body equals that version's authored shape, and
  the draft carries `revision` 0 with `baseVersion` set to that version. The
  edit screen renders the process's steps

#### Scenario: The seeded body carries no compile-pass content

- **WHEN** a draft is seeded from a published version of a contracted process
- **THEN** the stored body carries no step with the reserved cancel-sink id
  or key, and `contract.outcomes` carries no reserved cancel outcome

#### Scenario: The seeded body passes the studio's own validation

- **WHEN** a seeded draft is loaded into the edit screen
- **THEN** live validation reports no error that the published version did
  not already carry

#### Scenario: A never-published process starts with a base locale only

- **WHEN** a draft is created for a process with no published version
- **THEN** the stored draft body declares `baseLocale: "en"` and carries no
  other key. The draft carries no base version, and the edit screen renders
  no steps

#### Scenario: A new process starts with a base locale only

- **WHEN** a new process is created from the process list
- **THEN** the stored draft body declares `baseLocale: "en"` and carries no
  other key, and no published-version read precedes the write

#### Scenario: The new-process seed reports no missing base locale

- **WHEN** the body a new process starts from is parsed as an authored
  process body
- **THEN** no reported error names `baseLocale`

#### Scenario: A failed seed read writes no draft

- **WHEN** the published-version read fails while a draft is being created
- **THEN** the screen reports the error and no draft write follows. The
  process list still shows the process as having no draft

### Requirement: A process row writes one draft per press

A press on a process row's "Create draft" SHALL write at most one draft. From
the press until the edit screen opens, that row's "Create draft" button SHALL
read disabled. A press on it during that wait SHALL send no request.

When the published-version read or the draft write fails, the screen SHALL
report the error. The button SHALL then read enabled again, and a later press
SHALL try once more.

The hold SHALL belong to one row. A write in flight for one process SHALL leave
every other row's "Create draft" button enabled.

While it reads disabled, the button SHALL keep its visible label and its
accessible name.

The in-flight rule SHALL live in a pure module with `bun:test` coverage. This
capability's requirement on the studio's testable logic states that pattern.

#### Scenario: A second press sends no second write

- **WHEN** an author presses "Create draft" twice on a published process's row
  before the edit screen opens
- **THEN** the browser issues one read of the published version and one
  `PUT /drafts/:processId` for that process
- **AND** the button reads disabled from the first press until the edit screen
  opens

#### Scenario: The editor's first save follows a double press without a conflict

- **WHEN** an author presses "Create draft" twice, then edits the opened draft
  and saves
- **THEN** the save succeeds, and the screen shows no conflict message

#### Scenario: A failed try enables the button again

- **WHEN** the published-version read or the draft write fails after a press
  on "Create draft"
- **THEN** the screen reports the error, and that row's button reads enabled
- **AND** a new press repeats the requests the first press sent

#### Scenario: Another row stays available

- **WHEN** a draft write for one process is in flight
- **THEN** every other row's "Create draft" button reads enabled

#### Scenario: A disabled button keeps its name

- **WHEN** a row's "Create draft" button reads disabled during its write
- **THEN** its visible label and its accessible name both read "Create draft"

#### Scenario: A test holds the in-flight rule without a DOM

- **WHEN** a test calls the in-flight rule twice for one process before the
  first write settles
- **THEN** the second call runs no write, and the test renders nothing
- **AND** once the first write rejects, a third call runs its write

<!-- Why: `edit` names the route; a change names a draft mutation. -->
<!-- antislop: allow synonym-rotation -->

### Requirement: Editing is a canvas-primary surface, with the process-wide views on a routed screen

The `/processes/:id/edit` screen SHALL carry over the editor's Draft model
(`draft/`), UI-chrome i18n, and live validation. It SHALL also carry over the
structural panels (`panels/`). These panels are steps, paths, timers, actions,
subprocess spec, view editor, field catalog, data sources, and contract.

The draft routes replace file-based persistence. `GET /drafts/:processId` loads
the draft. `PUT /drafts/:processId` saves it and carries the revision the load
call returned.

The screen's layout SHALL be one tabbed process surface. The
`studio-process-tabs` capability states the tab row and its six tabs. The
canvas stands on the Map tab. A steps rail and a step page stand on the
Steps tab, and the `studio-step-page` capability states both.

Four tabs carry a process-wide subject. They are Fields, Forms, Checks and
Settings. Fields holds the catalog, the field matrix and the data sources as three views.
Settings holds four views: the process settings, the contract, the access lists
and the save points. Each tab stays reachable whether or not the
author has picked a step.

The Settings tab SHALL carry `baseLocale`. This capability requires an author
to declare a non-English base locale without leaving the process surface.

The tab row SHALL belong to the Structure surface alone. The surface SHALL stand
no tab while the JSON surface is open. Every tab but Checks writes the draft body, and the
`studio-json-view` capability requires that no draft-body-writing control stays
reachable there.

This requirement governs where the surface mounts each panel, and how an author
reaches it. What each panel validates, writes, or persists stays the same.

Every inline missing-translation warning SHALL survive the move. Six
`LocalizedTextInput` sites carry one.

- the process label, which stays on the screen
- a step's label and description, which sit in the step page's masthead
- a field's label and description, and a field option's label, which sit in the
  Fields tab

Live validation SHALL remain exactly what it is today. It runs the engine's own
publish-time chain in the browser and reports issues in place. It SHALL NOT block
saving, since a work-in-progress draft is normally invalid.

<!-- antislop: allow trailing-negation -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
The steps rail's row SHALL carry one issue count for the step as a whole. That
count SHALL cover the step's own issues, and the issues of its paths, timers and
actions. Here `resolveLoc` returns the deepest entity it finds. A guard's issue
therefore names the path, not the step. A count over the step's own id alone
would read zero on such a step.

Each section heading on the step page SHALL carry its own count. It counts the
issues `resolveLoc` resolves to an entity that section holds. A path's issue
counts at the paths section, and a timer's at the time-limit section. A check on
the step's key counts at More. A check on its name or description counts on no
header, and stands at its own line. The `studio-step-page` capability states the
step-page sections those counts sit in.

A tab SHALL carry one issue count for its own subject. Every count SHALL take the
same visual tone. The rest of the studio area already takes that tone for issues.

<!-- antislop: allow trailing-negation -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
The header bar SHALL offer a **Publish** action (see the `studio-publish`
capability). It calls `POST /drafts/:processId/publish` against the currently
persisted draft, not the in-browser draft state. While a local change has not
landed, the dialog's confirm SHALL wait for that save. It must not publish stale
or ahead-of-server content. On success, the header bar SHALL state
the new version number. The Settings tab's Developer view SHALL hold its
`definitionHash`.

#### Scenario: A draft round-trips through the panels

- **WHEN** the author loads a draft, adds a step through the panels, saves
  the draft, and reloads it
- **THEN** the panels carry the new step identically

#### Scenario: A draft round-trips through the canvas

- **WHEN** the author loads a draft, repositions a step, connects it to
  another step, then saves and reloads it
- **THEN** the Map tab draws the new position and path identically

#### Scenario: An invalid draft is still saveable

- **WHEN** live validation reports issues for a draft carrying unsaved work
- **THEN** the surface prints the issues, and the automatic save succeeds

#### Scenario: A tab press opens a process-wide tab

- **WHEN** the author picks one of the four process-wide tabs
- **THEN** the surface opens that tab, and the address bar carries that
  tab's own path

#### Scenario: A tab press opens a process-wide tab with no step selected

- **WHEN** the author picks one of those tabs before selecting any step
- **THEN** the surface still opens that tab

#### Scenario: Leaving the JSON surface opens the chosen tab

- **WHEN** the author opens the JSON surface from the overflow menu
- **THEN** no tab body stands open, and a press on a tab leaves the JSON surface

#### Scenario: A path's issue counts on the Paths head

- **WHEN** a step's path carries a failing guard
- **THEN** the step page's paths section reads a count of one
- **AND** the steps rail row's count also reads one

#### Scenario: Publishing with unsaved changes prompts a save first

- **WHEN** the author picks Publish in the header bar while local changes
  remain unsaved
- **THEN** the dialog's confirm waits for that save, and the studio does not
  call `POST /drafts/:processId/publish` until the save completes

#### Scenario: The screen confirms a successful publish

- **WHEN** `POST /drafts/:processId/publish` succeeds
- **THEN** the header bar prints the returned version number
- **AND** the Settings tab's Developer view prints the `definitionHash`

<!-- antislop: allow synonym-rotation -->

### Requirement: The process surface tabs ride as sub-states of the edit route

<!-- antislop: allow trailing-negation synonym-rotation -->
<!-- Why: the paragraph repeats the live spec's wording verbatim; this change edits one sentence of the block. -->
The six tabs SHALL sit on a routed surface, not behind a dialog. The path
SHALL read `/processes/:id/edit/:tab`. Here `:tab` is one of `map`, `steps`,
`fields`, `forms`, `checks` or `settings`. A view of the Fields or Settings
tab rides as a further segment, `/processes/:id/edit/:tab/:view`.

That path SHALL be a sub-state of the `edit` route. It rides as an optional field
on the same route object, the shape `formStepId` already takes. The
`studio-form-editor` capability routes its own screen that way.

An unrecognized `:tab` SHALL fall back to the Map tab. The routing table
already answers an unrecognized path with the process list, and this is that rule
one level down.

<!-- antislop: allow trailing-negation -->
<!-- Why: the paragraph repeats the live spec's wording verbatim; this change edits one sentence of the block. -->
The surface SHALL stand the tab row above one body. The body SHALL hold the open
tab alone. No rail of tab names SHALL stand beside it. The rail's one-line
summary SHALL stand in the studio's area nav, not at the surface's bottom edge.
See the `studio-checks-rail` capability for what the rail carries there.

<!-- antislop: allow negation-habit -->
<!-- Why: the paragraph repeats the live spec's wording verbatim; this change edits one sentence of the block. -->
A tab SHALL fill the body. The tab row above it SHALL keep every other tab one
click away. The surface therefore needs no control back to the canvas.

A step target SHALL ride on the `edit` route at its own path segment,
`/processes/:id/edit/step/:stepId`, ranked after the `tab` and `formStepId`
matches.

Choosing a "Show on the map" control SHALL open the Map tab with that step
preselected. The Map tab SHALL read the target on every change of it, and on
mount. Reaching it from another tab therefore still selects the step.

Once read, the surface SHALL replace that history entry with the plain `edit`
route. It SHALL NOT leave the step target addressable. The browser's Back control
therefore still returns to the tab the navigation came from, per
`unified-shell`'s navigation requirement.

The body SHALL fill the height the header rows and the tab row leave. It SHALL
stop above the floor the surface uses. A taller window therefore carries a taller
body, and no empty band sits below it.

#### Scenario: The columns fill a tall window

- **WHEN** the author opens a tab on a window taller than the floor
- **THEN** the body reaches the surface's bottom edge
- **AND** no empty band sits below it

#### Scenario: A short window holds the floor

- **WHEN** the author opens a tab on a window shorter than the floor
- **THEN** the body holds that floor and the page scrolls

#### Scenario: The screen stands no checks column

- **WHEN** the author opens a tab
- **THEN** the open tab fills the body
- **AND** the checks summary stands in the area nav, in no column of its own

#### Scenario: A view has its own address

- **WHEN** the author opens Where values come from on the Fields tab
- **THEN** the address bar reads `/processes/:id/edit/fields/sources`, and
  loading that path directly opens the same view

#### Scenario: The Changes and Paths views have addresses too

- **WHEN** the author loads `/processes/:id/edit/changes`
- **THEN** the Versions screen opens, where the change list stands now
- **AND** loading `/processes/:id/edit/paths` opens the Steps tab

#### Scenario: A reload keeps the selected view

- **WHEN** the author reloads the browser on the Settings tab's What it takes
  in and gives back view
- **THEN** the surface reopens on that view, with Map closed

<!-- The scenario name repeats the live spec's wording verbatim, so a delta can match it. -->
<!-- antislop: allow synonym-rotation -->
#### Scenario: Back leaves the screen rather than the process

- **WHEN** the author reaches the Fields tab from the Map tab and presses
  the browser's Back control
- **THEN** the Map tab returns, and the draft keeps every change

<!-- The scenario name repeats the live spec's; a MODIFIED block cannot rename a scenario. -->
#### Scenario: Show on the canvas preselects a step

- **WHEN** the author picks "Show on the map" on a used-in row of the
  Fields tab
- **THEN** the Map tab opens and selects the step that row named

#### Scenario: An unknown view falls back to the canvas

- **WHEN** the author loads `/processes/:id/edit/nonsense`
- **THEN** the Map tab opens, and the surface reports no issue

<!-- antislop: allow synonym-rotation -->

### Requirement: The process surface keeps every change and states so

<!-- antislop: allow synonym-rotation -->
<!-- The area nav's Discard control drops every unsaved change; a panel's Remove control drops one entity. -->
No tab SHALL carry a Save control. Every change an author makes on a tab SHALL
write straight into the in-browser draft. That is how the panels write today. The
draft's automatic save carries each one to the server, and Publish SHALL remain
the one act that mints a version.

<!-- antislop: allow synonym-rotation -->
<!-- "surface" here names the process surface, a noun, and no verb of display. -->
Leaving a tab SHALL discard nothing. The header bar's state line SHALL report
each save, so leaving a tab never reads as a discard.

A tab's own unsubmitted input SHALL survive a switch between tabs. The contract
panel holds a half-typed outcome name in component state. The data sources panel
fetches its list keys on mount. The field matrix holds its selected cell in
component state. Every tab and every view SHALL therefore stay mounted for as
long as the process surface is open. Switching a tab or a view SHALL reveal
and hide them, rather than mount them.

The Fields tab's count says how many fields the catalog holds. A rail row's
issue mark says whether that entity is wrong. Only the issue mark takes the
refusal tone. A row SHALL have no issue mark while its entity has no issue.

Two views SHALL each stand an entity rail beside the open editor. They are
the Fields tab's Catalog view and its Where values come from view. The rail SHALL list that view's own entities, and an Add entry too. Choosing an entity SHALL select it. The tab SHALL open that one entity's
editor.

The Add entry SHALL add an entity, through the call the panel's own add control
makes. On the Fields tab, the Add entry SHALL add a top-level field. A group
field's children indent one level under it.

A field entry SHALL be the drag source that moves its field into a group and
out of it. The entry SHALL have no move control of its own, since the field's
editor carries that control. The move requirement below states the drag, its
keyboard route and what the move writes. Data source entries SHALL take no
part in a move, since a data source nests under nothing.

The contract holds a single editor, so its view SHALL stand no entity rail.
The field matrix draws a grid, so its view SHALL stand none either.

A view SHALL stand its own rail alone. No view SHALL list another view's
entities.

Choosing a field nested inside a group SHALL select that field. The tab SHALL
open that field's own editor, the same one a top-level field opens. The rail
SHALL mark that entry alone, and it SHALL leave the group's own entry unmarked.

On the Fields tab, a newly chosen field's editor SHALL open at its top. A move
keeps the same field selected, and the editor keeps its scroll position.

A selection SHALL live in component state and SHALL take no address of its own.
The tab SHALL select the first entity on mount. It SHALL select the added entity
after an Add.

<!-- antislop: allow synonym-rotation -->
<!-- The panel's Remove control drops one entity; the area nav's Discard control drops every unsaved change. -->
It SHALL select the neighbour after a Remove. Inside a group, the neighbour
SHALL be the next field of that group, then the previous one, then the group.
Switching to another tab and back SHALL keep the selection the first tab held.

Each entity entry SHALL carry its own issue mark, separate from the tab's issue
count. One entity at a time otherwise hides a broken entity behind whichever
entry an author has open.

The rail SHALL mark the selected entity with `aria-current`. A rail entry selects
an entity rather than disclosing adjacent content, so it SHALL NOT carry
`aria-expanded`. The `studio-process-tabs` capability states the tab row's own
tab-set semantics.

The rail SHALL cap indentation at two levels. A group field's children indent
once. A field nested deeper SHALL take its own top-level rail entry rather than a
deeper indent. This is a rail-rendering rule only: the draft's own field tree
SHALL keep whatever depth it declares.

The Fields rail entry SHALL name a field by its resolved label alone, on one
line. A label too long for the rail's width SHALL truncate there rather than
wrap onto a second line. An icon for the field's kind SHALL lead the label on
that same line. The issue mark SHALL follow the label there.

The entry SHALL print neither the kind name nor a group's name as visible
text. The indent alone SHALL show the group. The kind name SHALL stay the
icon's tooltip, and it SHALL stay part of the entry's accessible name. A
nested entry's accessible name SHALL also carry the name of the group that
holds its field. The indent shows that group to a sighted author alone.

The row SHALL NOT print the field's key. The key stays in the field
card's More, in its Developer view, once an author selects that field. The
engine's own exact-match value already lives there. The Data sources rail
entry names its data source through the same rail-row name element. An
over-long data source key SHALL truncate on its one line the identical way.

The kind icon and the kind name SHALL come from the same table the kind picker
reads. Each kind SHALL take an icon no other kind takes. A plugin-typed field
SHALL take one further icon. A field whose members name no kind SHALL take
another. A row naming the base type while the picker beside it names the kind
would give one field two vocabularies. The row's kind name therefore reads
"Date" where the picker reads "Date".

The rail SHALL keep the fallback name it carries today. It SHALL trigger on an
EMPTY RESOLVED LABEL rather than an empty key. The label is the row's primary
text now. A field carrying a key but no label needs the fallback exactly as an
empty-key field did before.

#### Scenario: Leaving the screen keeps every change

- **WHEN** the author adds a field on the Fields tab and then opens the
  Map tab
- **THEN** the draft still carries that field, and the header bar's state line
  reports its save

#### Scenario: Switching views keeps a half-typed outcome name

- **WHEN** the author types an outcome name on the contract view, opens the
  Fields tab without adding it, then returns
- **THEN** the typed text is still in the input

#### Scenario: Switching views keeps the field matrix's selected cell

- **WHEN** the author moves roving focus to a live cell on Where fields
  appear and activates it
- **AND** the author opens the Settings tab, then returns
- **THEN** the same cell still holds roving focus, and it is still activated

#### Scenario: The screen offers no Save of its own

- **WHEN** the author inspects an open tab
- **THEN** it has no Save control, and the header bar's state line reports each
  save

#### Scenario: The rail lists each view with its entity count

- **WHEN** a draft carries three fields, two data sources, and a contract
- **THEN** the Fields tab reads three, the Settings tab prints no count, and
  the contract view stands no entity rail

#### Scenario: The rail's issue count is separate from its entity count

- **WHEN** a draft carries three fields and one of them holds a validation
  issue
- **THEN** the Fields tab reads three, and that field's rail row carries an
  issue mark. Only the mark takes the refusal tone

#### Scenario: A view with no issue shows no issue count

- **WHEN** a draft's two data sources both validate
- **THEN** no data source rail row carries an issue mark

#### Scenario: A twice-nested group field takes its own rail entry

- **WHEN** a group field holds a group field holding a leaf field
- **THEN** the leaf field takes a top-level rail entry instead of a third
  indent level. The draft keeps its own nesting

#### Scenario: The Fields view renders the selected field alone

- **WHEN** a draft carries three fields and the author picks the second in
  the rail
- **THEN** the Fields tab renders that field's editor, and it renders neither
  of the other two

#### Scenario: The Data sources view renders the selected data source alone

- **WHEN** a draft carries two data sources and the author picks the second
  in the rail
- **THEN** Where values come from renders that data source's editor, and it
  renders no other

#### Scenario: The entity rail follows the selected view

- **WHEN** the author opens Where values come from on a draft that carries
  both fields and data sources
- **THEN** that view's rail lists the data sources, and it lists no field

#### Scenario: A group child selects its own editor

- **WHEN** the author picks a group field's child in the rail
- **THEN** the tab renders that child's own field card
- **AND** the rail marks the child's entry alone, and neither the group's
  entry nor a sibling's entry

#### Scenario: A newly chosen field's editor opens at its top

- **WHEN** the author scrolls a field's card down to its "Validation" part
- **AND** the author picks another field in the rail
- **THEN** the editor shows that field's card at its
  top

#### Scenario: The Fields rail adds a field

- **WHEN** the author picks the rail's Add entry on the Fields tab
- **THEN** the draft carries one more field, the rail lists it, and the tab
  renders that new field

<!-- The heading keeps the live spec's wording; the entry now offers the drag, and the editor holds the control. -->
#### Scenario: A field entry offers the move control

- **WHEN** the author opens the Fields tab on a draft carrying a group field
  and a top-level field
- **THEN** each field entry offers the drag that moves its field, and no
  data source entry offers one
- **AND** no rail entry carries a move control of its own

<!-- The heading keeps the live spec's wording, since a MODIFIED block keeps every scenario; "names" means printed text, and a nested entry's accessible name carries the group's name. -->
#### Scenario: A rail entry names no group

- **WHEN** a draft carries a group field holding two fields
- **THEN** both child entries indent once under the group's entry
- **AND** neither child entry prints the group's name

#### Scenario: A nested entry's accessible name carries its group's name

- **WHEN** a draft carries a group field holding a field
- **THEN** the child entry's accessible name carries the group's name
- **AND** the entry prints no group name as visible text

#### Scenario: Removing a field selects its neighbour

- **WHEN** the author removes the selected field from a draft that carries
  three
- **THEN** the tab renders a neighbouring field, and it reports no empty
  selection

#### Scenario: Removing a field inside a group selects the field after it

- **WHEN** a group holds three fields, and the author removes the first
- **THEN** the tab renders the field that followed it in that group

#### Scenario: Removing a group's last field selects the field before it

- **WHEN** a group holds three fields, and the author removes the third
- **THEN** the tab renders the group's second field

#### Scenario: Removing a group's only field selects the group

- **WHEN** a group holds one field, and the author removes it
- **THEN** the tab renders the group's own editor

#### Scenario: A reload selects the first entity

- **WHEN** the author reloads the browser on the Fields tab
- **THEN** the tab renders the first field in the catalog

#### Scenario: The Data sources rail adds a data source

- **WHEN** the author picks the rail's Add entry on Where values come from
- **THEN** the draft carries one more data source, the rail lists it, and the
  view renders that new data source

#### Scenario: Removing a data source selects its neighbour

- **WHEN** the author removes the selected data source from a draft that
  carries three
- **THEN** the tab renders a neighbouring data source, and it reports no
  empty selection

#### Scenario: A reload selects the first data source

- **WHEN** the author reloads the browser on Where values come from
- **THEN** the view renders the first data source in the draft

#### Scenario: Each entity entry marks its own issue

- **WHEN** a draft's second field holds a validation issue, and the author
  has the first field selected
- **THEN** the second field's own rail entry carries an issue mark

#### Scenario: A nested field's entry marks its own check

- **WHEN** a field inside a group carries a check on its key
- **THEN** that field's own rail entry carries the issue mark
- **AND** the group's entry carries none for that check

#### Scenario: The screen keeps every missing-translation warning

- **WHEN** the studio's `contentLocale` is `de`, and a draft's field has a
  `label` carrying the base-locale value but no `de` value
- **THEN** the Fields tab carries the missing-translation warning next to
  that field's label input

#### Scenario: The Fields rail row shows no key

- **WHEN** the author opens the Fields tab on a draft whose fields each carry
  a `key`
- **THEN** every rail row carries the resolved label, the kind icon and any
  issue mark
- **AND** no row prints a `key`

#### Scenario: The rail row and the picker name one kind

- **WHEN** the author selects a `{type: "string", format: "date"}` field
- **THEN** the rail row's kind icon carries, as its tooltip, the word the kind
  picker shows for that field

#### Scenario: Each kind takes its own icon

- **WHEN** a draft carries one field of each kind the kind picker offers
- **THEN** each of those rail entries shows an icon no other entry shows
- **AND** no entry prints its kind name as visible text

#### Scenario: A plugin-typed field takes the plugin icon

- **WHEN** a draft carries a field whose `type` is a plugin envelope
- **THEN** its rail entry shows the plugin icon, and the icon's tooltip reads
  the kind picker's custom-type word

#### Scenario: A long field name truncates instead of wrapping

- **WHEN** a field's resolved label is longer than the rail entry's own
  width, especially once indented under a group
- **THEN** the rail entry shows the label truncated on its one line. It
  prints no character of it on a line of its own

<!-- A MODIFIED block keeps every scenario, so this heading stays though the kind name no longer prints. -->
#### Scenario: A long kind name truncates instead of wrapping

- **WHEN** a field's kind name is longer than any share of the rail entry's
  line
- **THEN** the rail entry keeps its one line and prints no character of the
  kind name on it. The icon's tooltip carries the kind name whole

#### Scenario: A long data source key truncates instead of wrapping

- **WHEN** a data source's `key` is longer than the Data sources rail
  entry's own width
- **THEN** the rail entry shows the key truncated on its one line. It
  prints no character of it on a line of its own

### Requirement: The change list states what a publish would change

The change list SHALL state the difference between a draft and the version
it sits on. It SHALL stand in two places. The Publish dialog holds it over
the draft as the editor holds it. The Versions screen holds it over the saved
draft.

Both SHALL use one difference computation. The base version is the before
side and the draft the after side. The list SHALL strip the compiled content
from the base body first. A row SHALL offer no command that opens a tab.

#### Scenario: The dialog's list reads the unsaved draft

- **WHEN** the author renames a step and opens the Publish dialog without
  saving
- **THEN** the Steps group holds one changed row for that step
- **AND** opening the row shows the published label before and the unsaved
  label after

#### Scenario: A row offers no open command

- **WHEN** the author opens a row under Fields in the dialog's change list
- **THEN** the row shows its property values and its Developer view
- **AND** it offers no command opening a tab

#### Scenario: A publish moves the base and the list follows it

- **WHEN** the author publishes the draft and opens the Publish dialog again
- **THEN** the dialog compares the draft with the newly published version
- **AND** it reports no change since that version

### Requirement: The change list groups its rows by subject

The list SHALL carry one row per changed entity. A row names its entity by
label and by key, and carries one stamp reading added, changed or removed.
Rows SHALL stand under seven group headings in a fixed order. They read
Process, Fields, Where values come from, Steps, Ways out, Forms, and What it
takes in and gives back. A group holding no row SHALL NOT appear.

#### Scenario: One added field reads as one added row

- **WHEN** the author adds one field to a catalog of 51 fields
- **THEN** the Fields group holds one added row, naming the new field
- **AND** no row repeats any of the other 51 fields

#### Scenario: A field moved into another group stays one row

- **WHEN** the author moves a field out of one group and into another
- **THEN** the Fields group holds one changed row for that field
- **AND** its Group property reads the old group's label before and the new
  group's label after

#### Scenario: A reorder reads as one order property

- **WHEN** the author swaps two field entries on a step's form and changes
  nothing else
- **THEN** the Forms group holds one changed row for that step
- **AND** that row's only property is Form order

#### Scenario: An added step brings its paths and its form

- **WHEN** the author adds a step carrying two paths and a view
- **THEN** the Steps group holds one added row for the step
- **AND** the Ways out group holds two added rows, and the Forms group holds
  one

#### Scenario: A data source row stands under the author's word

- **WHEN** the author adds a data source
- **THEN** its added row stands under the heading Where values come from

### Requirement: The change list pairs its rows by anchor

A list SHALL pair its members by anchor. Steps, fields, paths, timers,
actions and data sources pair by `id`. A form entry pairs by its `ref`, a
form tab by its `key`, and a field option by its `value`. A note pairs by
its position among the view's notes. A list whose members differ only in
position SHALL read as one order property on the row owning that list. It
SHALL add no row for a moved member.

#### Scenario: Two steps swapped read as one order property

- **WHEN** the author swaps two steps and changes nothing else
- **THEN** the Process row carries one Step order property
- **AND** no row names either moved step

### Requirement: A change list row folds

Every row SHALL stand folded when the list first appears. A folded row SHALL
name the properties that differ, four at most, then state how many more
differ. An open row SHALL show each property's value before and after. Every
open row SHALL hold a Developer view listing the row's JSON paths with their
raw values. The list SHALL offer one command that opens every row and folds
them all again.

#### Scenario: A folded row names four properties at most

- **WHEN** the author changes six entries on one step's form
- **THEN** that step's folded row under Forms names four of them
- **AND** it states that two more differ

### Requirement: A change list value reads in words

A value SHALL read in words where the list has a word for the property. A
localized text reads in the content locale, falling back to the base locale.
A yes-or-no value reads as yes or no. A reference to another entity reads as
that entity's label. A CEL expression reads as its source text. A property
the list has no word for SHALL read under its JSON key, with its values
printed as JSON.

#### Scenario: A property with no word reads under its JSON key

- **WHEN** the draft adds a key to a step that the list has no word for
- **THEN** the step's row lists that key as a property
- **AND** its value prints as JSON

#### Scenario: A label reads in the content locale

- **WHEN** the author sets the editor's content locale to German, renames a
  field's German label and opens the Publish dialog
- **THEN** the field's open row shows the German label before and after

#### Scenario: A never-published process reads as a first publish

- **WHEN** the author opens the Publish dialog on a process with no base
  version
- **THEN** the dialog says this publish mints the first version, and shows
  no change list

#### Scenario: A draft matching its base reads as no change

- **WHEN** the author opens the Publish dialog on a draft nobody has changed
  since it seeded from its base version
- **THEN** the dialog says the draft has no changes since that version

### Requirement: The field card offers a Technical control

The field card's More SHALL offer a Technical checkbox for the selected
field. Its label reads "Technical: the process fills this in by itself". A
field nested inside a group SHALL offer it in that field's own card.
Checking it SHALL write `technical: true`. Unchecking it SHALL delete the
`technical` key. Every other view-flag control in the studio already
follows that same convention for its own default value.

A group's child holds a value of its own, and a structural source can
write it. The compile rule and the rail's own finding both read the
flattened catalog. A control on the top-level field alone would leave
one gap. A nested field would state `technical` through the JSON view
alone.

Checking it SHALL also delete every `required` and `readonly` key that
any step's `view.fields[]` entry carries for that field. That deletion
SHALL happen in the same draft mutation. The definition contract rejects
those keys on a technical field's entry.

Every builder control that could clear one also goes away as the
developer checks the box. The strip omits them, the matrix cell disables
them, the row offers no bulk badge. Without the clearing pass, a stale
key would block the publish. The JSON view would be the only route back
to it. The pass SHALL walk every step, including a step the field matrix
omits.

Unchecking SHALL write no `required` or `readonly` key back. The pass
records no prior state, so an uncheck cannot restore an authored
`required: true` or `readonly: true` the check deleted. Restoring a
default-valued key instead would move `definitionHash` under a change
that alters no behaviour. Restoring an authored one is not possible.

Checking Technical SHALL need a confirmation before the clearing
pass runs. The confirmation SHALL name the count of `required` and
`readonly` keys the pass will delete. Declining it SHALL leave the
draft as it stands, with no `technical` key written. Checking
Technical on a field carrying no such key SHALL run no confirmation.

A field of `type: "group"` SHALL disable the control, at any nesting
depth. The definition contract rejects `technical: true` on a group
field. Offering the control there would only invite a rejected publish.

#### Scenario: Checking Technical writes the key

- **WHEN** the developer checks Technical on a non-group field in the
  field catalog
- **THEN** that field's `technical` key becomes `true`

#### Scenario: Checking Technical clears the field's stale flag keys

- **WHEN** one step's view entry for a field carries `required: true`
- **AND** another step's entry for it carries `readonly: false`
- **AND** the developer checks Technical on that field
- **THEN** neither entry carries a `required` or a `readonly` key
- **AND** the draft publishes

#### Scenario: Unchecking Technical deletes the key

- **WHEN** the developer unchecks Technical on a field already carrying
  `technical: true`
- **THEN** that field has no `technical` key
- **AND** no view entry regains a `required` or `readonly` key

#### Scenario: A group's child offers the control

- **WHEN** the developer selects a field nested inside a `type: "group"`
  field
- **THEN** that field's own card offers the Technical checkbox, in More

#### Scenario: A group field disables the Technical control

- **WHEN** the developer selects a field of `type: "group"` in the field
  catalog
- **THEN** the field catalog disables the Technical checkbox

#### Scenario: Checking Technical confirms the keys it will delete

- **WHEN** the developer checks Technical on a field whose view entries
  carry three `required` or `readonly` keys across the draft's steps
- **THEN** the field catalog asks for a confirmation naming that count
  of keys
- **AND** declining it leaves every one of those keys in place, and
  writes no `technical` key

#### Scenario: A field with no stale key confirms nothing

- **WHEN** the developer checks Technical on a field no view entry
  carries a `required` or `readonly` key for
- **THEN** the field catalog asks for no confirmation

### Requirement: A field's key follows its label

The field catalog's key SHALL auto-fill from the field's label as the author
types it. It SHALL do so while the key is empty. It SHALL also do so while
the key still equals what derivation produces from the label's prior value.
In any other case, a write to the label SHALL leave the key as it stands.
This applies at the top level and inside a `group` alike.

Derivation SHALL read only the base-locale entry of the label. A write to
any other locale's translation SHALL NOT trigger it.

#### Scenario: A new top-level field's key follows its label as the author types

- **WHEN** the studio's content locale is the draft's base locale
- **AND** the author adds a new field
- **AND** the author types "Requested amount" into its label, never touching
  its key
- **THEN** the field's key reads `requested_amount`

#### Scenario: A new field's key stays empty while the author types in a non-base content locale

- **WHEN** the author has switched the studio's content locale away from the
  draft's base locale
- **AND** the author adds a new field and types a label into it
- **THEN** the field's key does not follow that label

#### Scenario: A new nested field's key follows its label as the author types

- **WHEN** the author adds a field inside a `group` field
- **AND** the author types a label into it, never touching its key
- **THEN** the nested field's key derives from its own label the same way a
  top-level field's does

#### Scenario: A hand-edited field key stops following its label

- **WHEN** the author commits a key of their own in a field's key input
- **AND** the author then types more into that field's label
- **THEN** that field's key stays what the author committed

#### Scenario: Editing a non-base-locale translation leaves an already-derived field key untouched

- **WHEN** the author types a base-locale field label, which derives a key
- **AND** the author switches the content locale and types a translation
- **THEN** the field's key keeps the value it derived

### Requirement: A new field's key starts from its kind or empty

The form editor keys a field it mints at once, from its kind's name
(`studio-form-editor`). A field the Fields tab adds SHALL start with an
empty key.

#### Scenario: A field the Fields tab adds starts with no key

- **WHEN** the author adds a field on the Fields tab
- **THEN** the new field's key reads empty

### Requirement: A prior label that derives no key leaves the key following

A prior label that derives no key SHALL count the current key as derived,
while an expression reads that key. The key then follows again after a label
that starts with punctuation. The new base label must derive a non-empty
key, so a translation write moves nothing.

#### Scenario: A key follows again after a label that derives no key

- **WHEN** an unpublished field carries the key `amount`
- **AND** a path guard reads `data.amount > 1000.0`
- **AND** the author replaces its label with "€"
- **AND** the author then types "€ Total" into the label
- **THEN** the field's key reads `total`
- **AND** the guard reads `data.total > 1000.0`

### Requirement: A derived field key takes the identifier shape

Derivation SHALL lower-case the label. It SHALL transliterate it by the rule
the header bar's process key states (`studio-canvas`), so "Prüfung" reads
"pruefung". It SHALL collapse every run of characters outside `[a-z0-9]` to
a single `_` and trim a leading or trailing `_`. A result starting with a
digit SHALL gain a leading `_`. The result matches the grammar a published
`FieldDef.key` needs: `/^[a-z_][a-z0-9_]*$/`.

#### Scenario: A field label with an umlaut derives a readable key

- **WHEN** the author types "Größe" into a new field's label, never touching
  its key
- **THEN** the field's key reads `groesse`

### Requirement: A derived field key steps past a taken key

A derived key can collide with a key another field carries, at the top
level or inside any `group`. The field catalog SHALL then append `_2`, and
on a second collision `_3`, raising the number until no field carries it.

For a field that is not a `group`, a key only an expression reads SHALL
count as taken. A label typed through it would capture its readers. A key
SHALL still count as derived while it reads the prior derivation plus a
`_<n>` suffix.

#### Scenario: A colliding derived field key gets a numeric suffix

- **WHEN** another field carries a key, at the top level or inside a group
- **AND** the author types a label that derives to that key
- **THEN** the new field's key reads the colliding key with a `_2` suffix

#### Scenario: A second collision takes the next number

- **WHEN** the author types a label that derives to `amount`
- **AND** other fields already carry `amount` and `amount_2`
- **THEN** the new field's key reads `amount_3`

#### Scenario: A derived key passes over a key that only an expression reads

- **WHEN** a guard reads `data.amount` and no field carries the key `amount`
- **AND** the author types "Amount" into a new field's label
- **THEN** the new field's key reads `amount_2`
- **AND** the guard still reads `data.amount`

#### Scenario: A deduped key keeps following its label

- **WHEN** a field labelled "Date" carries the key `date_2`, because another
  field held `date`
- **AND** the other field's key has since changed
- **AND** the author changes the first field's label to "Due date"
- **THEN** the field's key reads `due_date`

### Requirement: A field key never reads as a CEL literal

For a field that is not a `group`, a word CEL reads as a literal SHALL count
as taken: `in`, `true`, `false` and `null`. A derived key then takes a
number. A commit of such a word SHALL write nothing and keep the typed
text. Its sentence reads "Conditions read this word as a value. Pick
another key."

#### Scenario: A literal word takes a number

- **WHEN** the author types "Null" into a new field's label
- **THEN** the field's key reads `null_2`

#### Scenario: A literal word draws a refusal

- **WHEN** the author commits `true` in a field's key input
- **THEN** the draft still holds the old key
- **AND** a sentence at the input reads "Conditions read this word as a
  value. Pick another key."

### Requirement: A published field's key stays when its label changes

A lock stops the auto-fill for a field that is not a `group` and carries a
non-empty key. The lock holds while the draft's base version holds a field
with the same `id`. A label write then leaves the key, even while it equals
the prior derivation. An expression that reads the key SHALL NOT lock it.
Until the studio has read the base version, every such field SHALL count as
locked. A `group` field is outside the lock.

#### Scenario: A key that a guard reads follows the label and takes the guard along

- **WHEN** a new, unpublished field "Amount" carries the key `amount`
- **AND** a path guard reads `data.amount > 1000.0`
- **AND** the author changes the field's label to "Total amount"
- **THEN** the field's key reads `total_amount`
- **AND** the guard reads `data.total_amount > 1000.0`

#### Scenario: A published field's key stays when the label changes

- **WHEN** the draft's base version holds the field "Amount" with the key
  `amount`
- **AND** the author changes the field's label to "Total amount"
- **THEN** the field's key still reads `amount`

#### Scenario: A key that nothing reads follows the label in a draft with no base version

- **WHEN** the draft has no base version
- **AND** the author changes the label of the field with the key `amount` to
  "Total amount"
- **THEN** the field's key reads `total_amount`

#### Scenario: The lock holds until the base version has loaded

- **WHEN** the draft has a base version that the studio has not read yet
- **AND** the author changes the label of a field whose key still equals its
  prior derivation
- **THEN** the field's key keeps its value

#### Scenario: A group field's key follows its label under the lock's conditions

- **WHEN** the draft's base version holds a group field "Request" with the
  key `request`
- **AND** the author changes the group's label to "Order request"
- **THEN** the group's key reads `order_request`
- **AND** the view entries that named `request` name `order_request`

### Requirement: A label that derives no key keeps a key that conditions read

A label that derives an empty key SHALL leave the key as it stands while an
expression reads it. Its readers would otherwise read `data.` with no name.
A key nothing reads SHALL follow the label to empty, as before.

#### Scenario: A cleared label keeps a key that a condition reads

- **WHEN** an unpublished field "Amount" carries the key `amount`
- **AND** a path guard reads `data.amount > 1000.0`
- **AND** the author clears the field's label
- **THEN** the field's key still reads `amount`
- **AND** the guard still reads `data.amount > 1000.0`

### Requirement: A key change rewrites every expression that reads the old key

A change of a field's key from a non-empty `from` to `to` SHALL rewrite
every CEL expression in the draft that reads `data.<from>`. Typing a label
that moves the key does so. A commit in the key input does so too, on a
published field as well.

An expression is any object with `lang: "cel"` and a string `src`. One source changes per
`studio-condition-builder`. The key and its rewrites SHALL land in one draft
write. A `group` key change rewrites the view entries naming it.

#### Scenario: A commit rewrites a guard and a form condition

- **WHEN** a path guard reads `data.amount > 1000.0`
- **AND** a step view's `visible` reads `data.amount > 0.0`
- **AND** the author commits the key `total` for the field `amount`
- **THEN** the guard reads `data.total > 1000.0`
- **AND** the `visible` expression reads `data.total > 0.0`

#### Scenario: A published field's key commit rewrites its readers

- **WHEN** the draft's base version holds the field `amount`
- **AND** a path guard reads `data.amount > 1000.0`
- **AND** the author commits the key `total` in the field's key input
- **THEN** the field's key reads `total`
- **AND** the guard reads `data.total > 1000.0`

### Requirement: A shared old key keeps its readers

While another field also carries `from`, a key change SHALL rewrite no
expression. The readers may belong to that other field.

#### Scenario: A shared old key leaves its readers

- **WHEN** two fields both carry the key `amount`
- **AND** a path guard reads `data.amount > 1000.0`
- **AND** the author commits the key `total` for one of them
- **THEN** the guard still reads `data.amount > 1000.0`

### Requirement: A commit onto a key only an expression reads takes its readers

A key only an expression reads SHALL NOT count as taken for a commit. The
commit then binds those expressions to the field on purpose, which repairs
a dangling guard. The rewrite line counts only the rewritten expressions.

#### Scenario: A commit onto a key only an expression reads takes its readers

- **WHEN** a path guard reads `data.amount` and no field carries `amount`
- **AND** the author commits the key `amount` for the field `sum`
- **THEN** the guard reads `data.amount`, which now reads that field
- **AND** every expression that read `data.sum` reads `data.amount`

### Requirement: The change list shows a key change's rewrites

The Publish dialog's change list and the Versions screen's change list SHALL
show a rewrite as ordinary differences. The field's row SHALL carry its key
change. Each rewritten expression's owner SHALL carry its own row, such as
the way out whose condition changed.

#### Scenario: The change list shows the rename

- **WHEN** the draft's base version holds the field `amount` and a way out
  whose guard reads `data.amount > 1000.0`
- **AND** the author commits the key `total` for that field
- **THEN** the change list holds a row for the field with its key change
- **AND** it holds a row for that way out with its changed condition

### Requirement: A key change says how many expressions it updated

A key change can rewrite expressions in the field catalog's field editor.
At least one rewrite SHALL show one sentence under the field's label row. One rewrite SHALL read "Updated 1 condition."
More SHALL read "Updated {count} conditions." One expression counts once.

The sentence SHALL stand in a polite live region. A key change that rewrote
nothing and inherited no reader SHALL leave the sentence as it stands. The
sentence SHALL go when another field opens.

#### Scenario: A rename that moves two readers says so

- **WHEN** two expressions read `data.amount`
- **AND** the author commits the key `total` for the field `amount`
- **THEN** the sentence under the label reads "Updated 2 conditions."

#### Scenario: A field nothing reads shows no sentence

- **WHEN** no expression reads `data.amount`
- **AND** the author changes the label of the unpublished field `amount`
- **THEN** no sentence about updated conditions shows

### Requirement: A field's key input stands in a Developer view

The field card's More SHALL hold a "Developer view" disclosure, closed
when the field opens, as its last part. It SHALL hold the key input under
"Key". No key input SHALL stand outside it, for a `group` too.

#### Scenario: The key stands behind the Developer view

- **WHEN** the author opens a field in the field catalog
- **THEN** no key input is visible until the Developer view opens

### Requirement: A field's Developer view says where its key comes from

For a field that is not a `group`, the Developer view SHALL say where the
key comes from:

- a key that follows its label: "The key follows the label until the first
  publish."
- an unpublished key that no longer follows: "The label no longer sets this
  key."
- a published field: "This field is in a published version. The label no
  longer sets its key."
- while the base version loads: no sentence.

#### Scenario: An unpublished field names the rule

- **WHEN** the draft's base version does not hold the field
- **AND** the author opens the field's Developer view
- **THEN** it reads "The key follows the label until the first publish."

### Requirement: A key follows while it reads as the label's derivation

The Developer view SHALL count a key as following while it is empty. A key
that reads as the label's derivation follows too, with or without a `_<n>`
suffix. So does a read key the empty-label rule holds.

#### Scenario: A hand-committed key says the label no longer sets it

- **WHEN** an unpublished field labelled "Amount" carries the committed key
  `sum`
- **AND** the author opens the field's Developer view
- **THEN** it reads "The label no longer sets this key."

### Requirement: A field's key input commits on blur or Enter

The key input SHALL hold the typed text locally and commit it on blur or
Enter, in one write. Typing SHALL write nothing before the commit. A commit
of the key the field already carries SHALL write nothing. Escape SHALL drop
the typed text and show the field's key again, writing nothing.

#### Scenario: Typing a key writes nothing until blur

- **WHEN** the author types `new_key` into the key input, one character at a
  time
- **THEN** the draft still holds the old key after each character
- **AND** after the input loses focus, the draft holds `new_key`

#### Scenario: Enter commits the key

- **WHEN** the author types a key into the key input and presses Enter
- **THEN** the draft holds the typed key

#### Scenario: Escape puts the key back

- **WHEN** the author types `other` into the key input of the field `amount`
- **AND** the author presses Escape
- **THEN** the input reads `amount`
- **AND** the draft still holds `amount`

### Requirement: A key commit refuses a key that cannot work

A literal word is one refused key. For a field that is not a `group`, three
more cases SHALL keep the typed text and write nothing. Each
case shows its own sentence at the input:

- Empty text: "Type a key, or press Escape to keep the current one."
- Bad grammar: "A key starts with a letter or an underscore and holds only
  lower-case letters, digits and underscores."
- A key another field carries: "{field} already uses this key.", with that
  field's label.

#### Scenario: A key outside the grammar draws a refusal

- **WHEN** the author types `Total Amount` into the key input and presses
  Enter
- **THEN** the draft still holds the old key
- **AND** the input still reads `Total Amount`
- **AND** a sentence at the input says which characters a key holds

#### Scenario: A key another field holds draws a refusal

- **WHEN** another field, labelled "Status", carries the key `status`
- **AND** the author commits `status` in this field's key input
- **THEN** the draft still holds the old key
- **AND** a sentence at the input reads "Status already uses this key."

#### Scenario: The taken refusal falls back for the other field's name

- **WHEN** the field that carries `status` has no label at the content
  locale
- **THEN** the sentence names it by its label at the base locale
- **AND** the sentence reads "(unnamed field) already uses this key." when
  the base locale has no label either

### Requirement: A group's key commit keeps its own rule

A group's key commit SHALL follow "Renaming a group field's key rewrites the
view entries naming it". None of the refusals applies to it.

#### Scenario: A group still commits an empty key

- **WHEN** the author clears a group field's key input and presses Enter
- **THEN** the group's key reads empty, as "Renaming a group field's key
  rewrites the view entries naming it" states

### Requirement: The field editor lists what reads the field

The field card SHALL hold a "Read by" section after Asked on. A `group`
has no such section. The section SHALL list one row per CEL expression
that reads `data.<key>`, in draft order. It counts the way a key change
does.

A row SHALL name its place in the author's words. A condition's row SHALL
add its sentence (`studio-condition-builder`). No row
SHALL print CEL, a key or an id. With no reader the section SHALL read "No
condition reads this field."

#### Scenario: A guard reads as its way out and its sentence

- **WHEN** a way out "Approve → Book" on the step "Review" carries the guard
  `data.amount > 1000.0`
- **AND** the field `amount` carries the label "Amount"
- **THEN** the "Read by" section of "Amount" holds a row "On Review: way out
  Approve → Book"
- **AND** that row reads "Amount is greater than 1,000."

#### Scenario: A field nothing reads says so

- **WHEN** no expression reads `data.amount`
- **THEN** the "Read by" section of "Amount" reads "No condition reads this
  field."

#### Scenario: The zone prints no CEL

- **WHEN** three expressions read `data.amount`
- **THEN** the "Read by" section of "Amount" contains no `data.`

### Requirement: A Read by row names each kind of place

A condition's place SHALL read:

- a way out's condition: "On {step}: way out {way out}", with the step it
  leaves and its row heading;
- a step form's conditions: "When {step} asks for {field}", "When {step}
  requires {field}", "When {field} is read-only on {step}";
- a note's condition: "When {step} shows a note";
- rules: "The rule for {field}", "The rule for {field} on {step}".

#### Scenario: A form condition names the step and the field

- **WHEN** the step "Review" asks for the field "Note" only when
  `data.amount > 0.0`
- **THEN** the "Read by" section of "Amount" holds a row "When Review asks for
  Note"

### Requirement: A Read by row names a value's place

Any other place SHALL read:

- "The default value of {field}" and "The time limit on {step}";
- "Values passed to the called process on {step}", "Values copied back
  from the called process on {step}";
- else "Another rule on {step}", or "Another rule in this process".

#### Scenario: A time limit names its step

- **WHEN** the step "Review" carries a time limit whose deadline reads
  `data.due`
- **THEN** the "Read by" section of the field `due` holds a row "The time limit
  on Review"

### Requirement: The field matrix lists every catalog field against every workflow step

The field matrix view SHALL draw a grid. Its rows are the field
catalog, depth-first flattened in catalog order: a group field
immediately followed by its own children. Its columns are
`workflow.steps`, in array order. The grid SHALL include every catalog
field and every step. This holds whether or not a given step's view
references a given field.

Each cell SHALL draw in one of three states:

- **Hatched**, where the column's step declares no `view` at all. Every
  cell in that column SHALL draw hatched, regardless of the row.
- **Blank**, where the step declares a `view` and that view's `fields`
  has no entry referencing the row's field.
- **Live**, where such an entry exists. A live cell SHALL show
  independent `visible`, `required` and `readonly` controls. Each
  control SHALL show that entry's own resolved value. Where a flag
  carries a CEL expression instead, its control gives way to a CEL
  stamp. That stamp SHALL show the expression's source.

#### Scenario: The grid covers the whole catalog and the whole step list

- **WHEN** the developer opens the field matrix on a draft with N
  catalog fields and M workflow steps
- **THEN** the grid draws N rows and M columns, independent of how many
  view entries exist

#### Scenario: A group field heads its own children

- **WHEN** the field catalog declares a group field with nested fields
- **THEN** the group's row sits immediately above its children's rows,
  in the order the Fields rail lists them

#### Scenario: A step with no view hatches its whole column

- **WHEN** a workflow step declares no `view`
- **THEN** every cell in that step's column draws hatched, for every
  field row

#### Scenario: An unreferenced field on a view-bearing step draws blank

- **WHEN** a workflow step declares a `view` whose `fields` has no
  entry for a given catalog field
- **THEN** that field's cell in that step's column draws blank

#### Scenario: A referenced field draws live with its flags summarized

- **WHEN** a workflow step's view carries an entry referencing a
  catalog field
- **THEN** that cell draws live
- **AND** it shows one control per flag, each at the entry's resolved
  `visible`, `required` and `readonly` value

### Requirement: A live cell edits its own view entry inline

Each live cell's `visible`, `required` and `readonly` controls SHALL
each be a plain boolean checkbox. The matrix SHALL offer no
boolean-or-CEL switch.

CEL authoring for `required` and `readonly` happens only on the
field's own strip, `studio-form-editor`'s "Developer view" disclosure.
CEL authoring for `visible` happens there too, or on the field
catalog's "Only ask this when" row. That row writes the
same `visible` override across every referencing step view.

Each checkbox SHALL carry no visible label. It SHALL carry an
`aria-label` naming its own flag, so a screen reader still announces
which control it reached. The cell's three flag controls SHALL sit in
one horizontal row. That row keeps `visible`/`required`/`readonly`
order, the same order the column and row bulk-toggle badges already
use.

Each checked checkbox SHALL also carry its own color, one of three
fixed colors keyed on which flag it controls. The `visible` checkbox
SHALL use one color, `required` a second, and `readonly` a third, once
each one reads checked. An unchecked checkbox keeps the platform's own
default appearance. The native `accent-color` mechanism this requirement
relies on tints only a checked or indeterminate control, in every
evergreen browser.

Every checked live cell in the field matrix SHALL use the same three
colors, in the same `visible`/`required`/`readonly` assignment. The
color adds to the checkbox's `aria-label` and its row position; neither
of those changes.

Each checkbox SHALL start from the entry's own resolved value: an
absent key reads the engine's own default, not `false`. Changing a
checkbox SHALL write to that entry's key immediately, through the same
`setFlag` primitive `studio-form-editor` already uses. It SHALL clear
the key on a return to its default.

Where a live cell's own `visible` resolves to a literal `false`, that
cell's `required` and `readonly` checkboxes SHALL disable. That is the
same gating the field matrix applied before this change.

<!-- antislop: allow sentence-length passive-voice -->
<!-- Why: copied byte for byte from the live requirement. -->
Where no other source in the draft, **guaranteed to be written before
this cell's own step is submitted**, writes a live cell's field, its
`required` and `readonly` checkboxes SHALL gate each other. Checking
`required` SHALL disable `readonly`, while `readonly` does not already
read `true`. Checking `readonly` SHALL disable `required`, while
`required` does not already read `true`. "No other source, guaranteed
before this step" means none of these already write the field:

<!-- antislop: allow run-ons sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- an action's `output`, where the action sits on a step that
  **dominates** this cell's own step (every path from `initialStep` to
  this cell's step passes through the action's step), or on this
  cell's own step at `onEntry`, or on this cell's own step's timer
  `onFire` declaring a `targetPath`
- a subprocess's `outputMapping`, on a step that dominates this cell's
  own step
- a field's `columnMapping`
- a `contract.inputFields` entry
- another editable view entry (`visible !== false`, `readonly !==
  true`) for the same field, on a step that dominates this cell's own
  step

<!-- antislop: allow sentence-length passive-voice run-ons em-dash -->
<!-- Why: copied byte for byte from the live requirement. -->
A step dominating another is the same relation the compile pass's
`definition-contract` check (`checkUnsatisfiableRequiredReadonly`) now
uses. The two SHALL share one dominance computation over the draft's
`workflow.steps`. Neither can then disagree with the other about which
step guarantees a value before a given step submits. A step editable
only on a step that does NOT dominate this cell's own step does NOT
count. That covers a step reachable solely after it, or only via a
different branch. Gating stays engaged.

Where a cell already carries `required: true` and `readonly: true`
before either gate engages, neither checkbox SHALL disable. The
developer keeps a path to uncheck either one.

Where a live cell's field declares `technical: true`, that cell's
`required` and `readonly` checkboxes SHALL disable, whatever the two
keys already hold. This case overrides the both-flags escape above.
The definition contract rejects either key on a technical field's view
entry. No path to set one may stay open. The field catalog's Technical
checkbox clears any key already there.

Where a flag already carries a CEL expression, its checkbox SHALL give
way entirely to the CEL stamp. That stamp sits in the same horizontal
row as the cell's other controls. The matrix SHALL offer no control
there, boolean or otherwise. It SHALL offer no way to switch that flag
back to a boolean from inside the matrix. Editing that flag stays
possible on the field's own strip. For `visible` alone it is also
possible on the field catalog's condition row.

A disabled checkbox that reads checked SHALL keep its flag's own
color. The same opacity rule every other disabled control in the
studio area uses dims it. A checked, gated checkbox does not lose its
color to a neutral shade. It stays identifiable by color, only
fainter.

A disabled checkbox that reads unchecked keeps the platform's own
default unchecked appearance, per this requirement's earlier rule.
That same reduced opacity still applies to it.

#### Scenario: Changing a cell's control writes the same entry the form editor writes

- **WHEN** the developer changes a live cell's `visible`, `required` or
  `readonly` checkbox
- **THEN** the underlying step's view entry for that field updates
  immediately, in the in-browser draft, without a Save control

#### Scenario: A control returning to its default clears the key

- **WHEN** the developer sets a live cell's checkbox back to the
  engine's own default for that flag
- **THEN** the corresponding key is absent from the view entry. It does
  not carry the default value instead

#### Scenario: Turning visible off disables the other two controls

- **WHEN** the developer sets a live cell's `visible` checkbox to
  literal `false`
- **THEN** that cell's `required` and `readonly` checkboxes disable,
  and their keys clear from the entry

#### Scenario: A hatched or blank cell offers no control

- **WHEN** the developer inspects a hatched cell or a blank cell
- **THEN** neither cell offers a `visible`, `required` or `readonly`
  control

#### Scenario: A boolean or undefined flag shows a checkbox only

- **WHEN** the developer opens a live cell whose `visible`, `required`
  or `readonly` value is boolean or absent
- **THEN** that flag's control is a plain checkbox
- **AND** the matrix shows no select or other control to choose CEL
  mode for that flag

#### Scenario: A CEL-carrying flag offers no checkbox

- **WHEN** a live cell's `visible`, `required` or `readonly` already
  carries a CEL expression
- **THEN** the matrix shows that flag's CEL stamp only
- **AND** the matrix offers no checkbox, select, or other way to change
  or clear that flag

#### Scenario: A cell's three controls sit in one row

- **WHEN** the developer inspects a live cell carrying two or more
  flags
- **THEN** those flags' controls sit side by side in one horizontal
  row, not stacked

#### Scenario: A checkbox with no visible label still names its flag

- **WHEN** a screen reader reaches a live cell's `visible`, `required`
  or `readonly` checkbox
- **THEN** it announces that flag's own name, through the checkbox's
  `aria-label`

#### Scenario: Checking required disables readonly on an unwritten field

- **WHEN** the developer checks a live cell's `required` box
- **AND** nothing else in the draft, guaranteed before that cell's own
  step, writes that field
- **AND** that cell's `readonly` does not already read `true`
- **THEN** that cell's `readonly` checkbox disables

#### Scenario: Checking readonly disables required on an unwritten field

- **WHEN** the developer checks a live cell's `readonly` box
- **AND** nothing else in the draft, guaranteed before that cell's own
  step, writes that field
- **AND** that cell's `required` does not already read `true`
- **THEN** that cell's `required` checkbox disables

#### Scenario: A field something else writes keeps both controls free

<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- **WHEN** the developer checks a live cell's `required` box
- **AND** an action output, a subprocess output mapping, a column
  mapping, a contract input field, or another editable view entry for
  the same field on a step that dominates this cell's own step already
  writes that field
- **THEN** that cell's `readonly` checkbox stays enabled

#### Scenario: A field editable only on a non-dominating step keeps gating engaged

<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- **WHEN** the developer checks the first step's live cell for a
  field's `required` box
- **AND** the field's only other editable placement is on a step
  reachable only after this first step, or only via a different branch
- **THEN** that cell's `readonly` checkbox disables

#### Scenario: An own-step post-gate output does not clear gating

<!-- antislop: allow sentence-length em-dash passive-voice -->
<!-- Why: copied byte for byte from the live requirement. -->
- **WHEN** the developer checks a live cell's `required` box
- **AND** the field's only other writer is an action's `output` on the
  cell's own step at `onExit`, `onPath`, or `onCancel`
- **THEN** that cell's `readonly` checkbox still disables — an own-step
  post-gate output fires after the submission gate, so it does not
  count as a source that writes the field before this step is
  submitted

#### Scenario: An entry already carrying both flags stays editable

<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- **WHEN** a live cell already carries `required: true` and
  `readonly: true`, on a field nothing else in the draft, guaranteed
  before that cell's own step, writes
- **THEN** neither the `required` nor the `readonly` checkbox disables
- **AND** the developer can uncheck either one

#### Scenario: A technical field's cell disables required and readonly

- **WHEN** a live cell's field declares `technical: true`
- **THEN** that cell's `required` and `readonly` checkboxes disable
- **AND** its `visible` checkbox stays enabled

#### Scenario: Every checked checkbox for one flag shares one color

- **WHEN** the developer opens the field matrix on a draft with
  multiple live cells carrying a checked `visible` checkbox
- **THEN** every one of those checked `visible` checkboxes renders in
  the same color
- **AND** that color differs from the color every checked `required`
  checkbox and every checked `readonly` checkbox renders in

#### Scenario: A disabled, checked checkbox stays identifiable by color

- **WHEN** a live cell's `required` or `readonly` checkbox reads
  checked and then disables, through any of this requirement's gating
  rules
- **THEN** that checkbox still renders in its own flag's color
- **AND** it renders at the reduced opacity every disabled control in
  the studio area already uses

#### Scenario: A disabled, unchecked checkbox keeps the default appearance

- **WHEN** a live cell's `required` or `readonly` checkbox reads
  unchecked and then disables, through any of this requirement's
  gating rules
- **THEN** that checkbox keeps the platform's own default unchecked
  appearance, carrying no color
- **AND** it renders at the reduced opacity every disabled control in
  the studio area already uses

### Requirement: Column headers name the step and flag steps with no view

Each column header SHALL show the step's resolved label alone, or
"(unnamed step)". No column header SHALL print the step's `key`. Where a
step declares no `view` at all, its column header SHALL carry the note "No
form". That column also draws hatched.

#### Scenario: A column header shows the step's key and label

- **WHEN** the developer opens the field matrix
- **THEN** every column header shows that step's resolved label
- **AND** none shows a `key`

#### Scenario: A step with no view carries a note in its own header

- **WHEN** a workflow step declares no `view`
- **THEN** that step's column header carries the note "No form"

### Requirement: Row headers name the field and its type

Each row header SHALL show the field's resolved label, or "(unnamed
field)". Its kind word SHALL stand beside it, the word the kind picker
shows. A field
whose members name no kind SHALL show its raw triple in the mono face. No
row header SHALL print the field's `key` or its base `type`.

#### Scenario: A row header shows the field's key and type

- **WHEN** the developer opens the field matrix
- **THEN** every row header shows that field's label and its kind word
- **AND** none shows a `key` or a bare `type`

### Requirement: The field matrix marks a technical field's row header

Each row header in the field matrix SHALL carry a marker when its field
declares `technical: true`. The marker stays separate from a cell's own
`visible`, `required`, `readonly` and flagged-cell markers. It names a
fact about the field, not about any one cell.

#### Scenario: A technical field's row carries the marker

- **WHEN** the field matrix draws a row for a field declaring
  `technical: true`
- **THEN** that row header carries the technical-field marker

#### Scenario: A non-technical field's row carries no marker

- **WHEN** the field matrix draws a row for a field declaring no
  `technical` key
- **THEN** that row header carries no technical-field marker

<!-- antislop: allow synonym-rotation -->

### Requirement: Column and row headers offer bulk flag toggles on the field matrix

The Where fields appear view on the Fields tab mounts the only field matrix.
This requirement covers it. The wrapper adds these badges to the bare grid.

Each column header and each row header SHALL offer `visible`, `required` and
`readonly` toggle badges. This holds wherever that column or row carries at least
one live cell. A badge SHALL flip every live, non-CEL cell in that column or row.

A `required` or `readonly` badge SHALL skip any cell already gated for that flag.
Gated means one of two things. The cell's own `visible` resolves to `false`, or
the field's other flag among `required`/`readonly` already resolves to `true`.
The second case applies only while nothing else in the draft writes that field.
Such a writer must land before the participant submits that cell's own step.
That is the same dominance-scoped test "A live cell edits its own view entry
inline" defines.

Every `required` and `readonly` bulk badge SHALL treat a technical field's cell
as gated, unconditionally. This holds on a column header and on a row header
alike. This matches a cell that already carries the flag's opposite. The
definition contract rejects either key on a technical field's view entry. A bulk
badge SHALL NOT write one there, even where the column's other rows are eligible.

Where every eligible cell already carries the flag's non-default value, the badge
SHALL turn that flag off across those cells. It turns the flag on otherwise.

<!-- antislop: allow negation-habit -->
<!-- Why: copied byte for byte from the live requirement. -->
A column or row with no live cell SHALL carry no bulk toggle badge.

The matrix SHALL NOT stand a single badge whose own eligible cell set is empty.
Gating a cell only stops the write. It leaves the button in place. A button that
answers no click reads as a broken control.

This rule widens the live-cell rule above, from the whole badge group to one
badge. It covers a technical field's row with no second exclusion mechanism.
`visible` keeps a non-empty eligible set there. That badge stays, and the other
two go. The rule also removes a badge from a row whose cells the studio gates for
any other reason.

A column header's `visible`/`required`/`readonly` badges SHALL sit in three fixed
slots, one per flag. The slots follow the order the same three flags hold in the
column's own cells below. A badge prints its flag's word. The slots therefore
stand wider than the checkbox columns beneath and share no pixel edge with them. A badge can be
absent because its eligible set is empty. Its slot SHALL stay empty then, rather
than let the remaining badges shift into it.

#### Scenario: A column's bulk badge sets every eligible cell in that step

- **WHEN** the author picks a column's `required` badge, on a step where none
  of its live, non-CEL, non-gated cells carry `required: true`
- **THEN** every one of those cells' `required` value becomes `true`

#### Scenario: A row's bulk badge clears every eligible cell for that field

- **WHEN** every live, non-CEL, non-gated cell for one field already carries
  `required: true`, across every step
- **AND** the author picks that field's `required` badge
- **THEN** every one of those cells' `required` key clears

#### Scenario: A bulk badge skips CEL and gated cells

- **WHEN** the author picks a column's or row's `required` or `readonly`
  badge
- **THEN** it changes no cell whose relevant flag carries a CEL expression
- **AND** it changes no cell whose `visible` resolves to `false`

<!-- antislop: allow negation-habit -->
<!-- Why: copied byte for byte from the live scenario. -->
#### Scenario: A column with no live cell carries no bulk badge

- **WHEN** a workflow step declares no `view`
<!-- antislop: allow negation-habit -->
- **THEN** that step's column header carries no bulk toggle badge

#### Scenario: A bulk badge skips a cell gated by the required/readonly rule

- **WHEN** the author picks a column's or row's `readonly` badge
- **AND** a targeted cell already carries `required: true`, on a field
  nothing else in the draft writes before that cell's own step
- **THEN** the badge leaves that cell's `readonly` value alone

#### Scenario: A bulk badge does not skip a cell written only on a non-dominating step

- **WHEN** the author picks a column's or row's `readonly` badge
- **AND** a targeted cell already carries `required: true`
- **AND** the field's one other editable placement sits on a non-dominating
  step
- **AND** that step follows this cell's own step, or sits on a different
  branch
- **THEN** the badge still skips that cell
- **AND** the non-dominating placement makes it no more eligible

#### Scenario: A technical field's row never receives a bulk required or readonly toggle

- **WHEN** the author picks a column's `required` or `readonly` badge for a
  step where a technical field's cell is otherwise live
- **THEN** the badge leaves that cell's `required` and `readonly` value alone

#### Scenario: A technical field's row offers no required or readonly bulk badge of its own

- **WHEN** the field matrix draws the row header for a technical field with
  at least one live cell
- **THEN** that row header offers no `required` or `readonly` toggle badge
- **AND** it still offers the `visible` toggle badge

#### Scenario: A row already gated on every cell offers no bulk badge either

- **WHEN** every live cell for one field already carries `required: true`
- **AND** nothing else in the draft writes that field before each cell's own
  step
- **AND** no cell's field declares `technical: true`
- **THEN** that row header offers no `required` toggle badge

<!-- The heading keeps the live spec's wording, since a MODIFIED block keeps every scenario; the badge keeps its slot order, not a pixel edge. -->
#### Scenario: A column header with only one eligible badge still aligns with its column's checkboxes

- **WHEN** every one of a column's live cells is a technical field
- **AND** `visible` stays eligible there, while `required` and `readonly`
  have no eligible cell
- **THEN** that column header carries the `visible` badge alone
- **AND** the `visible` badge sits in the first slot, the order a `visible`
  checkbox holds in that column's cells
- **AND** the badge does not shift toward where `required` or `readonly`
  would otherwise sit

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

### Requirement: The three bulk flag badges render at one shared width

Each bulk flag badge the field matrix draws SHALL take its own word's
width, on one line. The widest word, Read-only, then stands widest, and no
word wraps. This holds on the column and row headers wherever they carry a
bulk badge.

#### Scenario: The readonly badge is no narrower than its neighbors

- **WHEN** the field matrix draws a column or row header whose eligible
  set holds more than one flag
- **THEN** the `readonly` badge is as wide as its word
- **AND** the `readonly` badge is no narrower than the `visible` or
  `required` badge

<!-- antislop: allow synonym-rotation -->

### Requirement: The field matrix toolbar filters inert columns and reports coverage

The Where fields appear view on the Fields tab mounts the only field matrix.
This requirement covers it.

The field matrix SHALL carry a toolbar above the grid. Its toggle "Hide steps
with no form" hides every step with no `view` from the grid while engaged.
The toggle SHALL affect only the grid's columns. It SHALL leave every row in
place.

The toolbar SHALL also carry one live count line. That line SHALL state four
numbers. A note entry SHALL raise neither the declared field-entry count nor,
through it, the undeclared-cell count. The one case below is its only exception.
The fourth number subtracts the first from a grid of cells, so the two must count
the same thing.

- the number of placements, the declared field entries
- the field count
- the count of steps the grid currently draws
- the number of empty cells, those among those steps with no entry

That case moves two of the four numbers. Where a note is the first entry in a
step that declared no `view`, that step stops being inert. It then joins the
drawn columns. `stepCount` rises by one, and `undeclaredCells` by the whole field
count.

That is one more cell than a first field entry moves it. A field entry adds a
declared entry, and the fourth number subtracts that entry back out. A note adds
none. The note itself still counts as no entry and occupies no cell.

#### Scenario: Hiding inert columns removes steps with no view

- **WHEN** the author engages the "Hide steps with no form" toggle on a draft
  where 3 of 13 steps declare no view
- **THEN** the grid draws 10 columns, and none of them belongs to a step with
  no view

#### Scenario: The toggle leaves every row in place

- **WHEN** the author engages the "Hide steps with no form" toggle
- **THEN** the grid still draws every catalog field as a row

#### Scenario: The count line reflects the currently drawn columns

- **WHEN** a draft carries 54 field entries, 22 fields and 13 steps, of which
  3 declare no view
- **AND** the author engages the "Hide steps with no form" toggle
- **THEN** the count line reads 54 placements, 22 fields, 10 steps, and
  166 empty cells

#### Scenario: A note moves none of the four numbers

- **WHEN** a step that already declares a view in that same draft gains three
  note entries
- **THEN** the count line still reads 54 placements and 166 empty cells,
  because a note occupies no cell

#### Scenario: A note in a viewless step joins the drawn columns

- **WHEN** a note is the first entry in one of that same draft's 3 steps
  declaring no `view`
- **AND** the author engages the "Hide steps with no form" toggle
- **THEN** the count line reads 54 placements, 22 fields, 11 steps, and
  188 empty cells

<!-- antislop: allow synonym-rotation -->

### Requirement: The field matrix toolbar explains its marks with a legend

The Where fields appear view on the Fields tab mounts the only field matrix.
This requirement covers it.

The toolbar SHALL carry a legend. The legend SHALL explain seven marks, in
the author's words:

- a badge sets the whole column or row it sits on
- an unchecked box writes nothing
- Condition means a rule decides in place of a fixed yes or no
- a dash marks a field this step's form does not hold
- a marked cell stands in Checks
- Technical means the process fills the field in by itself
- which color maps to Asked, which to Required, and which to Read-only

No legend entry SHALL print "CEL", "view", "key" or "engine". The seventh
entry SHALL carry a swatch in each of the three checkbox colors beside that
flag's word. A swatch SHALL use the exact color the live cells' checkboxes
use for that flag. The legend defines no separate color of its own.

#### Scenario: The legend is visible without further interaction

- **WHEN** the author opens the Where fields appear view on the Fields tab
- **THEN** the toolbar's legend is visible, with no click or hover needed to
  reveal it

#### Scenario: The legend's color entry matches the grid's own colors

- **WHEN** the author compares the legend's Asked, Required and Read-only
  swatches against a live cell's checkboxes
- **THEN** each swatch's color equals that flag's checkbox color in the grid

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

### Requirement: A live cell marks itself when it produces a view Checks finding

A live cell whose resolved flags currently produce one of
`checkViewFlags`'s findings SHALL carry a flagged marker. That marker
stays separate from the cell's `visible`, `required` and `readonly`
controls. `checkViewFlags` reports two findings, in the same order it
checks them:

1. `required` while `visible` resolves to `false`
2. `required` together with `readonly`, where no other source in the
   draft, guaranteed to be written before this cell's own step is
   submitted, already writes that field. None of these SHALL write it:
   - an action's `output` on a step that dominates this cell's own step
   - a subprocess's `outputMapping` on a step that dominates this
     cell's own step
   - a field's `columnMapping`
   - a `contract.inputFields` entry
   - another editable view entry for the same field on a step that
     dominates this cell's own step

   A step reachable only after this cell's own step, or only via a
   different branch, does NOT dominate it, and an editable placement
   or action output there does not clear this finding.

A live cell whose own field is a group field SHALL carry no flagged
marker, either way. The engine's own `checkViewFlags` function skips
a group field first, before it checks either finding.

A flag carrying a CEL expression resolves per instance. A cell with
any CEL-driven flag SHALL therefore carry no flagged marker, whatever
its other resolved values are.

#### Scenario: A required-and-hidden cell carries the marker

- **WHEN** a live cell's `required` resolves to `true` while its
  `visible` resolves to `false`
- **THEN** that cell carries the flagged marker

#### Scenario: A required-and-readonly cell with nothing else writing it carries the marker

- **WHEN** a live cell's `required` and `readonly` both resolve to
  `true`
- **AND** no other source, guaranteed before that cell's own step, in
  the draft writes that cell's field
- **THEN** that cell carries the flagged marker

#### Scenario: A required-and-readonly cell already written elsewhere carries no marker

- **WHEN** a live cell's `required` and `readonly` both resolve to
  `true`
- **AND** one of these already writes that cell's field, guaranteed
  before that cell's own step is submitted:
  - an action output on a step that dominates this cell's own step
  - a subprocess output mapping on a step that dominates this cell's
    own step
  - a data source column mapping
  - a contract input field entry
  - another editable view entry for the same field on a step that
    dominates this cell's own step
- **THEN** that cell carries no flagged marker

#### Scenario: A required-and-readonly cell written only by an own-step post-gate output still carries the marker

- **WHEN** a live cell's `required` and `readonly` both resolve to
  `true`
- **AND** the only other source naming that cell's field is an action's
  `output` on the cell's OWN step at `onExit`, `onPath`, or `onCancel`
- **THEN** that cell carries the flagged marker — an own-step post-gate
  output fires after the submission gate, so it does not clear this
  finding, the same own-step exclusion `checkUnsatisfiableRequiredReadonly`
  already applies

#### Scenario: An own-step reminder timer's output still carries the marker

- **WHEN** a live cell's `required` and `readonly` both resolve to
  `true`
- **AND** the only other source naming that cell's field is an `onFire`
  action on the cell's OWN step's timer, and that timer declares no
  `targetPath`
- **THEN** that cell carries the flagged marker — an own-step reminder
  timer with no `targetPath` is not guaranteed to fire before submission,
  the same own-step reminder-timer exclusion
  `checkUnsatisfiableRequiredReadonly` already applies

#### Scenario: A required-and-readonly cell written only on a non-dominating step still carries the marker

- **WHEN** a live cell's `required` and `readonly` both resolve to
  `true`
- **AND** the only other editable placement or action output for that
  field is on a step reachable only after this cell's own step, or
  only via a different branch
- **THEN** that cell carries the flagged marker

#### Scenario: A group field's cell carries no flagged marker

- **WHEN** a live cell's own field is a group field
- **THEN** that cell carries no flagged marker, regardless of its
  resolved `visible`, `required` and `readonly` values

#### Scenario: A cell with a CEL-driven flag carries no flagged marker

- **WHEN** any of a live cell's `visible`, `required` or `readonly`
  carries a CEL expression
- **THEN** that cell carries no flagged marker, whatever its other
  resolved values are

### Requirement: The field matrix stays one tab stop; activating a cell reaches its controls

The field matrix SHALL stay one stop in the page's tab order.
`spa-accessibility`'s existing rule for this grid already requires
that. Arrow-key navigation between cells SHALL continue to move focus
exactly as it did before this change. It SHALL add no tab stop of its
own.

Enter or Space on a focused live cell SHALL activate it. An activated
cell's `visible`, `required` and `readonly` controls SHALL become the
grid's only reachable tab stops. They replace the grid's own stop
until the cell deactivates. Escape SHALL deactivate the active cell.
Moving focus away from an active cell by any other means SHALL also
deactivate it. Deactivating SHALL hand the one tab stop back to the
grid.

#### Scenario: Arrow-key navigation alone adds no tab stop

- **WHEN** the developer moves focus between cells with the arrow keys
- **THEN** the field matrix stays one stop in the page's tab order

#### Scenario: Activating a cell makes its controls reachable by Tab

- **WHEN** the developer presses Enter or Space on a focused live cell
- **THEN** that cell's `visible`, `required` and `readonly` controls
  become the only tab stops inside the field matrix

#### Scenario: Escape deactivates the cell and restores single-stop navigation

- **WHEN** the developer presses Escape on an activated cell
- **THEN** the field matrix returns to being one stop in the page's
  tab order

### Requirement: The field matrix's count line counts field entries

The matrix toolbar's count line SHALL lead with the total of placements,
under that word. A placement is a field entry on any step in the draft. A
live cell represents one of that same total. A note entry SHALL count as
none of them. The count answers how much a step binds to the catalog, and a
note binds to nothing.

#### Scenario: The entity count matches the live-cell total

- **WHEN** the author opens Where fields appear on a draft with 54 field
  entries across its steps
- **THEN** the toolbar's count line reads 54 placements

#### Scenario: A note leaves the field matrix count alone

- **WHEN** a draft holds one step whose view carries two field entries and
  three notes
- **THEN** the toolbar's count line reads 2 placements

#### Scenario: A step holding notes alone contributes no entity count

- **WHEN** a draft holds one step whose view carries notes alone
- **THEN** that step raises the toolbar's placement count by none

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

### Requirement: The Settings tab declares the process's base locale

The Settings tab's Process view SHALL carry a control that reads and writes
the process's `baseLocale`. An author SHALL be able to declare a non-English
base locale without leaving the structure surface. The control SHALL write
the typed value through, unvalidated. Live validation reports a value that is
not a well-formed locale code, the route every other malformed authored
value takes. The control SHALL NOT reject or correct the keystroke.

#### Scenario: The Settings tab shows the draft's declared base locale

- **WHEN** the edit screen loads a draft declaring `baseLocale: "de"`
- **THEN** the Settings tab's Process view shows a base-language control
  reading `de`

#### Scenario: Existing text without an entry for the new base locale reports

- **WHEN** an author changes the base locale to `de` on a process whose labels
  carry only `en` entries
- **THEN** live validation reports a missing base-locale entry for every
  `LocalizedText` in the body that carries no `de` entry

#### Scenario: A malformed base locale reports as a validation issue

- **WHEN** an author types a value into the base-locale control that is
  not a well-formed locale code
- **THEN** the draft body carries that value, and live validation
  reports the issue against `baseLocale`

### Requirement: Declaring a base locale moves the edited content locale

A well-formed base locale SHALL also move the edited content locale to it.
The edited content locale decides which entry every text input writes. It
also decides which entry a new step or field seeds. Without the move an
author who declares `de` would keep writing under the previous locale. The
studio SHALL NOT move the content locale for a malformed locale code. A
part-typed value would otherwise become a real locale key.

#### Scenario: Declaring a base locale moves the edited content locale

- **WHEN** an author changes the Process view's base-language control to `de`
- **THEN** the draft body's `baseLocale` is `de`, and the edited content
  locale is `de`. A step created next seeds its label under `de`

#### Scenario: A part-typed base locale leaves the content locale alone

- **WHEN** an author has typed `d` on the way to `de`
- **THEN** the draft body's `baseLocale` is `d`, and the edited content locale
  is whatever it was before

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->

### Requirement: A save conflict is surfaced and resolved by reloading, never merged

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
When `PUT /drafts/:processId` answers 409, the studio SHALL tell the user that
the draft was changed elsewhere and SHALL offer reloading the stored draft. It
SHALL NOT merge, SHALL NOT silently retry with the newer revision, and SHALL
NOT discard the conflict. No automatic save SHALL run while a conflict stands.

One 409 is no conflict. A send after a lost answer SHALL read the stored draft. Where
its body and layout equal a failed request's, that save SHALL count as landed
at the stored revision. Equal content means this tab made the only write. A network
failure loses an answer, and so does a gateway's 502, 503 or 504.

The banner over a dirty draft SHALL say that Reload drops the unsaved changes. Reload
SHALL report a draft that no longer exists. A malformed stored body SHALL open the
repair screen instead.

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
Reloading SHALL leave the editor in a **clean** state: the body and the layout the toolbar
treats as "last known persisted" SHALL be advanced to the reloaded body and layout, in
the same operation that replaces the draft, the layout and the revision. A
reload is by definition the point at which current and saved coincide — the
same invariant the initial seed and the post-save advance already encode.

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
Without this the unsaved-changes comparison is made against the discarded
local edits, so a draft byte-identical to the stored one reads as dirty for
the rest of the session (the toolbar is not remounted by a reload). An
automatic save would then re-write the just-fetched body and bump the stored
revision for nothing, invalidating a concurrent editor's in-flight revision.

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: A conflicting save is reported

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** a save answers 409
- **THEN** a conflict message is shown with a reload action, and the local
  editing state is left intact until the user chooses

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: Reloading adopts the stored draft

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** the user reloads after a conflict
- **THEN** the stored body, layout and revision replace the local state and a
  subsequent save succeeds

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: Publishing straight after a reload does not prompt to save

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** the user reloads after a conflict and immediately publishes,
  without editing
- **THEN** the publish proceeds with no wait for a save, because the draft is
  identical to the stored one

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: Editing after a reload is dirty again

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** the user reloads after a conflict and then makes an edit
- **THEN** the draft saves itself again, so the fix does not turn saving off

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: Reloading with a different stored layout reads clean

<!-- antislop: allow sentence-length run-ons passive-voice em-dash -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** the developer drags a step, a save answers 409, and the developer
  reloads
- **THEN** the header bar prints the saved state
- **AND** Publish's confirm waits for no save

#### Scenario: A lost answer on a landed save is no conflict

- **WHEN** a save lands, its answer never arrives, and the retry answers 409
- **THEN** the studio reads the stored draft and finds what it sent
- **AND** no conflict banner stands, and the state line reads as saved

#### Scenario: The banner says what Reload costs

- **WHEN** a conflict stands over a dirty draft
<!-- antislop: allow passive-voice -->
<!-- Why: the scenario quotes the banner's words as the catalog prints them. -->
- **THEN** the banner reads "This draft was changed elsewhere. Reload loads the stored draft and drops your unsaved changes."
<!-- antislop: allow passive-voice -->
<!-- Why: the scenario quotes the banner's words as the catalog prints them. -->
- **AND** over a clean draft it reads "This draft was changed elsewhere."

#### Scenario: A Reload of a draft that went says so

- **WHEN** an author presses Reload and the stored draft no longer exists
- **THEN** a banner reads "Not found."

#### Scenario: A conflict stops the automatic saves

- **WHEN** a save answers 409 and the author keeps changing the draft
- **THEN** no further save leaves until the author presses Reload

### Requirement: Studio's testable logic is extracted from its components

Following `packages/web/src/areas/app/screens/inboxLogic.ts`, the logic
worth testing SHALL live in pure modules with `bun:test` coverage. At
minimum, that covers two things. It covers the process-list row
derivation, which merges the process listing with the draft listing. It
covers the save/conflict state machine too. React components themselves
carry no test requirement.

Extraction into its own module earns its keep on branching or
state-machine complexity, or on guarding a documented regression class.
Caller count alone does not settle it. Neither does a component's own
resistance to `renderToStaticMarkup`. A single expression with no
independent complexity, and one caller, SHALL inline at its call site
instead. That holds even where inlining costs the expression's own narrow
test file. The expression was never the part a test could not already
read.

<!-- antislop: allow passive-voice -->
#### Scenario: Row derivation is tested without a DOM

- **WHEN** a test hands the process-list derivation a process listing and
  a draft listing
- **THEN** it returns the merged rows, and the test needs no rendering

#### Scenario: A one-caller expression with no further decision inlines instead of extracting

- **WHEN** a piece of studio logic has exactly one caller
- **AND** it carries no branch feeding further decision logic, and no state
  machine
- **AND** it guards no documented regression
- **THEN** it lives inline at its call site, not in its own pure module
  with its own test file

#### Scenario: A one-caller expression that guards a regression class stays extracted

- **WHEN** a piece of studio logic has exactly one caller
- **AND** it carries a real branch and a test suite guarding a documented
  wiring bug
- **AND** that bug is the same shape `draftToolbarState.ts` guards in its
  save/reload state machine
- **THEN** it stays in its own pure module, since caller count alone does
  not settle whether extraction earns its keep

### Requirement: The data sources panel picks a list key rather than accepting free text

For a data source of type `"db.list"`, `DataSourcesPanel` SHALL offer the
`listKey` values the server reports, rather than a free-text field. The
studio reads them through the data list read route, which its
`system:developer` role already grants.

That read SHALL carry each list's declared columns beside its key. The route
returns them today. The field catalog needs them to offer real column keys.
A second read over the same rows would let the two disagree.

A draft whose `"db.list"` data source names a `listKey` the server does not
report SHALL draw a warning, never a validation error. Publishing does not
read the tables, so a missing list cannot be an invariant here. The warning
matches the one for a step with no `assignment`.

#### Scenario: The panel offers the existing keys
- **WHEN** an author edits a `"db.list"` data source and the server reports
  two lists
- **THEN** the panel offers both keys as a choice

#### Scenario: The read carries each list's columns
- **WHEN** the server reports a list declaring two columns
- **THEN** the studio holds both column keys against that list

#### Scenario: A key the server does not report draws a warning
- **WHEN** a draft names a `listKey` the server does not report
- **THEN** the studio shows a warning for that data source

#### Scenario: The warning does not block publishing
- **WHEN** an author publishes a draft carrying that warning
- **THEN** the publish succeeds

### Requirement: A non-terminal step with no assignment draws a publish-time warning

For a non-terminal step whose `assignment` is absent, the studio SHALL draw
a warning next to the assignment editor. The warning SHALL NOT be an
`EditorIssue`, and SHALL NOT block or delay publishing. A self-service
step legitimately has no assignment, so this stays informational, matching
the rule the `"db.list"`-missing-key warning already follows.

A terminal step has no outgoing paths, so nothing is ever submitted on it.
The warning SHALL NOT draw on a terminal step, regardless of whether it
carries an `assignment`.

#### Scenario: A non-terminal step with no assignment draws a warning

- **WHEN** a draft's non-terminal step carries no `assignment`
- **THEN** the studio shows a warning next to that step's assignment editor

#### Scenario: A terminal step draws no warning

- **WHEN** a draft's step sets `terminal: true` and carries no `assignment`
- **THEN** the studio shows no warning for that step

#### Scenario: The warning does not block publishing

- **WHEN** an author publishes a draft carrying the no-assignment warning
- **THEN** the publish succeeds

### Requirement: The templates screen lists, creates and deletes a template

The studio area SHALL carry a templates screen. It SHALL list one row per
template, labelled by the `label` the stored body declares. A body may declare
no label for the active content locale. The row SHALL then fall back to the
template key, so no row renders nameless.

The screen SHALL create a template from a published version of a process, and
from no other source. That path SHALL strip the compile pass's cancel-sink
injection, because a template holds the authored shape.

A draft SHALL NOT be a source. `system:templates` cannot read one. Opening
drafts to a curator would hand them every unfinished body in the
installation.

The screen SHALL delete a template behind a confirmation. A delete SHALL
leave every process untouched.

The screen SHALL need `system:templates`. An actor holding only
`system:developer` SHALL NOT reach it. That actor still reads the templates
through the picker.

#### Scenario: A template made from a published version appears in the list

- **WHEN** a curator creates a template from a published version
- **THEN** the list carries a row for it, labelled by the body's label

#### Scenario: A template whose body declares no label still renders

- **WHEN** the list renders a template whose body carries no label for the
  active content locale
- **THEN** the row shows the template key

#### Scenario: Deleting a template asks first

- **WHEN** a curator deletes a template
- **THEN** the screen asks for a confirmation before it calls the engine

#### Scenario: An author reaches no templates screen

- **WHEN** an actor holding only `system:developer` opens the templates screen
- **THEN** the screen refuses and states which role the account lacks

### Requirement: The content-locale switcher stands on the Settings tab

The content-locale switcher SHALL stand on the Settings tab's Process view, under
a visible label. It SHALL stay out of the header bar. Its options keep the
per-locale gap counts.

#### Scenario: A process in one language shows no locale in the bar

- **WHEN** an author edits a draft in its base language
- **THEN** the header bar names no locale

### Requirement: The header bar says when an author edits another language

The edited content locale can differ from a well-formed base language while the
JSON surface is shut. The header bar SHALL then print one control. It SHALL name
that language in words. It SHALL open the Settings tab's Process view and hand the
focus to the Settings tab. It SHALL stay away while the two match.

#### Scenario: Another language shows in the bar

- **WHEN** an author picks `de` on the Process view of a draft whose base is `en`
- **THEN** the header bar prints a control reading "Editing German"

#### Scenario: A part-typed base language shows no note

- **WHEN** an author on an `en` draft has typed `d` into the base language
- **THEN** the header bar names no locale

#### Scenario: That control leads back

- **WHEN** an author presses that control on the Steps tab
- **THEN** the Settings tab's Process view opens with the switcher in reach

#### Scenario: That control leaves another Settings view

- **WHEN** an author presses that control on the Settings tab's Access view
- **THEN** the Process view opens and focus stands on the Settings tab

#### Scenario: The form editor leaves for Settings

- **WHEN** an author presses that control inside the form editor
- **THEN** the form editor closes and the Settings tab's Process view opens

### Requirement: The Process view's language controls use the author's words

<!-- antislop: allow em-dash -->
<!-- Why: the dash stands inside the catalog's own option text, quoted exactly. -->
The content-locale switcher's options SHALL read the language's name and code, as
"German (de)". A language with gaps SHALL read "German (de) — 20 missing". A code
with no name SHALL print alone. The add-a-language control SHALL carry a visible
label. A refused code SHALL read one sentence with an alert role, and the input
SHALL point at it.

#### Scenario: An option names its language

- **WHEN** a draft holds `de` with three gaps
<!-- antislop: allow em-dash -->
<!-- Why: the dash stands inside the catalog's own option text, quoted exactly. -->
- **THEN** the switcher offers "German (de) — 3 missing"

#### Scenario: A code with no name prints alone

- **WHEN** a draft holds a code the browser cannot name
- **THEN** the switcher offers that code with no parenthesis

#### Scenario: A refused code reads as a sentence

- **WHEN** an author adds a value that is no language code
- **THEN** a sentence with an alert role says so
- **AND** the input carries `aria-invalid` and names that sentence

### Requirement: The content-locale switcher shows a per-locale translation-gap count

For each locale `ContentLocaleSwitcher` offers, the studio SHALL count
`LocalizedText` entries with a gap. A counted entry carries the draft's
`baseLocale` value but lacks that locale's own value. The switcher SHALL
show this count next to the locale. It SHALL show nothing extra for a
locale with a count of zero. The draft's own `baseLocale` SHALL never
carry a count against itself.

An entry that lacks even the `baseLocale` value SHALL NOT count as a gap
for any other locale. The existing `EditorIssue` for a missing base-locale
value already flags that entry.

#### Scenario: A locale with translation gaps shows its count

- **WHEN** a draft's `de` locale has entries with a `baseLocale` value but
  no `de` value
- **THEN** the content-locale switcher shows `de` with that count

#### Scenario: A fully-translated locale shows no count

- **WHEN** every entry with a `baseLocale` value also carries a `de` value
- **THEN** the content-locale switcher shows `de` with no count suffix

#### Scenario: The base locale never shows a gap count

- **WHEN** the draft's `baseLocale` is `en`
- **THEN** the content-locale switcher shows `en` with no count, regardless
  of any other locale's gaps

### Requirement: A LocalizedText entry missing the current locale draws an inline warning

<!-- antislop: allow sentence-length -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
Take the studio's currently selected `contentLocale`. Take an entry that
carries the draft's `baseLocale` value but lacks that locale's own value.
That entry SHALL draw a warning next to its `LocalizedTextInput`. The process
label is the one exception: its warning SHALL stand directly below the header bar.
The
warning SHALL NOT be an `EditorIssue`, and SHALL NOT block or delay
publishing.

It SHALL draw at every `LocalizedTextInput` site:

- the process label
- each step's label and description
- each field's label and description
- each field option's label
- each note's text

An entry that lacks the `baseLocale` value SHALL NOT draw this warning.
The existing base-locale `EditorIssue` already flags it. The warning
SHALL NOT draw when `contentLocale` equals `baseLocale`.

A static rule in `packages/web/test/boundaries.test.ts` SHALL enforce that
list, scoped to `src/areas/studio/`. Every `LocalizedTextInput` rendered
there SHALL sit beside a call to `missingTranslationWarning`. An exempt site
SHALL instead carry an inline comment stating why. A hand-kept list does not
grow with the code. This rule does.

That rule also pins the number of sites it found. A change adding or
removing a site SHALL move that literal in the same commit. Otherwise the
rule rejects a tree it exists to admit.

#### Scenario: A step label missing the current locale draws a warning

- **WHEN** the studio's `contentLocale` is `de`, and a draft's step has a
  `label` carrying an `en` (base locale) value but no `de` value
- **THEN** the studio shows a warning next to that step's label input

#### Scenario: An entry with the current locale filled in draws no warning

- **WHEN** a draft's field `label` carries both the base-locale value and
  the current `contentLocale`'s value
- **THEN** the studio shows no warning next to that field's label input

#### Scenario: Viewing the base locale draws no translation warning

- **WHEN** the studio's `contentLocale` equals the draft's `baseLocale`
- **THEN** the studio shows no missing-translation warning anywhere

#### Scenario: The warning does not block publishing

- **WHEN** an author publishes a draft carrying a missing-translation
  warning
- **THEN** the publish succeeds

<!-- antislop: allow synonym-rotation -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: A new render site warns

- **WHEN** the studio area gains a `LocalizedTextInput` site
- **THEN** the site calls `missingTranslationWarning`
- **AND** an untranslated entry draws the warning there

#### Scenario: An unguarded site fails the suite

- **WHEN** a source file under `src/areas/studio/` renders a
  `LocalizedTextInput` with no adjacent `missingTranslationWarning` call and
  no exempting comment
- **THEN** the boundary test names the file and fails

#### Scenario: An exempt site says why

- **WHEN** a site legitimately does not need a warning
- **THEN** an inline comment states the reason, and the rule skips it

#### Scenario: A note's text missing the current locale draws a warning

- **WHEN** the studio's `contentLocale` is `de`, and a note's `text` carries
  the base-locale value alone
- **THEN** the note's strip shows the warning beside its text input

#### Scenario: The process label's warning stands below the bar

<!-- antislop: allow negation-habit -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **WHEN** the edited language holds no process name
- **THEN** the warning stands directly below the header bar
- **AND** the bar's controls keep its first row

### Requirement: The process surface and its process-wide views render from compiled styles

Four tabs carry a process-wide subject this requirement covers. They are the
field catalog, the field matrix's toolbar and legend, the data sources panel, and
the contract panel. The process surface, the field catalog, the field matrix and
the data sources panel SHALL render from compiled component styles. Each reads
`form-ui/tokens.stylex`. The rendered result SHALL match the previous stylesheet
declaration for declaration.

The contract panel renders no class this migration covers. It already satisfies
this requirement, unchanged, since it carries no rule to compile.

The field matrix's cell state, hatched, blank or live, SHALL pick its style from
an exhaustive check. That check covers this closed, three-value type in full. A
blank cell carries no extra style. That matches today's stylesheet, which
declares no rule for it either.

#### Scenario: The process surface keeps its look

- **WHEN** a browser renders the process surface after the migration
- **THEN** the field catalog keeps its computed layout, spacing, color and
  border
- **AND** the field matrix and the data sources panel each do too
- **AND** every value matches the deleted stylesheet's own

#### Scenario: A field matrix cell's state picks the right style

- **WHEN** the field matrix renders a hatched cell, a live cell, and a blank
  cell side by side
- **THEN** each renders the same visual result the deleted stylesheet
  produced
- **AND** the blank cell carries no color override

### Requirement: The process list, its dialogs, and the templates and versions screens render from compiled styles

`screens/ProcessesScreen.tsx` (the process list, its promotion-preview
dialog and its start-picker dialog), `screens/TemplatesScreen.tsx`, and
`screens/VersionsScreen.tsx` SHALL render from compiled component
styles. The rendered result SHALL match the previous stylesheet
declaration for declaration. Two exceptions stand. The process list's own
toolbar and rows follow "The process list shows draft and published state per
process". Both dialogs follow "A dialog reads as one form".

#### Scenario: The process list and its dialogs keep their look

- **WHEN** a browser renders the process list, then opens its
  promotion-preview dialog and its start-picker dialog
- **THEN** each dialog's layout, spacing, color and border follow "A dialog
  reads as one form", including its `::backdrop`
- **AND** the toolbar and the rows follow the process list's own
  requirement instead

#### Scenario: The templates and versions screens keep their look

- **WHEN** a browser renders the templates screen and the versions
  screen
- **THEN** each one's computed layout, spacing, color and border equal
  the values the deleted stylesheet declared

### Requirement: The dialog form renders from compiled styles

The one dialog component SHALL render from compiled component styles. `::backdrop` SHALL stay its one literal rule, matched by the `studio-dialog` class. No dialog SHALL keep its own copy of those styles.

#### Scenario: A dialog's backdrop stays literal

- **WHEN** a browser opens any studio dialog
- **THEN** a backdrop of black at 45% stands behind it
- **AND** the dialog carries the `studio-dialog` class

### Requirement: The content-locale switcher renders from compiled styles

`panels/shared/ContentLocaleSwitcher.tsx` SHALL render from compiled
component styles. It SHALL read as a field under the area's field rule.

#### Scenario: The content-locale switcher keeps its look

- **WHEN** a browser renders the Process view's content-locale switcher
- **THEN** its layout, spacing, color and border come from compiled styles

### Requirement: Both process-wide field views take the area's field rule

<!-- antislop: allow synonym-rotation -->
<!-- Why: carried from the live requirement, with the mono rule scoped to the key. -->
Both views SHALL render their editors under the design language's field
rule. The rule `.steps-panel label` states it in the area today. A
label SHALL sit above its control. A field's `key` SHALL print in mono and
a data source's name in the body face. A hairline SHALL divide rail rows, and a
rule SHALL sit under a view's heading. No corner SHALL take a radius.

#### Scenario: A field editor states its labels above its controls

- **WHEN** the developer opens the Fields view on any field
- **THEN** each label sits above its own control, and no label sits
  beside one

#### Scenario: A key prints in mono

- **WHEN** the developer opens the Fields view on any field, and its More
- **THEN** the field's key prints in the mono face

#### Scenario: The Data sources view takes the same rule

- **WHEN** the developer opens the Data sources view on any data source
- **THEN** each label sits above its own control, a hairline divides the
  rail rows, and no corner takes a radius

### Requirement: The Fields view draws one card in sections

The Catalog view SHALL draw the selected field as one card in one column.
The card SHALL cap at the step page's column width, flush left beside the
entity rail. The
card SHALL open with its name line, then the Name and Description inputs. Then its sections SHALL read Kind,
Choices, Asked on, Read by and More, in that order.

A group field SHALL add
"Fields inside this group" before More and have no Read by. Remove field
SHALL close the card. The view SHALL draw no half, no zone and no tab set.

#### Scenario: The card reads top to bottom

- **WHEN** the developer opens the Fields view on a `string` field
- **THEN** the name line prints the field's name, and the Name input
  follows it with no section heading between them
- **AND** the headings Kind, Choices, Asked on, Read by and More follow in
  that order
- **AND** no heading reads "What this field asks", "What kind of field",
  "Used in" or "Ask for this"

#### Scenario: A group's card has no Read by

- **WHEN** the developer opens the Fields view on a `group` field
- **THEN** the card shows "Fields inside this group" directly before More
- **AND** no Read by heading renders

#### Scenario: Each section stands under a ruled heading

- **WHEN** the developer opens the Fields view on any field
- **THEN** each heading after Kind carries a 1px hairline above it
- **AND** Remove field stands last, under a hairline of its own

#### Scenario: The card and the step page share one width

- **WHEN** the developer opens the Fields view at a 1600px window
- **THEN** the card stands as wide as the step page's reading column at the
  same window width

### Requirement: A group's card adds a field inside it

A group field's "Fields inside this group" section SHALL draw none of the
group's fields. The entity rail lists them. It SHALL hold one
control, which adds a field at the end of the group. The tab SHALL then
select that new field, and keyboard focus SHALL land in its Name input. The
rail SHALL bring the new entry into view where it sits outside the rail's
visible part. It SHALL use no animated scroll and SHALL scroll no further.

#### Scenario: A group's own section adds a field and selects it

- **WHEN** the developer uses the control in a group field's "Fields inside
  this group" section
- **THEN** the group's `fields` array carries one more field, at its end
- **AND** the tab selects that field and shows its own card
- **AND** keyboard focus sits in that field's Name input

#### Scenario: The rail brings a new field in a long group into view

- **WHEN** a group holds 18 fields, and the rail shows the group's entry but
  not its last field's entry
- **AND** the developer uses the control in that group's section
- **THEN** the rail shows the new field's entry, carrying the current mark
- **AND** the rail reaches that position at once, with no smooth scroll

#### Scenario: A new entry the rail already shows moves no rail

- **WHEN** the rail shows a group's last field and the entry after it
- **AND** the developer uses the control in that group's section
- **THEN** the rail keeps its scroll position
- **AND** the new field's entry carries the current mark

#### Scenario: Only a group field holds the section

- **WHEN** the developer opens the Fields view on a group field, then on a
  `string` field
- **THEN** the group's card shows "Fields inside this group" before More
- **AND** the `string` field's card shows no such section

### Requirement: The Choices section shows for a field that can take choices

The card SHALL draw the Choices section for a field whose `control` is a
picker. It SHALL draw it for a `string` or `list` field with no `format`
too. It SHALL draw it for any field already carrying `options` or a
`dataSource`. Any other field with neither SHALL draw no Choices section. A field with no choice and no source SHALL
read "No choice yet, so a participant types freely. Add one to offer a list
instead." above the add control.

#### Scenario: A text field offers choices

- **WHEN** the developer opens the Fields view on a `string` field with no
  `options`
- **THEN** the Choices section shows the sentence that a participant types
  freely, and "+ Add a choice"

#### Scenario: A number field draws no Choices section

- **WHEN** the developer opens the Fields view on a `number` field with no
  `options` and no `dataSource`
- **THEN** no Choices heading renders

#### Scenario: A date field draws no Choices section

- **WHEN** the developer opens the Fields view on a `{type: "string",
  format: "date"}` field with no `options`
- **THEN** no Choices heading renders

### Requirement: A choice reads by its name alone

Each choice SHALL draw as one row holding the choice's name input and a
Remove command. No value input SHALL stand in the row. The section SHALL
end with "+ Add a choice". The section SHALL hold a closed Developer view
listing each choice's stored value in a mono input captioned "Stored value".
A new choice SHALL start with an empty name and an empty value.

#### Scenario: A choice row holds its name alone

- **WHEN** the developer opens a field carrying the options `open` and
  `closed`, labelled Open and Closed
- **THEN** the Choices section shows two rows, each with one name input and
  a Remove command
- **AND** neither row shows `open` or `closed` outside the Developer view

#### Scenario: The Developer view shows the stored values

- **WHEN** the developer opens the Choices section's Developer view
- **THEN** it lists "Stored value" inputs reading `open` and `closed`, in
  the mono face

### Requirement: A choice's value follows its name until the first publish

A choice's stored value SHALL follow its name the way a field's key follows
its label. A value the prior name derived SHALL take the new name's
derivation, stepped past the sibling values. An empty value SHALL take it
too. A value typed in the Developer view SHALL stay. The requirement "A
derived choice value steps past an orphaned value" adds the values it steps
past.

Once a choice's value
stands in a published version, a name SHALL NOT move that value. A choice added
after the publish follows its name. A moved value SHALL carry the field's
own `default` along where it equals the old value. It SHALL also carry the
field's comparisons with the old value. The `studio-condition-builder`
requirement "A choice rename rewrites comparison literals through the parsed
tree" states how, and when a comparison stays.

#### Scenario: Naming a new choice sets its value

- **WHEN** the developer adds a choice and types "In review" as its name
- **THEN** the draft's option carries `value: "in_review"`

#### Scenario: Renaming a choice moves a derived value

- **WHEN** a choice named "In review" carries the value `in_review`
- **AND** the developer renames it "Under review"
- **THEN** the option's value reads `under_review`

#### Scenario: A hand-set value stays

- **WHEN** the developer types `rv` into a choice's "Stored value" input and
  then renames the choice
- **THEN** the option's value stays `rv`

#### Scenario: A second choice steps past a sibling's value

- **WHEN** two choices are both named "Yes"
- **THEN** the second carries the value `yes_2`

#### Scenario: A published choice's value stays

- **WHEN** the draft's base version holds the field with the choice `open`
- **AND** the developer renames that choice
- **THEN** the option's value stays `open`
- **AND** the Developer view reads "This field is in a published version. The
  name no longer sets its values."

#### Scenario: A choice added to a published field follows its name

- **WHEN** the draft's base version holds the field without the choice
- **AND** the developer adds a choice and names it "In review"
- **THEN** the option's value reads `in_review` and follows a later rename
- **AND** the Developer view keeps the published sentence while any choice
  stays locked

#### Scenario: A moved value carries the default along

- **WHEN** a field carries `default: "in_review"` and the choice `in_review`
- **AND** the developer renames that choice "Under review"
- **THEN** the field's `default` reads `under_review`

#### Scenario: A moved value carries a guard comparison along

- **WHEN** a way out's guard reads `data.status == "in_review"`
- **AND** the developer renames the choice `in_review` "Under review"
- **THEN** the guard reads `data.status == "under_review"`

### Requirement: A field bound to a source states where its choices come from

A field carrying a `dataSource` SHALL draw no choice row and no add control.
Its Choices section SHALL read "The choices come from {source}." with the
source's name, then "Pick another source under More."

#### Scenario: A bound field names its source

- **WHEN** a field binds the data source named "Cost centres"
- **THEN** its Choices section reads "The choices come from Cost centres."
- **AND** no name input and no "+ Add a choice" renders

### Requirement: Asked on lists each step's marks as words

The Asked on section SHALL list one row per step whose form holds the
field, in draft order. A row SHALL name the step, or "(unnamed step)". It
SHALL print the marks Required, Read-only and Not asked as words in the
body face. They stand for a literal `required: true`, `readonly: true` and
`visible: false`. A `required` or `readonly` expression SHALL print no mark. No row
SHALL print a flag key or the mono face.

#### Scenario: A row prints its marks as words

- **WHEN** a field's entry on the step Review carries `required: true` and
  its entry on Approve carries `readonly: true`
- **THEN** the Asked on rows read "Review" with Required and "Approve" with
  Read-only
- **AND** no row prints `required` or `readonly`

#### Scenario: A hidden entry reads Not asked

- **WHEN** a field's entry on the step Review carries `visible: false`
- **THEN** that row prints the mark Not asked

#### Scenario: A conditional requiredness prints no mark

- **WHEN** a field's entry on Review carries `required: data.amount > 0.0`
- **THEN** the Review row prints no Required mark and no sentence for it

### Requirement: An Asked on row reads a step's own condition as a sentence

Where a step's entry carries a `visible` expression, its Asked on row SHALL
add that condition as a sentence. It stands under the step's name, as a
Read by row's does. An entry with no expression SHALL add no sentence. The rows
therefore read each step's condition while the steps disagree.

#### Scenario: A conditional entry reads its sentence

- **WHEN** a field's entry on Review carries `visible: data.amount > 0.0`
- **AND** the field `amount` carries the label "Amount"
- **THEN** the Review row reads "Amount is greater than 0."

#### Scenario: Disagreeing steps each read their own condition

- **WHEN** the entry on Review carries one `visible` expression and the
  entry on Approve carries another
- **THEN** each row reads its own sentence
- **AND** the Only ask this when control under them states that the steps
  disagree

### Requirement: An Asked on row opens the form and the map

Each Asked on row SHALL carry two authoring commands at its trailing edge.
"Open the form" SHALL open that step's form editor. "Show on the map" SHALL
open the Map tab with that step selected.

#### Scenario: Open the form reaches the step's form

- **WHEN** the developer presses "Open the form" on the Review row
- **THEN** the form editor opens for Review

#### Scenario: Show on the map selects the step

- **WHEN** the developer presses "Show on the map" on the Review row
- **THEN** the Map tab opens with Review selected

### Requirement: A Read by row opens the place it names

Each Read by row whose place the studio can open SHALL carry the authoring
command "Open". A way out's row SHALL open the Steps tab on that step with
that way out marked. A form condition's row and a step rule's row SHALL open
that step's form editor. A time limit's row and a child mapping's row SHALL
open the Steps tab on that step. A field rule's row and a default's row
SHALL select that field and open its More. A fallback place SHALL have no
command.

#### Scenario: A way out's row opens its step

- **WHEN** the developer presses "Open" on the row "On Review: way out
  Approve → Book"
- **THEN** the Steps tab opens on Review with that way out marked

#### Scenario: A field rule's row opens the other field

- **WHEN** the developer presses "Open" on the row "The rule for Total"
- **THEN** the rail selects Total and its card opens with More unfolded

#### Scenario: A fallback row has no command

- **WHEN** a Read by row reads "Another rule in this process"
- **THEN** that row has no "Open" command

### Requirement: More folds the rest of the card

The card's More SHALL be one disclosure, closed when the field opens. It
SHALL hold seven parts in order. They are Where values come from with the
column mapping, Default value and Validation. Then the Technical marker,
Move this field to, and How it will look. A Developer view closes it,
holding the key input and a plugin-typed field's envelope.

More SHALL open by itself while
a check inside it stands. The author's own toggle SHALL hold otherwise.

#### Scenario: More stands closed on open

- **WHEN** the developer opens the Fields view on a field with no check
- **THEN** More stands closed, and no Default value, Validation or key
  input is visible

#### Scenario: More holds its parts in order

- **WHEN** the developer opens More
- **THEN** Where values come from, Default value and Validation come first
- **AND** the Technical checkbox, Move this field to, How it will look and
  Developer view follow, in that order

#### Scenario: A check inside More opens it

- **WHEN** the selected field's validation pattern does not compile
- **THEN** More stands open, and the check shows under Validation

### Requirement: The source picker names each source

The "Values come from" picker in More SHALL print its first option as
"Nowhere: this field lists its own choices". Every other option SHALL print the
data source's name, or "(unnamed source)". No option SHALL print an id.

#### Scenario: The picker prints names

- **WHEN** the draft declares a data source named "Cost centres" and one with
  no name
- **THEN** the picker offers "Nowhere: this field lists its own choices",
  "Cost centres" and "(unnamed source)"
- **AND** no option prints a `ds_` id

### Requirement: The Technical marker reads as a sentence in More

The Technical checkbox SHALL stand in More, labelled "Technical: the
process fills this in by itself". It SHALL keep its clearing pass and
its confirmation. A group field SHALL still disable it.

#### Scenario: The marker stands in More under its sentence

- **WHEN** the developer opens More on a `string` field
- **THEN** a checkbox labelled "Technical: the process fills this in by
  itself" stands after Validation

### Requirement: Where values come from names a source in the author's words

The data source view SHALL head its editor with the source's name, or
"(unnamed source)". The name input SHALL carry the caption "Name" and take
the body face. The engine matches nothing by a source's key. The removal
dialog SHALL print the name in the body face too.

#### Scenario: The editor heads with the name

- **WHEN** the developer opens the source named "Cost centres"
- **THEN** the editor's heading reads "Cost centres"
- **AND** the input under "Name" reads "Cost centres" in the body face

### Requirement: The source's kind picker prints names

The kind picker SHALL stand under the legend "What kind of source". It SHALL
print each registered type's name. The name for `db.list` reads "A data list
an operator keeps". The name for `instance.query` reads "Cases of another
process". A type the table does not name SHALL print its registry type.

#### Scenario: The kind picker prints names

- **WHEN** the registry reports `db.list` and `instance.query`
- **THEN** the kind picker offers "A data list an operator keeps" and
  "Cases of another process"

#### Scenario: The rail names a source

- **WHEN** a draft holds a source named "Cost centres" and one with no name
- **THEN** the entity rail reads "Cost centres" and "(unnamed source)"

### Requirement: The matrix badges print each mark's word

Each bulk badge SHALL print the flag's one name: Asked, Required or
Read-only. No badge SHALL print a letter code.

#### Scenario: A badge reads its word

- **WHEN** the developer reads a column header's badges
- **THEN** they read Asked, Required and Read-only
- **AND** none reads `VIS`, `REQ` or `RO`

### Requirement: A condition mark reads Condition

A live cell whose flag carries an expression SHALL show a mark reading
"Condition" in place of that flag's control. The expression's source SHALL
stay in the mark's tooltip and its muted source span, and nowhere else.

#### Scenario: A CEL flag reads Condition

- **WHEN** a live cell's `required` carries an expression
- **THEN** the cell shows "Condition" where the Required box would stand
- **AND** no cell prints the word "CEL"

### Requirement: The Fields tab's editor scrolls with the tab body below 64rem

Below 64rem the entity rail SHALL stand above the card, capped at 20rem.
The card SHALL have no scroll box of its own. The view body SHALL scroll
the card instead. The tab then holds two scroll boxes, the rail and the
view body, and no third.

#### Scenario: The card has no scroll box at 1024px

- **WHEN** the developer opens the Fields view at 1024px wide
- **THEN** the card's container reads `overflow-y: visible`
- **AND** the view body scrolls the whole card

### Requirement: A field's checks stand at the zone each one belongs to

The Fields view SHALL place a check on the selected field at the section
the check names. A check on the key, the name or the description stands
at the card's top, beside the name line. A check on the kind stands under
Kind. A check on an option or the source stands under Choices. A check on
a default, a validation rule or a column mapping stands inside More, which
opens for it.

A check on the key or on the technical marker opens More too, so its
control shows. The key's Developer view opens with it. The technical
marker's check stands under Kind.

A check the view cannot place SHALL stand at the top of the card. No check
SHALL go unshown for want of a matching section.

Placement SHALL read the check's own location in the body. A check
carries that location today. The studio's issue model drops it, so this
rule needs the model to carry it through. The `studio-app` capability
states no shape for that model. What it states is the outcome: two
checks on one field, naming two sections, stand apart.

A nested field's check SHALL stand in that field's own card, at the
section the check names. The group's card SHALL show the group's own checks
alone.

The view SHALL have no consolidated check list of its own. The
draft-wide roll-up and the publish gate sit in the docked summary the
`studio-checks-rail` capability states.

A section holding a check SHALL take the refusal tone at its own heading.
An author scanning the card then sees which section is wrong, with
nothing to open.

#### Scenario: A key check stands at the key's zone

- **WHEN** the selected field's key breaks the identifier grammar
- **THEN** the check shows at the card's top, beside the name line
- **AND** More and its Developer view stand open, so the key input shows

#### Scenario: An unplaceable check stands at the top

- **WHEN** the selected field carries a check naming no section the view
  draws
- **THEN** the check shows at the top of the card

<!-- antislop: allow negation-habit -->
<!-- The live heading and body, unchanged; the negation names what the rule forbids. -->
#### Scenario: The view carries no consolidated list

- **WHEN** the developer opens the Fields view on a field carrying two
  checks in two sections
- **THEN** each check shows at its own section, and no list gathers both
  in one place

<!-- The heading keeps the live spec's wording, since a MODIFIED block keeps every scenario; the child row is now the child's own editor. -->
#### Scenario: A group's child row keeps its own list

- **WHEN** a field nested inside a group carries a check on its key
- **THEN** selecting that field shows the check at its own card's top
- **AND** selecting the group shows the group's own checks alone

### Requirement: The Asked on section states its own empty state

The Asked on section SHALL show an empty state for as long as no step view
references the selected field. It SHALL read "No step asks for this field
yet." The requiredness checkbox and the Only ask this when control SHALL
stay out while it shows.

It SHALL offer the route from there to a step's form, "Put this field on a
step". That route SHALL open the form editor (`studio-form-editor`) for the
first step a person works. The selected field then stands in the editor's
palette.

A step a person works is neither an end nor a call to another process. The
route takes the initial step when a person works it. Otherwise it takes the
first such step in the draft's own order. A draft with no step a person
works SHALL offer no route.

<!-- antislop: allow trailing-negation -->
<!-- Why: copied word for word from the live requirement. -->
The empty state SHALL take the empty tone, never the refusal tone. A
field no step asks for yet is an unfinished draft, not a broken one.

#### Scenario: An unused field draws the empty state

- **WHEN** the developer selects a field no step view references
- **THEN** the Asked on section says that no step asks for the field yet
- **AND** it offers the route to a step view, in the empty tone

#### Scenario: The empty state clears when a step references the field

- **WHEN** a step view gains a reference to the selected field
- **THEN** the Asked on section lists that step, and the empty state goes

#### Scenario: The route opens the first step's form

- **WHEN** the initial step is a step a person works, labelled Submit
- **AND** the author presses "Put this field on a step"
- **THEN** the form editor opens for Submit
- **AND** the selected field stands in its palette

#### Scenario: The route skips a step no person works

- **WHEN** the initial step calls another process
- **AND** the next step in the draft's order is one a person works, labelled
  Review
- **AND** the author presses "Put this field on a step"
- **THEN** the form editor opens for Review

#### Scenario: No step a person works offers no route

- **WHEN** every step of the draft is an end or a call to another process
- **THEN** the Asked on section offers no "Put this field on a step" control

### Requirement: The field card states values, a default and a preview

The card SHALL belong to the selected field alone, at any nesting depth. A
field nested inside a group SHALL take the same card a top-level field
takes. A group field's card SHALL have no editor for any of its children.
Inside the card, only the group's preview draws them.

Translation status SHALL show as a badge beside the Name input. The badge
SHALL name the current locale's missing count. The field SHALL have no
separate translation-status list. Adding a language SHALL stay
draft-scoped in the Process view's add-a-language control.

"How it will look" SHALL sit inside More, in a collapsed `<details>`
disclosure of its own. It SHALL start closed. The Developer view SHALL keep
its own separate `<details>` disclosure, last in More.

Remove field SHALL sit below a hairline at the card's end. It SHALL read as
the card's least frequent action.

Every section SHALL stay mounted while a field stays selected. A
disclosure SHALL keep its own open state for as long as the same field
stays selected. Each builder holds an incomplete row the draft does not
carry. The Developer view holds a half-typed config in component state.

<!-- antislop: allow sentence-length -->
<!-- Why: the live requirement's own words, rewrapped so no code span breaks across a line. -->
The Default value part of More SHALL offer a literal input matching the
field's type and its declared format. For a field carrying static `options`
that input SHALL be a `<select>` bound to those options, or the
multi-value equivalent when the field's type is `list`.
For a `string` field declaring a `format` it SHALL be that format's own
native input.

<!-- antislop: allow negation-habit sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
Either control SHALL offer no option when the field is
`dataSource`-bound, since the draft carries no resolved rows for one.
That is the same carve-out named below for the preview. The Developer
view's CEL input SHALL still work there. A field declaring `format: "person"`
and neither `options` nor `dataSource` SHALL get the identical carve-out,
whether its type is `string` or `list`: the draft resolves no
`allowedGroups`-sourced people list either, since that resolution needs
a live database read the draft editor does not have. The CEL input
still works there too.

<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
The note the part shows in the person case SHALL name the people list
rather than a data source. The existing note names a data source by hand, and
this field declares none; an author reading it would learn the wrong
thing about their own draft.

For a `file` field the whole Default value part SHALL show disabled. It
SHALL state that the type accepts no default here. This mirrors "Only
ask this when" 's own disabled state for a field no step view
references.

For a `group` field the whole Default value part SHALL also show
disabled. It SHALL state that a group's own default is never read. A
group has no slot of its own in the flat data payload. A literal
or CEL default written there would silently never apply.

Every other type gets a Developer view under the literal input. It SHALL
hold a raw CEL text input for an expression default.
`studio-condition-builder`'s "A default value's expression stands in a
Developer view" states it. The part SHALL NOT mount the guard-shaped condition-builder
component. A default is a value rather than a boolean. It does not need a
comparison-row builder.

Writing through the literal input SHALL set the field's `default` key
to that literal value. Writing through the CEL input SHALL set it to `{
lang: "cel", src }`. Clearing either input SHALL remove the `default`
key.

"How it will look" SHALL preview the field through the shared form
component, read-only, inside its disclosure. Every previewed entry's
`readonly` SHALL read `true`, and the preview's container SHALL carry
`inert`.

The preview runs over a synthesized single-field view. For a group
field it synthesizes the group's own entry, plus one entry per
descendant. That reaches every depth, beyond the group's immediate
children.

A group holding a group SHALL preview both levels. That is the
grouping the shared form component itself applies. The synthesis
SHALL also carry the sample values in the shape that component reads
them, keyed by field id.

<!-- antislop: allow paragraph-length sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
A dataSource-backed field SHALL preview with no option list. The
draft has no resolved rows for one. The row stating so SHALL name
that the field resolves at runtime. An author previews what a
participant gets. A field declaring `format: "person"` and neither
`options` nor `dataSource` SHALL preview the same way, for the
identical reason: the draft cannot reach the live `allowedGroups`
expansion either. That field SHALL get its own row wording. It names the
people list rather than a data source it does not declare.

<!-- antislop: allow sentence-length -->
<!-- Why: the live requirement's own words, with its em-dash rewritten as two sentences. -->
The preview's sample value SHALL match the shape the field's own type
takes. A `format` narrows the value domain, so a formatted field
previews that format's sample rather than its type's. A `{type:
"list"}` field holds an array whatever its format, so its sample SHALL
be the format's sample inside an array. A scalar there would draw a
multi-select with nothing selected, since the shared form component
reads a non-array value as an empty selection.

#### Scenario: A group's children do not render inline inside the group card

- **WHEN** the developer selects a `group` field carrying two children
- **THEN** the card draws no row for either child
- **AND** the rail still lists both children, indented under the group

#### Scenario: A nested field opens in the same field card

- **WHEN** the developer selects a `string` field nested inside a `group`
  field
- **THEN** the view shows that field's card
- **AND** its More holds the Default value part and the preview

#### Scenario: Translation status shows as a badge

- **WHEN** the studio's `contentLocale` is `de`, and a field's label
  carries a base-locale value but no `de` value
- **THEN** a badge beside the label input names its missing count for
  the active content locale
- **AND** no separate translation-status list renders
- **AND** the badge names no locale of its own. The content-locale
  switcher already names `de` once, on the Settings tab

#### Scenario: A disclosure survives a selection that returns

- **WHEN** the developer opens the preview disclosure, selects another
  field, and selects the first field again
- **THEN** the preview disclosure state follows the rule the view
  states, and no card section remounts

#### Scenario: Remove field sits below a rule

- **WHEN** the developer opens the Fields view on any field
- **THEN** Remove field is the card's last control, below a hairline
  that separates it from every other control

#### Scenario: The field card shows its sections ruled apart

- **WHEN** the developer opens the Fields view on any field
- **THEN** the headings Kind, Choices, Asked on, Read by and More show,
  in that order
- **AND** a hairline sits above each heading after Kind

#### Scenario: A literal default writes the field's raw value

- **WHEN** the developer types `100` into a Number field's Default
  value input, with its Developer view closed
- **THEN** the draft's field carries `default: 100`

#### Scenario: A CEL default writes an expression

- **WHEN** the developer opens the Default value's Developer view and
  types `data.subtotal * 1.1`
- **THEN** the draft's field carries `default: { lang: "cel", src:
  "data.subtotal * 1.1" }`

#### Scenario: Clearing the default drops the key

- **WHEN** the developer clears a field's Default value input, whether
  literal or CEL
- **THEN** the draft's field has no `default` key

#### Scenario: A literal default on a Choice field uses its own options

- **WHEN** the developer chooses one of a `string` field's own
  `options` in its Default value part, through the value input
- **THEN** the draft's field carries `default` set to that option's
  value

#### Scenario: A dataSource-bound field's default offers no option list

- **WHEN** the developer opens the Default value part on a
  `dataSource`-bound `string` field
- **THEN** the literal control offers no option
- **AND** the Developer view's CEL input still lets the developer write an
  expression default

#### Scenario: A bare person field's default offers no option list

- **WHEN** the developer opens the Default value part on a `{type:
  "string", format: "person"}` field declaring neither `options` nor
  `dataSource`
- **THEN** the literal control offers no option
- **AND** the Developer view's CEL input still lets the developer write an
  expression default
- **AND** the note names the people list rather than a data source

#### Scenario: A bare person list's default offers no checkbox group

- **WHEN** the developer opens the Default value part on a `{type:
  "list", format: "person"}` field declaring neither `options` nor
  `dataSource`
<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- **THEN** the literal control offers no option, rather than a checkbox
  group over an empty option set, and the Developer view's CEL input still
  lets the developer write an expression default

#### Scenario: The Default value zone disables for a reference or file field

- **WHEN** the developer opens the Fields view on a `file` field
- **THEN** the Default value part shows disabled, and states that the
  type accepts no default here

#### Scenario: A formatted string field's default uses that format's input

- **WHEN** the developer opens the Default value part on a
  `{type: "string", format: "date"}` field, with its Developer view closed
- **THEN** the literal input is a native date input

#### Scenario: The Default value zone disables for a group field

- **WHEN** the developer opens the Fields view on a `group` field
- **THEN** the Default value part shows disabled, and states that a
  group's own default is never read

#### Scenario: The preview shows one field, read-only

- **WHEN** the developer opens a field's preview
- **THEN** the shared form component shows that field with sample
  values
- **AND** none of the preview's controls take keyboard or pointer
  interaction

#### Scenario: A group field previews its group and its children

- **WHEN** the developer opens the preview on a group field carrying
  two children
- **THEN** the shared form component draws the group and both children
  inside it

#### Scenario: A bare person field previews with no option list

- **WHEN** the developer opens the preview on a `{type: "string",
  format: "person"}` field declaring neither `options` nor `dataSource`
<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- **THEN** the preview shows no option list, and the row states that
  the field's people list resolves at runtime, naming no data source

#### Scenario: A person list previews an array sample

- **WHEN** the developer opens the preview on a `{type: "list", format:
  "person"}` field
<!-- antislop: allow sentence-length -->
<!-- Why: copied byte for byte from the live requirement. -->
- **THEN** the synthesized sample value is an array holding the person
  format's own sample rather than that sample as a bare scalar
- **AND** the `{type: "string"}` twin still previews the scalar

### Requirement: The field card's Asked on section states usage, a condition and requiredness

<!-- antislop: allow trailing-negation -->
<!-- Why: copied byte for byte from the live requirement. -->
"Column mapping" SHALL show inside More, under Where values come from,
only when the field's data source is mappable. The existing
`showsColumnMapping` rule decides that. Its absence draws no rule of its own. A column
mapping writes into other fields, so it stands beside the source it reads.

Asked on SHALL list every step whose view references the field, with the
marks those references set as words. "Open the form" on a row SHALL open
the step's form. "Show on the map" SHALL open the Map tab with that step
preselected.

"Only ask this when" stands under the Asked on rows. It is a third
condition-builder site, alongside the path guard and the view-override
sites `studio-condition-builder` already names. It SHALL read the `visible`
overrides of every step view that references the field.

When those views disagree, the row SHALL state that plainly. Each Asked on
row above it reads its own condition. A `visible` override is `boolean` or an
expression. The row edits expressions alone. A referencing view holding
a literal SHALL therefore count as a disagreement, and the row SHALL
name it.

When no step view references the field, the row SHALL stay out. The
section's empty state says that no step asks for it yet.

The row's operand picker SHALL withhold `child.*`. No `visible` override
admits `child`: the runtime resolves the flag with no child in scope.

Updating the condition SHALL write the same override to every
referencing view. The Asked on rows above it SHALL name every step the write
reaches, before it happens. Where a referencing view holds a literal, the
notice SHALL name that step.

An unfinished row SHALL write nothing of its own. A row never finished SHALL
leave each view's `visible` key as it stood. That holds when the views
disagree.

The row SHALL carry a "Clear on <steps>" command in the builder's footer,
beside the Developer view. It SHALL show only while some referencing view
has a `visible` key. Pressing it SHALL drop the `visible` key from every
referencing view. Its label SHALL name every step it clears, so the scope
stands before the press.

Removing the last row of a condition the views hold SHALL clear it too, on
the same terms. Removing a row the author just added, when no view holds a
condition, SHALL change nothing. The field SHALL NOT keep a field-level
condition.

The checkbox "Required on every step that asks for it" SHALL read and
write the `required` override. It reaches every step view that references
the field. The catalog declares no `required` key of its own, so this control
writes the view and never the field. That is the definition contract's own
rule, and this control does not bend it.

When those views disagree, the checkbox's note SHALL state that plainly and
name the differing step. The checkbox SHALL show indeterminate then.
Updating SHALL name the write before it happens, on the same terms the
condition row takes. A technical field SHALL show the checkbox disabled,
since `technical` already forces `required: false` on every step. A field
no step view references SHALL show no checkbox.

A group field's Asked on section SHALL keep its rows and their commands.
It SHALL show neither the checkbox nor "Only ask this when", since a group
has no value.

#### Scenario: A mappable field shows Column mapping in More

- **WHEN** the developer opens the Fields view on a field whose data
  source is mappable
- **THEN** "Column mapping" shows inside More, under Where values come
  from

#### Scenario: An unmappable field shows no Column mapping zone

- **WHEN** the developer opens the Fields view on a field whose data
  source is not mappable
- **THEN** no "Column mapping" heading renders, and its neighbour draws
  no rule below it for a part that isn't there

#### Scenario: Used in lists steps and modes

- **WHEN** a field's ref appears in two step views, one with
  `required` and one with `readonly`
- **THEN** the Asked on rows name both steps, one marked Required and the
  other Read-only

#### Scenario: A condition writes every referencing view

- **WHEN** the developer sets "Only ask this when" on a field that
  two step views reference
- **THEN** both views carry the same `visible` override, and the Asked on
  rows named both steps before the write

#### Scenario: Clearing the condition names its scope

- **WHEN** the developer presses "Clear on <steps>" in "Only ask this when"
  on a field that two step views reference
- **THEN** the command's label named both steps before the press, and
  neither view carries a `visible` key afterwards

#### Scenario: Adding a row to diverging views writes nothing

- **WHEN** one referencing view carries `visible: false` and another carries
  an expression
- **AND** the developer presses "Add row" and leaves it unfinished
- **THEN** both views keep the `visible` value they carried
- **AND** removing that row leaves both views as they were

#### Scenario: The clear command shows only with something to clear

- **WHEN** no referencing view carries a `visible` key
- **THEN** the row shows no "Clear on <steps>" command
- **AND** the command shows once a view carries a `visible` key

#### Scenario: The condition row names diverging views

- **WHEN** one referencing view carries a different `visible`
  override than the others
- **THEN** the condition row says so and names the differing step

#### Scenario: A literal override counts as a disagreement

- **WHEN** one referencing view carries `visible: false` and another
  carries an expression
- **THEN** the condition row says the views disagree and names the step
  holding the literal
- **AND** the write notice names that step too

#### Scenario: The condition row offers no child operand

- **WHEN** the developer opens "Only ask this when" on a field a
  subprocess step's view references
- **THEN** the operand picker offers the catalog and the instance and
  actor context, and it offers no `child.outcome` or `child.data` entry

#### Scenario: An unreferenced field disables the condition row

- **WHEN** the developer opens "Only ask this when" on a field no step
  view references
- **THEN** the row shows disabled and states that no step asks for
  the field yet

#### Scenario: Ask for this writes every referencing view

- **WHEN** the developer checks "Required on every step that asks for it"
  on a field that two step views reference
- **THEN** both views carry `required: true`, and the Asked on rows named
  both steps before the write

#### Scenario: Ask for this names disagreeing views

<!-- antislop: allow negation-habit -->
<!-- Why: copied byte for byte from the live scenario. -->
- **WHEN** one referencing view carries `required: true` and another
  carries no `required` key
- **THEN** the checkbox's note says the views disagree and names the
  differing step

#### Scenario: A technical field disables Ask for this

- **WHEN** the developer selects a field carrying `technical: true`
- **THEN** the requiredness checkbox shows disabled, and the draft's view
  entries keep no `required` key

#### Scenario: A group's card offers neither requiredness nor a condition

- **WHEN** the developer selects a group field that two step views reference
- **THEN** Asked on lists both steps, each with "Open the form" and "Show on
  the map"
- **AND** it shows no requiredness checkbox and no "Only ask this when"

### Requirement: A field moves into a group and out of it from the catalog rail

The catalog rail's drag SHALL move a field into a group field and out of it,
in place. The field editor's move control SHALL make the same move. The move
SHALL neither remove the group nor rebuild it. It SHALL neither remove the
moved field nor rebuild it.

The move SHALL write the field's place in the draft's field array. The
field SHALL keep its `id`, its `key` and every other key it carries. No
CEL expression and no column mapping SHALL change.

That holds because a group has no entry in the flat data payload,
and `FieldDef.key` is unique across every depth. A leaf field takes a
flat address through its own key, whatever group it sits in. Views and
column mappings reference the `id`. The `definition-contract` capability
states both rules, and this requirement rests on them rather than
restating them.

A view entry is the one reference the move SHALL rewrite. The definition
contract binds a field entry's `group` to the field's catalog parent. A
move that leaves the entries alone therefore strands every one of them.
The move SHALL set the `group` of every view entry whose `ref` names the
moved field, to the destination group's `key`. A move to the top level
SHALL remove that key instead of writing it.

The same contract refuses an entry whose `group` names a card its view
does not carry. A step's view may carry the moved field without the
destination group's card. The move SHALL then place that card on the view,
immediately before the moved field's entry.

A destination nested inside other groups SHALL bring every missing ancestor
card too, outermost first. Each placed card SHALL name its own parent's key
as its `group`. A view already carrying a card SHALL gain no second one. A
move to the top level SHALL place nothing.

The rewrite and every placed card SHALL reach every step in the draft. Both
SHALL land in the same draft change as the field-array write. A reader
between the writes would see a catalog and a set of views that disagree.

A tabbed form keeps the definition contract's tab rules through the move.
Each entry's former tab is the tab the form editor's canvas drew it on. A
root's former tab is its own, and a member's is its outermost group card's.

An entry the move puts inside a group SHALL lose its `tab`, since its card
names the tab. A card the move places at the form's root SHALL take that
entry's former tab. An inner card of a placed chain SHALL have no `tab`. An
entry the move lifts to the top level SHALL take its former tab. On a form
declaring no tabs, the move SHALL write no `tab` anywhere.

A group moved into another group follows the same rule. Its own card loses
its `tab`, and the destination card holds the tab instead. A card the move
places takes the moved card's former tab. A card the form already carries
keeps its own.

A note entry SHALL stay untouched. A note names no catalog field, so no
move can carry it.

A pointer SHALL move the field by dragging its rail entry. The keyboard
SHALL move the same field through the move control in that field's own
editor. A field nested inside a group carries that control in its own
editor too. The `spa-accessibility` capability names this route for a
move into a group or out of one. Both gestures SHALL reach one write.

The two gestures SHALL reach the same set of destinations. A drop names
its target by the row it lands on, so it reaches every group. The move
control SHALL therefore name every group too, and the top level beside
them. A control offering one direction fails this rule. It reaches the
nearest group alone. Every other group then needs a pointer.

The move control SHALL name the group that holds the field, or the top
level. After a move made through the control, keyboard focus SHALL return
to it.

A move may nest a field below the rail's own two-level indentation cap.
The rail SHALL then draw that field at the cap. The draft's own field
tree SHALL keep whatever depth the move produces.
That split is the rail-rendering rule the process surface already states.

A move SHALL keep the moved field selected. The view SHALL keep showing
that field's own card.

#### Scenario: A field moves into a group with a pointer

- **WHEN** the developer drags a top-level field's rail entry onto a
  group field's entry
- **THEN** the draft carries that field inside the group's `fields`
  array, and the group keeps its own `id` and `key`

#### Scenario: A field moves out of a group with the keyboard

- **WHEN** the developer focuses the move control in a group child's own
  editor, and picks the top level
- **THEN** the draft carries that field at the top level, and the
  group's remaining children keep their order

#### Scenario: The keyboard reaches every group the pointer reaches

- **WHEN** the developer moves a top-level field with the keyboard, on a
  draft carrying two group fields
- **THEN** the move control names both groups and the top level
- **AND** the field reaches whichever group the developer picks

#### Scenario: Focus returns to the move control after a move

- **WHEN** the developer moves a group child to the top level through its
  move control
- **THEN** the tab selects that field, and keyboard focus sits on the move
  control in the field's own editor

#### Scenario: A move rewrites no reference

- **WHEN** the developer moves a field that two step views reference
  and one column mapping targets
- **THEN** both view entries and the column mapping still resolve, and
  neither carries a changed `id`
- **AND** each view entry's `group` now names the destination group

#### Scenario: A move to the top level clears the group on every entry

- **WHEN** the developer moves a group child out to the top level
- **AND** three step views carry an entry naming that field
- **THEN** none of the three entries carries a `group` key any more

#### Scenario: A move brings the destination group's card to a form lacking it

- **WHEN** the developer moves a top-level field into a group
- **AND** a step view carries that field but not the group's card
- **THEN** that view carries the group's card immediately before the
  field's entry
- **AND** the field's entry names the group's key

#### Scenario: A move into a nested group brings the whole missing chain

- **WHEN** the developer moves a field into a group that sits inside
  another group
- **AND** a step view carrying the field carries neither group's card
- **THEN** that view carries the outer card, then the inner card naming
  the outer key, then the field's entry

#### Scenario: A form already carrying the group's card gains no second one

- **WHEN** the developer moves a field into a group whose card a step view
  already carries
- **THEN** that view still carries exactly one card for that group

#### Scenario: A group moved into another group brings the destination card

- **WHEN** the developer moves a group field into a second group
- **AND** a step view carries the first group's card and its members, but
  not the second group's card
- **THEN** that view carries the second group's card immediately before
  the first group's card
- **AND** the first group's members keep their places after its card

#### Scenario: A move to the top level places nothing

- **WHEN** the developer moves a group child out to the top level
- **THEN** every step view keeps the cards it carried, and gains none

#### Scenario: A move into a group takes the entry's tab off

- **WHEN** the developer moves a top-level field into a group
- **AND** a tabbed step view carries that field on its second tab, but not the
  group's card
- **THEN** that view carries the group's card on the second tab, immediately
  before the field's entry
- **AND** the field's entry names the group's key and has no `tab`

#### Scenario: Only the outermost placed card takes the tab

- **WHEN** the developer moves a field on a tabbed form into a group nested
  inside another group
- **AND** that view carries neither group's card
- **THEN** the outer card carries the field's former tab
- **AND** neither the inner card nor the field's entry carries a `tab`

#### Scenario: A move to the top level gives the entry its card's tab

- **WHEN** the developer moves a group child out to the top level
- **AND** a tabbed step view carries the child inside a group card on the
  second tab
- **THEN** the child's entry names the second tab

#### Scenario: A form without tabs gains no tab from a move

- **WHEN** the developer moves a group child out to the top level
- **AND** a step view carrying it declares no tabs
- **THEN** the child's entry has no `tab`

#### Scenario: A group moved into a group hands its tab to the destination card

- **WHEN** the developer moves a group field into a second group
- **AND** a tabbed step view carries the first group's card on its second tab,
  but not the second group's card
- **THEN** that view carries the second group's card on the second tab
- **AND** the first group's card has no `tab`

#### Scenario: A move leaves a note inside the group alone

- **WHEN** the developer moves a field out of a group whose view also
  holds a note naming that group's key
- **THEN** the note still names that group's key

#### Scenario: A move keeps the key

- **WHEN** the developer moves a field whose `key` is `amount` into a
  group
- **THEN** the field's `key` still reads `amount`, and every CEL
  expression naming `data.amount` still resolves

#### Scenario: The moved field stays selected

- **WHEN** the developer moves the selected field into a group
- **THEN** the view still shows that field's card

### Requirement: An empty field catalog offers a start state

<!-- antislop: allow negation-habit -->
<!-- Why: copied byte for byte from the live requirement. -->
The Fields view SHALL show a start state when the draft carries no
field at all. That state SHALL replace the card, since it has no field to
describe.

The start state SHALL do more than report the count. It SHALL name what
a field is for in this process. It SHALL carry the control that adds the
first field. That control SHALL be the same call the rail's Add entry
makes.

<!-- antislop: allow trailing-negation -->
<!-- Why: copied byte for byte from the live requirement. -->
The start state SHALL take the empty tone. A draft with no field yet is
a new draft, not a broken one.

The state SHALL go as soon as the draft carries one field. The view
SHALL then select that field and show its card.

#### Scenario: A fresh draft shows the start state

- **WHEN** the developer opens the Fields view on a draft carrying no
  field
- **THEN** the view shows the start state instead of a card
- **AND** it carries a control that adds the first field

#### Scenario: Adding the first field leaves the start state

- **WHEN** the developer chooses the start state's add control
- **THEN** the draft carries one field, the view selects it, and it
  shows that field's card

#### Scenario: The start state takes the empty tone

- **WHEN** the developer opens the Fields view on a draft carrying no
  field
<!-- antislop: allow negation-habit -->
- **THEN** the start state carries no refusal tone and no issue mark

### Requirement: The field catalog picks a named field kind

The field catalog SHALL offer one picker naming a field kind. A kind
names, in one entry, the `type`, the `format` and the `control` a field
declares. The catalog SHALL NOT ask an author to pick those three
separately.

The kind picker SHALL read its entries from a named table the engine
package exports beside `ALLOWED_BY_TYPE`. The studio SHALL reach that
table over the engine package's `exports` map, the same boundary it
already uses for `ALLOWED_BY_TYPE`. The studio SHALL declare no table
of its own. A second table in the browser package would drift from the
engine's, and the drift would first show at publish.

Choosing a kind SHALL write the raw `type`, `format` and `control`
values that entry names. It SHALL drop a key the entry does not name.
The serialized definition SHALL carry exactly the keys it carries
today. This change adds no key to the definition contract.

Every entry in the table SHALL name a `{type, format, control}` triple
the publish-time format-and-control check accepts. A table entry the
check would reject is unpublishable, so it may not exist.

Changing the kind SHALL name what it drops before it happens, on the
terms `droppedByTypeChange` already states for a type change. An
author changing kind on a field carrying an incompatible `format` or
`control` SHALL see that drop named first.

A field the table names no kind for SHALL keep an escape route. The
picker SHALL offer the plugin envelope. The JSON view SHALL stay the
route for any triple the table omits.

#### Scenario: The picker names a kind, not three members

- **WHEN** the developer opens the kind picker on any field
- **THEN** each entry names one kind, and the view offers no separate
  format picker and no separate control picker

#### Scenario: Choosing a kind writes the raw members

- **WHEN** the developer picks the kind naming `{type: "string",
  format: "date"}`
- **THEN** the draft's field carries `type: "string"` and `format:
  "date"`, and it carries no `control` key

#### Scenario: Changing the kind names the drop

- **WHEN** the developer changes a `{type: "string", format: "date"}`
  field to a kind naming `{type: "number"}`
- **THEN** the studio names the drop before it happens, and the draft's
  field carries no `format` key afterwards

#### Scenario: Every table entry publishes

- **WHEN** a definition declares a field for each entry the table names
- **THEN** the publish-time format-and-control check accepts every one
  of them

#### Scenario: A plugin-typed field keeps its envelope

- **WHEN** the developer opens the kind picker on a field carrying a
  plugin type
- **THEN** the picker offers the plugin envelope, and choosing it keeps
  the field's own `{type, config}` shape

#### Scenario: The definition serializes unchanged

- **WHEN** the developer sets every field in a draft through the kind
  picker and publishes
- **THEN** the serialized body carries the same keys the same draft
  carried before this change, and its `definitionHash` matches

### Requirement: A pressed bulk flag badge fills with its own flag color

A bulk flag badge the field matrix draws SHALL fill with the color of the
flag it sets, once pressed. The `visible` badge SHALL take the visible
flag's color, `required` the required flag's, and `readonly` the readonly
flag's. No badge SHALL fill with the accent.

The badge and the legend that explains it SHALL read one color per flag.
The legend already draws a swatch in each flag's color. A badge in the
accent contradicts the swatch beside it.

The pressed style SHALL follow the same rule every other state on this
surface follows. Code SHALL pick a named compiled style from the flag it
already holds. No stylesheet SHALL select on the `aria-pressed` attribute
the button carries.

#### Scenario: Each pressed badge takes its own flag's color

- **WHEN** the developer presses the `required` bulk badge on a column
  header
- **THEN** that badge fills with the required flag's color
- **AND** it matches the swatch the legend draws for `required`
- **AND** no badge on the screen fills with the accent

#### Scenario: The badge label stays legible on every flag color

- **WHEN** the developer presses any bulk badge, in either color scheme
- **THEN** its label meets the 4.5:1 contrast minimum against its fill

#### Scenario: The accent stays with the screen's one primary action

- **WHEN** the developer reads the field matrix with several badges pressed
- **THEN** the accent fill appears on the publish control alone

### Requirement: A bulk flag badge reads all three of its states

A bulk flag badge SHALL show which of three states its eligible cells hold.
Every eligible cell carries the flag's non-default value, none does, or some
do. The three SHALL look different from one another.

A badge whose cells disagree SHALL NOT look like a badge whose cells all hold
the default. Those two states send an author opposite information. A press on
the first destroys work. A press on the second destroys nothing.

The mixed look SHALL follow the flag's own color, the way the pressed look
does. The fill SHALL carry the difference between them. An author then reads
state and flag from one mark.

Text on a badge SHALL meet the contrast floor against whatever ground that
badge's state gives it. A state carrying no fill therefore takes its own text
color.

#### Scenario: A column where some cells carry the flag reads as mixed

- **WHEN** a column holds four eligible cells and two carry `required: true`
- **THEN** its `required` badge shows the mixed state
- **AND** that state differs from the state the same badge shows when no cell
  carries `required`

#### Scenario: A column where every cell carries the flag reads as full

- **WHEN** every eligible cell in a column carries `required: true`
- **THEN** its `required` badge shows the full state

#### Scenario: The mixed state survives both color schemes

- **WHEN** a badge shows the mixed state, in either color scheme
- **THEN** it stays distinguishable from the empty state and from the full
  state

### Requirement: A bulk flag badge names the cells its press will touch

A bulk flag badge SHALL state how many cells its press writes. It SHALL also
state how many already hold the value that press would set. Both numbers
SHALL reach a pointer user through the badge's title. Both SHALL reach a
screen reader user through its accessible name.

An author SHALL be able to read the blast radius without pressing. The studio
has no undo for a bulk write. The count stands in place of one.

#### Scenario: A mixed badge states both numbers

- **WHEN** the author points at a `required` badge over four eligible cells,
  two of which already carry `required`
- **THEN** the badge states that a press writes four cells and that two
  already hold the value

#### Scenario: The count reaches a screen reader

- **WHEN** focus reaches that badge
- **THEN** its accessible name carries the same two numbers its title carries

### Requirement: A bulk flag badge names the column or row it acts on

A bulk flag badge's accessible name SHALL identify the column or the row it
writes. A grid of thirty badges SHALL NOT give them three names between them.

The name SHALL carry the flag and the target together. A screen reader user
moving across a header row then hears the step each badge belongs to.

#### Scenario: Two badges for one flag carry different names

- **WHEN** a screen reader user reaches the `required` badge on two different
  step columns
- **THEN** each name identifies its own step
- **AND** the two names differ

### Requirement: The field matrix states an empty result in words

The field matrix SHALL say so in words where it has no row to draw. It SHALL
NOT draw a table that carries headers above no row.

Two routes reach this state. A process declares no field, or a filter leaves
no row. The words SHALL say which route applies. One is a process to fix. The
other is a filter to clear.

#### Scenario: A process with no field says so

- **WHEN** the author opens the Where fields appear view on the Fields tab for
  a process declaring no field
- **THEN** the view states in words that the process declares no field
- **AND** it draws no header-only table

#### Scenario: A filter that hides every column says so

- **WHEN** the author engages Hide-inert on a process whose every step is
  inert
- **THEN** the tab states in words that the filter leaves nothing to show

### Requirement: The Hide-inert toggle shows its pressed state

The Hide-inert toggle SHALL look different when engaged. It carries
`aria-pressed` today, and nothing paints that state.

Code SHALL pick a named compiled style from the same value it passes to
`aria-pressed`. No stylesheet SHALL select on the attribute.

#### Scenario: The engaged toggle differs from the resting one

- **WHEN** the author engages Hide-inert
- **THEN** the control's appearance differs from its resting appearance
- **AND** its `aria-pressed` value reads `true`

### Requirement: A gated cell gives its reason

A cell the studio gates for a flag SHALL say why. It carries `aria-disabled`
today and answers a click with nothing.

The reason SHALL reach a pointer user through the cell's title, and a screen
reader user through its accessible description. The two gating cases carry
different reasons, and the wording SHALL say which one applies.

#### Scenario: A cell gated by its own visible flag says so

- **WHEN** the author points at a `required` checkbox on a cell whose
  `visible` resolves to `false`
- **THEN** the cell states that the flag needs a visible cell

#### Scenario: A cell gated as a technical field says so

- **WHEN** the author points at a `required` checkbox on a technical field's
  cell
- **THEN** the cell states that the definition contract rejects the flag there

### Requirement: The field matrix takes the height the tab body leaves

The field matrix's grid SHALL grow with its rows. It SHALL stop at the height
the tab body leaves under the matrix toolbar. This requirement calls that
height the height under the toolbar. That stop SHALL never fall below a floor
of 24rem.

Past the stop the grid SHALL scroll inside itself. The grid SHALL have no fixed
maximum height. A taller window therefore shows more rows, and no empty band
sits below the grid.

On a window with room for everything above the grid and for the floor, the tab
body SHALL NOT scroll. That room counts the toolbar and the spacing between the
toolbar and the grid. On a shorter window the stop sits at the floor and the
tab body scrolls. A grid whose rows need more than the floor then measures the
floor.

A grid SHALL end under its last row when its rows need less than the height
under the toolbar. That holds for a grid shorter than the floor too. The grid's
frame SHALL have no empty band under its last row.

The toolbar SHALL keep its own height at every window height. The grid gives up
height first, down to the floor.

#### Scenario: A long matrix reaches the bottom edge

- **WHEN** the Where fields appear view opens on a window with room for the floor
- **AND** the draft's grid is taller than the height under the toolbar
- **THEN** the grid's bottom edge is the tab body's bottom edge
- **AND** no empty band sits below the grid
- **AND** the tab body itself does not scroll

#### Scenario: The grid scrolls inside itself with its headers in place

- **WHEN** the author scrolls that grid down and sideways
- **THEN** the grid's rows move inside its own frame
- **AND** the step header row and the field header column keep their place
- **AND** the toolbar keeps its place above the grid

#### Scenario: A taller window shows more rows

- **WHEN** the author makes the window taller on the Where fields appear view
- **THEN** the grid grows with the window and shows more rows

#### Scenario: A short matrix ends under its last row

- **WHEN** the Where fields appear view opens on a grid shorter than the height
  under the toolbar
- **THEN** the grid's frame ends under its last row
- **AND** the grid shows no vertical scrollbar

#### Scenario: A matrix shorter than the floor has no empty band

- **WHEN** the Where fields appear view opens on a grid shorter than 24rem
- **THEN** the grid's frame ends under its last row
- **AND** no empty band sits inside the frame

#### Scenario: A short window holds the floor

- **WHEN** the Where fields appear view opens on a short window
- **THEN** a grid whose rows need more than 24rem measures 24rem
- **AND** the toolbar keeps its own height
- **AND** the tab body scrolls to reach the rest of the grid

### Requirement: Renaming a group field's key rewrites the view entries naming it

A `view.fields[].group` holds a group field's `key` rather than its `id`.
Editing that key in the field catalog SHALL rewrite the view entries that
belong to the group. The rewrite SHALL reach every step in the draft. The
catalog write and the view rewrite SHALL land in one draft change.

A field entry belongs to the group through the catalog. The rewrite SHALL
reach each entry whose `ref` names one of the group's direct children. It
SHALL set that entry's `group` to the new key. An empty new key SHALL remove
the entry's `group` instead. The rewrite SHALL leave every other group's
entries alone, even an entry naming the same key string.

A note has no catalog parent, so its old key is its only tie to the group. A
note naming the old key SHALL follow to the new key only when both hold:

- the old key and the new key are both non-empty
- no other group field, at any catalog depth, holds either key

Otherwise the note SHALL keep the key it names. The checks rail reports it
while no group field its view carries holds that key. Retyping the old key
returns the note to its group, since the note never left that key. A group's
first key therefore leaves every note in place, since the old key is empty.

No key write SHALL write an empty `group`.

A group's key input SHALL commit the typed key on blur or on Enter. Ordinary
typing SHALL write nothing before the commit. A half-typed key could equal
another group's key, and the rewrite never sees one.

A label change that derives a new key for a group reaches the same rewrite. A
label whose derivation is empty SHALL keep the group's key.

The rule reaches the key control wherever the catalog offers it. A top-level
group and a group nested inside another group SHALL behave the same way.

On a tabbed form the rewrite keeps the definition contract's tab rules.
Clearing a group's key turns the entries of its direct children into roots.
Each such entry SHALL take the tab of the outermost card holding the group's
own entry. A group's first key turns those entries into members, and each
SHALL lose its `tab`.

On a form declaring no tabs, the rewrite SHALL write no `tab`. Every note
SHALL keep its `tab` as it stood.

A group's first key can reach a view that carries a child's entry and lacks
the group's own card. That view SHALL gain the card, placed immediately
before its first child entry. Every missing ancestor card SHALL come with it,
outermost first. A view already carrying the card SHALL gain no second one.

On a tabbed view the outermost placed card SHALL take the tab the first child
carried. Every child then sits inside that card, whatever tab it named before
the key changed.

The definition contract already refuses a body whose entry names a group key
no field declares. Before this requirement, renaming a group produced exactly
that body. The author then met the error at publish, with nothing naming the
rename.

#### Scenario: A rename follows through to every step

- **WHEN** the developer changes a group field's key from `request` to
  `order_request`
- **AND** three step views carry entries for that group's children
- **THEN** all three entries name `order_request`

#### Scenario: A rename carries a note along

- **WHEN** the developer changes a group field's key from `request` to
  `order_request`, and no other group field holds either key
- **AND** a step view holds a note naming `request`
- **THEN** the note names `order_request`

#### Scenario: A nested group renames the same way

- **WHEN** the developer renames a group field that sits inside another group
- **THEN** its direct children's entries name the new key
- **AND** its own entry still names the outer group's key

#### Scenario: A rename leaves another group's entries alone

- **WHEN** the developer renames one of a draft's two group fields
- **THEN** the entries naming the other group keep their old key

#### Scenario: A cleared key keeps the note until the key returns

- **WHEN** a step view carries the card of a group keyed `g`, a member and a
  note naming `g`
- **AND** the developer clears that key and commits it
- **THEN** the member's entry has no `group`, and the note still names `g`
- **AND** no entry in the view carries an empty `group`
- **AND** once the developer types `g` again and commits it, the member's
  entry and the note name `g`

#### Scenario: A key another group holds leaves every note where it stands

- **WHEN** a step view holds a note naming group `g`'s key and a note naming
  group `h`'s key
- **AND** the developer changes `g`'s key to `h` and commits it
- **THEN** the first note still names `g`, and the second still names `h`

#### Scenario: An old key two groups share keeps its note

- **WHEN** two group fields both hold the key `dup`
- **AND** a step view carries a member of the first group and a note naming
  `dup`
- **AND** the developer changes the first group's key to `unique` and commits
  it
- **THEN** the member's entry names `unique`
- **AND** the note still names `dup`

#### Scenario: A cleared key gives a root group's members its card's tab

- **WHEN** a tabbed step view carries a group's card and two members on its
  second tab
- **AND** the developer clears that group's key
- **THEN** both members' entries name the second tab and have no `group`

#### Scenario: A cleared key on a nested group gives its members the outer card's tab

- **WHEN** a tabbed step view carries an outer group's card on its second tab
- **AND** an inner group's card and its member sit inside that card
- **AND** the developer clears the inner group's key
- **THEN** the member's entry names the second tab

#### Scenario: A group's first key takes the tab off its children's entries

- **WHEN** a tabbed step view carries a key-less group's card and its child
  field, each naming a tab
- **AND** the developer gives the group its first key
- **THEN** the child's entry names that key and has no `tab`

#### Scenario: A form without tabs gains no tab from a cleared key

- **WHEN** a step view declaring no tabs carries a group's card and a member
- **AND** the developer clears that group's key
- **THEN** the member's entry has no `tab`

#### Scenario: A group's first key brings its card to a form lacking it

- **WHEN** a step view carries a key-less group's child field and lacks the
  group's card
- **AND** the developer gives the group its first key
- **THEN** that view carries the group's card immediately before the child's
  entry

#### Scenario: A first key's card takes the first child's tab

- **WHEN** a tabbed step view carries two children of a key-less group, on
  different tabs
- **AND** that view lacks the group's card
- **AND** the developer gives the group its first key
- **THEN** the placed card names the tab of the child that comes first in the
  view
- **AND** both children sit inside it, with no `tab` of their own

#### Scenario: A first key on a nested group brings the whole chain

- **WHEN** a key-less group sits inside a keyed group in the catalog
- **AND** a step view carries the inner group's child field and neither card
- **AND** the developer gives the inner group its first key
- **THEN** that view carries the outer card, then the inner card naming the
  outer key, then the child's entry

#### Scenario: A first key places no second card

- **WHEN** a step view already carries a key-less group's card and its child
- **AND** the developer gives the group its first key
- **THEN** that view still carries exactly one card for that group

### Requirement: Removing a field that reaches past the field catalog confirms first

A removed field is the field an author removes on the Fields tab, or any field
inside it. A removal reaches past the field catalog when a removed field meets
any of these conditions:

- a step's view carries an entry naming it
- it is a group that holds a field
- an action output or a subprocess output mapping writes it
- the contract lists it as an input field or an output field
- another field's column mapping targets it
- a CEL expression the removal keeps reads its key
- a plugin's `config` names its id

Remove field SHALL remove a field with no such reach at once, with no dialog.
A removal with reach SHALL first confirm in a modal dialog of the studio's own.
It SHALL NOT use the browser's `confirm()` prompt.

The dialog SHALL take the treatment `studio-publish` fixes for the publish
dialog. That means the native `dialog` element opened with `showModal()`, an
accessible name through `aria-labelledby`, and a platform cancel read as a
decline. The studio SHALL place the initial focus on the declining control
itself. The confirming control SHALL NOT hold it, since the studio has no undo.
The dialog SHALL render from compiled component styles.

Declining SHALL leave the draft untouched. Focus SHALL then return to Remove
field.

#### Scenario: A field no step shows and nothing names leaves at once

- **WHEN** the author presses Remove field on a field that has no reach
- **THEN** the field leaves the field catalog
- **AND** no dialog opens

#### Scenario: A field whose own rule reads its key leaves at once

- **WHEN** no step shows a field, and only its own `validation.rule` reads its
  key
- **AND** the author presses Remove field on that field
- **THEN** the field leaves the field catalog
- **AND** no dialog opens

#### Scenario: A field on four steps asks first

- **WHEN** four step views in the IT Offboarding draft carry "Access Excel
  updated or prepared"
- **AND** the author presses Remove field on that field
- **THEN** a modal dialog opens
- **AND** the draft still carries the field and its four view entries

#### Scenario: The confirming control never holds the opening focus

- **WHEN** the removal dialog opens
- **THEN** the declining control holds the focus
- **AND** the confirming control does not hold it

#### Scenario: Declining keeps the draft and the focus place

- **WHEN** the author cancels the removal dialog, or dismisses it with Escape
- **THEN** the draft stays unchanged
- **AND** Remove field holds the focus again

### Requirement: The removal dialog names each kind of reach

The heading SHALL name the removed field by its label, and say so for a group. The facts SHALL name, in the author's words, each place the removal reaches, one row per kind. A kind it does not carry SHALL print no row. No key, id or CEL source SHALL print, except a data source's name in the settings row, its only name.

The first kinds are the fields inside it, the steps asking for it and what writes it. The process's inputs and outputs follow. The last kinds are the fields filling it in, what reads it and the settings naming it.

#### Scenario: A group names the fields inside it and its steps

- **WHEN** the author presses Remove field on the group "Processing (Fabrikam)" in the IT Offboarding draft
- **THEN** the dialog's heading says the removal takes a group
- **AND** its facts hold the 18 fields inside and the 10 steps, by name

#### Scenario: Only the kinds a removal carries appear

- **WHEN** the author presses Remove field on "Booking Status" in the Expense Approval draft
- **THEN** the facts name 2 steps, what writes it, one input or output list and the 2 places reading it
- **AND** the facts lack a "Filled in from" row and a settings row

#### Scenario: A place that reads the field names its place

- **WHEN** a way out named "Approve" on the step "Review" leads to "Book" and reads the field
- **THEN** the "Read by" row prints "On Review: way out Approve → Book"
- **AND** the dialog prints no CEL

#### Scenario: A note says a kept reference stays

- **WHEN** something the removal keeps reads the field or names it in a setting
- **THEN** a note says it stays as written and asks the author to check it before publishing

### Requirement: Removing a field clears its view, output, contract and mapping references in one draft change

A removal SHALL take every removed field from the field catalog. The same
draft change SHALL remove every reference outside a plugin `config` that names
a removed field's id:

- every view entry whose `ref` names it, on every step
- every action output entry that targets it, in each of the five action
  positions
- every subprocess output mapping entry keyed by it
- every contract `inputFields` and `outputFields` entry naming it
- every column mapping entry that targets it

Once a group has left, its key names nothing, unless the key is empty or
another group field holds it. The same draft change SHALL also remove every
view entry and note whose `group` names a key that now names nothing. An
emptied action output map or column mapping SHALL leave the draft too. A
subprocess output mapping stays as an empty map, since the definition contract
requires that key.

The removed fields, and the entries the removal takes out, leave with the CEL
expressions they hold. Outside those, the removal SHALL keep every CEL
expression and plugin `config` as it stands. A guard that reads a removed key
keeps its text, and the checks rail reports it. No part of the removal SHALL
land in a separate draft change. A reader between two writes would see a
catalog and references that disagree.

#### Scenario: A removed group keeps another group's entries

- **WHEN** two group fields in a draft hold the key `dup`
- **AND** the author confirms the removal of the first
- **THEN** the second group's card, its members and every note naming `dup`
  stay in place

#### Scenario: A removed field leaves every step view

- **WHEN** the author confirms the removal of "Access Excel updated or
  prepared" in the IT Offboarding draft
- **THEN** no step view carries an entry naming that field
- **AND** the checks rail reports no view check for it

#### Scenario: A removed group takes its members and notes along

- **WHEN** a step view carries a group's card, two field members and one note
  inside it
- **AND** the author confirms the removal of that group
- **THEN** that step view carries neither the card nor its three members
- **AND** every other entry on that step keeps its place

#### Scenario: A writing action stays on its step

- **WHEN** the author confirms the removal of "Booking Status" in the Expense
  Approval draft
- **THEN** the action on Book no longer writes that field
- **AND** the action stays on its step

#### Scenario: The contract stops listing the field

- **WHEN** the author confirms the removal of a field the contract lists as an
  output field
- **THEN** the contract's `outputFields` no longer name that field's id

#### Scenario: An emptied column mapping leaves the draft

- **WHEN** the author confirms the removal of the one field a column mapping
  targets
- **THEN** the mapping field has no `columnMapping` key

#### Scenario: A guard that reads the key keeps its text

- **WHEN** the author confirms the removal of "Booking Status" in the Expense
  Approval draft
- **THEN** the guard on the path from Book to Booked still reads
  `data.booking_status == 'booked'`
- **AND** the checks rail reports that guard's unknown key

### Requirement: A removal on the Fields tab moves focus to the next rail entry and announces itself

After a removal, keyboard focus SHALL land on the entity rail entry of the
field the tab selects next. The tab selects that field by its neighbour rule.
When the last field leaves the catalog, focus SHALL land on the control that
adds the first field.

The tab SHALL announce each removal through its live region. The announcement
SHALL name the removed field by its label. A group's announcement SHALL also
state how many fields left with it, when any did. A declined dialog SHALL
announce nothing.

#### Scenario: Focus lands on the rail entry the tab selects next

- **WHEN** the author confirms the removal of a field that has a next sibling
- **THEN** that sibling's rail entry holds keyboard focus

#### Scenario: Removing the last field focuses the first-field control

- **WHEN** the author removes the only field the catalog holds
- **THEN** the control that adds the first field holds keyboard focus

#### Scenario: The tab announces the removed field

- **WHEN** the author confirms the removal of "Booking Status"
- **THEN** the tab's live region names "Booking Status" as removed

#### Scenario: A group's announcement counts the fields that left

- **WHEN** the author confirms the removal of the group "Processing (Fabrikam)"
- **THEN** the tab's live region names the group and states 18 fields

### Requirement: The studio area's bare screens cap their content column at 80rem

Every studio-area screen that is not the process surface SHALL center its
content in a column capped at 80rem. This covers Processes, Templates,
Tools, Versions, the Player, and the rest. The process surface itself,
the edit screen's eleven-tab body, has no cap of its own. It is exempt from
this requirement, per its existing, unchanged layout.

#### Scenario: A wide viewport still keeps a bare studio screen's column capped

- **WHEN** a developer opens a bare studio screen, not the process surface,
  on a viewport wider than 80rem
- **THEN** the screen's content column renders at 80rem, centered in the
  available width

#### Scenario: The process surface stays uncapped

- **WHEN** a developer opens the process surface on any viewport width
- **THEN** its tab row and body fill the viewport width, unaffected by this
  requirement

### Requirement: A process's Access surface manages its Developer, Owner and Reader lists

The process surface's Settings tab SHALL offer an Access view. It opens for
an actor listed as the process's Developer or its Owner. This requirement
calls that view the Access surface. The view SHALL also carry the link to the admin
area's assignment groups for this process. That listing follows the `process-access-roles`
capability. The surface SHALL render that process's Developer, Owner and
Reader lists, each as users and groups.

Reaching the edit screen at all still needs `requireAuthoring` and that
process's Developer list, or `ADMIN_ROLE`, per `process-drafts`. An Owner
holding neither cannot open this screen, so cannot reach this surface
either. `process-access-roles`'s own deferred non-studio surface is what
such an Owner needs instead.

A Developer SHALL add and delete entries on the Developer list and on the
Owner list from this surface. An Owner SHALL add and delete entries on the
Reader list from this surface. Neither role SHALL see a control for the
other's list. The server enforces every write authoritatively, per
`process-access-roles`.

An actor reaching the edit screen through `ADMIN_ROLE` alone SHALL also
reach the Access surface. It SHALL offer every control this requirement
names, regardless of that actor's own Developer or Owner entry.

#### Scenario: A Developer manages Developer and Owner entries

- **WHEN** an actor listed as a process's Developer opens its Access surface
- **THEN** the surface offers adding and deleting entries on the Developer
  list and on the Owner list

#### Scenario: An Owner manages the Reader list

- **WHEN** an actor listed as a process's Owner opens its Access surface
- **THEN** the surface offers adding and deleting entries on the Reader list

#### Scenario: A Developer holding no Owner entry sees no Reader control

- **WHEN** an actor listed as a process's Developer, but not its Owner,
  opens its Access surface
- **THEN** the surface offers no control over the Reader list

#### Scenario: An admin reaches the Access surface unconditionally

- **WHEN** an actor holding `ADMIN_ROLE`, with no Developer or Owner entry
  of their own, opens a process's Access surface
- **THEN** the surface offers every control this requirement names

### Requirement: The contract editor stores an outcome trimmed

The contract editor SHALL store a new outcome without leading or trailing white
space. It SHALL compare the trimmed text against the declared outcomes, so
`approved` and ` approved ` count as one outcome. An outcome that trims to
nothing SHALL add nothing.

A parent guard compares `child.outcome` to the stored string exactly. Storing
the text as typed would make the guard never match.

#### Scenario: Adding an outcome typed with spaces

- **WHEN** an author types ` approved ` and presses Add
- **THEN** `contract.outcomes` holds `approved`

#### Scenario: Adding an outcome that already exists

- **WHEN** `contract.outcomes` holds `approved` and the author adds ` approved `
- **THEN** `contract.outcomes` still holds one `approved`

### Requirement: Removing a data source that fields use confirms first

A data source is in use when at least one field names its id in `dataSource`. Remove data source SHALL remove an unused source at once, with no dialog. A source in use SHALL first confirm in a modal dialog of the studio's own. The browser's `confirm()` prompt SHALL NOT serve. The dialog SHALL take the treatment of the field removal dialog. Cancel SHALL hold the initial focus.

#### Scenario: An unused source leaves at once

- **WHEN** no field names the data source `countries`
- **AND** the author presses Remove data source
- **THEN** the data source leaves the draft
- **AND** no dialog opens

#### Scenario: A source in use asks first

- **WHEN** three fields name the data source `countries`
- **AND** the author presses Remove data source
- **THEN** a modal dialog opens and the draft still holds the source
- **AND** Cancel holds the focus

#### Scenario: Declining keeps the draft

- **WHEN** the author cancels the dialog, or dismisses it with Escape
- **THEN** the draft stays unchanged
- **AND** Remove data source holds the focus again

### Requirement: The data source removal dialog counts what it clears

The heading SHALL name the data source by its name. Its facts SHALL state the count of fields that name the source, at every depth. They SHALL state the count of column mapping entries those fields carry. They SHALL print no row for a count of zero. The dialog SHALL name no field.

#### Scenario: The facts count fields and mappings

- **WHEN** three fields name `countries` and one of them carries a column mapping
- **AND** the author presses Remove data source
- **THEN** the facts state 3 fields and 1 column mapping

#### Scenario: A zero count prints no row

- **WHEN** two fields name `countries` and none carries a column mapping
- **AND** the author presses Remove data source
- **THEN** the facts state 2 fields
- **AND** the facts have no column mapping row

### Requirement: Removing a data source clears its field references in one draft change

Confirming SHALL remove the data source from the draft. In the same draft change it SHALL remove `dataSource` from every field that named the source. It SHALL also remove `columnMapping` from each of those fields. No field SHALL keep an id that resolves to nothing. The Checks tab SHALL report no unresolved `dataSource` for the removed source.

#### Scenario: References leave with the source

- **WHEN** the author confirms the removal of `countries`, which three fields named
- **THEN** the draft has no data source `countries`
- **AND** none of the three fields holds `dataSource` or `columnMapping`

#### Scenario: Other fields stay as they are

- **WHEN** the author confirms that removal
- **THEN** a field that names another data source keeps its `dataSource`

#### Scenario: The Checks tab reports nothing for the removed source

- **WHEN** the author confirms the removal
- **THEN** the Checks tab lists no unresolved `dataSource` finding

### Requirement: A removal moves focus to the rail

After a removal, keyboard focus SHALL land on the rail row that becomes current. An empty rail SHALL hand focus to its first add control. Focus SHALL NOT stay on a control that now removes a neighbour.

#### Scenario: Removing a step hands focus to the steps rail

- **WHEN** the author presses Remove this step on step 2 of 4
- **THEN** the steps rail row of the step that becomes current holds the focus

#### Scenario: Removing the last data source hands focus to Add

- **WHEN** the author removes the only data source
- **THEN** the Add data source control holds the focus

### Requirement: A hidden tab body that derives from the whole draft shows its last visible draft

The field matrix view SHALL stay mounted while it is hidden. A hidden view
SHALL draw the draft as it stood when the view was last visible. The commit
that reveals the view SHALL draw the live draft.

Hiding SHALL discard no state. A selected matrix cell SHALL survive the switch
away and back.

#### Scenario: Typing on the Fields tab does not redraw the hidden matrix

- **WHEN** the Catalog view is open and the author types a character into a
  field's label
- **THEN** the field matrix view does not re-render, and it keeps the draft
  it last drew

#### Scenario: Revealing the matrix draws the live draft

- **WHEN** the author changes a field's label on the Catalog view and then
  opens Where fields appear
- **THEN** the matrix prints the new label in the commit that reveals it

#### Scenario: A selected cell survives a round trip

- **WHEN** the author selects a matrix cell, opens another tab, changes the
  draft there and returns to the matrix view
- **THEN** the same cell stays selected. The matrix prints the changed draft.

### Requirement: The form editor and the player load when their screen opens

The form editor screen and the player screen SHALL each load through a dynamic
import. The build emits each as its own chunk. Opening the process surface
SHALL NOT request either chunk. Opening a step's form SHALL request the first, and opening the player the
second. A loading state SHALL stand in until the chunk arrives. The surface
SHALL keep the draft it holds.

#### Scenario: The process surface does not download the form editor

- **WHEN** an author opens a draft's process surface on the Map tab
- **THEN** the browser does not request the form editor's chunk

#### Scenario: Opening a form loads the form editor

- **WHEN** the author opens a step's form from the Forms tab
- **THEN** the browser requests the form editor's chunk, and the form editor
  renders once the chunk arrives

#### Scenario: Opening the player loads the player

- **WHEN** the author opens the player for a draft
- **THEN** the browser requests the player's chunk, and the player renders once
  the chunk arrives

### Requirement: Creating a template over an existing key asks first

The templates screen SHALL ask for a confirmation before a create whose key
matches a template in the loaded list. The engine replaces a template that
has the same key, and a template keeps no earlier version. A confirmation
SHALL let the create go ahead. A cancel SHALL send no request and SHALL keep
the typed key and the chosen source in the form.

A create with a key the list does not hold SHALL NOT ask.

#### Scenario: A create over an existing key asks before the request

- **WHEN** a curator types the key `approval`, which the list already holds,
  and presses Create
- **THEN** the screen asks for a confirmation before it calls the engine

#### Scenario: A cancelled replacement sends nothing

- **WHEN** the curator cancels that confirmation
- **THEN** the screen sends no request and the stored template stays as it
  was
- **AND** the form keeps the key and the source

#### Scenario: A new key creates without a prompt

- **WHEN** a curator types a key the list does not hold and presses Create
- **THEN** the screen creates the template and asks nothing

### Requirement: The studio's own text states that it reads in English

The studio catalog reads in English whatever the interface language. The
studio area SHALL therefore state that its text reads in English. Its screens
and its area nav SHALL sit inside regions that carry `lang="en"`. The shell's
header parts around them SHALL keep the interface language: the register tab
and the account menu.

#### Scenario: A studio screen reads as English under a German interface

- **WHEN** the interface language is `de` and any studio screen shows
- **THEN** the screen's nearest ancestor with a `lang` attribute carries
  `lang="en"`
- **AND** the account menu's nearest such ancestor carries `lang="de"`

#### Scenario: The studio's area nav reads as English

- **WHEN** the interface language is `de` and the studio area shows
- **THEN** the area nav carries `lang="en"`

#### Scenario: A studio dialog reads as English

- **WHEN** the interface language is `de` and a studio dialog opens
- **THEN** the dialog's nearest ancestor with a `lang` attribute carries
  `lang="en"`

### Requirement: A stored draft that fails the shape check opens a repair screen

The studio SHALL run the shared draft shape check on the stored body of
each draft it loads. A body with any issue SHALL NOT reach the editor. A repair
screen SHALL stand in place of the process surface, at the same address. It
holds a back control, a banner, the issue list and a JSON input. The input
holds the stored body, pretty-printed. Each issue line prints its path in the
mono face, then what is wrong.

#### Scenario: A draft with steps typed as an object opens the repair screen

- **WHEN** the developer opens a draft whose stored `workflow.steps` is an
  object
- **THEN** the repair screen appears and the process surface does not
- **AND** the issue list names `workflow.steps`
- **AND** the input holds the stored body

#### Scenario: A well-shaped draft opens the process surface

- **WHEN** the developer opens a draft whose stored body passes the check
- **THEN** the process surface appears and no repair screen does

### Requirement: The repair screen saves a repaired body and opens it

Apply SHALL check the input's text with the same check. A failing text SHALL
replace the issue list and SHALL announce the count of remaining issues. A
passing text SHALL save with the stored revision and layout. An empty text SHALL
NOT save.

On success the process surface SHALL open on the saved draft, with nothing
unsaved. A 409 SHALL print the conflict sentence with Reload. A 401 SHALL end
the session. Any other refusal SHALL print its reason and keep the text.

#### Scenario: A repaired body opens the process surface

- **WHEN** the developer edits `"steps": {}` into `"steps": []` and clicks Apply
- **THEN** the studio saves the body
- **AND** the process surface opens with nothing unsaved on its state line

#### Scenario: A text that still fails keeps the repair screen

- **WHEN** the developer clicks Apply on a text that still holds a malformed
  container
- **THEN** no save request goes out
- **AND** the issue list shows the remaining issues

#### Scenario: An empty text does not save

- **WHEN** the developer clears the input and clicks Apply
- **THEN** no save request goes out
- **AND** the issue list asks for the definition

#### Scenario: A conflict on Apply offers Reload

- **WHEN** Apply's save answers 409
- **THEN** the repair screen prints the conflict sentence with Reload

### Requirement: The repair screen discards the draft after confirmation

The repair screen SHALL offer Discard draft. It SHALL confirm in the same modal
dialog the header bar's `⋮` menu opens. Every close SHALL return the focus to
Discard draft. A confirmed
discard SHALL delete any kept copy and return to the process list. Back to processes SHALL leave the
draft as the server holds it.

#### Scenario: Discarding a malformed draft returns to the process list

- **WHEN** the developer clicks Discard draft on the repair screen and confirms
- **THEN** the studio deletes the draft and shows the process list

#### Scenario: Declining the discard keeps the repair screen

- **WHEN** the developer clicks Discard draft and declines
- **THEN** the repair screen stays, and no request goes out

### Requirement: A reload or a save point restore that fetches a malformed draft opens the repair screen

A conflict reload and a save point restore SHALL check the fetched body with
the shared draft shape check. They SHALL run it before the editor takes the
body. A body with any issue
SHALL NOT reach the editor. The studio SHALL switch to the repair screen
over that fetched record.

#### Scenario: A reload of a malformed draft opens the repair screen

- **WHEN** a save answers 409 and the developer chooses Reload
- **AND** the stored body fails the check
- **THEN** the repair screen appears over the fetched body

#### Scenario: A save point restore of a malformed body opens the repair screen

- **WHEN** the developer restores a save point whose body fails the check
- **THEN** the repair screen appears over the restored body

### Requirement: A kept copy that fails the shape check offers only its discard

The studio SHALL run the shared draft shape check on each kept copy of
unsaved work it finds. The restore notice SHALL still stand for a copy with any
issue. The notice SHALL then say that the studio cannot restore
the copy. It SHALL offer only "Discard them".

#### Scenario: The studio refuses to restore a damaged copy

- **WHEN** the actor opens a draft whose kept copy holds `"steps": {}`
- **THEN** the restore notice says that the studio cannot restore the copy
- **AND** it offers "Discard them" and no restore control

### Requirement: The repair screen shares the JSON surface's issue list and input

The repair screen SHALL list its issues in the issue list the JSON surface uses,
above its input. Its rows SHALL read in the author's words, and each path SHALL
select its place in the text. The list SHALL stay after an edit with the same
line. The input SHALL grow with its text as the JSON surface's does. The count
sentence SHALL lead the list. On open the count SHALL stand outside any live
region, so only the banner announces.

#### Scenario: The repair screen words its issues

- **WHEN** the developer opens a draft whose stored `workflow.steps` is an
  object
- **THEN** the row prints `workflow.steps`, then "This needs a list in square
  brackets: [ ]."

#### Scenario: A path press on the repair screen selects the key

- **WHEN** the developer presses `workflow.steps` on the repair screen
- **THEN** the input has the focus and its selection covers `"steps"`

#### Scenario: An empty text reads in words

- **WHEN** the developer clears the input and presses Apply
- **THEN** the list holds one row reading "Enter the definition to save."

### Requirement: A choice rename says how many comparisons it updated

A choice rename that moves comparisons SHALL show its count in the rewrite
line under the field's label. A "Stored value" commit SHALL do the same. It SHALL use the key change's sentences: "Updated
1 condition." and "Updated {count} conditions." One expression counts once.

A rename or commit that moves no comparison and adopts none SHALL leave the
line as it stands.

#### Scenario: A rename that moves two guards says so

- **WHEN** two guards compare `data.status` with `"in_review"`
- **AND** the developer renames the choice `in_review` "Under review"
- **THEN** the sentence under the label reads "Updated 2 conditions."

### Requirement: A choice's stored value input commits on blur or Enter

The Developer view's "Stored value" input SHALL hold the typed text locally.
It SHALL commit the text on blur or Enter, in one write. Typing SHALL write nothing
before the commit. A commit of the value the choice already stores SHALL
write nothing. Escape SHALL drop the typed text and show the stored value
again, writing nothing.

#### Scenario: Typing a stored value writes nothing until blur

- **WHEN** the developer types `opened` into the "Stored value" input of the
  choice `open`, one character at a time
- **THEN** the draft still holds `open` after each character
- **AND** after the input loses focus, the draft holds `opened`

#### Scenario: Comparisons move once, to the committed value

- **WHEN** a guard reads `data.status == "open"`
- **AND** the developer clears the choice's "Stored value" input, types
  `opened` and presses Enter
- **THEN** the guard reads `data.status == "opened"`

#### Scenario: Escape puts the stored value back

- **WHEN** the developer types `other` into the "Stored value" input of the
  choice `open`
- **AND** the developer presses Escape
- **THEN** the input reads `open`
- **AND** the draft still holds `open`

### Requirement: A stored value commit carries its comparisons

A "Stored value" commit SHALL move the value and carry its comparisons
along. The commit SHALL also move a value a published version holds. A
comparison stays where the `studio-condition-builder` requirement "A value
move leaves comparisons another holder may own" keeps it.

#### Scenario: A hand commit of a published value moves its comparisons

- **WHEN** the draft's base version holds the choice `open`
- **AND** a guard reads `data.status == "open"`
- **AND** the developer commits `opened` in that choice's "Stored value" input
- **THEN** the option's value reads `opened`
- **AND** the guard reads `data.status == "opened"`

### Requirement: A derived choice value steps past an orphaned value

A derived choice value SHALL step past every value a comparison of the field
reads that no choice stores. The orphaned comparison SHALL stay as
written, and the check for a value no choice stores SHALL keep reporting it.

#### Scenario: Typing a name through an orphaned value leaves its guard

- **WHEN** a guard reads `data.status == "held"` and no choice stores `held`
- **AND** the developer adds a choice and types "Helder" as its name
- **THEN** the option's value reads `helder`
- **AND** the guard still reads `data.status == "held"`

#### Scenario: A name that derives an orphaned value takes a suffix

- **WHEN** a guard reads `data.status == "held"` and no choice stores `held`
- **AND** the developer adds a choice and names it "Held"
- **THEN** the option's value reads `held_2`

### Requirement: A hand value commit names the comparisons it adopts

A "Stored value" commit may write a value that comparisons of the field read
while no choice stored it. The rewrite line SHALL then add a
sentence after any rewrite sentence. One reads "1 condition already compared
with this value, so it now compares with the choice “{choice}”." More read
"{count} conditions already compared with this value, so they now compare with
the choice “{choice}”." The slot `{choice}` holds the committed choice's name.

#### Scenario: A commit onto an orphaned value says so

- **WHEN** two guards compare `data.status` with `"held"` and no choice
  stores `held`
- **AND** the developer commits `held` in the "Stored value" input of the
  choice "Held back"
- **THEN** the line under the label shows the adopt sentence for 2
  conditions, naming the choice “Held back”

### Requirement: The adopt count follows the inherit count's rules

The adopt count SHALL come from the draft before the write. It SHALL leave
out an expression the same commit rewrites. It SHALL stay 0 while another
field carries the field's key. A commit that adopts no comparison SHALL add
no such sentence. No dialog and no confirm SHALL stand in the way of the
commit.

#### Scenario: A commit onto a free value shows no adopt sentence

- **WHEN** no expression compares `data.status` with `"closed"`
- **AND** the developer commits `closed` in a choice's "Stored value" input
- **THEN** the line under the label shows only what a rewrite wrote

### Requirement: A hand key commit names the readers it inherits

A hand key commit may write a key that expressions already read while no
field carried it. The rewrite line SHALL then add a sentence after any
rewrite sentence. One reads "1 condition already read this key, so it now
reads this field." More read "{count} conditions already read this key, so
they now read this field." The rewrite count stays the count of rewritten
expressions.

#### Scenario: A key a removed field left behind says so

- **WHEN** two guards read `data.amount` and no field carries `amount`
- **AND** the author commits the key `amount` by hand for the field `total`
- **THEN** the line under the label reads "2 conditions already read this
  key, so they now read this field."

#### Scenario: A free key leaves the line without an inherit sentence

- **WHEN** no expression reads `data.total_cost`
- **AND** the author commits the key `total_cost` by hand
- **THEN** the line under the label shows only what a rewrite wrote

### Requirement: The inherit count comes from the draft before the write

The inherit count SHALL come from the draft before the write. It SHALL leave
out an expression the same commit rewrites. A group's commit SHALL name no
inherited reader. A commit that inherits no reader SHALL add no such
sentence. No dialog and no confirm SHALL stand in the way of the commit.

A write that rewrote, inherited or adopted at least one expression SHALL
replace both sentences. An absent count SHALL print no sentence.

#### Scenario: An inherit-only commit replaces an earlier count

- **WHEN** the line reads "Updated 3 conditions."
- **AND** the author commits a key that rewrites nothing and inherits 2
- **THEN** the line reads only "2 conditions already read this key, so they
  now read this field."

### Requirement: The Read by section names a field nothing writes

<!-- antislop: allow run-ons -->
<!-- The quoted catalog sentence stays verbatim. -->
The Read by section may list a row while no source writes the field. The
section SHALL then open with one warning sentence above its rows. It reads "No
step lets a person fill in this field, and nothing else fills it, so it stays
empty. A condition that waits for its value never opens."

The requirement "A field's writers are its form entries, its structural
sources and its default" lists them.

#### Scenario: A guard on a field no step asks for warns

- **WHEN** a guard reads `data.approved`
- **AND** no step places `approved` editable and no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: A field a step asks for raises no warning

- **WHEN** a guard reads `data.amount`
- **AND** the step "Submit", which has a manual way out, places `amount`
  editable
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A field nothing reads raises no warning

- **WHEN** no expression reads `data.notes` and nothing writes it
- **THEN** the Read by section reads "No condition reads this field." and no
  warning sentence

### Requirement: A field's writers are its form entries, its structural sources and its default

Six sources SHALL count as a writer of a field. A view entry counts on a step
with a manual path or on the initial step. It must place a field that is not
`technical`, editable, with neither `visible: false` nor `readonly: true`. An
action output, a subprocess output mapping, a column mapping and a contract
input count too. A `default`, literal or expression, counts, since the engine
seeds it at instance start.

#### Scenario: A read-only entry is no writer

- **WHEN** a guard reads `data.approved`
- **AND** the only step that places `approved` marks it read-only
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An action output is a writer

- **WHEN** a guard reads `data.approved` and an action's output writes it
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A default is a writer

- **WHEN** a guard reads `data.approved`
- **AND** the field carries a `default` and nothing else writes it
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A technical field's entry is no writer

- **WHEN** a guard reads `data.score`
- **AND** `score` is technical and a step places it visibly
- **AND** no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An entry on a step with no manual way out is no writer

- **WHEN** a guard reads `data.approved`
- **AND** the only step that places `approved` editable is not the initial
  step and has automatic ways out alone
- **AND** no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An editable entry on the initial step is a writer

- **WHEN** a guard reads `data.approved`
- **AND** the initial step has automatic ways out alone and places `approved`
  editable
- **AND** no structural source writes it
- **THEN** the Read by section of that field shows no warning

### Requirement: The process list's import feedback reads from the studio catalog

The process list SHALL read its file-read error, promotion-file validation refusals, and import success line from the studio catalog. None of those strings SHALL stand as a bare literal in `ProcessesScreen.tsx` or `promotionImportLogic.ts`. The import success line SHALL fill `{version}` and `{hash}` into one catalog template.

#### Scenario: Promotion-file validation errors reflect catalog overrides

- **WHEN** an operator sets studio overrides for `processList.importInvalidJson`, `processList.importNotObject`, `processList.importMissingProcessId`, or `processList.importMissingBody`
- **AND** `parsePromotionFile` parses an invalid promotion file
- **THEN** the returned refusal message matches the active override

#### Scenario: Import success line formats version and hash through the catalog

- **WHEN** an author confirms a promotion import and the server publishes a version
- **THEN** the process list formats the confirmation through `processList.importPublished` with the version number and 12-character hash prefix

#### Scenario: Unreadable file error reads from the catalog

- **WHEN** the browser fails to read a chosen promotion file
- **THEN** the process list reports `processList.importReadFailed` from the studio catalog

### Requirement: Non-Latin step labels derive an empty key without numeric suffixes

When a step label in the base locale derives an empty key, `nextStepKey` SHALL return `""` directly without calling `dedupeKey`. A sibling step carrying an empty key SHALL NOT cause the new step to receive `_2` or another numeric suffix. Hand-edited keys SHALL stay untouched.

#### Scenario: Non-Latin base-locale label stays empty beside an empty sibling key

- **WHEN** an author names a step `"审批"` in the base locale and a sibling step already carries key `""`
- **THEN** `nextStepKey` returns `""`
- **AND** it never returns `"_2"`

#### Scenario: Hand-edited key stays locked on a non-Latin rename

- **WHEN** a step has a hand-edited key `"review"` and its base-locale label changes to `"审批"`
- **THEN** `nextStepKey` returns `undefined` so the hand-edited key remains unchanged

### Requirement: An unsettled pending step input commits its typed name on unmount

When a pending step name input unmounts unsettled, `usePendingInput` SHALL evaluate the latest text under the focused blur rule. For non-empty trimmed text, the hook SHALL mark the input settled. It SHALL then call `onCommit` with the trimmed name and `"blur"`. Empty or settled inputs SHALL invoke nothing on unmount.

#### Scenario: Unmounting an unsettled input with typed text commits on blur

- **WHEN** an author types `"Review"` into a pending step input and the input unmounts without firing Enter, Esc, or blur
- **THEN** `usePendingInput` marks the input settled and calls `onCommit("Review", "blur")`

#### Scenario: Unmounting an empty or already settled input does nothing

- **WHEN** a pending step input unmounts while blank
- **THEN** `usePendingInput` does not invoke `onCommit`

#### Scenario: Unmounting an already settled input does nothing

- **WHEN** a pending step input unmounts after Enter, Esc, or blur already settled it
- **THEN** `usePendingInput` does not invoke `onCommit`

### Requirement: Saving a repaired draft advances a kept copy's revision

Repair saving a draft SHALL move any kept copy for that actor and process to
the saved revision. The kept copy SHALL keep its body and layout. When no kept
copy exists, repair SHALL write no copy.

#### Scenario: A kept copy follows the revision after draft repair

- **WHEN** a kept copy stands in tab storage at revision 3 for the signed-in actor and process
- **AND** the author repairs and saves a malformed draft at revision 5
- **THEN** the kept copy in tab storage carries revision 5 with its body and layout intact
- **AND** restoring that copy later saves against revision 5 with no false conflict

#### Scenario: Repair writes no copy when none stood

- **WHEN** no kept copy stands in tab storage for the signed-in actor and process
- **AND** the author repairs and saves a malformed draft
- **THEN** tab storage still has no copy for that actor and process

### Requirement: Studio specs and browser checks use canonical glossary vocabulary

Live `studio-app` and `studio-canvas` specs and `docs/browser-checks.md` SHALL use canonical terms from `.claude/rules/ui-glossary.md`. Active requirements, scenarios, and manual checklists SHALL omit retired UI names.

#### Scenario: Live studio specs contain no retired UI vocabulary

- **WHEN** the test suite scans `openspec/specs/studio-app/spec.md` and `openspec/specs/studio-canvas/spec.md`
- **THEN** zero retired UI names listed in `.claude/rules/ui-glossary.md` appear in either file

#### Scenario: Browser checks and step creation comments use canonical terms

- **WHEN** the test suite scans `docs/browser-checks.md` and `packages/web/src/areas/studio/draft/createStep.ts`
- **THEN** zero retired UI names listed in `.claude/rules/ui-glossary.md` appear in `docs/browser-checks.md`
- **AND** `packages/web/src/areas/studio/draft/createStep.ts` omits the retired palette label for canvas add controls
