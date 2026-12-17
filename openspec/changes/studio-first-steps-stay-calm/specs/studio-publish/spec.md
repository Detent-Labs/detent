# Spec Delta

## ADDED Requirements

### Requirement: Publish renders unavailable without the publish permission

When the loaded draft reports that the caller may not publish, the studio SHALL
render Publish as unavailable. The `process-drafts` capability owns the field
that carries the report. It also owns the rule that the screen reads that field
rather than a role. The control SHALL stay rendered, outlined. It SHALL carry
`aria-disabled="true"`, stay reachable by keyboard and send no publish request.
This answer SHALL come before every other answer about Publish.

#### Scenario: A developer without the publish permission sees an unavailable control

- **WHEN** a draft loads with `canPublish: false`
- **THEN** the Publish control renders outlined, with `aria-disabled="true"`
- **AND** it is not removed from the screen
- **AND** activating it sends no publish request

#### Scenario: The permission reason wins over the missing step

- **WHEN** a draft loads with `canPublish: false` and no step
- **THEN** the visible reason names the publish permission alone

### Requirement: An unavailable Publish names the permission in visible text

Beside an unavailable Publish, the screen SHALL state a reason in visible text.
It SHALL say that the account lacks the publish permission for this process. The
text SHALL name the permission rather than a role. A scoped grant and the global
role pass the same gate.

A `title` attribute SHALL NOT be its only carrier. The control SHALL
reference the text through `aria-describedby`. The reason SHALL take the muted
tone.

#### Scenario: The unavailable control states its reason

- **WHEN** the Publish control renders unavailable for want of the publish
  permission
- **THEN** visible text beside it states that the account lacks the publish
  permission for this process
- **AND** the control references that text through `aria-describedby`
<!-- antislop: allow passive-voice -->
<!-- Fixed Gherkin THEN/AND grammar; the clause is structurally passive. -->
- **AND** the control still takes keyboard focus, so that reference is read

### Requirement: Publish takes the accent fill only when a press opens the dialog

Publish SHALL take the accent fill only for a permitted caller. The draft SHALL
also hold a step and no blocking check row. Every other state SHALL draw it
outlined. A draft with no step, or with a blocking row, SHALL NOT set
`aria-disabled` and SHALL NOT dim the control. A held-back check with no row
SHALL leave the fill, and a press there opens the dialog. A standing conflict
leaves the look as it is, and the conflict rule decides that press.

#### Scenario: A permitted actor sees an available control

- **WHEN** a draft loads with `canPublish: true`
- **AND** the draft holds at least one step and no blocking check row
- **THEN** the Publish control takes the accent fill, with no `aria-disabled`

#### Scenario: A held-back check alone leaves the fill

- **WHEN** a permitted caller opens a stepped draft with no check row, before
  the registry has loaded
- **THEN** Publish takes the accent fill
- **AND** a press opens the publish dialog
- **AND** the dialog prints no blocked warning

#### Scenario: A blocked draft draws Publish outlined at full strength

- **WHEN** a permitted caller opens a draft with one blocking check row
- **THEN** Publish draws outlined, with no `aria-disabled`
- **AND** its opacity reads 1

### Requirement: Publish on a draft with no step opens the Checks tab

A draft with no step yet SHALL draw Publish outlined, whatever its `canPublish`
reads, unless the permission answer comes first. Its visible reason SHALL say
that publishing needs a first step, in the muted tone. The control SHALL
reference that reason through `aria-describedby`. A press SHALL open the Checks
tab and move focus there. It SHALL send no publish request and open no dialog.

#### Scenario: A draft with no step draws Publish outlined and opens Checks

- **WHEN** a draft loads with `canPublish: true` and no step
- **THEN** the Publish control draws outlined, with no `aria-disabled`
- **AND** visible text beside it says that publishing needs a first step, in
  the muted tone
- **AND** the control references that text through `aria-describedby`
- **AND** activating it opens the Checks tab, sends no publish request and
  opens no dialog

#### Scenario: The first step changes the reason

