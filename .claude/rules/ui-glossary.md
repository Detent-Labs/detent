---
paths:
  - "packages/web/**"
  - "packages/form-ui/**"
  - "openspec/**"
  - "docs/browser-checks.md"
  - "DESIGN.md"
---

# UI glossary: one word per thing

Each term below has one word. Never use a synonym (`CLAUDE.md` and `PRODUCT.md`
apply this to *operator* and *surface*; antislop's `synonym-rotation` enforces
it in prose).

## 1. Chrome: the parts of the screen

"Chrome" names the one header shared by every area (`src/shell/Chrome.tsx`).

### The shell

| Term | Names | Lives in |
|---|---|---|
| header | top of every area: register tab, area nav, account group; wraps when narrow | `Chrome.tsx` |
| register tab | open-area label at header's left edge; full rule in `design-language.md` | `Chrome.tsx` |
| area nav | open area's navigation buttons, right of register tab | `Chrome` `nav` prop |
| account group | identity span and account menu trigger, right-aligned in header | `Chrome.tsx` |
| account menu | popover opened by account group: profile, language, area switch, logout | `Chrome.tsx` |

The area switch lives in the account menu; `design-language.md` states how it
filters the actor's permitted set.

### The process surface

A draft opens on `EditScreen.tsx`: header bar, tab row, then one tab body.

| Term | Names | Lives in |
|---|---|---|
| process surface | the draft screen: tab row and body under it | `screens/EditScreen.tsx` |
| header bar | process-identity row: back control, name, state line, Test, Publish, `⋮` menu (no Save; draft autosaves). Check sentences sit below the row, inside the bar | `panels/ProcessHeaderBar.tsx` |
| state line | header bar's sole autosave status. Reads Unsaved changes (refusal tone), Saving…, Saved just now, Saved at a time, or Saved plus published version | `panels/ProcessHeaderBar.tsx` (`DraftStateLine`) |
| save point | named manual copy of the draft. Restoring saves replaced work as a second save point. Not a version. Publish keeps points; a discarded draft drops them. Never *snapshot*, *checkpoint*, *backup* | `panels/SavePointsPanel.tsx`, `src/engine/draft-save-points.ts` |
| restore notice | notice under header bar offering a tab-stored copy of unsaved work (kept on session end or Back). Shown over form editor too | `panels/RestoreNotice.tsx` |
| repair screen | replaces process surface when a stored draft fails shape check: issues list, raw body text, Apply | `screens/DraftRepairScreen.tsx` |
| tab row | row of six tabs over the body | `panels/ProcessTabRow.tsx` |
| edge fade | fade at a tab-row edge when more tabs lie past it | `panels/ProcessTabRow.tsx` |
| tab | one of six, in order: Map, Steps, Fields, Forms, Checks, Settings | `routing.ts` |
| sub-row | strip of a screen's views. Fields: Catalog, Where fields appear, Where values come from. Settings: Process, What it takes in and gives back, Access, Save points. Admin Users: Accounts, Password policy | `shell/SubRow.tsx` |
| structure surface | the six tab bodies together; alternative to JSON surface | `EditScreen.tsx`; gated by `structureActive`, a prop of `panels/ProcessHeaderBar.tsx` |
| JSON surface | raw definition view; alternative to structure surface. Any tab press leaves it. Fix prints its check sentence above input. Unapplied text counts as unsaved work (Unsaved changes; ways off ask first). A refused Apply lists its issues above input. Each issue's path is a button to its place | `panels/JsonView.tsx` |
| dialog | studio's sole modal form: heading, facts, notes, sticky footer with confirm and Cancel. Every studio confirmation, choice and preview stands in one | `panels/shared/StudioDialog.tsx` |

