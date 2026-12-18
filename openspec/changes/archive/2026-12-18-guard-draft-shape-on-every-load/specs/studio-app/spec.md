<!-- antislop: allow-file synonym-rotation passive-voice -->
<!-- Why: the MODIFIED blocks copy base wording, which carries both findings in the live spec. -->

## ADDED Requirements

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

## MODIFIED Requirements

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