- **WHEN** an author adds a first task step named "Review" to a named draft
  whose `canPublish` reads true
- **THEN** the reason reads "1 check blocks publishing", for the missing way
  out

### Requirement: The publish route stays gated whatever the screen draws

<!-- antislop: allow synonym-rotation -->
<!-- Why: "issue" names a validation entry; "error" names the engine's authorization error. -->
The client-side gate SHALL only decide what the screen draws and where a press
goes. The publish route SHALL stay gated server-side whatever the browser
decides, as this capability's routing requirement states. A client that skips
the check SHALL still receive the same authorization error.

#### Scenario: The frontend check is not the control

- **WHEN** a client that skipped the screen's check posts
  `POST /drafts/:processId/publish` for an actor the permission refuses
- **THEN** the engine still answers with the authorization error

## MODIFIED Requirements

### Requirement: Publish states a blocked draft's reason before the click

The loaded draft may report `canPublish: true` while the studio's own
validation finds one or more blocking check rows. In that case, the Publish
control SHALL stay operable, and SHALL draw outlined. The screen SHALL state in
visible text how many checks block publishing: "1 check blocks publishing", or
"3 checks block publishing". The count SHALL read the blocking rows alone.

That text SHALL render in flow, on the header bar's own row, ahead of the
action cluster. It SHALL NOT render beneath the control. It SHALL NOT cross
the header bar's own bottom border. A line that crosses that border reads as
a caption of the row below it. The border then reads as a strike through the
sentence.

Rendering it SHALL move no control in the header bar. An auto-margin pins the
action cluster's trailing edge, so the cluster grows leftward. The text SHALL
render inside that cluster, ahead of its controls. That placement is what
holds every control still.

The text SHALL wrap with the cluster it belongs to. The cluster SHALL keep
its own auto-margin at every width. A reason placed beside the cluster takes
that margin with it. The controls then strand at the row's leading edge, on
every width where the row wraps.

The control SHALL reference that text through `aria-describedby`, the same
pattern the permission-denied case already uses. That reference SHALL be the
whole binding. The reason renders elsewhere in the row, so no wrapper holds
the two together.

This case SHALL NOT set `aria-disabled`. A press SHALL open the Checks tab
and move focus there, with no dialog and no publish request.

The blocked reason SHALL take the refusal tone. It names an issue the draft
itself carries, the same fact the Checks count colors. The permission-denied
reason SHALL keep the muted tone. That one names an administrative fact about
the actor instead. Both SHALL keep one register, so the two refusals of one
control read alike.

Where the draft's issues are all advisory, or the draft is clear, this text
SHALL NOT render. The control then takes the accent fill.

A draft reporting `canPublish: false` SHALL keep rendering per "Publish
renders unavailable without the publish permission", whatever its issues.
That requirement's own reason renders in this same place. This requirement's
own text SHALL NOT also render there. A caller without the permission never
reaches this requirement's condition.

#### Scenario: A blocked-but-permitted draft warns before the click

- **WHEN** a draft loads with `canPublish: true` and one blocking issue
- **THEN** the Publish control draws outlined, with no `aria-disabled`
- **AND** the text "1 check blocks publishing" renders on the header bar's
  row, as the action cluster's leading item
- **AND** that text takes the refusal tone
- **AND** the control references that text through `aria-describedby`
- **AND** a press opens the Checks tab, with no dialog and no publish request

#### Scenario: The pre-click reason moves no control

- **WHEN** a change turns a clear draft into a blocked one
- **THEN** the reason text appears on the header bar's row
- **AND** Publish and every button beside it keep the position they held

#### Scenario: A wrapped row keeps its controls trailing-aligned

- **WHEN** the viewport narrows until the row wraps, with a reason
  rendered
- **THEN** the action cluster stays aligned to the row's trailing edge
- **AND** the reason wraps with that cluster

#### Scenario: An advisory-only draft shows no pre-click warning