Routes: `/studio/processes/:id/edit/:tab`, optional view segment (e.g.
`/edit/fields/matrix`). All six tab bodies stay mounted via `hidden` to keep
half-typed state across switches. The form editor opens inside the origin tab's
panel (route carries `formStepId`). The origin body stays hidden beside it. Any
tab press leaves the editor. A hidden field matrix renders its last visible
draft and refreshes when revealed, avoiding cost while typing in Catalog.

Autosave runs via `useDraftToolbarActions` after a typing pause. After a failed
save, a banner offers Try again, the one save control. The *draft toolbar*
retired: `DraftToolbar.tsx` no longer mounts, and only the hook remains.

<!-- antislop: allow synonym-rotation -->
<!-- Why: "Discard draft" and the card's "Remove field" are two control labels the UI prints. -->
The `⋮` menu has two groups: Views (JSON surface, Versions, Player) and Draft
(Save points -> Settings Save points view, Discard draft).

The content-locale switcher ("Language you are editing") sits in Settings ->
Process; it edits *content locale* (authored text). The account menu switcher
controls *language* (UI locale). The header bar shows an "Editing" note linking
to Process only when content locale differs from base language.

Studio area nav has no draft control. Checks lives on the tab row below; its
count carries the severity color, nowhere duplicated.

Every other term below belongs to one tab.

| Term | Names | Lives in |
|---|---|---|
| Map tab | tab holding canvas bar and canvas (*Map tab* = tab; *canvas* = graph) | `screens/EditScreen.tsx` |
| canvas | graph surface where an author draws a process | `canvas/CanvasView.tsx` |
| canvas bar | row between tab row and canvas: add, reachability, selection controls | `canvas/CanvasBar.tsx` |
| way-out menu | popover `C` opens on a focused step: steps, then "A new step". An item adds a way out | `canvas/WayOutMenu.tsx` |
| docking point | one of 20 fixed points on a step border; starts a connect drag | `canvas/CanvasView.tsx`, `canvas/geometry.ts` |
| end handle | control at each end of a selected path; drags end to another docking point | `canvas/EndHandle.tsx` |
| steps rail | Steps tab left column: numbered rows in draft order | `panels/StepsRail.tsx` |
| grip | drag control trailing each steps rail row | `panels/StepsRail.tsx` (`GripVertical`) |
| rail filter | input at the steps rail's top that filters rows by label | `panels/StepsRail.tsx`, `panels/stepsRailFilter.ts` |
| kind mark | a rail row's icon plus its hidden words: first step, call or end | `panels/StepsRail.tsx` (`KindMark`) |
| pending step | unnamed step in foot or dashed node; outside draft until named | `draft/pendingStep.ts`, `panels/StepsRail.tsx`, `canvas/PendingStepNode.tsx` |
| step page | Steps tab right column for the selected step | `panels/StepPage.tsx` |
| masthead | step page top zone: step number, kind phrase, set-first control, name, kind picker, description, name check, unclaimed issues | `panels/StepPage.tsx` |
| section | one of six step-page subject groups, open one at a time | `panels/sectionsFor.ts` |
| section header | accordion button: chevron, name, one-line summary, mark | `panels/StepPage.tsx` |
| Developer view | disclosure over raw JSON, CEL or machine values. Sites: step page More (key, JSON), way-out row (key), change-list row, process-list row, form editor, condition/rule input. Also: check row, checks rail line, subprocess section, field card (More, Choices, default value, validation rule). The Process view, Publish dialog (+revision) and import preview (+source hash) hold key and process id | `panels/StepPage.tsx`, `panels/PathsPanel.tsx`, `panels/ChecksRail.tsx`, `panels/ChangeList.tsx`, `panels/ProcessSettingsPanel.tsx`, `panels/ProcessHeaderBar.tsx`, `screens/ProcessesScreen.tsx`, `panels/FieldCatalogPanel.tsx`, `screens/FormEditorScreen.tsx`, `panels/shared/ConditionInput.tsx`, `panels/shared/RuleInput.tsx`, `panels/shared/DefaultValueEditor.tsx`, `panels/SubprocessSpecEditor.tsx` |
| binding line | line under "Which version it calls" on a `latest-at-spawn` call. Names the version taken; "Call the newest version" and its result region follow. Never header bar's state line | `panels/SubprocessSpecEditor.tsx`, text from `panels/subprocessCall.ts` |
| sentence | prose reading a condition or check issue. Condition: under input rows, Read by place, or canvas way-out line (e.g. "Otherwise"). Check: check row and placement | `panels/shared/ConditionInput.tsx`, `panels/shared/conditionLogic.ts::readerSentence`, `canvas/mapWords.ts`, `draft/checkSentence.ts` |
| condition group | nested row (one level deep) inside a condition input; head states combiner. Bare *group* = form Group or group field | `panels/shared/ConditionBuilder.tsx` (`GroupRow`) |
| Read by section | field card section listing expressions reading the field, by place and sentence. A row with a place carries an Open command | `panels/FieldCatalogPanel.tsx`, `panels/readByRows.ts` |
| rewrite line | line under a field label counting conditions updated, inherited or adopted by a key change or rename | `panels/FieldCatalogPanel.tsx` |
| Fields views | Fields tab sub-row and bodies: Catalog, Where fields appear, Where values come from | `panels/FieldsTabViews.tsx` |
| entity rail | left column of Catalog and Where values come from: one row per entity | `panels/EntityTabs.tsx` |
| field catalog | Catalog view: entity rail and field card | `panels/FieldCatalogPanel.tsx` |
| field card | Catalog editor for the selected field. Sections: name line, Name and Description, Kind, Choices, Asked on, Read by, More. A group field adds Fields inside this group. Remove field closes it under hairline | `panels/FieldCatalogPanel.tsx` |
| card section | headed field-card block under Title heading and hairline (Kind has no hairline) | `panels/FieldCatalogPanel.tsx` (`CardSection`) |
| field matrix | Where fields appear view: grid of every field vs every step | `panels/FieldMatrixPanel.tsx`, `panels/FieldMatrixGrid.tsx` |
| Settings tab | process-wide settings in four views. Process holds base language, content-locale switcher, add-locale, cancellable, collaboration defaults, and Developer view (adds version and definition hash post-publish) | `panels/SettingsTab.tsx`, `panels/ProcessSettingsPanel.tsx` |
| data sources | Where values come from view over data source definitions | `panels/DataSourcesPanel.tsx`, mounted by `panels/EntityTabs.tsx::DataSourcesTab` inside `panels/FieldsTabViews.tsx` |
| contract | What it takes in and gives back view over `ProcessContract` (inputs, outputs, outcomes) | `panels/ContractPanel.tsx` inside `panels/SettingsTab.tsx` |
| change list | folded register of entity rows drawn over `describeChanges` in Publish dialog and Versions screen | `panels/ChangeList.tsx`, `panels/PublishChanges.tsx` |
| Forms tab | tab with one card per step declaring a view, plus legend above | `panels/FormsTab.tsx` |
| form card | bordered plate on Forms tab: kicker, heading, count, miniature | `panels/FormsTab.tsx` (`FormCard`), row data in `panels/formCardRows.ts` |
| form editor | step's form page inside origin tab panel (Steps, or Forms): breadcrumb, palette, form canvas, form preview | `screens/FormEditorScreen.tsx`, `screens/EditScreen.tsx` |
| breadcrumb | three-crumb path at form editor top: origin tab (button), step (button), Form (current) | `screens/FormEditorScreen.tsx` |
| form canvas | drop target arranging view entries into groups and tabs (bare *canvas* = graph above) | `screens/FormEditorScreen.tsx` |
| form preview | trailing pane of form editor (under canvas at ≤80rem), mounting participant renderer | `panels/FormPreview.tsx` |
| form tab strip | row of a step form's own tabs above form canvas (also inside `FieldForm`) | `panels/FormTabStrip.tsx` |
| checks rail | validation issue list grouped by subject; scroll box, no box or visible heading | `panels/ChecksRail.tsx` |
| check row | checks rail row: severity word, sentence, Fix, Developer view | `panels/ChecksRail.tsx` (`CheckRow`) |
| severity word | check row kicker: Must fix or Worth a look | `panels/ChecksRail.tsx` |
| Fix | secondary button on check row jumping to the owning place | `panels/ChecksRail.tsx` |
| Access view | Settings view for Developer, Owner and Reader access lists | `panels/AccessPanel.tsx` inside `panels/SettingsTab.tsx` |
| Save points view | Settings view (`/edit/settings/points`) for draft save points: name input, button, register with Restore and Remove | `panels/SavePointsPanel.tsx` inside `panels/SettingsTab.tsx` |