- **WHEN** a draft loads with `canPublish: true` and only advisory issues
- **THEN** the Publish control renders exactly as it does for a clear draft,
  with the accent fill

#### Scenario: A permission-denied draft keeps its existing reason

- **WHEN** a draft loads with `canPublish: false`, whether or not it also
  carries a blocking issue
- **THEN** the control renders per "Publish renders unavailable without the
  publish permission"
- **AND** its reason renders in this requirement's own place, in the muted
  tone
- **AND** this requirement's own text does not also render

### Requirement: Publishing confirms in a modal dialog that names the version and its immutability

<!-- antislop: allow synonym-rotation trailing-negation -->
<!-- Why: a platform cancel is the dialog decline, and a tab stop is a focus position, two unrelated concepts. -->
The studio SHALL confirm a publish in a modal dialog of its own, not in the
browser's `confirm()` prompt. The dialog SHALL take the studio's one dialog
form. The Escape key and the backdrop come from the platform, and
`spa-accessibility` states the keyboard hold. The dialog SHALL carry an accessible
name through `aria-labelledby`. It SHALL treat a platform cancel as a
decline.

The dialog SHALL state, before the developer confirms:

- the process it will publish;
- the version the publish will mint;
- the number of open issues the draft carries;
- that a published version can never change, and that a correction needs a
  new version.

A closed Developer view in the dialog SHALL hold the process key, the process id
and the draft revision. None of the three SHALL print until it opens. Where the
draft holds more than one language, the dialog SHALL name each language with its
translation gap count.

<!-- "issue" names a validation entry; "error" elsewhere names the engine's authorization error. -->
<!-- antislop: allow synonym-rotation -->
The open issue count SHALL read the same `validation.issues[]` the area nav's
Checks control reads. One of those issues may block a publish. The dialog
SHALL then say the author cannot publish the draft yet, and that Checks marks
what to fix. It SHALL NOT say "the engine" or "somebody".

The stated version is the version the client expects. The engine assigns the
number, and the screen already reports the assigned version after a
successful publish. The dialog SHALL render a valid version label even when
nobody has published the draft before.

A publish SHALL NOT save first. Pressing Publish SHALL hurry a change that has
not landed. While that save runs, the confirm SHALL read "Saving…", carry
`aria-disabled="true"` and ignore a press, and Cancel SHALL stay usable. Declining
SHALL send no publish request.

A save that fails SHALL keep the dialog open, and the dialog SHALL print why inside
itself. While no save runs, its confirm SHALL read "Publish", keep
`aria-disabled="true"` and ignore a press. A conflict that save raises SHALL close
the dialog, and the conflict banner SHALL report it.

Publish pressed while a conflict stands SHALL open no dialog. The focus SHALL
move to the conflict banner's Reload control.

A publish that the engine refuses SHALL render its reason inside the open
dialog, and SHALL leave the dialog open. A modal dialog puts everything
behind it out of reach, so the developer cannot read a message back there.
Each located reason SHALL print as the sentence `studio-checks-rail` states for
it. The server's own text SHALL stand in a closed Developer view.

<!-- antislop: allow negation-habit -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
The dialog SHALL NOT open with its confirming control focused. The declining
control SHALL hold the initial focus instead. The studio carries no undo, and
this dialog guards an act the developer cannot reverse. A reflexive Enter on an
opening dialog would otherwise commit the act the dialog exists to question.

Opening a modal runs the platform's own focusing steps. Those steps fall to the
first focusable descendant when nothing claims the focus. So the studio SHALL
place that focus itself rather than rely on document order.

When the dialog closes, focus SHALL return to the control that opened it. The
header bar carries that control. This binds every close route. Those
are the declining control, the Escape key and a request that finished. A press
on the backdrop closes nothing. Focus otherwise drops to the document body, and the developer
restarts their traversal from the top of the screen.

#### Scenario: Publishing a clean draft confirms first

- **WHEN** the developer chooses Publish on a draft with no unsaved work
- **THEN** a modal dialog opens naming the process
- **AND** it names the expected version, the open issue count and the
  immutability rule