Developer view details: field card More holds key input and plugin envelope;
Choices holds stored values. Four open automatically on entry (else closed).
Condition/rule input opens on unparseable source. Default value opens on
expression default. Field card More and step More open on a key check. Refused
publish shows server text in a closed Developer view (Publish dialog and
banner).

Use *Group* for a form's group (Forms legend, form editor palette). Use
*section* for a step-page subject group, and *card section* for a field-card
block. The word *issue* names one validation result, whatever check raised
it. Its type is `EditorIssue` in `draft/issues.ts`, rendered by
`panels/shared/IssueList.tsx`. The structural banner names Checks, so it stands
on every tab except Checks.

**Developer** names three things here. For the studio's audience, say
*process author* (`PRODUCT.md`) instead. The access role `developer` is the
Access view's top standing, beside `owner` and `reader`. The Developer view
above is a third, unrelated meaning.

<!-- antislop: allow synonym-rotation -->
<!-- Why: retired words listed for the record; "Settings" names the tab. -->
**Retired terms:**
- The tab row, steps rail and step page replaced seven words. They are
  *ribbon*, *ribbon bar*, *bench*, *steps register*, *configuration pane*,
  *section register* and *process links*. The word *masthead* survives on the
  step page only. The step page uses an accordion, no tab row.
- Back control replaced: *screen nav*.
- Process surface / tab / entity rail replaced: *panels screen*, *panels screen
  header*, *index rail*, *open view*, *surface toggle*, *rail sublist*.
- The six-tab row retired six tabs: Paths, Field matrix, Data sources,
  Contract, Changes and Access. Paths became the step page's Ways out section.
  Changes became the change list in the Publish dialog and on Versions. The
  other four are views now. The Canvas tab became the Map tab.
- *Inspector* / inspector column -> *step page*.
- *Palette* -> form editor field list only (`screens/FormEditorScreen.tsx`,
  `draft/mintField.ts` `PALETTE_FIELD_KINDS`).

Code identifiers stay out of glossary scope (e.g. `styles.tabRow` in
`packages/form-ui/src/FieldForm.tsx:399`).

**inert** has two literal HTML readings. `data-inert` marks field-matrix step
columns with no view (state). The HTML `inert` attribute sits on field-catalog
and form-editor preview containers (blocks input and screen readers).

Field matrix splits into `FieldMatrixGrid` (headers, cells, keyboard model, bulk
badges) and wrapper `FieldMatrixPanel` (toolbar, legend, sets `showBulkBadges`
at `FieldMatrixGrid.tsx:481`, `:514`). Only the wrapper mounts the grid.

### The player

Drives one real instance via the Runtime API Layer, the same one a
participant's Task screen drives. What an author previews here is what a
participant gets. Top to bottom: instance access, then two panes once an
instance is open.

| Term | Names | Lives in |
|---|---|---|
| player | routed preview screen driving one instance | `screens/PlayerScreen.tsx` |
| instance access | `<fieldset>` above panes: two start buttons, or open by id | `PlayerScreen.tsx` |
| form pane | left pane: status line, step form, claim controls, path buttons | `PlayerScreen.tsx` |
| step form | field-by-field renderer shared by player, form preview and Task screen | `FieldForm`, `packages/form-ui` |
| path buttons | manual-path submit controls below step form | `PathButtons`, `packages/form-ui` |
| record pane | right pane: merged transition/event history (`describeRecordElement`, shared with admin instance detail) | `PlayerScreen.tsx` |

### Outside the process surface

Studio: process list (`screens/ProcessesScreen.tsx`), Versions
(`screens/VersionsScreen.tsx`), migration plan
(`screens/MigrationPlanScreen.tsx`), Tools (`screens/ToolsScreen.tsx`),
Templates (`screens/TemplatesScreen.tsx`). Elsewhere: Task screen
(`app/screens/TaskScreen.tsx`, participant), instance detail
(`admin/screens/InstanceScreen.tsx`, operator), profile page
(`shell/ProfilePage.tsx`, no area; opened from account menu).

**rail** names a scrolling register or validation column. Never say bare
*rail*: say *checks rail* (fills the Checks tab alone,
`screens/EditScreen.tsx:1137-1146`), *steps rail* or *entity rail*. Bare **panel** names nothing: a `*Panel`
component is a step-page section body or a tab's or view's body. Bare **dock**
names nothing; only *docking point*.

## 2. Domain terms as the UI shows them

JSON definition words win in docs, specs, commit messages and conversation; UI
text prints the author's word. A rendering layer may hold its own word
internally, and that word stays inside the layer. The column "The word we use"
binds docs, specs, code and conversation. Code identifiers stay out of scope
(e.g. `EdgeStyle` in `studio/screens/EditScreen.tsx:41`, `stepsRail.dragHandle`).

| JSON term | The word we use | The layer's own word | Rule |
|---|---|---|---|
| Step | step | `node` (canvas geometry) | never *node* outside `canvas/` |
| Path | path | `edge` (canvas geometry) | never *edge* outside `canvas/` |
| Expression | CEL | `CelNode` (the parsed AST) | *CEL* names the source text |

Authoring controls print the author's word; contract words appear only in
Developer views. A caption never prints a JSON property name.

| Contract word | Author's word |
|---|---|
| path | way out |
| guard | only if |
| trigger manual / automatic | A person chooses / Happens by itself |
| priority | tried in this order |
| assignment | who acts |
| timer | time limit |
| onEntry / onExit actions | what happens when entered / when left |
| terminal step | an end |
| subprocess step | a call to another process |
| data source | where values come from |
| outcome | how it ended |
| required / readonly / visible | Required / Read-only / Asked |
| contract | what this process takes in and gives back |
| options / option value | choices / a choice's stored value |
| `db.list` / `instance.query` / `static` | a data list an operator keeps / cases of another process / a list typed into this process |

The capability `studio-guided-vocabulary` carries the same table. A change to
one changes the other.

Notes: `canvas/geometry.ts` uses `NODE_WIDTH` because each canvas node maps 1:1
to a step. `CelNode` (`panels/shared/conditionLogic.ts`) keeps the `Cel` prefix
to avoid shadowing DOM `Node`.

The words **draft**, **version** and **definition** are distinct. A **draft**
is the mutable studio process draft. A **version** is an immutable published
snapshot. The **definition** is the serialized JSON body both carry. For a
participant's saved, unsubmitted step-form input (`instance-form-drafts`), say
**form draft** (or **instance form draft**), never bare "draft". Bare "draft"
always means the studio process draft.

## 3. Defined elsewhere

This file links; it does not repeat. A term defined twice drifts.

- Stamp, register row, register tab, measuring rule, field: `.claude/rules/design-language.md`.
- `id`, `key`, `label`, `definitionHash`, guard, outcome, trigger: `.claude/rules/process-contract.md`.
- Operator, surface, area, participant, process owner: `CLAUDE.md` and `PRODUCT.md`.