<!-- antislop: allow passive-voice -->
<!-- Fixed Gherkin THEN/AND grammar; the clause is structurally passive. -->
- **AND** no publish request is sent until the developer confirms

#### Scenario: The dialog names a first version for a never-published process

- **WHEN** that dialog opens for a process with no published version
- **THEN** it names version 1 as the expected version

#### Scenario: The same dialog covers an unsaved change

- **WHEN** the developer chooses Publish while unsaved work remains
- **THEN** the dialog opens and the waiting change saves at once
- **AND** the confirm reads "Saving…" and ignores a press until that save answers
- **AND** no second prompt appears between the save and the publish

#### Scenario: Declining publishes nothing

- **WHEN** the developer cancels that dialog, or dismisses it with Escape
<!-- antislop: allow passive-voice -->
<!-- Fixed Gherkin THEN/AND grammar; the clause is structurally passive. -->
- **THEN** no publish request leaves
- **AND** the draft keeps every change

#### Scenario: A refused publish reports inside the dialog

- **WHEN** the publish request fails
- **THEN** the dialog stays open and renders the reason inside itself
- **AND** a located reason reads as a sentence with no field path
- **AND** the server's text stands in a closed Developer view

#### Scenario: The dialog opens with the declining control focused

- **WHEN** the publish dialog opens
- **THEN** the declining control holds the focus
- **AND** the confirming control does not hold it

#### Scenario: Closing the dialog returns focus to the control that opened it

- **WHEN** the developer closes that dialog by any route
- **THEN** focus returns to the header bar's Publish control
- **AND** focus does not drop to the document body

#### Scenario: A blocking issue warns inside the dialog

- **WHEN** the publish dialog stands open on a draft with no blocking row
- **AND** the registry loads and its check finds one blocking issue
- **THEN** the dialog reads one open issue
- **AND** the dialog says the author cannot publish the draft yet
- **AND** no text in it reads "the engine" or "somebody"

#### Scenario: Machine values wait behind the Developer view

- **WHEN** the publish dialog opens
- **THEN** no key, process id or revision shows until its Developer view opens
- **AND** the open Developer view holds all three

#### Scenario: A draft in two languages names both

- **WHEN** the publish dialog opens on a draft holding `en` and `de`, with three
  `de` gaps
- **THEN** the dialog names `en` and `de`, with `de`'s three missing entries

#### Scenario: A draft in one language names none

- **WHEN** the publish dialog opens on a draft holding one language
- **THEN** the dialog prints no language fact

#### Scenario: A failed save stops the dialog

- **WHEN** an author presses Publish and the waiting change's save answers 500
- **THEN** the dialog stays open and prints "Detent cannot publish yet, because your latest changes have not saved. Cancel and press Try again."
- **AND** the confirm reads "Publish" with `aria-disabled="true"`, and a press sends no publish request
- **AND** Cancel returns the focus to Publish, and the banner reports the failed save

#### Scenario: A conflict during that save closes the dialog

- **WHEN** an author presses Publish and the waiting change's save answers 409
- **THEN** the dialog closes and the conflict banner stands

#### Scenario: A standing conflict sends Publish to Reload

- **WHEN** a conflict stands and an author presses Publish
- **THEN** no dialog opens and no request leaves
- **AND** the focus stands on the conflict banner's Reload

## REMOVED Requirements

### Requirement: The studio offers Publish only where the engine would admit it, and names the reason otherwise

**Reason**: One base scenario states the rule this change reverses. Its name is
"A draft with no step renders Publish unavailable". A MODIFIED block would have
to keep it.

**Migration**: Five ADDED requirements carry the rule in its new form. Every
other scenario moves to them by name, with one exception. "The first step makes
Publish available" becomes "The first step changes the reason".

- Publish renders unavailable without the publish permission
- An unavailable Publish names the permission in visible text
- Publish takes the accent fill only when a press opens the dialog
- Publish on a draft with no step opens the Checks tab
- The publish route stays gated whatever the screen draws
