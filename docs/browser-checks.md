# Browser checks

`CLAUDE.md` requires a real browser for any UI change. `development-toolchain`
states the rule that decides where a check lands. This repository already
produced the defect, and a `bun:test` assertion can observe it with no
browser: the check becomes an assertion. Otherwise it stays here. This file
holds a browser vendor's own behavior, a pointer gesture, a visual judgment.
It sits outside `openspec/`. Archiving a change never takes it along.

Each entry below states what to open, what to do, and what a pass looks
like. Each names the change that first asked for it.

## Before you start

**Address.** Use `127.0.0.1`, not `localhost`. Every published port binds the
IPv4 loopback address alone. `localhost` can resolve to `::1` first, where
nothing listens, and the connection hangs.

The port is per checkout. `bash scripts/dev-up.sh` derives this checkout's
own ports, per `worktree-isolation`. It publishes them through the Pod spec
it generates, the gitignored `container/pod.yaml`, and prints them at the
end of its run. The spec binds each port to `127.0.0.1` on the host. A linked
worktree then never collides with the main checkout's ports. The engine
serves the frontend bundle from `WEB_ROOT` on the published engine port.

Source `scripts/worktree-env.sh` to read a port back. It prints the derived
`PORT_APP` into the shell you source it into.

Nothing publishes an extra port of your own. A port the generated spec does
not cover means a change to `scripts/dev-pod.sh`.

**Build the bundle first.** The engine serves `packages/web/dist`, a build
output the repository does not track. `resolveWebRoot`
(`src/http/static.ts:143-153`) falls back to that path and returns
`undefined` when it is absent. An unbuilt bundle answers every navigation
with a JSON 404, not a page. Build it first, inside the pod's `app` container:

```sh
sh scripts/dev-exec.sh bun run --filter './packages/web' build
```

**No overlap.** Run no `bun test` while a manual run is active. The dev
server's outbox poller claims rows the suite is driving. `CLAUDE.md`
records the measurement. Three red runs of twenty happen with a dev server
up. Zero of twenty happen with none. Stop the dev server before you run the
suite. Do not start one while a suite run is in flight.

**Restart `bun run serve` after a backend edit.** Bun runs `src/` directly,
with no separate compile step. But a long-lived `bun run serve` process does
not reread its own source on a save. A browser check against a stale process
exercises the code from before the edit, silently.

`pkill -f "src/http/server.ts"` then a fresh `bash scripts/dev-up.sh`
restarts it with the right `AUTH_JWT_SECRET`. A bare `bun run serve` omits
that variable and breaks `POST /auth/login` outright.

Measured in `instance-query-data-source`. A stale server answered a publish
with no `findings` key. A fresh one, right after, answered the identical
request with the finding a fresh publish-time check now computes.

**Run `bun run e2e` too.** It drives five flows across all four areas from a
clean database. Run it before working through the checklist by hand.

## Checklist

### Worktree dev-server hot reload

Source: `per-worktree-devcontainer-stacks` task 5.7.

Use a linked worktree, not the main checkout. Run `bash scripts/dev-up.sh`
first. Its `Ready:` lines print the engine address, whose port is
`PORT_APP`, and the frontend address, whose port is `PORT_VITE`. Neither
variable exists inside the container, so the command below takes the engine
port as a literal number.

Start the frontend dev server inside the container, pointed at this
worktree's engine:
```
sh scripts/dev-exec.sh env VITE_API_URL=http://127.0.0.1:<PORT_APP> sh -c 'cd packages/web && bun run dev -- --host 0.0.0.0'
```
Open `http://127.0.0.1:<PORT_VITE>/` in the browser. Edit a file under
`packages/web/src/` and save it.

Pass: the browser updates with no manual reload. This confirms
`vite.config.ts`'s `hmr.clientPort` (fed from `PORT_VITE`) points the HMR
websocket at the host-published port this checkout used. A fixed
in-container 5173 would point a differently-ported worktree at the wrong
socket.

### `iframe` framing from a second origin

Source: `2026-08-06-deliver-framing-and-sniffing-headers` task 5.3.

Serve a plain HTML page carrying `<iframe src="http://127.0.0.1:<published
port>/">` from a second origin. A second published port works, or any static
file server started from a scratch directory. Open that page in Chrome.

Pass: Chrome refuses to render the framed page. That is Chrome honoring the
`frame-ancestors` directive `test/http-static.test.ts` already asserts on
every serving path. It is the browser's own behavior, not something
`bun:test` can observe.

### Attachment download

Source: `2026-08-06-harden-http-response-boundary` task 7.3.

Upload an attachment to a running instance through the app area, then open
its download link.

Pass: the browser saves the file to disk. It does not render the file
inline. `test/http-disposition.test.ts` already asserts the
`Content-Disposition: attachment` header that causes this. This entry
confirms a real browser honors it.

### Form editor pointer work

Source: `2026-08-06-view-layout-and-form-editor` task 8.3.

In the studio's form editor: drag a field to a new position to reorder it.
Resize the browser window to see the two-column canvas lay fields out side
by side. Reorder a field using the keyboard alone, with no pointer device.

Pass: the drag reorders the field. The two-column canvas shows two fields
per row. The keyboard-only reorder moves the focused field.

This stays manual because pointer event ordering runs on a real event loop.
`bun:test` cannot observe it. `@panzoom/panzoom`'s `panzoom-exclude` class
is the precedent (`packages/web/src/areas/studio/canvas/CanvasView.tsx`). Without it, Panzoom's
native down-handler wins the race against React's synthetic dispatch. It
turns a node drag into a canvas pan.

### The panels screen (`studio-panels-screen`)

Source: stage 36. It replaced the shared modal's own four points. The routed
screen makes all four moot: no backdrop, no focus trap, no Close.

Open a draft in Studio and choose the Fields tab. Pass: the Fields body
opens, the canvas is gone, and the address bar reads
`/studio/processes/<id>/edit/fields`.

Read the third column. Pass: it lists every open check, grouped, in full. It
is not the one-line summary the ribbon bar shows.

Open Settings, then What it takes in and gives back. Type a name into its
outcome input without adding it. Switch to Fields, then back. Pass: the typed text is still there. A remount would
have dropped it.

Reload the browser on that view. Pass: the same view reopens, not the canvas.
Press Back. Pass: the canvas returns and the draft keeps every change.

Load `/studio/processes/<id>/edit/panels/nonsense` directly. Pass: the canvas
renders and the screen reports no defect.

Break a field key so the checks rail names it, then fix it on the screen.
Pass: the entry leaves the rail with no reload.

Read the screen on a tall window, then on one under 36rem of content height.
Pass: the three columns fill the first, and hold the floor on the second with
the page scrolling. Measure it rather than judging it.

At 1440x1000 the grid reads 731px, with a 24px gap below and no page scroll.
The middle column scrolls its own overflow. At 1440x640 it holds the 576px
floor and the page scrolls. Item 1 archived a whole pass over this same
height, and this screen needed `flex: 1 1 0` where the canvas layout takes
`1 1 auto`.

### Studio canvas-first components under dark scheme

Source: `studio-canvas-first-dark-scheme-qa` tasks 2.1-3.5.

Open the studio's canvas-first editor with the OS or browser color scheme
set to dark (`prefers-color-scheme: dark`). Work through every component
`studio-canvas-first-structure-editor` and `studio-canvas-first-form-builder`
added:

- **Canvas bar** (`CanvasBar`, `studio-canvas-bar`): the bar's default state,
  with Add step and its caret. Open the caret's menu. Pass: it opens. Check
  every add control's drag-hover state too, the ghost that follows the
  pointer during a drag. Confirm it for each of the three kinds: task,
  subprocess, end.
- **Steps register** (`studio-step-bench`): the ruled rows, each with its
  role stamp and its issue count. The current row too. The foot's six
  process rows (Fields, Data sources, Contract, Field matrix, Changes,
  Paths), each showing its own count.
- **Checks rail, collapsed in the ribbon bar** (`studio-step-bench`): the
  one-line summary. It carries three states: a count, "no count" when
  clear, the held-back indicator. Expand it in place. The list beneath
  stands grouped by subject (Steps, Fields, Before publishing). Check the
  held-back line there too, and the all-clear state.
- **Configuration pane**: a selected step's masthead, including the "View
  raw JSON" toggle (expanded and collapsed). Its section register too, with
  heads open and closed. A selected path's own pane too, including its
  path-guard "Developer view" toggle (raw CEL, expanded and collapsed).
  That path-guard toggle is a distinct, out-of-scope control from the
  step's "View raw JSON" toggle. With nothing selected the pane shows the
  register's first step (`studio-step-bench`).
- **A way out's sentence on the Map**: a readable condition, and a
  hand-written rule that reads "a hand-written rule holds".
- **Process-identity header bar**: clean, dirty, saving, just-published and other-language states.
- **Routed form editor**: the palette, the canvas, and the selected-field
  strip.
- **"Add a field" palette section**: default and drag-hover states.
- **Rule-row builder**: a row in its default state, an incomplete row, and
  the "Developer view" disclosure open and closed.
- **Override-strip "Developer view"** (the `visible`/`required`/`readonly`
  CEL escape hatch): open and closed states.
- **Field-catalog panel "Developer view"** (the JSON escape hatch): open
  and closed states. Select a custom-typed field first: this disclosure
  renders only then.

Pass: every state above reads well. Text against its background clears a
comfortable contrast. No state shows a light-mode color left over in dark
mode. No border or accent goes invisible.

`tokens.css` defines dark mode entirely through `@media (prefers-color-scheme:
dark)`, so a correct component needs no separate dark-mode styling of its
own. A defect here means a component reached for a hardcoded color, or a
primitive token, instead of the semantic layer. See
`.claude/rules/design-language.md`.

### Profile page: `displayName` and locale

Source: `add-personal-profile-page` task 7.6.

Log in. Open the account menu and follow it to the profile page. Set a new
`displayName` there and save. Change the language in the account menu. Reload
the page.

Pass: the profile page shows the new `displayName` after the reload. The
chrome renders in the chosen language. `test/http-account.test.ts` already
asserts what `GET` and `PATCH /account/me` store and return. This entry
confirms the shell reads both values back on a real reload.

Walk two more paths on an account that set no name. Its `display_name` column
holds `NULL`. The page renders the email in place of the name.

First, open the profile page and read the name control before typing. Pass: the
control is empty. It never seeds the email. Then change only the language and
save. Pass: the name control stays empty, and `display_name` stays `NULL`.

Second, on an account that has a name, clear the name control and save. Pass:
the control stays empty afterward, and the page renders the email again.

Both paths guard one defect. A control seeded from the resolved name writes the
email into the column on the next save. It also makes a name impossible to
clear. `packages/web/test/profileFields.test.ts` covers the mapping, and
`test/http-account.test.ts` covers the route. Neither one reaches the
save-and-reseed round trip, which needs the DOM.

This stays manual because the round trip crosses the browser's own address
bar and `localStorage`. Every file in `packages/web/test/` assumes no DOM.
The federated `editable: false` state is out of reach here too, for its own
reason. A login token always carries `iss: "bps"`, and such a token
guarantees a local `auth_users` row. That state gets its coverage in
`packages/web/test/profileFields.test.ts` instead.

### Studio canvas: "Fit to view" frames every step

Source: `fix-canvas-fit-to-view` task 4.3.

Seed the database and open a draft of `expense_approval`, which holds six
steps. Make the browser window narrow enough that the canvas column falls to
about 240px, well under the graph. Activate "Fit to view".

Pass: all six steps render, none clipped at an edge, none under the "Fit to
view" button. Activate it a second time. Pass: the framing does not move.

`packages/web/test/studio-canvas-fit.test.ts` covers the scale and pan as
numbers, and it cannot see this. The defect was an SVG that refused to render
outside its own viewport. Only a browser reports that. The second activation
matters on its own. It starts from the zoom level the first one set. The old
code read that state back through a transformed rect.

Then drag a Step from the canvas bar onto empty canvas, twice. Do it once at
the opening zoom level, and once after a fit has zoomed out. Name each
dropped step and press Enter. Pass: each drop adds a step.

The second drop is the one that earns its place. Panzoom scales the SVG
element itself, so a zoomed-out canvas leaves most of the wrap outside the
SVG's own box. The wrap paints the grid and shows the graph there, so an
author reads that area as canvas. For that reason `onCanvasBarDrop` resolves
the canvas through the body around it, `#studio-canvas-body`.

A synthetic mouse drag does not exercise this. The bar listens for pointer
events, and raw `mousedown`/`mousemove` leaves it inert. Use a real drag, or a
tool that dispatches pointer events.

Source: `fix-canvas-pan-dead-zone` tasks 3.1, 3.3, 3.4.

After a fit has zoomed out, start a drag from the empty margin it leaves
behind. Stay away from the graph and away from "Fit to view". Pass: the drag
pans the graph.

Scroll the wheel while pointing at that same margin. Pass: the graph zooms.
Scroll the wheel while pointing at "Fit to view" itself. Pass: neither pan
nor zoom happens.

Panzoom's own pan-drag, and this app's wheel listener, used to bind directly
to the SVG element. That is the same element the bar-drop defect above
already names. A zoomed-out canvas left most of the wrap outside that
element's own box. A drag or scroll started in the margin did nothing. That
is the same defect, for a different gesture.

`packages/web/test/studio-canvas-fit.test.ts` cannot see this either, for
the same reason it cannot see the bar-drop defect. It asserts numbers,
not which DOM element a pointer event reaches.

### Studio canvas: the graph centers on open, with no author action

Source: `canvas-autofit-browser-check` task 1.1.

Seed the database and open a draft holding one or more steps.

Pass: the canvas renders already framed, matching an explicit "Fit to
view" activation, with no action from the author.

`packages/web/test/studio-canvas-fit.test.ts` cannot see this. The defect
was a race in `@panzoom/panzoom` itself. Its own constructor applies
`startScale` synchronously. It defers `pan(startX, startY)` to a
`setTimeout`, at its default of `(0, 0)`.

Left there, that deferred call fires after the auto-fit effect's own
synchronous pan. It silently resets the graph to the top-left corner one
tick after mount. Fixed by computing the fit before constructing
`Panzoom`, and passing it as `startScale`/`startX`/`startY`. The deferred
call then lands on the same values already showing.

This check needs a real Panzoom instance racing its own internal timer
against real `getBBox()`/`clientWidth`. `packages/web/test/` assumes no
DOM at all. Nothing there can observe either side of the race.

### Studio canvas bar

Source: `studio-canvas-bar` tasks 7.1, 7.2, 8.3, 9.3, 9.4.

Seed the database and open a draft on the Map tab.

Select nothing, then one step, then several steps, then a selection
matching one group. Do it in a window wide enough for the row. Pass: the bar
stands one control row tall in every state, and the canvas never reflows.
The one-control-row walk below holds the figures.

One selected step prints Remove step. Two selected steps print their count,
Remove steps, and Group these steps in the bar. A selection matching one
group prints Group name with its input, Collapse and Ungroup.

Select one step that no path reaches. Pass: the bar prints "unconnected".
Select a reached step instead. Pass: the bar prints nothing there.

Open the caret's menu. Pass, measured: it opens under the caret with two
entries, each a phrase over a muted note. They name a call to another
process and an end.

Press Escape. Pass: the menu closes, and focus returns to the caret button.
Reopen the menu, then press outside the panel. Pass: the menu closes there
too.

Open the caret's menu. Start a drag from its call to another process.
Keep the pointer over the canvas for the whole gesture. Pass, measured: the
menu stays open for the whole drag and closes on release, dropping the step.

Repeat the drag from that entry, releasing over a rendered path instead. An
end never lands inside a path, so the check needs the call entry. Pass,
measured: the targeted path draws at 3px in the accent. The release inserts
the step into that path, raising both the step count and the path count by
one.

The drop-target class is no longer literal: `.canvas-edge-insert-target`
now compiles through StyleX. A check written against that class name reads
as a missing highlight when the highlight is working. Read the computed
stroke instead: the targeted path draws at 3px in the accent.

Drag a step from an add control and release it outside the canvas body.
Pass: the drop adds nothing.

Press Add step once. Pass: a dashed pending step stands at the visible canvas
centre, its name input focused. Type "First" and press Enter. Pass, measured:
the step lands at that centre. Press Add step again, with no drag between the
two presses, and name the step "Second". Pass, measured: the second step lands
200px right of the first, `NODE_WIDTH + GRID_STEP`.

Start a drag from an add control. Release the pointer off every drop
target, so the click never lands. Press that control's keyboard activation
once. Pass: the shared flag swallows that press, and adds nothing.

Press it again. Pass: the second press draws a pending step. Name it and press
Enter. Pass: the step joins the draft.

Two reviewers accepted that swallow as a narrow, acceptable cost of one
shared flag. Confirm it reaches only that single press, never a second one.

Open the caret's menu, then start a drag from a menu entry without
releasing. Pass: the ghost stays hidden while the pointer sits over the
still-open menu panel. A popover promotes to the browser's own top layer,
above every z-index, including the ghost's. Drag the pointer past the
panel's edge. Pass: the ghost appears once the pointer clears it.

Reach the group state: select two steps, then Group these steps. Narrow
the window's width to 800px, then to 700px. Pass: at both widths the bar
scrolls sideways, with Ungroup past its right edge. The bar grows by its
scrollbar's height alone. The page behind it keeps its own width.

Wheel the pointer right over the bar. Pass: Ungroup scrolls into view and
takes a click there.

This check needs visible scrollbars. Run it headed, or headless without
`--hide-scrollbars`. Playwright's headless launch passes that flag, and a
hidden scrollbar takes no height, so the bar's growth never shows.

Measured on 2026-09-11 in headed Chrome on Windows, 720px tall, the group
state holds 838px of content. At 800px a 761px bar leaves 77px to scroll. At
700px a 661px bar leaves 177px. The bar stands 69px there with a group
selected, and 54px with nothing selected.

At 720px tall the tab body's own scrollbar takes 15px of width. The row fits
from about an 877px window up there, and from 862px at 1000px tall. In a
1280px window the bar stands 54px in every state.

None of the pointer, focus, or height checks above has coverage in
`packages/web/test/`. Every suite there renders through
`renderToStaticMarkup`, which mounts no DOM. No test can take a pointer
event, read focus, or measure a rendered height.

`studio-canvasBar.test.tsx` does cover the reachability text, against a
rendered string rather than a live pointer or focus event. This walk
confirms the real DOM wires that text to the bar as that test expects.

### Studio canvas bar: one control row

Source: `tighter-canvas-bar` tasks 5.1 to 5.6.

Seed the database. Open a draft on the Map tab. The canvas region carries
the id `studio-canvas-body`, and the bar is its previous sibling. Read the
bar's height and the region's top edge from those two elements. Read Add
step's own height beside them, as the positive control.

Select nothing, then one step, then three steps, then a set matching one
group. Do it in a 1280 by 1000 window, then in a 1280 by 720 one. Pass:
every state reads the nothing-selected height, with Add step whole inside
the bar. The region's top edge stays put.

Measured on 2026-09-11, Chromium on Windows: the bar stands 54px in all four
states, in both windows. Add step stands 37px inside it. The region's top
edge holds at 271.5px.

In the 720px window the tab body scrolls past the canvas floor. Pass,
measured: it holds 630px of content in 479px, and the canvas region keeps
576px.

In the group state, read the Group name field. Pass, measured: its label
stands left of the input, 8px apart, on the input's centre line. The input
stands 37px tall, at 14px type.

Open the caret's menu. Pass, measured: it lists two entries, a call to
another process and an end.

Select one step other than the initial step. Pass, measured: the bar shows
Remove step, with no count and no group control. Press Remove step. Pass: the
dialog "Remove “{step}”?" opens and the draft keeps the step. Press Remove the
step. Pass, measured: on `purchase_requisition` the draft drops from 13 steps to
12. The bar then shows Add step alone.

Select the initial step. Press Remove step, then Remove the step. Pass,
measured: the start marker moves to the first remaining step. On
`purchase_requisition` it moved from Draft Requisition to Manager Approval.

Autosave stores both presses. Use a throwaway draft for this walk, or name a
save point before it and restore that point once the walk ends.

The static-markup suite pins the menu's entries and the Remove labels. It
computes no height or position, so those checks live in this walk.

### Users screen: the manager control past one page

Source: `admin-user-onboarding` task 8.6.

Put more accounts in the database than one request returns. `listUsers` caps
at `MAX_LIST_LIMIT`, which is 200, so 250 rows is enough. Insert them
directly with one statement carrying a constant `password_hash`. These rows
never log in.

Open `/admin/users`. Pass: the table holds every account, the last one
included. No "Load more" control appears.

Then open the manager control on any row. Pass: the choices hold an account
whose email sorts past the first 200. Pick it and save. Pass: the row's
manager cell shows that account's email.

The cell is the check. `managerLabel` falls back to the raw `user_id` for an
account the loaded array does not hold. A screen that renders one page
therefore prints `user_...` there. It also drops that account out of the
dropdown. Neither defect raises anything an operator can see as a defect.

`packages/web/test/admin-usersLogic.test.ts` pins both helpers against a full
set and a partial one. `test/auth-users.test.ts` pins the paging. Neither
reaches the screen's own cursor walk, which is what these two passes observe.

### Users screen: the roles editor's caveat and a role removal (`harden-server-before-1-0`)

Source: `harden-server-before-1-0` task 4.2.

Sign in as an operator and open `/admin/users`. Open the roles editor on any
other account. Pass: the caveat reads "A role change takes effect at once.
Pages already open for that account keep showing the old areas and controls
until its next sign-in."

Switch the interface language to German. Pass: it reads "Eine Rollenänderung
gilt sofort. Bereits offene Seiten dieses Kontos zeigen die alten Bereiche und
Bedienelemente bis zur nächsten Anmeldung."

Sign in as that account in a second window and open an area its role admits.
Remove that role in the first window. Pass: the second window's area nav and
account menu still offer the removed area. The area's next data call answers
403. The screen shows the stamp "FAILED" with "You don't have permission to
read this report." A reload keeps the same menus and the same refusal.

The stale menus stay on purpose. Refreshing the shell's roles is an open entry
in `docs/decisions.md`.

### Studio canvas: the columns fill a tall window, and the other areas do not

Source: `studio-canvas-fills-vertically` tasks 2.1, 2.2 and 2.6.

<!-- "canvas edit screen" is the glossary name of the screen. The linter reads
     its "edit" as a synonym of "change". -->
<!-- antislop: allow synonym-rotation -->

Seed the database. Open a draft on the canvas edit screen, in a window 1440px
tall or taller.

Pass: the ribbon and the bench together fill the window's height. The bench's
two columns stand taller than 36rem. No page scrollbar appears.

Resize the window under 700px tall. Pass: the columns hold at 36rem, and the
page scrolls to reach their bottom edge. That is the floor, and it renders what
the fixed `height: 36rem` rendered before this change.

Then open one screen in each of the other three areas, in a tall window. Those
are app My-tasks, admin instances, and reporting. Pass: each keeps its own
`max-width`, stays centered, and stands at its content height. Empty space
below it is correct.

The third pass is the one that earns its place. The shell is a flex column now,
so every area screen is a flex item. A flex item whose inline margins are auto
is never stretched. It shrink-wraps to its content instead. Each screen centers
itself with `margin: 0 auto`, so all four shrink-wrapped. The canvas column
fell from about 1000px to 302px. `.shell > * { width: 100% }` is what holds
them.

A `bun:test` assertion cannot see any of this. Every pass reads a resolved
height or width, and `packages/web/test/` assumes no DOM at all.

### Studio: what the author role reaches, and what it refuses

Source: `split-studio-role-gate` task 9.5.

Seed the database. It provisions `demo-author@example.test`, holding
`system:author` alone. Log in as that account.

Pass: the shell lands on `/studio`. The nav offers Processes alone. Neither
Tools nor Templates appears. The drafts table renders its rows.

Open a process with two published versions, then its versions screen. Select
one version as diff side A. Select the other as side B. Pass: "Diff selected"
enables, and no "Plan migration" control renders beside it. Log in as
`demo-developer@example.test` and repeat. Pass: that control renders there.

That pass is the one that earns its place. The migration screen refuses the
author. A control leading there hands that account a refusal the product
itself offered. `ROUTE_ROLE` alone does not catch it. The map gates the
screen, and the button lives on a screen the map admits.

Navigate directly to `/studio/tools` and to a `/studio/processes/:id/migrate/1/2`
path. Pass: each renders "Not your screen", naming `system:developer`.

Open a draft on the canvas. Open the data sources panel. Add a data source.
Pass: the type picker lists `static` and `db.list`. Pick `db.list`. Pass: the
data list control renders and reports no defect.

Both controls read a route outside the studio prefix. A refusal there shows as
an empty control rather than a message, so read the network log to confirm.
Pass: `GET /registry` and `GET /admin/data-lists` both answer 200.

Open the Player. Build an instance there. Pass: the Record panel renders at
least one entry beside the form. `GET /instances/:id/record` answers 200. That read
admits the account only because it started the instance.

Last, log in as `demo-templates@example.test`. Pass: the shell lands on the
templates screen rather than on a refusal, and the nav offers Templates alone.

A `bun:test` assertion covers each route's status code already. It cannot see a
control the product renders beside a screen it then refuses. It cannot see an
empty picker that a 403 and an empty table render alike.

### Admin and reporting in German

Source: `i18n-catalogs-admin-reporting` task 6.2.

Log in as an account holding `system:admin`, `system:datalists` and
`system:reports`. Pick German in the account menu.

Walk every admin screen: instances, outbox, timers, users, migrations, data
lists, one data list's detail screen, and UI strings. Pass: no English word
remains. The date columns print German dates.

Narrow the window to about 1100px and read the four tables again: instances,
outbox, timers, users. Pass: no column clips its heading. A heading that wraps
to two lines is correct. A heading cut off at the column edge is not.

Measured on 2026-08-12. No heading clipped at any width. The users table is
the widest. It drives the page's own horizontal scrollbar at 1100px: 152px of
overflow in German against 4px in English. At 1280px and above German
overflows by 0. An operator tool goes wide, so that is graceful degradation
rather than a defect.

Read the number again if the users table gains a column.

Open a row's editors on the users screen: roles, manager, password. Pass: each
caveat line renders in German, and each `system:*` chip still reads as the
engine spells it.

Walk the three reporting views for a process with instances. Pass: each
heading, scope note and column heading is German. A duration prints `5,5 Std`
rather than `5.5 h`, and the SLA percent carries a space before the sign.

Switch back to English in the account menu, without reloading. Pass: the screen
under you re-renders in English at once.

Last, open the UI-strings screen. Pass: the area picker offers five entries,
ending with `admin` and `reporting`. Pick `admin` and `de`, override one key,
save, and open the screen that shows it. Pass: the override renders.

A `bun:test` assertion covers the key sets and the formatters already. It
cannot see a clipped column. It cannot see a literal somebody missed. And it
cannot see a German sentence that reads wrong beside its own control.

### Cases I started

Source: `starter-instance-list` task 6.2.

Seed the database and log in as a participant holding no reserved role.

Start a process from Start a process. Pass: the nav offers Cases I started
beside My tasks. Open it. Pass: the case is on the list, with a Running stamp
and its start date.

Activate the case's identifying control. Pass: the task screen opens for that
instance.

Now start a process whose first step names somebody else. Pass: My tasks does
not carry it, and Cases I started does. That is the gap this screen closes. An
inbox-shaped screen would hide it.

Discard a case from its task screen, then return. Pass: it stays on the list,
now stamped Cancelled, in the dormant tone rather than the refusal one.

Switch the account menu to German. Pass: the heading, the nav entry, every
stamp and the empty state read German. The date follows the German format.

Log in as an account that has started nothing. Pass: the screen states that in
words, not as an empty list.

A `bun:test` assertion covers the scope, the tone mapping and the route
already. It cannot see a stamp whose tone reads as a defect where a cancelled
case belongs. It cannot see a nav entry that wraps.

### Cases I started: a revoked case

Source: `close-instance-reads-on-write-paths` task 7.4.

Seed the database. Log in as a participant holding no reserved role. Start a
process whose first step names somebody else. Open Cases I started. Pass: the
instance is on the list. The participant has no claim and no candidacy on it.

As an operator, revoke the participant from that instance
(`POST /instances/:id/visibility/revoke` with `{ "actorId": "<id>" }`). The
target account must exist in the directory. Return to the screen and refresh.
Pass: the row is gone, with no placeholder, no notice and no gap in its place.

Restore the participant (`POST /instances/:id/visibility/restore` with the
same body). Refresh. Pass: the row returns.

Now, as the participant, start a process whose first step names the
participant as a candidate. Claim that instance. As the operator, revoke the
participant from it and refresh. Pass: the row stays, because the claim
outranks the revocation.

A `bun:test` assertion covers the scope and the claim exception already. It
cannot see a placeholder where the row was. It cannot see a gap left in the
list.

### Cases I took part in

Source: `involved-cases-screen` task 5.1.

Seed the database. Log in as a participant holding no reserved role. Pass: the
nav offers Cases I took part in, fourth, after Cases I started. Pass: the four
entries sit on one row without wrapping.

Log in as an account that has taken part in nothing. Pass: the screen states
that in words, not as an empty list.

Now have a second account start a case whose first step names the first
account as a candidate. Claim it as the first account, submit, and let the
case move to a step that assigns somebody else. Pass: My tasks no longer
carries it and Cases I took part in does. That is the gap this screen closes.

Open the case from its row. Pass: the task screen opens for that instance.

As an operator, revoke the first account from that case
(`POST /instances/:id/visibility/revoke`). Return to the screen and refresh.
Pass: the case is gone, with no error and no gap in its place.

Switch the account menu to German. Pass: the heading, the nav entry, every
stamp and the empty state read German.
Pass: the long German nav entry does not wrap the row.

Stop the engine and refresh the screen. Pass: the screen states the failure
where the list would sit, with a control that retries. Pass: it does not read
as an empty result. Start the engine again and retry. Pass: the list returns.

A `bun:test` assertion covers the request's scope and the route. It cannot see
a nav row that wraps under German, and it cannot see the screen's first frame.

### The notification.email recipient picker

Log in as a developer and open a draft in the studio. Select a step, then add
an `onEntry` action and pick `notification.email` in the type control.

Pass: the config shows a generated form, not the raw JSON text area. That is
the whole point of the check. The `toActors` property is an array over three
fixed words. A property the descriptor cannot express drops the generated form
for `subject` and `body` along with it.

Pass: `toActors` shows one checkbox per word, for `candidate`, `claimant` and
`starter`. `to` keeps its free-text control.

Tick two boxes, then switch to the JSON view. Pass: the config reads
`"toActors": ["candidate", "claimant"]`, in that order whichever box you
ticked first. Switch back. Pass: the same two boxes still carry a tick.

Type an unknown word into `toActors` through the raw JSON path, then leave the
field. Pass: the form states which words it allows.

Open a step carrying an action from before this shipped, with `to` alone. Pass:
it loads with its addresses intact and no box ticked.

Clear `to` and untick every box, then publish. Publishing needs
`system:publish`, which the developer account does not hold, so switch to the
superuser account for this step. Pass: publish refuses and names that action by
its position, as `steps[6].onEntry[1].config.to`.

A `bun:test` assertion covers the descriptor and the schema already. It cannot
see a checkbox group that renders as a bare fieldset border. Nor can it see a
generated form that quietly reverted to a text area.

### Two tenants, one process

Needs SaaS mode, so this one costs setup. Build a control-plane database and
two tenant databases. Set `TENANT_CONTROL_PLANE_URL`. Provision both tenants
with `bun run src/tenancy/cli.ts add-tenant`. Then seed an account and a process
in each.

Point two hosts at the one server. `acme.localhost` and `globex.localhost` both
resolve to `127.0.0.1` on most systems. The first label is what the login reads.

Log in at `acme.localhost` as Acme's account. Pass: the login succeeds, and My
tasks lists Acme's cases.

Read the token's tenant from the network tab's login response. Pass: the token
carries `acme`.

Now open `globex.localhost` in a second browser profile. Log in as Globex's
account. Pass: that session lists Globex's cases and none of Acme's. This is
the check the whole model exists for. A green suite cannot make it for you: the
suite proves the lookup, not that two live sessions stay apart.

Take Acme's token and send it to `globex.localhost`. Pass: it still reads
Acme's data. The token names the tenant, and the host does not override it.

Stop one tenant's database and reload that session. Pass: the screen states a
defect where the data would sit, and the other tenant's session keeps working.

Unset `TENANT_CONTROL_PLANE_URL` and restart. Pass: the app behaves as it did
before any of this. One database, and no host requirement.

### Table-shaped data sources (`table-shaped-data-sources`)

Log in as the superuser. The publish step needs `system:publish`, which the
developer account does not hold.

Open Operations, then Data lists. Add a list `products`. Declare two
columns: `sku` as text, and `unit_price` as a number. Save. Pass: both columns
appear as headings on the values table, and each value row carries one input
per column.

Add two values, and fill both columns on each. Pass: the number input
right-aligns in the mono face, and the text input does not.

Take the `unit_price` column out and save. Pass: the screen states, before the
save, that the change drops that entry from every value. Dismiss that
confirmation. Pass: nothing changes. Then declare the column again and refill
it.

Declare eleven columns. Pass: the screen refuses the save and names the bound
where the data would sit. This is the case the bound exists for.

Take one column back out, so ten stand. Read the values table at a 1100px
window. Pass: that table scrolls sideways inside its own box, and the page
does not. The page still scrolls about 152px in German at that width. Every
admin screen does, and stage 13c measured it.

Retire the value you filled, then read its row. Pass: its attribute inputs
stay on screen and refuse to take a keystroke. The values route retires such a
row rather than rewriting it. An editable input would promise a write that
never lands.

Fill and clear a column key while the refusal list holds several lines. Pass:
every line the state calls for appears, and the whole list clears the moment
the last defect does. Two blank columns give the same sentence twice, and both
lines have to appear.

Switch the locale to German. Pass: every heading, every refusal line and the
warning above read in German, with no reload. Read the values table at
1100px. A German heading is longer, and this is where it shows.

Open Studio. Assemble a process with a `string` field bound to a `db.list` source
naming `products`. On the raw definition view, give that field a
`columnMapping` sending `sku` to a text field and `unit_price` to a number
field. Mark both targets readonly on the step's view. Publish.

Start the process from Tasks. Open the step. Pass: each option reads as its
label, then its SKU, then its price, separated by a middot. A screen reader
reads that as one line, because a native option carries one text run.

Pick a row and submit. Pass: the two readonly fields hold the row's values on
the next screen, and the participant typed neither.

Back in Operations, retype `unit_price` from number to text and save. Start a
second case, pick the same row, and submit. Pass: the submission succeeds, the
number field stays empty, and the instance record carries a
`datasource.attribute-dropped` entry naming the column.

### Which processes map a column (`report-column-usage`)

This walk continues the one above. It needs the `products` list, and the
published process that maps `sku` and `unit_price`.

Open Operations, then Data lists, then `products`. Read the "Used by" section.
Pass: the published process appears, and the line names `sku` and
`unit_price`, alphabetically, in the mono face.

Publish a second process that reads `products` and maps nothing. Reload the
list. Pass: the second process appears and its line says in words that it maps
no column. No blank space stands in for that sentence.

Take the `unit_price` column out and press Save. Pass: the warning carries two
sentences. The first names the column. The second names the process that maps
it, once. Dismiss it, and nothing changes.

Save the removal for real, then reload the list. Pass: the "Used by" line
still names `unit_price`. The mapping outlived the column. That is what this
section is for.

Take `sku` out as well and press Save. Pass: the second sentence names that
one process once, not twice.

Switch the locale to German and repeat the removal. Pass: both sentences read
in German, and the column keys stay untranslated in the mono face.

### The column-mapping editor (`column-mapping-editor`)

Source: stage 29's deferred builder. This walk needs a `products` data list
declaring `sku` and `price`, and a draft to edit.

Open Studio, then a draft, then Fields. Add a `db.list` data source naming
`products`. Pass: the key picker offers it, which is the widened read working.

Set a field's type to `string` and bind it to that source. Pass: the column
mapping editor appears under the `dataSource` picker. Set the type to
`list`. Pass: it goes. Set it back to `string`. Pass: it returns.

Choose "Map a column". Pass: the first picker offers `sku` and `price`, and no
other key. The second offers the catalog's fields, without the mapping field
itself and without any group field.

<!-- antislop: allow synonym-rotation -->
<!-- Why: `.claude/rules/ui-glossary.md` fixes "JSON surface" as the one name
     for the raw definition view. The rule reads its "surface" as a synonym for
     the "render" this file uses of a browser painting a page. -->
Pick `sku` against a text field. Open the JSON surface. Pass: the body carries
`columnMapping` with that pair, and nothing else changed.

Map `price` onto the same field. Pass: the editor keeps both rows, and the
checks rail names the duplicate. The panel refuses no keystroke, and the rail
is where a publish rule reports.

In Operations, drop `sku` from the list. Wait for Saved just now, then reload the
editor. Pass: the `sku` row stays, keeps its target, and carries a warning. It
does not vanish. The data list screen reports the same key under "Used by".

### Admin edits survive a window refocus (`keep-admin-edits-on-refresh`)

Source: `keep-admin-edits-on-refresh` task 6.2.

`e2e/admin-edits.e2e.ts` covers the UI strings input and the Users throttle.
This walk covers what a flow cannot judge: the data list editor, the callout's
look, and German. It needs the `products` list from the table-shaped entry
above, and a second browser context logged in as the same account.

Open Operations, then Data lists, then `products`. Add two value rows and give
each a value key and a label. Rename one column heading. Do not save. Then
simulate the window switch:

```sh
playwright-cli -s=<worktree-name> run-code "async page => { await page.evaluate(() => window.dispatchEvent(new Event('focus'))) }"
```

A worktree refuses `eval`, so `run-code` carries the event. Pass: both rows and
the new heading stay, and no callout shows.

In the second context, edit one value's label on the same list and save. Then
dispatch `focus` again in the first context. That pair is the changed-copy
step.

Pass: a warning callout shows above the controls. It opens with "The server
copy changed while you were editing." Two more sentences say that the typed
input stays and that saving replaces the server values. One button follows,
"Discard my edits and load the server copy". The typed input is intact.

Read the callout's look. Pass: it is a 3px advisory rule beside text in the
refusal color. It is flat and has no radius. Nothing animates.

Press the button with the keyboard. Pass: the inputs show the server copy, and
the callout is gone. The next Tab lands on the first control after the callout.

Type again, repeat the changed-copy step, then press Save. Pass: the save
lands, the callout is gone, and the inputs show the saved copy.

Repeat the changed-copy step, then switch the interface language to German
with the callout showing. Pass: the screen refills from the server in German,
with no callout. A language switch reseeds the inputs. Type again and repeat
the changed-copy step in German. Pass: the callout and the button read in German.
At a 1100px window the button stands under the sentence, takes no fixed width,
and stays inside its row.

Open Operations, then UI strings, and repeat the changed-copy step in both
languages. Type into one key, and edit a different key in the second context.
Pass: the sentence ends with "Saving overwrites the stored wording of the keys
you edited." The key without a draft follows the server, and the key with a
draft keeps its text.

Emulate the dark scheme with the callout showing:

```sh
playwright-cli -s=<worktree-name> run-code "async page => { await page.emulateMedia({ colorScheme: 'dark' }) }"
```

Pass: the rule and the text keep readable contrast.

### UI strings: footer, filter, narrow layout and language (`ui-strings-screen-fixes`)

Source: `ui-strings-screen-fixes` task 5.5.

`e2e/admin-edits.e2e.ts` covers the switch confirm and the 390px width. This
walk covers what those flows cannot judge. Open Operations, then UI strings.

With the `shell` area open, scroll to the middle of the list. Pass: the footer
stands at the bottom edge, in the light and the dark scheme. Scroll to the end.
Pass: the last row shows whole above the footer.

Press Tab down the inputs, in Chromium and Firefox. Pass: each focused input
and its ring show above the footer.

Type into one key, then search for text that nothing matches. Pass: the
no-match sentence shows, the count reads `0 of N keys`, and the footer reads
1 unsaved. Save, then clear the search. Pass: the key's input holds the typed
text.

Switch to the `studio` area and type `publish` into the search. Pass: the
count reads the listed rows against the area's total.

Tick "Only changed keys". Type into a key with no stored override, then clear
it again. Pass: the row stays listed, and its input keeps the focus.

Narrow the window to 390px and open the DevTools Accessibility pane. Pass: it
shows a table, rows and column headers. Each stacked row reads one rule, and
the shipped wording and the input each carry a caption.

On an English interface, edit the `de` locale. Pass: the shipped-wording span
and the input carry `lang="de"`, and a German screen reader voice reads them.

Open `studio` at a 768px window, then at 960px. Pass: the override column holds
about 36% of the table, and a key breaks only after a dot.

A switch raises a native confirm. In `playwright-cli`, answer it with
`dialog-dismiss` or `dialog-accept` before the next read.

### The instance header and the Discard confirmation (`fix-admin-instance-and-outbox-screens`)

Source: `fix-admin-instance-and-outbox-screens` task 5.2.

A `bun:test` assertion cannot see a rendered header or a native confirm dialog.
This walk covers both. It needs the `expense_approval` process from the seed. It
also needs two accounts, one with the role `employee` and one with
`finance-approver`, and a browser logged in as an operator.

Start an `expense_approval` instance. Claim its first step as the `employee`
account, then submit it with `POST /instances/:id/submit`. The instance moves
to Review, which has no claimant. `GET /instances/:id` then returns no
`assignment.claimedBy`. `GET /instances/:id/record` still holds the
`assignment.claimed` event.

Open `/admin/instances/<id>`. Pass: "Claim state" reads "unclaimed", and
"Transition seq" equals the `transitionSeq` from `GET /instances/:id`. "Armed
timer" shows the fire time of the seven-day reminder, in local time.

Switch the interface language to German. Pass: "Anspruch" reads "nicht
beansprucht". "Übergangsnummer" shows the same number, and "Gestellter Timer"
shows the same fire time.

Run the control. Start a second instance and claim its first step. Reload its
screen. Pass: "Claim state" reads "claimed by" and the account id. This proves
the screen can show a claim at all.

Open a third instance that sits on its first step, which arms no timer. Pass:
"Armed timer" reads "none", and "keiner" in German. Then list the requests
the screen sent:

```sh
playwright-cli -s=<worktree-name> requests
```

Pass: the list holds `GET /admin/timers?instanceId=<id>&limit=1`. It has no
bare `GET /processes` request. Only `GET /processes/<id>/versions` appears, for
the Definition hash row.

Make three outbox rows dead-letter. Let an `http.request` action aim at a
closed port until its attempts run out. Alternatively, insert the rows into
`outbox` with the status `dead-letter`. Open Operations, then Outbox, and
filter to Dead letter. Row 1 takes the English dismiss and accept pair. Row 2
takes the German pair. Row 3 takes the Retry dismiss.

Press Discard on row 1. Pass: a native confirm opens. It reads "Discarding
is final. This action's side effect never goes out, and you cannot retry it
afterwards. Continue?" Dismiss it:

```sh
playwright-cli -s=<worktree-name> dialog-dismiss
```

A native confirm blocks every other `playwright-cli` read, so answer it first.
Pass: the request list has no `POST /admin/outbox/<key>/discard`, and the row
stays `dead-letter`.

Press Discard on row 1 again and accept it with `dialog-accept`. Pass: the list
holds exactly one `POST /admin/outbox/<key>/discard`. The count line reads
"discarded: 1". Under "All statuses" row 1 shows DISCARDED with no buttons.

Switch to German and repeat the dismiss and accept pair on row 2.
Pass: the confirm reads "Das Verwerfen ist endgültig. Der Seiteneffekt dieser
Aktion wird nie ausgeführt, und ein erneuter Versuch ist danach nicht mehr
möglich. Fortfahren?" Dismissing sends nothing. Accepting sends one POST.

Press Retry on row 3 and dismiss it. Pass: the confirm names the re-run and the
idempotency key, the request list gains no POST, and row 3 stays `dead-letter`.

### Canvas grid snapping (`canvas-grid-snap`)

Open Studio and a draft with several steps. This whole entry is a visual
judgment against the dots the canvas paints. That is why none of it is an
assertion.

Drag a step a short way and release. Pass: it settles on a dot, rather than
where the pointer stopped. It does not jump at the moment you let go. The node
you hold is the node you get.

Press a step and release without moving. Pass: it selects, and it stays where
it was. A click is not a tiny drag.

Zoom in two steps and drag a step again. Pass: the dots sit further apart, and
the step still lands on one. Zoom out past the fit scale and repeat. Pass: the
dots sit closer together, and the step still lands on one.

Pan the canvas, then drag a step. Pass: the dots travelled with the graph, and
the step lands on one of them. The dots and the steps move together, never
against each other.

Drop a step from the canvas bar, name it and press Enter. Pass: it lands on a
dot, at whatever zoom you are at.

Open a draft nobody has dragged yet. Pass: every step already sits on a dot.
Drag one by a whole number of dots. Pass: it moves by exactly that, with no
extra nudge on the first drag.

### Canvas multi-select (`canvas-multi-select`)

Open Studio and a draft with four or more steps. The shift key carries the
whole gesture vocabulary. Hold it to build a selection. Release it to work as
before.

Click one step, then shift-click a second. Pass: both draw with the accent
outline, and the configuration pane reports a count of 2. Shift-click the second one
again. Pass: it drops out, the count is gone, and the first step's own view is
back.

Click a fifth step with no shift held. Pass: the canvas draws that step alone
as selected, whatever the set held before.

Shift-drag a band over two steps, starting on empty canvas. Pass: the band
draws as you move, the canvas does not travel under it, and both steps end up
selected. Watch the graph, not the band. A canvas that pans here is the defect
this check exists for.

Repeat that after panning and zooming in two steps. Pass: the band still lands
on the steps under it, and the canvas still holds still. Zoom out past the fit
scale and repeat. Pass: the band's outline is still a hairline, not a fat rule.

Shift-drag a band over nothing. Pass: the selection empties.

Drag one member of a three-step selection. Pass: all three travel together,
each lands on a dot, and their spacing is what it was. Drag a step the
selection does not hold. Pass: it moves alone, and it becomes the only
selected step.

Press a member of a selection and release without moving. Pass: nothing moves.

Select three steps and choose Remove steps. Pass: the dialog "Remove 3 steps?"
names each one. Press Remove the steps. Pass: those three are gone, the others
stay, and the canvas bar shows Add step alone. If one of them was the initial
step, the start marker moved to the first remaining step.

Select two steps and read the ribbon bar. Pass: the collapsed checks summary
still sits there, with the same count it showed for one step.

Now pan the canvas with a plain drag. Pass: it pans, as it always did. The
marquee took nothing away.

### Canvas edge routing (`canvas-edge-routing-styles`)

Open Studio and a draft with four or more steps. Most of this entry is a visual
judgment against the drawn routes. Little of it is an assertion.

Read the edges of a draft nobody has rearranged. Pass: a step and its successor
on the same row join by one straight line, with no corner. That is the common
case. Watch for the defect: a route that turns two corners to cross a straight
gap.

Find a path whose target sits on another row. Pass: the line leaves the source's
right edge and turns once. It runs vertically, turns again, and enters the
target's left edge horizontally. The arrowhead points into that edge.

Drag a step so one of its paths points backwards, to a step on its left. Pass:
the route leaves rightwards and drops to a row between the two. It runs back
past the target and turns in from the left. It does not cut diagonally across
the graph.

Drag a step so a backward path's two ends sit on one row. Pass: the route dips
below both steps rather than folding onto itself.

Choose Rounded corners. Pass: every corner becomes an arc, and the straight
same-row lines stay straight. No arc appears where there is no corner. Choose it
again. Pass: the corners go square.

Zoom in and read a corner. Pass: the arc is a quarter circle, and it does not
overshoot the corner it rounds.

Click a route where it turns, well away from a straight line between the two
steps. Pass: that path selects. Its row highlights in the configuration
pane, so the pointer follows the drawn route.

Look at the area a five-segment route encloses. Pass: it is empty canvas. A
filled shape there means the hit area lost its `fill: none`.

Wait until the header bar reads "Saved just now", then open the draft again.
Pass: the style you chose is the style you
get, and every step kept its position.

A way out's sentence on a routed path stands on the route, as near its middle
as the room allows. On a route that turns, that can put it on a vertical run.
Pass: it is legible and clear of every step. It is not expected to sit between
the two steps.

An edge crosses a step that lies in its path. Pass: it does. Nothing routes
around an obstacle, by decision, and stage 33's control points are the answer.

### Canvas subprocess marker (`canvas-subprocess-step-shape`)

Open Studio and a draft. Drag the canvas bar's Subprocess entry onto the
canvas, beside an ordinary step. Name the pending step and press Enter. This
entry is a visual judgment. No test in
this repository reads a rendered node.

Read the two nodes. Pass: the subprocess step carries a second rule inside its
rectangle, and the task step carries one rule alone. Watch for the defect: a
filled rectangle over the label. That means the rule lost its
`fill: none`.

Select the task step and switch its "performed by" control to subprocess. Pass:
the rule appears on that node, with no reload and no other node touched. Switch
it back. Pass: the rule leaves.

Select the subprocess step. Pass: the outer rule turns to the accent, and the
inner rule stays the border colour.

Read the subprocess node's label. Pass: the inner rule stays clear of it on
both sides.

Point at the subprocess node. Pass: each docking point draws whole, above the
inner rule.

Set the subprocess step terminal. Then set another step as the initial step.
Pass: each node shows its stamp above the rectangle, and the inner rule sits
inside. Neither hides the other.

Switch to the dark scheme. Pass: both rules stay legible, and neither turns
black on a dark ground. Zoom away from 1 in both directions. Pass: the inner
rule scales with the node and stays inside it.

### Canvas floating anchors (`canvas-floating-anchors`)

Open Studio and a draft with three or more steps. Its paths must store no
docking point, as in a new or just-arranged draft. A path with no stored docking
point takes the automatic side. The first move of one of its steps fixes that
side. Press Arrange and confirm to return a draft to this state. Most of this
entry is a visual judgment against the drawn routes.

Place the steps for each case first. Then add the path through the way-out
menu (`C`), which stores no point. Moving a step afterwards stores the points.

Find a path whose target lies directly below its source, further down than
across. Pass: the path leaves the source's bottom edge at its middle. It
enters the target's top edge at its middle. Every segment stays square.

Find a path whose target lies above its source instead. Pass: the path leaves
the top edge and enters the bottom edge. Watch for the defect: a route drawn
on the far side of the canvas. That means the upward transform did not map
back.

Drag a target around its source, and release it in each of the four quadrants.
Pass: after each release the path keeps the sides it had before the first
move. No route ever leaves at an angle.

Find a path whose target lies left of its source, on the same row and clear of
it. Pass: the path is one short straight line from the source's left edge to
the target's right edge. It does not loop around the outside of either step.

Now drag that target until the two steps overlap horizontally. Pass: the path
still draws, and every segment stays square.

Read the arrowhead in each of the cases above. Pass: it points into the side
the route enters, and it is never sideways to that edge.

Find a guarded automatic path whose route runs vertically. Pass: its sentence
sits on the route and stays legible. It does not overlap a node.

Click a vertical route away from its ends. Pass: that path selects.

Point at a step. Pass: its docking points draw, and no larger handle draws at
the step's right middle. Press one. Pass: the preview is a straight line from
that point to the pointer.

### Canvas edge waypoints (`canvas-edge-waypoints`)

Open Studio and a draft with three or more steps. Most of this entry is a
visual judgment against the drawn routes.

Click a path. Pass: one outlined square appears at the middle of its route,
and no other path shows a square. Click empty canvas. Pass: the square goes.

Drag that square well above both steps and release. Pass: the square fills in,
the route now climbs to it and back down, and every segment stays square.
Watch for the defect: a route that jumps to the new point without passing
through it.

Read where that route leaves its source. Pass: it leaves the top edge, not the
right edge. The anchor faces the waypoint, not the target. That holds for an end with no stored docking point.

Choose Rounded corners. Pass: every corner of every leg becomes an arc, and
the waypoint does not move. Choose it again.

Drag the filled square sideways. Pass: it moves, the route follows, and the
count of squares does not change. It lands on a grid dot.

Bend the same path a second time, using one of the two new midpoint squares.
Pass: the second waypoint lands between the right pair of points. The route
does not fold back on itself, which is what an insert at the wrong index
looks like.

Wait until the header bar reads "Saved just now", then open the draft again.
Pass: the path draws through the same
waypoints, and every step kept its position.

Double-click a filled square. Pass: that waypoint goes. Delete the last one.
Pass: the path draws the straight route it drew at the start.

Find a guarded automatic path and select it. Pass: the midpoint square stays
grabbable, over its sentence or beside it. Deselect. Pass: the sentence reads
whole again.

### Canvas docking points (`canvas-docking-points`)

Open Studio and a draft with three or more steps. Most of this entry is a
visual judgment against the drawn points. A docking point has no panel route
and no key, so only the pointer reaches it.

The flow `e2e/canvas-docking-points.e2e.ts` already asserts several things. A
resting canvas draws no point, and a pointed-at step draws twenty. Opening an
older draft sends no write and shows no "Unsaved changes". A connect drag
rings the nearest point and stores both ends. A reload keeps them, and the
points go when the pointer leaves. A step move keeps both sides of a path.

An end handle drag changes the layout alone. A release over empty canvas
changes nothing. A self path keeps its other end. An end step's refused drag rings no point, and
an end handle drag does not pan. A step keeps its points while the pointer
rests on its end handle. Everything else below stays manual.

Rest the pointer on empty canvas, with no step selected. Pass: no step draws a docking point.

Point at one step. Pass: it draws twenty points. Each upright side holds
three, and each level side holds seven. Move the pointer off the step. Pass:
the points go in the same frame, with no fade.

Point at a step that is not an end, and that a path leaves. Pass: a held point
draws filled in slate, and a free point draws as an outline on paper. Point at
an end step. Pass: its points draw dashed and unfilled.

Press a few units inside a step's border, next to a point, and drag. Pass:
a connect drag starts from the nearest point. Press well inside the step and
drag. Pass: the step moves instead. Judge whether the inward reach feels
right. Too little makes the points hard to grab, and too much leaves little of
the step to move.

Drag from a point toward another step. Pass: that step draws its points, and
a ring of the accent colour marks the nearest one. Release over it. Pass: the
path joins the ringed point. Release a little outside the step's border. Pass:
the path still joins that step.

Drag from an end step's point toward another step. Pass: the points draw and
no ring appears. The release creates no path, and the inline rejection shows.

Move a step that holds a path end. Pass: both ends of the path stay where they
were, on the same points. The route redraws around the move. Watch for the
defect: an end that jumps to the side the automatic rule would pick.

Select a path. Pass: an end handle appears at each end. Drag one to another
point of the same step. Pass: that end hangs on the new point, and the other
end stays put.

Drag an end handle and release away from the step. Pass: nothing changes.
Release over another step. Pass: nothing changes. An end never moves to
another step.

Add a path from a step to itself, through the way-out menu. Select it and drag
one end handle to another point. Pass: that end moves, and the other end stays
where it was.

Press Arrange. Pass: a dialog asks first. Its second note reads "Each path goes back to the
middle of a side." Confirm.
Pass: every path end returns to the middle of a side.

Open a draft that you saved before this change. Pass: no path moves. The
flow asserts the missing write and the missing "Unsaved changes".

Open a draft with an empty layout. Drag from a docking point of one step to another step.
Pass: the new path draws between the two points you chose. No step moves, even
on a draft that stored no position, since the drag stores every step's place.
Pass: Arrange now asks before it moves them. A stored point stays on its step,
and the route redraws.

Check three known limits. On a short path, an end handle's press target can
cover the midpoint square or a waypoint square. Pass: pressing the square's
outer edge reaches it, or lengthening the path does. Take the shortest route,
with two steps 20 units apart. Pass: the two targets cover the whole midpoint
square, so only lengthening the path works.

Two paths between the same regions can share a channel and then read as one
line. Pass: moving a step apart separates them.

Within 12 units of a path's end, the path line takes no double-click while its
source step draws its points. Selecting the path selects that step. Pass: a
double-click farther along the line opens the source step with Ways out open
and that way out selected. A point's double-click opens the step alone.

### Canvas step groups (`canvas-step-groups`)

Open Studio and a draft with four or more steps. Most of this entry is a
visual judgment against the drawn boxes.

Click one step, then shift-click a second. Pass: the configuration pane offers
"Group these steps". Activate it. Pass: a hairline box encloses both nodes,
carrying the name "Group", and the grid dots stay visible through it. Watch
for the defect: a box that hides a node, which means it drew in front.

Drag the box by its NAME. Pass: both members move by the same amount and land
on grid dots. The box follows them, and no other step moves. The interior is
not a handle. A drag started inside the box pans the canvas instead, which
leaves the marquee usable over a group.

Collapse the group. Pass: both members go, one node-sized box remains with an
opaque fill, and it reads "2 steps". A path from a step outside now ends on
that box. A path between the two hidden members does not draw at all.

Shift-drag a marquee over the collapsed box. Pass: the selection reports the
group's own member count, and the summary offers Expand and Ungroup. No
hidden step of any other group joins it.

Expand. Pass: every member returns to the position it held, and every path
draws again.

Wait until the header bar reads "Saved just now", then open the draft again.
Pass: the box, its name and its members are
as you left them.

Ungroup. Pass: the box goes. Every step keeps its position and every path
still draws.

One case this walk leaves to a test. A path may carry a waypoint into a group
that then collapses. `studio-canvas-groups.test.ts` asserts two things about
its route. It passes through the waypoint, and it ends on the box's own side.

### View flags in the form editor (`studio-view-flags-module`)

Open Studio, `purchase-requisition`, step `finance_review`, the form editor,
and select the `vendor` field. Pass: the Asked checkbox reads ticked. This
field carries no `visible` key, and the old checkbox read this state
unticked.

<!-- antislop: allow synonym-rotation -->
<!-- Why: `.claude/rules/ui-glossary.md` fixes "JSON surface" as the one name
     for the raw definition view. The rule reads its "surface" as a synonym for
     the "render" this file uses of a browser painting a page. -->
Untick Asked. Pass: the Required and Read-only checkboxes disable, and any
tick each held clears. Tick Asked again. Pass: both re-enable, still
unticked. Open the JSON surface. Pass: this field's view entry carries no
`visible` key, no `required` key and no `readonly` key.

Tick Required, without touching Asked. Open the JSON surface. Pass: the
entry carries `required: true` alone. Untick Required. Pass: the key goes.

Open the checks rail. Pass: no row names the step's form.

The strip itself cannot author `visible: false` beside `required: true`
anymore: unticking Asked clears Required in the same write. Reach that state
through the JSON surface, where a view entry takes `visible: false` and
`required: true`. Pass: the Steps subject lists one Worth a look row, and its
sentence names the field. Set `visible` back to `true` (or delete the key).
Pass: the row clears.

Give a field `readonly: true` and `required: true` through the JSON surface.
Pick a step no other step's view lists that field editable on. Pass: a
second row names that step and field. Its sentence says nothing fills a
required, read-only field. Add that field to `Action.output` on
any action. Pass: the row clears.

Repeat the walk in German. Pass: the Asked, Required and Read-only labels
and the checks rail heading translate. The two new rail sentences stay in
English, the same as every other sentence the rail shows.

### The note card in the form editor (`field-model-view-note`)

`insertNote`, `moveViewField` and `insertViewNote`'s dedup rule are pure
functions with their own `bun:test` coverage
(`studio-view-layout.test.ts`), and `FieldForm`'s order, group nesting,
hidden case and no-tab-stop rendering carry their own coverage too
(`field-form.test.tsx`). This walk is the one thing neither suite reaches:
whether the real screen wires those functions to a click.

Open Studio, `purchase-requisition`, step `finance_review`, the form
editor. Pass: the palette carries a "Notes" heading and an "Add a note"
button, below the catalog field list. Select the existing note card. Pass:
its own strip opens, reading "Note", with Text, Asked, Width and
group controls. Only a note's strip carries
that group control: a field's group follows its catalog parent.

Edit the Text box. Pass: the canvas card's own preview text updates as
you type. Click Move up. Pass: the card moves one slot toward the front of
the list, the same slot a drag there would give it. Click Remove. Pass:
the card leaves the list and the "Add a note" button still offers a fresh
one. Click "Add a note". Pass: a new card appears, seeded with non-empty
placeholder text, selected, its own strip open.

Read the masthead's issue count. Pass: it still reads issues for this step,
never blanks. Clear the new note's Text box to empty and read the count
again. Pass: it names exactly one Zod issue, the missing base-locale
entry, and every other check the step already carried still shows. Restore
the text or remove the card before leaving.

Open the palette again. Pass: every catalog field still listed there sits
above the Notes section, unaffected by anything just done to a note.

### Groups on the form editor canvas (`group-fields-stay-in-their-group`)

Three suites cover the pure half: `studio-view-tree.test.ts`,
`studio-view-group-sync.test.ts` and `studio-formEditor-groupCanvas.test.tsx`.
None of them fires an HTML5 drag or blurs a typed key, so this walk stays
manual. Start from a freshly seeded `purchase-requisition` draft, and discard
it afterwards.

Open the form editor for step `await_goods`. Pass: the `line_item` card draws
as a box, its members inside it. Select its first member. Pass: its Move up
reads disabled, and so does Move down on the box's last member.

Drag a member card onto the edge of a card at the form's root. Pass: the
pointer shows the browser's own no-drop cursor. Let go there. Pass: every
card keeps its place.

Drag `unit_price` from the palette onto the `line_item` legend itself. Pass:
it lands inside the box, after `quantity`, the box's last member.

Open the Fields tab, select `order`, and move it into `line_item` with its
editor's move control. Return to the `await_goods` form. Pass: the `order`
box draws inside the `line_item` box, with `po_number` inside `order`.

Read the count on the `line_item` box's remove control. Pass: it matches every
card inside the box, the nested `order` box and its member included. Press
it. Pass: the box leaves with all of them, and each field returns to the
palette.

Move `po_status` into `request` the same way. Open the form for step
`po_error`, whose view carried no `request` card. Pass: a `request` box now
holds `po_status`, and the checks rail shows no new entry.

Change the `line_item` group's label to "Line Items". Pass: its key reads
`line_items`. Every form still draws its members inside the box, and the
checks rail shows no new entry.

Select the `resolution` group's key and type `receipt_resolution`. Pass:
every form keeps its layout while you type. Press Enter. Pass: the `receipt`
box keeps its own members, and `discrepancy_note` sits in the renamed box.

On a form holding a note, place the note inside a group with its strip's
group control. Clear that group's key and press Enter. Pass: the checks rail
lists a row saying the note sits in a group the form lacks. Type the key back
and press Enter. Pass: the note draws inside the box again.

The last walk needs a tabbed form and the seeded layout. Discard the draft,
and start this walk from a freshly seeded one. Open the form editor for step
`finance_review`. Its form declares two tabs, "Review" and "Decision". The
`request` and `line_item` boxes draw on "Review", and the `decision` box
draws on "Decision".

Open "Decision" and select `finance_note` inside the `decision` box. Pass:
the strip's tab control reads disabled, set to "Decision". Under it, a line
reads "The group decides the tab."

With "Decision" still open, drag `category` from the palette onto the canvas.
Its catalog group is `request`, whose box draws on "Review". Pass: the canvas
switches to "Review" by itself, with `category` inside the `request` box after
`cost_center`.

Open the Fields tab and select the `decision` group. Clear its key and press
Enter. Return to the `finance_review` form and open "Decision". Pass:
`manager_note`, `finance_note` and `rejection_reason` draw there at the form's
root, outside any box. Open "Review". Pass: none of the three draws there.

Open the Fields tab again. Type `decision` back into the `decision` group's
key and press Enter. Return to the form and open "Decision". Pass: the three
draw inside the `decision` box again. Select each one. Pass: its tab control
reads "Decision", disabled.

<!-- antislop: allow-file synonym-rotation -->
<!-- Why: this file already carries the rule's two collisions elsewhere.
     "JSON surface" is `.claude/rules/ui-glossary.md`'s fixed name, and an
     earlier canvas section's "render" (of a browser painting a page) is a
     different concept the rule reads as a synonym for it. This section's
     own "issue" names the checks rail's EditorIssue concept, per the
     "View flags" walk just above it; an earlier canvas section's "defect"
     names an unrelated rendering bug the rule also conflates it with. -->
### The field matrix (`field-matrix-toolbar-and-inline-editing`)

Open Studio, `purchase-requisition`, at `/edit/fields/matrix`, the Fields
tab's Where fields appear view. Pass: 22 rows, `line_item` drawn as a group header
over its four children, indented once. Pass: 13 columns, in the process's
own step order. Pass: three columns hatch. They are `approval_routing`,
`issue_po` and `receipt_check`, the three steps with no view at all.

Each column header shows the step's label alone. Each row header shows the
field's label with its kind word beneath. No header prints a key.

Pass: a toolbar sits above the grid. It carries a "Hide inert columns"
toggle, a count line reading "54 field entries · 22 fields × 13 steps ·
232 cells the visible steps do not declare", and a seven-line legend,
visible with no click or hover.

Engage "Hide inert columns". Pass: the grid draws 10 columns, none of
them `approval_routing`, `issue_po` or `receipt_check`. The count line
now reads 10 steps and 166 cells. Every row still draws.

Select the "draft" column's Required bulk badge. Pass: it presses, and
every live, unconditional, non-gated cell in that column reads `required`
true. Select it again. Pass: every one of those cells clears its
`required` key.

Click a live cell's Asked checkbox off. Pass: the Required and
Read-only controls in that same cell disable at once, and both clear.
Click it back on. Pass: both re-enable.

Give a view entry `visible: false` and `required: true` through the
JSON surface, then return to the field matrix. Pass: that cell carries a
ring marker, the Checks tab's count reads 1, and a Worth a look row names
the field, exactly as the form editor's own walk above already covers.

Tab to the grid with no cell activated. Pass: exactly one control across
the whole grid carries `tabindex="0"` — the grid's own roving cell.
Press an arrow key. Pass: focus moves one cell in that direction, and
the grid stays the page's one tab stop. Press Home, End, Ctrl+Home and
Ctrl+End. Pass: each moves focus as it did before this change.

Press Enter or Space on a live cell. Pass: its own Asked, Required and
Read-only controls become the grid's only reachable tab stops — three
checkboxes, one per flag. Press Escape. Pass: focus returns to the
cell, and the grid is again the page's one tab stop.
Activate a cell, then click elsewhere on the page. Pass: the cell
deactivates without focus jumping back to the grid.

Switch the studio's content locale to German, on the Settings tab's Process
view. Pass: no column clips or
overflows at 1280px. No column width visibly derives from the English
step label; a German label wraps inside its column instead.

Open `subprocess-loan-parent` for one more check: badge-to-checkbox
alignment (`field-matrix-badge-alignment`). Mark `result`
(`field_l_result`) Technical and place it on `submit`'s form, exactly as
the Technical fields check below does. `submit`'s column now has one
live cell, and Asked is its only eligible flag. Through the JSON
surface, add one more view entry to the `check` step: `amount`, with no
`required` or `readonly` override. `check`'s column now has all three
flags eligible. Neither edit needs to survive past this check.

Pass: `submit`'s column shows one badge, Asked, in the first slot. Pass:
`check`'s column shows Asked, Required and Read-only in slot order. The two
ineligible slots in `submit`'s column leave Asked in place. The word badges
stand wider than the checkbox columns beneath, so only the slot order
aligns.

On `check`'s three-badge column, confirm equal badge width
(`field-matrix-badge-equal-width`). Pass: the Read-only badge renders
exactly as wide as Asked and Required, to the pixel. Each
badge prints its word.

### Technical fields (`technical-field-marker`)

Open Studio, `subprocess-loan-parent` (`examples/subprocess-loan-parent.json`,
`key: "loan_application"`). `field_l_result` (`key: "result"`) is written by
the `check` step's `subprocess.outputMapping` alone; the body declares no
`view` on any step yet.

Open the field catalog and select `result`. Through the JSON surface,
place `result` on the `submit` step's form with `required: true`. This is
the stale-key case the proposal's Why describes.

Back in the field catalog, check Technical on `result`. Pass: a
confirmation names one key it will delete before the check takes effect.
Confirm it. Pass: the field catalog's Technical checkbox now reads
checked, and the JSON surface shows no `required` key left on `submit`'s
view entry for `result`.

Open the form editor's per-step strip for `submit`, `result` selected.
Pass: the strip offers Asked and Width. It offers no Required or
Read-only control. Note how the strip's layout reads with the two
controls gone — this is the browser-check judgment design.md's Open
Questions leaves to implementation time.

Open the field matrix. Pass: `result`'s row header carries a
technical-field marker, visually distinct from the flagged-cell ring
marker. Note its exact visual form — the matrix's own open judgment.
No other row carries the marker. `result`'s cell on `submit` shows its
Required and Read-only checkboxes disabled; its row header offers no
Required or Read-only bulk badge, but still offers the Asked one.

Select a `type: "group"` field in the field catalog. Pass: its Technical
checkbox is disabled. Select one of its children instead. Pass: that
child's own Technical checkbox is enabled.

Publish the draft. Pass: it succeeds — the stale key is gone, and a
technical field's view entry now declares neither `required` nor
`readonly`.

Return to the field catalog and remove `check`'s `subprocess.outputMapping`
entry for `result` (through the JSON surface). Pass: the checks rail
lists a row under Fields saying `result` is technical and nothing fills it.
The row belongs to the field itself.

### Automatic canvas layout (`studio-canvas-auto-layout`)

Open Studio, `purchase-requisition`, the canvas. Pass: the toolbar
carries a third control, Arrange, beside Fit to view and Rounded
corners.

Click Arrange on the freshly seeded draft. Pass: no dialog
appears, since no step carries a hand-placed position yet. All 13 steps
land at distinct, non-overlapping positions, in a legible left-to-right
flow. The browser console shows no error.

Click Arrange again. Pass: the dialog "Arrange every step?" opens now. Every
step carries an explicit position from the first arrange. Press Cancel. Pass: every step's position stays exactly where the first
arrange left it.

Drag a step Arrange has just positioned, by a real pointer gesture
covering exactly 3 grid steps in `x` and 2 in `y`. Pass: the step lands
at exactly that delta from its arranged position, with no extra offset.

Select two steps and group them. Note their relative offset. Click
Arrange, and press Arrange in the dialog. Pass: the group's own position on the
canvas changes, and the two members keep their exact prior relative
offset.

Collapse the group. Drag a waypoint onto a nearby path by hand. Click
Arrange, and press Arrange in the dialog. Pass: the collapsed group still
renders as one box, and its members still keep their relative offset.
The waypoint is gone.

Switch the account menu's Language to German. Pass: the button still
reads "Arrange". The studio catalog carries English only, the same
finding the field matrix's own walk above already made. The toolbar's
three buttons stay well inside a 1280px viewport either way.

### The canvas ribbon and the bench (`studio-step-bench`)

Source: `studio-step-bench` tasks 5.2 to 5.4.

Seed the database and open a draft on the structure surface.

Pass: the ribbon shows its bar and a fit-scale band, and no palette. The bar
holds one `<button type="button">` carrying `aria-expanded="false"` and
`aria-controls="studio-canvas-ribbon-body"`. It also holds the collapsed
checks summary.

Activate the control. Pass: the full canvas shows, with the palette. Drag a
Step entry onto the canvas, name the pending step and press Enter. Pass: a new
step lands at the drop point.

Reload. Pass: the ribbon shows its band again. Expand it, wait until the header
bar reads "Saved just now", then read the saved `layout` blob. Pass: it carries no key naming the ribbon.

Choose the checks summary. Pass: its list, grouped by subject, opens in place and pushes
the bench down. It casts no shadow, and it states the publish verdict.

Choose a row in the steps register. Pass: the configuration pane opens that
step, the row carries `aria-current`, and its node reads as selected.

Resize to 1000px wide. Pass: the steps register collapses to a disclosure
above the configuration pane, and no column clips.

### The change list in the publish dialog and on Versions (`studio-step-bench`, `changes-tab-entity-change-list`)

Source: `studio-step-bench` tasks 3.1 and 3.2; `changes-tab-entity-change-list`
task 6.1.

Seed the database and open a draft of `purchase-requisition`.

Choose `quantity` on the Fields tab and open its Developer view. Pass: it
reads "This field is in a published version. The label no longer sets its
key."

Rename its label. Pass: Key still reads `quantity`, since a
published field's key stays. Press Publish, then Show in the dialog's Changes
row. Pass: a Fields row stands folded under the Fields heading, its stamp
reads Changed. Press Cancel.

Back on the Fields tab, rename `unit_price`'s label too. Pass:
open its Developer view. It reads the same sentence. Key still reads
`unit_price`.

Press Publish, then Show again. Pass: a second Fields row now stands beside
the first. Press Cancel.

On the Settings tab's Process view, add the `de` locale. That
makes German the content locale. Give `quantity` the German label `Menge`.
Publish.

Rename `quantity`'s German label to `Anzahl`. Press Publish,
then Show. Pass: `quantity`'s row reads `Menge` before and `Anzahl` after.
Both read as German, since the content locale reads the `de` entry on both
sides now. Press Cancel.

Open Versions from the `⋮` menu. Pass: it opens on the draft's changes, and
`quantity`'s row reads `Menge` before and `Anzahl` after.

Switch the account menu's Language to German. Pass: the dialog's change list
and the Versions screen still read English. The studio catalog carries English only, the same finding the two
walks above already made.

### The Versions screen: A as before, a waiting line, and a fetch failure (`changes-tab-entity-change-list`)

Source: `changes-tab-entity-change-list` task 6.1.

Seed the database. The seed publishes `laptop_inventory` as version 1, with no
contract. Create its draft from the process list. Open Settings, then What it
takes in and gives back. Tick "this process is subprocess-callable" and add
the outcome `issued`.

On the Steps tab, open the Issued end step and choose `issued` as its
outcome. Publish version 2.

Open the Versions screen. Mark version 1 as side A and version 2 as side B,
then choose Diff selected. Pass: a waiting line stands while both bodies
load, then the change list replaces it. The heading reads "Version 2
compared with version 1". Side A stays the before
side, whichever column marks it.

Pass: no row names the cancel-sink step or its `cancelled` outcome. Publishing
compiles that step into both bodies. Only version 2's contract binds
`cancelled` to it, so the two sinks differ. The strip before the compare alone
keeps them out of the list.

Back on the draft, add a field on the Fields tab, label it `Condition`, and
wait until the header bar reads "Saved just now". Return to the Versions screen and choose Diff draft against base. Pass:
the heading reads "Draft compared with version 2". The `Condition` row stands
under Fields, stamped Added. A compare passing the draft first would stamp it
Removed.

Reload the screen. With playwright-cli's `route` command, mock `GET
/processes/:processId/versions/:version` to answer 500 for one version's id.
Choose Diff selected again. Pass: one waiting line stands, then the error
banner takes its place.

### Keyboard focus hand-off from a Fix control (`changes-tab-entity-change-list`, `studio-checks-by-subject`)

Source: `changes-tab-entity-change-list` task 6.1; `studio-narrow-widths` task
5.32. `studio-checks-by-subject` moved the press from the row to its Fix
control. The entry "Checks by subject" walks every landing.

Open a draft with a check on a step's Ways out. Delete the process's `key` line
on the JSON surface and press Apply, which raises the check on the process
key. Reach the Checks tab by keyboard and press Enter on the
Fix control of the Ways out row. Pass: Steps stands open on the owning step,
Ways out stands open, and focus lands on the Ways out header.

Return to the Checks tab and press Enter on the Fix control of the process
key row. Pass: Settings stands open on the Process view, and focus stands on
the Settings tab's own button.

Open Checks in a window 400px wide and scroll the tab row to its start. Reach
the process key row's Fix control by keyboard and press Enter. Pass: focus
lands on the Settings tab's own button, and Settings stands open. Under
`playwright-cli`, this `run-code` function reads the Settings tab against the
row.

```js
async (page) => {
  const twoFrames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await twoFrames();
  return page.evaluate(() => {
    const row = document.querySelector('[role="tablist"][aria-label="Process surface"]');
    const tab = document.getElementById("studio-tab-settings");
    const r = row.getBoundingClientRect();
    const b = tab.getBoundingClientRect();
    return {
      focused: document.activeElement === tab,
      open: tab.getAttribute("aria-selected") === "true",
      leading: b.left - r.left,
      trailing: r.left + row.clientWidth - b.right,
      atEnd: row.scrollWidth - row.clientWidth - row.scrollLeft <= 1,
    };
  });
}
```

Pass: `focused` and `open` read true. Pass: `atEnd` reads true, `leading`
reads 31 or more and `trailing` reads -1 or more. Settings, the last tab,
stands whole in view, with the row at its end.

### `useFail`: no refetch loop

Source: `ponytail-web-client-catalog-dedup` design.md decision 2.

Open any screen that loads on mount through `useFail`, for example the admin
Users screen. Watch the network panel for ten seconds. Pass: the load request
fires once. Reload the page and repeat on a second screen from a different
area, for example the studio Templates screen.

This stays manual because the hazard is a render loop, not a wrong value.
`useFail`'s returned callback must keep one identity for the life of the
component. A re-created callback would make every effect listing it as a
dependency re-run each render. That re-run would refetch in a loop.
`packages/web` has no DOM test runner. `studio-draftToolbarState.test.ts` and
`studio-processHeaderLogic.test.ts` both note this in their own headers. No
suite here ever re-renders a component, so none could catch it. A pure-logic
test covers `is401`, the branch inside the hook; it cannot cover the hook's
own render stability.

### Studio canvas: drop a rail step onto a path to insert it

Source: `canvas-edge-affordances` tasks 6.6-6.8.

Open a draft holding at least one path between two steps. Drag a Step from
the expanded ribbon and hold it over that path before releasing.

Pass: the path renders in a heavier, accent-colored stroke while the drag
holds over it. No other path does. Release. Pass: a dashed pending step stands
at the release point, and the path keeps its heavier stroke. Type "Check" and
press Enter.

Pass: the step "Check" lands at the release point, selected. The source step's
path now names the new step, with its guard and priority unchanged. The new
step holds one path naming the old target.

Drag an End from the rail over the same kind of path and release. Name the
pending step and press Enter. Pass: the end step drops free-standing, at the
release point. The path it released over
still names its original target. No drop-target stroke drew during that drag
either.

Then collapse a group holding the source step, so its path renders to the
group's box. Repeat the first drag over that path, and name the pending step.
Pass: the drop still inserts the new step. The new step joins no group and stays visible.

A synthetic `click` cannot drive this. The rail's drag reports its moving
position through `onPointerMove`. Only a real pointer sequence fires that, a
tool that dispatches trusted pointer events, e.g. `playwright-cli`.

### Panels screen: Fields and Data sources as list and detail (`panels-list-and-detail`)

Source: `panels-list-and-detail` tasks 6.5-6.6.

Open a draft with many fields (`purchase_requisition`, 29 rail entries, one
data source) and go to `/edit/fields`.

Pass: the rail lists 29 entries under Fields. Nine stand at the top level:
eight groups and the plain field `po_status`. The other twenty sit inside
those groups, each indented once, `line_item`'s four among them. No row prints
a key. The main view renders one editor alone, for the first entry,
`line_item`. That row alone carries `aria-current`.

Click a top-level field (`request`, a group). Pass: the view switches to
that field's editor and the rail marks it current.

Click a nested child (`item_description`, under `line_item`). Pass: the rail
marks `item_description` alone and leaves `line_item`'s entry unmarked. The
view shows `item_description`'s own card, and that card opens at its top.

Click "+ Add field" (either the rail's own entry or the panel's own button;
both call the same handler). Pass: a new "(unnamed field)" entry appears
last in the entity rail, selected. Keyboard focus sits in its label input,
and the rail shows the entry. Its issue mark reads "2", aria-label "2
issues": the empty base-locale label and the empty key.

Click "Remove field". Pass: no dialog opens, since the new field has no
reach. The field `invoice`, the top-level entry just before it, becomes
selected, with keyboard focus on its rail entry.

Open the Fields tab's Where values come from view. Pass: the Fields rail
leaves, and the data sources rail stands in its place. The two never stand at once. The
new rail lists `approved_vendors` and an "+ Add data source" entry.

Click "+ Add data source". Pass: a new "(unnamed data source)" appears,
selected at once. Click "Remove data source". Pass: `approved_vendors`, the
only remaining entry, becomes selected.

Reload the page: a fresh navigation to the same URL. Pass: selection resets
to the first field, `line_item`. That matches the reset a canvas round
trip already gives every other screen-owned selection here.

Open Where values come from with two data sources, select the second, then
reload the page. Pass: the rail marks the first data source alone, and the
view shows its editor.

Give a data source a key longer than the rail is wide. Pass: the rail entry
shows the key cut off on its one line. No character of it wraps onto a line
of its own.

Open Where fields appear. Move roving focus to a live cell and press Space to
activate it. Open the Settings tab, then press the Fields tab again. Pass:
the same cell still holds roving focus and still reads activated.

Throughout: zero console errors or warnings. `playwright-cli console`
reported 0/0. A screenshot confirmed the field CSS: label above control, the
`key` input in the mono face, hairline dividers between rail rows. Every
input took a sharp corner, and the checks rail read clean throughout.

### Base-locale control moves the content locale on a well-formed value

Source: `ponytail-studio-small-cuts` task 5.1.

Open a draft of `purchase_requisition`. Open Settings, Process view. Type
into Base language: first `d` alone, then complete it to `de`.

Pass: after `d`, the content-locale switcher still reads `en` selected. A
`d` option appears in the list, but selection stays put. After `de`, the
switcher's selection moves to `de`. Typing `en` back over it moves the
switcher back to `en`.

This exercises the kept `processHeaderLogic.ts` (`resolveBaseLocaleChange`).
It also exercises task 1's `EditScreen.tsx` `useState` change. The
base-locale wiring and the `savedBody` state it feeds both had to survive
that conversion.

### A 409 conflict and reload read the unsaved-changes gate correctly

Source: `ponytail-studio-small-cuts` task 5.2.

Open the same draft in two tabs. In tab 2, edit the process label and wait
until its header reads "Saved just now". That advances the revision. In tab 1,
edit the process label differently.

Pass: about a second later, tab 1's autosave answers 409. The header reads
"Unsaved changes", and a conflict banner appears with a Reload action. No
second `PUT` follows.

Click Reload. Pass: the header reads "Saved". Open the Settings tab's Process
view and its Developer view. Pass: the revision matches tab 2's.

Edit the label once more. Pass: the header reads "Saving…", then "Saved just
now". The reload does not turn the dirty gate off for good.

This is the regression task 1's `useReducer`-to-`useState` conversion
exists to guard. `EditScreen.tsx` now seeds `savedBody` with
`useState<Draft>(() => structuredClone(draft))`. It advances that state
only through `(body: Draft) => setSavedBody(structuredClone(body))`.
`DraftToolbar`'s `reload()` calls that wrapper.

A dropped clone would leave a byte-identical draft reading dirty. So would
a dropped advance on reload. Either bug persists for the rest of the
session. `studio-draftToolbarState.test.ts` pins that exact bug at the unit
level. Here the real conflict and reload sequence drives it in a browser
instead.

### Unsaved draft: every exit asks first, and a 401 keeps the work (`guard-unsaved-studio-draft`)

Source: `guard-unsaved-studio-draft` task 4.1, reworked for autosave by
`studio-draft-autosave-and-save-points`.

No `bun:test` assertion can click a menu, hold a drag or read a rendered dialog.
Run these eight checks in a real browser. Open the production bundle on the
engine's own port. Sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, choose "Create draft" on the row
"IT Offboarding".

Autosave sends a change about a second after the pause, so a plain edit never
stays unsaved. Each check holds a draft unsaved with a playwright route. The
route fulfills only `PUT /drafts/:id`, with status 422. A refused save is not
retried.

While the route stands, the state line reads "Unsaved changes". A banner reads
"Your latest changes stay in this tab, unsaved. The server refused them, so
trying again may not help. To keep them, copy the text from the JSON surface."
beside Try again, under the stamp "Not saved". To end the hold, unroute the answer
and press Try again. Pass: the state line reads "Saved just now".

Each check opens `/studio/processes/<id>/edit` for that draft, unless it names
another route. Each prompt is the studio's own dialog, so the check reads its
heading and presses its controls. Only the `beforeunload` prompt in check 5 is
native.

**1. The groups link.** Open `/studio/processes/<id>/edit`. Put the 422 route
up. On the Fields tab, change a field's label. Pass: the header bar reads
"Unsaved changes".

Open Settings, then Access, and choose "Manage assignment groups for this
process".
Pass: the dialog "Leave this draft?" opens with Cancel focused. Its body reads
"Detent could not save your latest changes, so they go with it. The saved draft
stays." Cancel keeps the screen and the new label.

End the hold. Choose the same link again.
Pass: the browser navigates to `/admin/groups?processId=<id>` with no prompt.

Open the draft again, put the 422 route up and change the label once more.
Choose the link a third time and press Leave without saving. Pass: the browser
navigates to the same address.

Open the draft once more with no route. Change the label and choose the link
at once. Pass: no dialog opens. Studio saves first, and the browser navigates.

**2. The account menu.** Open the draft, put the 422 route up and change a
field's label. Open the account menu, "Account" in the header, and choose
"Tasks" under "Go to".

Pass: the same dialog opens. Cancel keeps the draft, and the menu
stays closed.

Choose "Your profile", then "Log out". Pass: each one opens the same dialog,
and Cancel keeps the draft and closes the menu.

End the hold. Choose "Tasks" under "Go to". Pass: the browser navigates to `/app`
with no prompt.

Open the draft again and choose "Your profile". Pass: the browser navigates
to `/profile` with no prompt. Open the draft once more and choose "Log out".
Pass: the browser returns to `/login` with no prompt.

**3. A layout-only change.** Open `/studio/processes/<id>/edit` on the
Map tab and put the 422 route up. Drag one step to a new position and change
nothing else. Pass: the header bar reads "Unsaved changes".

Choose "← Processes". Pass: the same dialog opens. Cancel it.

End the hold. Choose "← Processes"
again. Pass: the browser navigates to the process list at `/studio` with no
prompt.

Put the 422 route up and drag a step again, changing nothing else. Choose
"Publish" in the header bar. Pass: the Publish dialog does not stay open, and
the failed-save banner stands. The press publishes nothing.

**4. A drag during a slow save.** Delay the answer of `PUT /drafts/:id` by a
few seconds. A playwright route that waits before it fulfills does this. Change
a label and wait until the request leaves, about a second. Before the answer
arrives, drag a step to a new position.

Pass: after the answer, the step stays at the new position. The state line
reads "Saving…" again, because the layout moved during the request. A second
`PUT` carries the new position, and the line then reads "Saved just now".

Now the conflict path. Drag a step. Make `PUT /drafts/:id` answer 409 with a
playwright route. The route fulfills only the PUT, with status 409 and the body
`{"error":{"type":"draft-conflict","message":"Conflict."}}`. Pass: about a
second later, the conflict banner appears with a "Reload" button.

Press Reload. Pass: the header bar reads "Saved" or "Saved at". Choose "Publish". Pass: the
dialog opens, and its confirm is live and does not read "Saving…". Cancel the
dialog and unroute the answer.

**5. Tab close and reload.** Put the 422 route up and change a label. Reload
the tab.
Pass: the browser's own leave prompt appears. Automation must accept or
dismiss the `beforeunload` dialog.

End the hold, then reload again. Pass: no prompt appears. The prompt text belongs to
the browser, so the check reads only whether the dialog fires.

**6. A 401 on save.** First prepare the second account. In another browser
context, log in as `demo-developer@example.test`, password
`seed-demo-password`. Read `actor.id` from the `POST /auth/login` response in
the network log.

In the first context, open the draft's Settings tab and its Access view. Type that id into the
Developer list's add box and press Add. Pass: the id appears in the Developer
list. Without it, the second account meets a refusal screen at the end of this
check.

Make the save answer 401: a playwright route that fulfills
`PUT /drafts/:id` with status 401 does this. Change a label. Pass: the login
screen appears within a few seconds.

Unroute the answer and log in again as `demo-superuser@example.test`. Open the
same draft. Pass: a notice reads "Detent kept unsaved changes to this draft in
this browser tab." It offers "Restore unsaved changes" and "Discard them".

Choose "Restore unsaved changes". Pass: the label returns, and the notice is
gone. The state line reads "Saving…", then "Saved just now".

Make the save answer 401 again and change a label. Log in and open the draft
once more. Choose "Discard them". Pass: the notice goes, and the draft shows
the saved label.

Change a label with the 401 route up. Unroute the answer,
log in as `demo-superuser@example.test` and open the draft. While the notice
shows, change another label.

Pass: the header bar reads "Unsaved changes", and no `PUT` goes out. The notice
holds the saves.

Choose "Restore unsaved changes". Pass: the dialog "Replace your current
changes?" opens. Press Cancel. Pass: the notice stays,
and the draft keeps the newer label. Choose "Restore unsaved changes" again and
press Replace them. Pass: the label from the 401 session returns, and the notice is gone.

Keep the 401 route up. The restored draft saves on its own and meets the 401.
Pass: the login screen appears. Leave the first context alone. In the second
context, open the draft, change a label and wait until the header reads "Saved
just now".

Back in the first context, unroute the answer and log in as
`demo-superuser@example.test`. Open the draft and choose "Restore unsaved
changes". Pass: about a second later, the conflict banner appears, because the
restore kept the stored revision. Press Reload. Pass: the
header bar reads "Saved" or "Saved at", and the draft holds the label from the second
context.

Change a label with the 401 route up. Unroute the answer,
log in as `demo-superuser@example.test` and open the draft. Change another
label. Open Settings, then Save points, and type a name.

Delay the answer of `PUT /drafts/:id` by a few seconds and press "Save this
point". The name saves the draft first, even under the notice. While the save
runs, inspect the notice. Pass: both buttons carry the `disabled` attribute.

After the answer arrives, the header bar reads "Saved just now". The notice
stands with both buttons live. Only a choice on the notice removes the copy.

Change the label again with the 401 route up. At the login
screen, log in as `demo-developer@example.test` on the same tab. Open the same
draft.

Pass: the header bar renders for that account, which proves it may open the
draft. Only then read the notice. Pass: no notice appears, because the stored
copy belongs to the first actor. A refusal screen instead of the header bar
proves nothing, so repeat the Access view step.

Last, a browser Back during a backoff. Make `PUT /drafts/:id` fail with a
network error. A route that aborts it does this. Change a label. Pass: the
banner reads "Your latest changes stay in this tab, unsaved. Detent keeps
trying."

Press the browser's Back. Unroute the answer, then return to the draft with
the browser's Forward. Pass: the notice reads "Detent kept unsaved changes to
this draft in this browser tab." It offers the copy.

Close the tab instead of returning, then open the draft in a new tab. Pass: no
notice appears, because the copy lived in the first tab's `sessionStorage`.

**7. Discard draft after a drag.** Drag a step on the Map tab. Open the header
bar's `⋮` menu and choose "Discard draft" under Draft. The application's own dialog,
"Discard this draft", opens. Confirm it. Pass: no native browser prompt
appears, and the screen returns to the process list.

**8. A 401 on a clean draft.** Open the draft and change nothing. A clean
draft sends no save, so force the 401 on another request. Open Settings,
then Access. Make `PUT /processes/:id/access` answer 401 with a playwright route.

Type any text into the Developer list's add box and press Add. Pass: the login
screen appears.

Unroute the answer and log in as `demo-superuser@example.test`. Open the same
draft. Pass: no notice appears. Read `Object.keys(sessionStorage)` in the page.
Pass: no key starts with `studio.draftStash`.

Two checks stay manual-only and sit outside the eight. On wide screens the
notice puts its message and both buttons in one row. The message wraps at the
68-character measure and the notice stacks below 40rem. Focus lands on the open
tab after either button. Only a live render at a real width shows the first.
Only a keyboard pass shows the second.

### Autosave and save points (`studio-draft-autosave-and-save-points`)

Source: `studio-draft-autosave-and-save-points` task 7.3.

`e2e/draft-autosave.e2e.ts` and `e2e/save-points.e2e.ts` cover the request
counts, the dialogs, the leave flows and the Try again focus in Chromium. Six
things stay manual: a screen reader, a pointer drag across an answer, a width
that a clock decides, a wrapped name, the browser's own close prompt and a
browser other than Chromium. Use the production build. Sign in as `demo-superuser@example.test`. Open the draft of "IT
Offboarding".

1. **Opening writes nothing.** Open the Network log, then open the draft and
   visit each of the six tabs. Pass: no `PUT /drafts/:id` goes out, and the
   state line reads "Saved".
2. **The pause, then the state.** Type in a field's label and keep typing for
   twelve seconds. Pass: the state line reads "Saving…", and a `PUT` lands
   within ten seconds of the first key, though you never paused. Stop typing.
   Pass: one more `PUT` follows about a second later, and the line reads "Saved
   just now".
3. **Past the minute.** Wait until a minute has passed since the save.
   Pass: with no input from you, the line reads "Saved at" and the time of
   that save. Make a change. Pass: the line leaves that wording and reads
   "Saved just now" again.
4. **The words keep their place.** On a draft at rest, read the line. Pass: no
   hole stands between "Saved" and "· v1 published". Change a label. Watch Test,
   Publish, the `⋮` trigger and the version while the line moves between "Saving…"
   and "Saved just now". Pass: none of them moves sideways, and only the normal
   space stands after "Saved just now". Repeat at 1280px and at 800px.
5. **A drag across an answer.** Delay the answer of `PUT /drafts/:id` by three
   seconds. Change a label, then drag a step on the Map tab while the request
   runs. Pass: the step keeps the drop position when the answer lands, and a
   second save follows.
6. **A screen reader.** Turn a screen reader on. Type in a label until it saves.
   Pass: it announces nothing for "Saving…" or for "Saved just now".

   Make a save fail. Pass: it announces "Unsaved changes" once. Press Try again
   after the route clears. Pass: it announces "Saved" once.
7. **Try again and the focus.** Make `PUT /drafts/:id` answer 422 with a
   playwright route. Change a label, Tab to Try again and unroute the answer.
   Press Enter. Pass: the focus ring stands on the state line when Try again
   goes.

   Repeat in Firefox and in Safari. Pass: the same. A browser that fires
   `blur` as a focused button leaves the page may drop the focus instead.
   `AUTOSAVE-5` in `docs/decisions.md` records that gap.
8. **Naming a save point.** Open Settings, then Save points. Pass: the view
   reads a label "Name this save point", one input and the button "Save this
   point". A draft with no points reads "No save points yet."

   Press the button with the input empty. Pass: the input reads "Give this save
   point a name." and no request goes out.

   Type a name and press the button. Pass: a status line reads the name in
   curly quotes, the row appears and the input empties.

   Go to the Map tab and choose "Save points" in the `⋮` menu. Pass: the view
   opens, and the focus stands on the name input.

   Name a point with 120 characters and one with a long unbroken word. Pass: each
   name wraps inside its row at 1280px and at 420px. Nothing clips, and Restore
   and Remove stay beside the name or under it.
9. **Restore.** Change a label so it differs from the point. Choose Restore on
   the row. Pass: the dialog names the point and who saved it. Its note says
   that the draft goes back and that your work becomes a save point.

   Confirm. Pass: the label returns to the point's text. A second row reads
   "Before restoring" and the first name, and the status line names both. The
   focus stays on the control of the restored row.
10. **Remove.** Choose Remove on the "Before restoring" row. Pass: the dialog
    reads "This save point goes for good. The draft stays as it is." Confirm.
    Pass: the row goes, the status line names it, and the focus lands on the name
    input.
11. **The bound.** Name fifty save points. Pass: when the fiftieth lands, the
    input and button give way to the sentence "This draft holds 50 save
    points." and the focus moves to that sentence. Remove one. Pass: the form
    returns with the focus on the name input.
12. **Discard.** Open the discard dialog from the `⋮` menu. Pass: it states that
    the published versions stay and that the draft's save points go with it.
    Cancel it.
13. **The Player.** Change a label and press Test. Pass: the Player opens with
    no dialog. "Test this draft" leads, filled. Click it. Pass: the test
    instance shows the new label. "Start a case from the published version"
    stands beside it, outlined.

    Narrow the window to 420px. Pass: that outlined label wraps inside its
    button. It clips nothing and does not overflow the row.
14. **The notice holds the saves.** Make the save answer 401, change
    a label and log in again. Open the draft. Pass: the notice reads "Detent
    kept unsaved changes to this draft in this browser tab." Change a label while
    the notice stands, then wait ten seconds. Pass: the header bar reads
    "Unsaved changes", and no `PUT` goes out while the notice stands.
15. **Unapplied JSON and the browser's prompt.** Open the JSON surface and type a
    space. Pass: the state line reads "Unsaved changes". Close the tab. Pass: the
    browser's own prompt rises, and declining it keeps the text. Type the space
    back out. Close the tab again. Pass: no prompt rises.

### Selecting a path shows the source step's Ways out section with the row highlighted

Source: `redesign-step-inspector`, `studio-step-bench`.

On the canvas, select a step. Then click one of its outgoing path edges. The
way out's sentence works as a click target.

Pass: the step page switches to the path's source step. The Ways out section
stands open with its body. The selected path's own row shows a highlight
border, distinct from the section's other rows.

This exercises `selectedPathId`. The state lives in `EditScreen.tsx`, and
the edge click sets it through `CanvasView.tsx`'s `onSelectStep`. In
`PathsPanel.tsx`, a row whose id matches takes the `pathRowSelected` style.

### The no-assignment warning renders on a non-terminal step and not on a terminal one

Source: `ponytail-studio-small-cuts` task 5.4.

On the canvas, select a non-terminal step with no `assignment` set. Use
`approval_routing` on the `purchase_requisition` draft. Its Assignment
section stands open on the step page. Then select a terminal step with no
`assignment`, `closed`, whose Assignment section stands open too.

Pass: the non-terminal step shows "This step has no assignment. Only the
starter or an admin can act on it, and it stays out of everyone's My-tasks
inbox. Publishing still works." beside the assignment editor. The terminal
step shows no such warning.

This exercises task 2.2's inlined `assignmentWarning` guard. Today it is
`showAssignmentWarning` in `StepPage.tsx`, true for a non-terminal step with
no `assignment`. The section renders `stepSections.noAssignmentWarning` when
it holds.

### The Tools screen's CEL scratchpad populates its field catalog

Source: `ponytail-studio-small-cuts` task 5.5.

Open `/studio/tools`. Pick a process (`purchase_requisition`) and its
current draft as the field catalog. Type a CEL expression that names a real
field key, `data.quantity > 0`. Then type one that names a bogus key,
`data.totally_bogus_field_xyz > 0`.

Pass: the real-field expression reports "Parses and type-checks against
this catalog." The bogus-field expression reports a "No such key" error
naming it. Both outcomes need the field list to have populated from the
fetched draft body. Neither reads correctly against an empty list.

This exercises task 2.3's inlined `extractFields` read, now inline in
`ToolsScreen.tsx`'s `selectCatalog` callback.

### Canvas: node, group, waypoint, connect-drag and marquee gestures still move, connect and select

Source: `ponytail-studio-small-cuts` task 5.6.

On the `purchase_requisition` draft's canvas, run five gestures. Drag a
step node to a new position. Multi-select two steps, group them, then drag
the group box. Select a path and drag its midpoint handle to insert a
waypoint. Drag a docking point of a non-terminal step to another step to
create a new path. Shift-drag a marquee over several steps.

Pass: each gesture gives the same result the pre-change five separate
handlers gave. The node's and the group's on-screen position moved to the
drop point. Each element's `getBoundingClientRect()`, read before and
after, confirmed the move. The waypoint drag inserted a real waypoint: a
second midpoint-insert handle appeared past it.

The connect-drag added a new path to the source step's `paths` array,
targeting the correct step id. The visual edge alone did not confirm this
at this draft's zoomed-out scale, so the JSON surface did. The marquee
selected exactly the steps inside its bounding rectangle: "Steps selected:
5", with all five outlined.

`playwright-cli`'s `drag <start> <end>` command does not apply here. It
only drags between two existing elements, never to an arbitrary canvas
point. Every gesture instead needed a raw
`mousemove`/`mousedown`/`mousemove...`/`mouseup` sequence. Each read fresh
coordinates from `getBoundingClientRect()`, via `playwright-cli run-code`.
The accessibility snapshot's refs carry no pixel position. Panzoom's own
scale and pan also move node positions between actions.

The marquee needed one thing more. It needed
`page.keyboard.down('Shift')` before the mouse sequence, and `up('Shift')`
after it. `click --modifiers` only applies to a full click action. It never
applies to a raw mousedown/mouseup pair.

A docking point is small. At this draft's fit-to-view scale it draws as a
circle a few pixels wide. `playwright-cli
mousewheel 0 -- -N` zoomed the canvas in enough to hit it. Pass the `--`
explicitly. A bare negative delta parses as a flag instead.

A tall configuration pane can also push the canvas element far down the
page. That is a pre-existing layout property, unrelated to this change.
Reading `getBoundingClientRect()` fresh before each interaction, instead of
reusing an earlier snapshot's ref, handled that on its own.

### Chrome.tsx account menu: native Popover open, position and dismissal

Source: `web-client-ponytail-cleanup` task 11.6.

Sign in and open the account menu from the header's Account button. Nine
checks follow. A trigger click, an outside click, and Escape come first.
Then the language picker, an area-switcher entry, and the profile entry.
Then a mousedown-inside/drag-outside/mouseup sequence, a same-browser
floor check, and the logout entry.

Pass, by check:

- Trigger click: the menu opens. `aria-expanded` reads `"true"`. A rect
  check on the menu and the trigger confirms the position. The menu's top
  sits at the trigger's bottom edge, plus the gap. Its right edge lines up
  with the trigger's. It does not center in the viewport.
- Outside click: the menu closes. `aria-expanded` returns to `"false"`.
- Escape: the menu closes. `document.activeElement` is the trigger button
  again.
- Language picker: a changed selection changes the interface locale. The
  menu stays open; `:popover-open` still reads true.
- Area-switcher entry: the menu closes and the shell navigates to that
  area's URL prefix.
- Profile entry: the menu closes and the shell navigates to `/profile`. A
  second click on it while already on `/profile` closes the menu too. That
  case carries no route change, so `Chrome` never unmounts: the explicit
  `hidePopover()` call task 7.3 added is what closes it there.
- Mousedown-inside/drag-outside/mouseup: the menu stays open through the
  whole sequence. Native light-dismiss keys off the pointerdown location,
  not the pointerup location. The pointerdown lands inside the menu, so no
  dismissal arms at all. Design.md's stated risk, that the drag might
  close the menu, did not materialize.
- Same-browser floor check: login, the task list and the studio canvas all
  render and respond. The account menu opens, positions below and
  right-aligned, and dismisses on an outside click, all on the one browser
  `playwright-cli` drives. That browser runs materially newer than the
  `build.target` floor (Chrome 114/Safari 17/Firefox 125). This check did
  not install and drive those exact versions. It confirms the mechanism
  works on a modern engine, not on the stated floor itself.
- Logout entry: the menu closes and the shell returns to `/login`.

A CSS bug surfaced during this walk. `.shell-menu` carried an unconditional
`display: flex`, needed back when the menu mounted only conditionally.
That declaration outranked the popover UA stylesheet's
`[popover]:not(:popover-open) { display: none }`: an author-origin
`display` wins the cascade over a user-agent one, regardless of
specificity. The closed menu stayed laid out at its would-be open
position and intercepted the trigger's own click. The fix moves
`display: flex` and the rest of the flex layout onto a
`.shell-menu:popover-open` rule. The UA's `none` now stays in force while
closed.

### The Field tab's disclosures, the rail row, and the Default-value editor (`field-catalog-editor-rework`)

Source: `field-catalog-editor-rework` task 6.5.

Open a draft with several fields (`purchase_requisition`) and go to
`/edit/fields`.

Pass: the rail lists each field by its resolved label alone. No row prints
a key.

Select a field. Pass: the card shows its name line, the Name and Description
inputs and the Kind picker without opening anything. A badge beside the Name
input reads "base locale". More stands closed.

Open More, then "How it will look". Pass: it expands in place, and the rest of
the card stays on screen.

Select a `string` field with static options and open More. Pass: the
sub-headings read "Where values come from", "Default value" and "Validation",
in that order. The column mapping shows only when the field's data source is
mappable. Choose an option in the Default value's own control, then switch to
the JSON surface. Pass: the field's `default` key carries that option's value.

Open the Default value's Developer view and type a CEL expression. Pass: no
parse error shows, and the JSON surface's `default` key now carries
`{ lang: "cel", src: "<the typed text>" }`.

A CSS bug surfaced during this walk. It is the same defect class as the
`.shell-menu` one above. `.field-tab-panel` carried an unconditional
`display: flex`. That outranked the UA stylesheet's own `[hidden]` rule.
All three tab panels stayed laid out and visible at once, stacked
vertically. That held regardless of which tab the tablist marked
selected.

The fix moves `display: flex` onto a `.field-tab-panel:not([hidden])`
rule. The UA's `none` now stays in force for an inactive tab.

### The widened registry group and the chaining-target fetch (`validation-sequence-module`)

Source: `validation-sequence-module` task 7.3.

Open a draft naming an action type the server does not register. Open the
checks rail. Pass: a row names the unregistered type. The line under Before
publishing still says publishing checks a few things this list cannot. Its Developer
view holds the config note, since the config-validation half waits for the
publish regardless.

Add a `process.start` action mapped into a field its target process does not
declare. Pass: a checks rail row names that field in its sentence.
`ActionListEditor`'s row for that action has no "chaining target" badge,
since the target loaded successfully.

Add a second `process.start` action targeting a process that is not
published. Pass: that action's own row carries the "chaining target" badge.
The checks rail lists no row for that site. A not-checked site never reads
as a clear pass.

With a draft already holding a resolved chaining target, edit an unrelated
field elsewhere in the draft. Watch the network panel. Pass: no repeated `GET
/processes` or `GET /processes/:id/versions/:v` request fires for that
already-resolved target.

Separately, build a draft carrying two `process.start` action sites that
target the same `processId`. Pass: only one `GET /processes/:id/versions/:v`
request fires for that shared target, and both sites' rows read checked.

`test/validate-sequence.test.ts` and
`packages/web/test/studio-draftProvider-chainingFetch.test.ts` already assert
the underlying dedup guard and the rail's data-layer state as pure logic.
This entry confirms the same behavior through a real fetch sequence a
browser drives, which those two files cannot observe.

### The field card keeps conditions on a renamed choice (`keep-readers-on-renamed-values`)

Source: `keep-readers-on-renamed-values` task 5.5.

Open a draft with a field `status` of kind "One choice" and a way out whose
guard reads `data.status == "open"`. That guard stands on the initial step,
whose ways out all happen by themselves. Open `/edit/fields` and select
`status`.

Rename the choice that stores `open` to "Under review". Pass: the guard reads
`data.status == "under_review"` on the JSON surface. The line under the label
reads "Updated 1 condition."

Open another field and come back to `status`, so no line stands under the
label. Open the Developer view of the Choices zone. Clear the "Stored value"
input of the choice the guard compares with, and type a new value. Pass: no
line appears while the input keeps focus. Press Tab. Pass: the line reads
"Updated 1 condition.", and the JSON surface then holds the new value.

Open another field and come back again. Type into the same input and press
Escape. Pass: the input shows the stored value again, and no line appears.

<!-- antislop: allow sentence-length -->
<!-- Why: the quoted catalog sentence stays verbatim. -->
Add a second guard that reads `data.status == "held"`, a value no choice
stores. Commit `held` in the "Stored value" input of "Under review". Pass:
the line under the label ends with "1 condition already compared with this
value, so it now compares with the choice “Under review”." The name stands in
curly quotes.

Add a choice and one guard that compares with its value. Commit a new Stored
value on that choice. Pass: the guard's literal now holds the new value on the
JSON surface. The line reads "Updated 1 condition."

Switch the content locale to one that is not the base locale. Give the choice a
name in that locale, then repeat the adopting commit. Pass: the sentence names
the choice in the active locale.

Add a choice and type a name that derives a value an orphaned guard compares
with. Pass: the choice stores the value with a `_2` suffix, and the guard stays
as written.

Commit a key by hand that a guard already reads, while no field carries it.
Pass: the line reads "1 condition already read this key, so it now reads this
field." Commit a key nothing reads. Pass: no such sentence shows.

Leave a guard comparing a field with a value no choice stores. Open the Checks
tab. Pass: a Worth a look row names the field and the value, and says none of
its choices stores it. Two guards on one value give one row. Press its Fix.
Pass: the field card opens, and its Choices zone holds the same sentence.

Open the Read by section of a field that a guard reads and no step asks for.
Give it no action output, column mapping or `default`. Pass: a warning callout
opens the section and says the field stays empty. Add a `default`. Pass: the
callout goes.

Remove the `default`. Place the field editable on a non-initial step with
automatic ways out alone. Pass: the warning still shows. Mark the field
technical and place it on the initial step. Pass: the warning still shows.

Clear Technical. Keep the field editable on the initial step, which has
automatic ways out alone. Pass: the warning goes.

### The field matrix's checkbox colors (`field-matrix-checkbox-colors`)

Open `purchase_requisition`'s draft at `/edit/fields/matrix`, the Fields
tab's Where fields appear view.
Pass: the legend's seventh line reads "Each checkbox's color names its own
flag:" followed by three swatches. They read Asked, Required and Read-only.

Pass: every live cell's checked Asked checkbox renders the same blue.
Every checked Required checkbox renders the same gold-brown, and every
checked Read-only checkbox the same violet. Each swatch's color matches
the grid's own.

Through the JSON surface, give a view entry `required: true` and
`visible: false` directly. This bypasses the checkbox's own gating, which
would otherwise clear `required` the moment `visible` goes false. Pass:
back on the grid, that cell's Required checkbox reads checked. It shows
its own gold color, at reduced opacity, not neutral gray.

Click that checkbox with the mouse. Pass: the click has no effect. The
checkbox stays checked. The underlying view entry keeps both its
`required` and `visible` keys exactly as set. `aria-disabled` guards the
write here. It refuses the click itself, the same job the old native
`disabled` attribute did.

A technical field's row never carries the readonly color at all
(`checkUnwrittenTechnicalFields`'s own walk above names one, `result`).
Its Read-only checkbox renders unchecked, dimmed, and uncolored.
`FLAG_DEFAULT.readonly` reads `false` for an absent key. That holds
regardless of the engine's own forced `true` for that field.
`design.md`'s Non-Goals section names this as a pre-existing gap, out of
scope here.

This walk checked dark mode by reading the parsed `@media
(prefers-color-scheme: dark)` rule from the live stylesheet. It did not
toggle the OS theme. Each token's dark value matched `tokens.css`
exactly. Task 1.3 already ran the contrast math: every light/dark pair
clears 4.5:1 against both `--color-surface` values.

### Task screen: save a form draft, navigate away, and restore it

Source: `instance-form-drafts` task 5.6.

Log in as a participant and open a running task. Edit a field, then click
Save. Pass: the screen stays on the task, and a confirmation naming the
save time appears. It never navigates away.

Leave the task for My tasks, then reopen it. Pass: the edited field shows
the saved value. A notice reports the restored form draft and names the
save time.

Submit the task down a path. Pass: the instance moves on. Route the case
back to the same step through the admin area, or start a fresh case that
reaches it. Pass: the field shows its committed value, not the earlier form
draft. A submit clears the form draft, and the `step_id` gate holds even if
it did not.

`test/instance-drafts.test.ts` and `test/http.test.ts` already assert the
save, restore and clear mechanics against the API. This entry confirms
`TaskScreen.tsx` renders the Save control, the two notices, and the
seed-from-draft behavior, which those files cannot observe.

### Task screen and Player: a read-only form

Source: `fix-form-ui-empty-values` task 5.3.

Log in as a participant. Open a completed case from Cases I started.
Pass: every input rejects focus and typing. No Save control and no path
button shows. A muted line above the form reads "This case is not running.
The form is read-only."

The German catalog reads "Dieser Vorgang läuft nicht mehr. Das Formular ist
schreibgeschützt." Open a running case on a wait-state step with no manual
path. Pass: the inputs reject typing, and no path button shows. The muted
line reads "No action is available on this step yet. The form is read-only."

Open a running case on a step with an available path. Pass: the inputs stay
editable, Save and the path buttons show, and no note appears. Open the
Player on a completed case. Pass: the inputs reject typing and the Player
shows no note. The tab strip of a tabbed form stays operable in every case.

### Task screen: a cleared field leaves the case

Source: `fix-form-ui-empty-values` task 5.3.

Use the seeded `it-offboarding` example with two demo accounts. Grant one the
role `contoso-request-owner` and the other `fabrikam-operator`. Use the
admin Users screen, or `bun run src/auth/cli.ts set-roles <email> <roles>`.
Any account may start a case. Every step below carries an assignment, so
claim the step first wherever an actor acts.

Its Clarification step offers three optional fields: the number
`backup_retention_months` and the dates `forwarding_until` and `return_date`.
Start two cases as the request owner. Claim Submit the Exit Notification and
fill its required fields. Give the three fields a value, using answers that
show them, and submit both cases.

As the operator, claim the Review step on each case.
Fill the required `ticket_no` and `processed_by`. Choose Request clarification.

Open the first case as the request owner and claim the Clarification step.
Pass: the three controls hold the values.

Erase the three controls and answer the required response. Submit down the
respond path. Pass: no `type-mismatch` error appears, and the case returns to
the Review step. Open the case from Cases I started. Pass: the Review step
shows the three fields empty. None holds an earlier value.

Open the second case's Clarification step, claim it and erase the three
controls. Click Save, leave the task and reopen it. Pass: all three controls
come back empty. The committed values stay out of them.

### Studio: path creation names

Source: `require-path-key-label` task 5.6. No defect record exists for
these behaviors, so `development-toolchain`'s split rule keeps them manual.
Each is a pointer gesture or a visual judgment. No `bun:test` assertion can
observe it.

Open a draft with at least two named steps on the canvas.

Drag a docking point from one named step to another. Pass: the new path
appears in the step page's Ways out section with a derived `label` reading
`"<source step> → <target step>"`, and a non-empty `key`.

Drag a docking point from the step "Submit" to empty canvas. Pass: a dashed
pending step stands at the drop point, and the draft has no new step yet.
Type "Approve" and press Enter. Pass: the draft holds the step "Approve" and a
path to it. The new path's label reads "Submit → Approve", and its key reads
`submit-approve`.

Drop a step from the canvas bar onto an existing path. Name the pending step
"Check" and press Enter. Pass: the retargeted path keeps its own `key`/`label`
unchanged. The new path from the dropped step names "Check" on its source
side.

On the Steps tab, open a step's Ways out section. Use "add path" without
choosing a target first. Pass: "add path" stays disabled, and clicking it creates no path
even if forced. Choose a target in the new selector, then click "add path".
Pass: a new path appears with a derived `key`/`label` matching the chosen
source and target step. The target selector resets to no selection
afterward.

### Instance screen: the Audit Log section

Source: `instance-audit-log-view` task 3.2.

Seed an instance whose audit log holds several `set` entries for a
redactable field, then redact it. Open its `/admin/instances/:id` screen.

Pass: an Audit Log section renders below Record. Each entry shows its
field id, operation, actor, source and timestamp, in `seq` order. The
redaction clears some entries: the `set` rows its own `body.data` wipe
wrote, and the explicit `redact` row itself. Every one of those shows a
"Redacted" stamp in place of a value. None shows a blank cell. The
`redact` row alone carries the reason line.

A heading-level "Verified" stamp sits beside "Audit log". It sources
from one `GET .../audit/verify` call. The network log shows that call
firing once per screen load, not once per page turn.

Push the same instance's audit log past 200 entries, task 1.1's page
size. Pass: a "Load more entries" control appears. Activating it appends
the remaining entries. Paging repeats no entry and skips none. The last
page's own last entry is the log's true last entry, and the control then
disappears. Paging through entries triggers no second call to
`.../audit/verify`.

Measured on 2026-08-28. The section reused the existing
`admin-timeline`/`admin-load-more` classes. It reused the existing
`admin-badge` stamp component too, with no new tone, matching
`design.md`. The redacted marker reused the instance-level redaction
badge's own tone.

`test/admin-queries.test.ts` and `test/http-admin.test.ts` already
assert the read, the cursor paging and the role gate against the API.
Neither can see a cleared `set` row's absent `value` next to an
authored JSON `null` in a rendered page. This entry confirms the screen
draws that distinction correctly. It also confirms a real "Load more"
click drives the paged list to completion. No row repeats, and none is
missing.

### The report builder (`instance-data-tables`)

Log in as `demo-superuser@example.test` (holds both `system:reports` and
`system:admin`, so the same account both builds reports and passes the
process `read` gate). Open `/reporting/reports`.

Pass: the empty state reads "You have no reports yet." Choose "New report".
Pass: the process picker gates the screen. No filter/column controls render
until you choose a process, which mirrors the three existing views' own
process-first shape.

Pick a process with at least one instance. Pass: the "Add column" picker and
"Add comparison" button populate from real field ids. Both stay disabled
against a process with zero instances. Column choices resolve from in-range
instances' own pinned versions, not the bare field catalog.

Name the report and add one direct-field column and one merge column naming
two source fields. Reorder a column with "Move earlier"/"Move later", and
remove a merge source. Add a viewer and an editor by id. Pass: the owner's
own editors entry shows "Owner, always an editor" with no Remove control
from the start. The UI blocks the one removal the engine also rejects,
before a request is ever sent.

Run "Preview table" against seeded instances covering a real value, an
unset field (no-value), and a redacted instance. Also include an instance
with both merge sources set, and another with only one set.

Pass: the value cell prints plain, and the unset cell prints an em dash. The redacted cell
prints a solid bar with no visible text. An `aria-label` carries "Redacted"
for a screen reader. The merge cell with two sources concatenates and
carries a "Collision" marker beside it. The column header states the
aggregate count as "1 collision", singular, not "1 collision(s)".

Save. Pass: the URL moves to `/reporting/reports/<id>`, and the reports list
now shows the saved name with an "Owner" tag. Reopening it from that list
restores the same process, filters, columns and share lists exactly,
including the just-added viewer. Confirm this after a full page reload, not
only from the in-memory state a save leaves behind.

Push a process past the 1000-row report limit and preview again. Pass:
a stated notice starts "This table is incomplete" and explains more
instances matched than the table can show. The table never goes silently
short with no explanation.

Switch the account menu to German and repeat the preview. Pass: every
control translates, including the owner-lock caption, the sharing hint, the
redacted/no-value cells' wording, and the collision marker. No English word
remains. No singular/plural literal survives either ("1 Kollision", not "1
Kollision(en)").

Measured on 2026-08-28. This walk did not reach the "not-in-this-version"
cell state or the column picker's per-field version-coverage note. Both
need a second published version with a diverging field catalog and an
in-range instance on each. `test/reports.test.ts`'s 3.4/3.5 cases already
exercise both directly against the engine. This walk already confirmed
that the same `fieldCellDisplay` switch renders three of its four kinds
correctly. That switch renders the fourth kind by the same code path.

`test/reports.test.ts` and `test/http-reporting-reports.test.ts` already
assert the CRUD, membership, redaction-priority and truncation rules
against the API. Neither test can see a stale ref after a client-side route
change. Neither can see an accessible name a screen reader gets. This walk
caught the "Add columnAdd" duplicate name, since fixed in
`ColumnEditor.tsx`'s `FieldPicker`. Nor can either see a save that silently
fails to persist a locally-added viewer. This walk confirms that round trip
with a real reload, rather than trusting in-memory state.

### Report row limit, CSV marker and range cap (`harden-reporting-export-and-queries`)

Seed a process with 1100 running instances in range, for example by cloning
one instance row in SQL. Log in as `demo-superuser@example.test` and build a
report over that process with one column. Choose Preview table.

Pass: the table holds 1000 rows. The notice "This table is incomplete" shows
above it. Save the report and choose Download CSV. Pass: the file holds the
header row, 1000 data rows and a last line that reads
`(truncated: first 1000 rows only)`.

Seed more clones until the process holds more than 20000 instances in range.
Open the process's cycle-time view with the default range. Pass: the screen
shows its failure note in place of the figures.

The note names two causes: a malformed request, or a range with too many
instances. It tells the reader to narrow the date range. Repeat in German. Pass: the
German note says the same and fits the viewport without clipping.

This check stays manual because it needs a real download and a real error
render. `test/reporting-routes.test.ts` covers the 400 and
`test/reporting-csv.test.ts` covers the marker line.

### The instance.query data source's purpose-built form

Source: `instance-query-data-source` tasks 6.1-6.5.

Open a draft's Where values come from view, on the Fields tab. Press
"+ Add data source". Select `instance.query` in the type picker. Pass: the
purpose-built form replaces both the generated form and the raw JSON
textarea, for this type alone. Switch the type to `db.list` and back. Pass:
`db.list`'s own dedicated list-key picker still renders untouched.

Pick a target process. Pass: the step checkboxes and the label-field,
comparison-field and attribute-field pickers populate with that process's
real step and field labels. They draw from every published version's
catalog, never free text. Check a step, pick a label field, add one
comparison row and one attribute row, filling every control.

Click "Edit as JSON". Pass: the textarea holds the plain `{ type, config }`
object the raw JSON path would have produced. It carries the same
`processId`, `stepIds`, `labelFieldId`, `where` and `attributes` keys the
form's controls wrote, byte for byte.

Hand-edit `labelFieldId` to an id no version declares, then click "Edit as
form". Pass: the form re-renders with every prior control intact. The
label-field row shows a stale-reference warning as a sibling of the picker,
not inside its `<label>`. The picker's own accessible name stays "label
field", not lengthened by the warning text.

Publish. Use an actor holding `system:admin`, or a
process-scoped `read` grant on the target; a developer with neither sees a
real, correctly-mapped 403.

Pass: the publish succeeds even though `labelFieldId` names a process with
no live instance. The state line reads "Saved just now", then "vN
published". Right below
the header bar, a list shows one line per unresolved reference. Each reads
"Stale reference in <data source id>: <field id> (not carried by any live
version)". Change the
config back to a resolvable reference and publish again. Pass: no finding
line renders.

Measured on 2026-08-29 against the production build served from `WEB_ROOT`
(`bun run --filter './packages/web' build`, then the engine's own port), not
`bun run dev`. The dev server's esbuild pre-bundle of
`workflow-engine/validate` reaches `src/log.ts`'s module-level
`process.env.LOG_LEVEL` read. That throws `ReferenceError: process is not
defined` in a browser. It crashes the whole Studio area behind its
`ErrorBoundary`, on the first draft-validation call.

Confirmed pre-existing and unrelated to this change. `registry.ts`'s diff for
this change adds types only. `git show main:src/engine/registry.ts` already
carries the same `process.env` reference `src/log.ts` does. Not fixed here.
It sits out of scope for a data source change, and it affects every draft,
not only one carrying `instance.query`.

`test/instance-query-source.test.ts`, `test/instance-query-cross-process.test.ts`
and `test/http-studio.test.ts` already assert the handler, the publish-time
checks and the route's response shape against the API. None can see the
generated-form/raw-JSON precedence `PluginEnvelopeEditor` renders. None can
see an accessible name a screen reader gets. None can confirm a picker's
options match a real published catalog. This walk caught the labelFieldId
picker's stale mark polluting its own accessible name. The fix moves the
mark outside the `<label>`, in `InstanceQueryForm.tsx`.

### The instance.query form writes typed literals

Source: `type-data-comparison-literals` tasks 4.1-4.5.

Publish a target process with a number field `priority`, a boolean field and
a string field. Open the Fields tab's Where values come from view on a second
draft. Add an
`instance.query` data source there. Pick the target process.

#### Typing keeps focus

Add an attribute row and type `cost_center` without a click between keys.
Pass: the key input keeps focus after each character. Add a comparison on
`priority` and type `12`. Pass: the value input keeps focus too.

#### A number reaches the JSON view as a number

Keep `=` and type `1` on `priority`. Open the JSON surface. Pass: the
comparison holds `"value": 1` without quotes.

Type `abc` instead. Pass: the input keeps `abc`, and the row says the value is
not a number. The JSON then holds neither `value` nor `valueFromField`.

Pick the boolean field. Pass: a Yes/No choice replaces the text input, and Yes
writes `true`.

#### A removed row keeps its text to itself

Type `abc` in a number row. Add a second row and pick the same number field on
it. Remove the first row. Pass: the input of the second row is empty.

#### The in list

Switch the operator to `in`. Pass: the right-side choice offers the literal
alone, and a hint names the comma. Type `1, 2`. Pass: the JSON holds `[1, 2]`.

On the string field, type `a,b`. Pass: the input shows `a,b`, and the JSON
holds `["a", "b"]`.

#### The error row

Stop the engine, or block `GET /processes/:id/versions` in the browser's
network tools. Pick the target again. Pass: one error row stands under the
process picker. The form marks no reference stale.

The stored comparisons and attributes stay in sight. Each literal control
refuses input. Each field select still shows its stored field id.

Restore the route and pick another process. Pass: the error row disappears.

#### The duplicate mark

Add a second attribute row and type `cost_center` again. Pass: the later row
shows the duplicate callout and keeps its text. The JSON keeps the earlier
row's entry.

Leave a row's key empty and press "+ Add attribute". Pass: a second row
appears. Change `attributes` in the JSON surface and return to the form. Pass:
the rows show the new attributes.

`studio-instanceQueryForm.test.tsx` draws each catalog state through a static
render. Such a render runs no event handler, so it cannot see focus or a
committed keystroke.

### The report builder writes typed comparison values

Source: `type-data-comparison-literals` tasks 5.1-5.4.

Publish a process with a number field `amount`, a boolean field and a string
field. Start instances that hold `amount` 500 and other values. Open
`/reporting/reports`, choose "New report" and pick that process. Keep the
network tools open on the `POST /reporting/reports/columns` and
`POST /reporting/reports/preview` requests.

#### A number compares as a number

Add a column for `amount`. Add a comparison on `amount`, keep "is" and type
`500`. Press "Preview table". Pass: the request body holds `"value": 500`
without quotes. The table shows the instances with 500 alone. Switch to "is
not". Pass: those instances leave the table.

#### The in list

Switch the operator to "is one of". Pass: the hint names the comma. Type
`500, 7`. Pass: the input keeps `500, 7`, and the preview body holds
`[500, 7]`. On the string field, type `a,b`. Pass: the input shows `a,b`.

#### The boolean choice

Pick the boolean field. Pass: a Yes/No choice replaces the text input, with
an empty choice first. Choose Yes. Pass: the preview body holds `true`.

#### The incomplete row

Add a comparison and leave its value empty. Pass: the row takes a dashed
bottom border and shows no message. Press "Preview table". Pass: the preview
request body omits that comparison. Type `abc` on `amount`. Pass: the input
keeps `abc`, the row says the value is not a number, and the next preview
omits the row.

Type `abc` in a number row, add a second row, then remove the first row.
Pass: the second row's input is empty.

A saved report can hold a stored string such as `"abc"` on a number field.
That row shows the "not a number" reason and still filters on `"abc"`. This
is the expected state: the stored value stays until the owner retypes it.

#### One column request per pause

Clear the comparisons. Add a comparison on `amount` and type `12345` without
a pause. Pass: the network tools list one column request after the last key.
Pick another process from a fresh "New report". Pass: its first column
request goes out at once.

`reporting-comparisonRow.test.tsx` draws each row state through a static
render, and `reporting-debounce.test.ts` drives the wait with a fake timer.
Neither sees a real request body or a real keystroke.

### The report builder's dates, session end and column error (`fix-reporting-builder-ui`)

Source: `fix-reporting-builder-ui` tasks 4.1 and 4.3.

Log in as `demo-superuser@example.test` in a browser set to
`Europe/Zurich`. Open `/reporting/reports/new` and pick a process. Keep the
network tools open on the `POST /reporting/reports/columns` requests.

#### A picked day covers the whole day

Pick 1 October 2026 as From and 31 October 2026 as To. Pass: the request body
holds `"createdAfter":"2026-09-30T22:00:00.000Z"` and
`"createdBefore":"2026-10-31T22:59:59.999Z"`. Both inputs still show the
picked days. Clear To. Pass: the next body has no `createdBefore`.

#### A failed column request shows a note

Block the columns request with a 500 answer. Change To by one day. Pass: the
filter section and the column section each show a "Failed" note. "Add
comparison" stays disabled. Remove the block and change To again. Pass: both
notes disappear and the pickers offer the process's fields.

#### A 401 ends the session

Answer the `fetch` request of a view with `401` and type `actor-resolution`,
then open a view such as `/reporting/processes/<id>/cycle-time`. Pass: the
login screen appears and `web.session` is gone from storage. Repeat with
the answer on `POST /reporting/reports` and press "Save report". Pass: the same
result.

`reporting-reportsLogic.test.ts` covers the date conversion under
`TZ=Europe/Zurich`, and `reporting-boundaries.test.ts` checks that each screen
builds its handler with `useFail`. Neither runs a request, so the effects
stay a browser check.

Measured on 2026-10-12 at a 1280 px and a 375 px viewport. The 375 px page
showed no horizontal scroll.

### The instance.transition action's config form (`instance-transition-action`)

Source: `instance-transition-action` tasks 4.1 and 7.5.

Open a draft. Select a step. Open its on-entry action list. Add one action.
In the type picker, choose `instance.transition`.

Pass: the generated form renders three text inputs. They are `processId`,
`instanceIdField` and `pathId`. The raw JSON textarea does not stand in for
the form.

Fill all three. Name a published target process. Name a field of this process
bound to an `instance.query` data source over that target process. Name a
manual path on the target's own step.

Publish it as an actor who holds `read` and `migrate` on the
target process. Pass: the publish succeeds.

Now change `pathId` to an id no live version of the target carries. Publish
again. Pass: one finding line shows below the header bar, under the state line's
new version. That line names the action's location in the body, since an action
carries no data source id to name instead.

Last, unbind the field and publish again. Pass: the publish
fails with a cross-process error naming the action's location and the field.

`test/config-descriptor.test.ts` asserts the descriptor this form reads.
`packages/web/test/studio-processHeaderBar-findingFallback.test.tsx` asserts
the finding line's own text. Neither one sees which surface
`PluginEnvelopeEditor` picks for this type. That half stays a browser check.

### The admin instances list: kind badge and filter (`studio-play-draft-instance`)

Source: `studio-play-draft-instance` task 7.2.

Measured on 2026-08-29 against the production build served from `WEB_ROOT`.
Built with `bun run --filter './packages/web' build`, then served via
`bash scripts/dev-up.sh`'s own `bun run serve`. This walk skips
`bun run dev`. This file's `instance-transition-action` entry above already
records the same pre-existing Studio dev-mode crash that rules that path out.

Started one ordinary instance of Expense Approval from the app area's Start
a process screen.

The studio Player's "Start a case from the published version" button plays the
published version. It does not play the draft. `draft-test-instances`
task 4's route, `POST /drafts/:processId/instances`, belongs to Phase 3
Track D's own screen. Wiring it up sits outside this task's scope.

So this check called that route directly from the authenticated browser
session instead. It used `fetch` in the page's own JS context, with the
session's own bearer token. That produced a genuine `kind: "test"` instance
through the same route `test/draft-test-instances.test.ts` already covers
server-side.

Opened `/admin/instances` with both instances present. Pass: a fourth table
column, Kind, sits right of Status. The published rows read plain lowercase
`published` text. The test row carries a stamp reading `TEST`, in the same
muted grey tone `admin-badge-cancelled`/`-discarded`/`-redacted` already use.
That stamp sits beside the row's own red `RUNNING` stamp.

Picked "Test" from the new kind filter, alongside the five existing filters.
Pass: the table narrows to the one test-kind row alone. Picked "Published".
Pass: the table shows the two ordinary rows and drops the test one. Picked
"All kinds". Pass: all three rows return.

`packages/web/test/admin-instancesLogic.test.ts` already asserts
`toListParams`'s kind passthrough and omission as pure functions. It cannot
see a table column render, or a `<select>` narrow a live page. This walk
confirms both.

### Player: "Test this draft" plays a draft-only process end to end

Source: `studio-play-draft-instance` task 8.4.

Create a new empty-process draft. Add two steps in the JSON surface, or the
canvas. The initial step must be non-terminal, with one manual path to a
terminal step.

That leaves the process with no published version at all, only a draft.
Open its Player. Studio saves the draft first.

Pass: the filled "Test this draft" leads "Start a case from the published
version" in the instance access fieldset. Click it. A running instance renders at the
initial step, with a `TEST` stamp beside the status line.

Submit the manual path. Pass: the Player re-renders at the terminal step,
status `completed`. The `TEST` stamp still shows, and the record pane lists
the transition.

Open the same instance again by id, through the "Open existing instance id"
field. Pass: it shows the same `TEST` stamp. The marker is not
create-flow-only.

`packages/web/test/studio-playerLogic.test.ts` covers the create-then-load
flow and the marker's visibility rule as pure functions. This repo ships no
DOM test library. See `studio-draftProvider-chainingFetch.test.ts`'s own
note. Neither one sees the two buttons render side by side. Neither sees
the stamp's actual paint, or a real submit round trip through the running
server. That stays a browser check.

### CSV download of a saved report (`csv-download-report-table`)

<!-- antislop: allow long-words -->
<!-- Why: "Purchase Requisition" is examples/purchase-requisition.json's own proper name, not a verb to simplify. -->
Build a Purchase Requisition report over `cost_center` and `finance_note`,
a field no instance has written yet. Save it. Pass: a "Download CSV"
control appears beside Preview and Save only now. It does not appear
while the report is still an unsaved draft.

Choose the control. Pass: the browser saves a file named
`report-<reportId>.csv` to disk, rather than rendering it inline.

Read the saved file. Pass: the header row names the two field ids. A row
holding data shows the seeded value in one column. It shows `(no value)`
in the other, never the same blank text for both.

`test/reporting-csv.test.ts` covers the marker text and the escaping as a
pure function. `test/http-disposition.test.ts` and
`test/http-reporting-reports.test.ts` cover the route's headers and gates.
None of the three starts a real download or reads a file a real browser
saved.

### The person format's two pickers (`field-model-person-format`)

Source: `field-model-person-format` task 7.5.

Measured on 2026-08-31 against the production build served from `WEB_ROOT`.
Built with `bun run --filter './packages/web' build`, then the engine's own
port. This walk skips `bun run dev`, for the pre-existing Studio dev-mode
crash the `instance-transition-action` entry above already records.

`scripts/seed.ts` writes the group, so a seeded database needs no setup by
hand. The row carries the id `group_it_ops`, the name "IT Ops", a global
scope, and `demo-admin@example.test` plus `demo-author@example.test` as its
members. The same script publishes `examples/access-request.json`, which
names that id.

The seed is the only writer of that id. A group made through `/admin/groups`
never carries it, since `createGroup` mints a `group_<uuid>`.

Shortest route: open `/app/start` and press Start on "Access Request". The
seeded body declares `group_it_ops` in `allowedGroups`, an `Approver` field
of `{type: "string", format: "person"}` and a `Reviewers` field of `{type:
"list", format: "person", control: "checkboxes"}`. Neither field carries
`options` or `dataSource`.

The studio Player is the other route, and the one to take for a body no
example covers. Put such a body in a draft. Then choose "Test this
draft". That plays the draft body rather than a published version.

Pass, single person: the string field renders a `<select>`. Its first
option is blank. Its second is the group's own name. Its remaining options
are the member accounts. An account with no display name shows its email
instead. The group entry comes first, ahead of every member.

Pass, several people: the list field renders one checkbox per entry, over
the same three entries in the same order. On the seeded route those read
"IT Ops", `demo-admin@example.test` and `demo-author@example.test`. An empty
group is the defect to watch for here. The picker then offers the group entry
alone, and no member is pickable.

Now drop `allowedGroups` from the draft body, and create a second test
instance. Pass, fail-closed: the list field renders an empty listbox. It
offers zero options. It shows no error. It never falls back to every
account in the directory.

The string field renders a plain text input instead. The delta states that
case as "an empty resolved list places no membership bound". There the
value faces the format shape check alone.

Open the field catalog, and select the person field. Pass: the format
picker offers "Person". The note under it reads "A person or a group,
picked from the ones this process allows."

Expand "How it will look". Pass: one note renders, never two, and it is the
person one. The disabled sample control holds a `user_` sample.

Open More. Pass: the Default value sub-heading renders the person note in
place of the data source note. The Developer view's CEL input still works.

Select the list field. Pass: it renders a format picker at all, which a
`list` field never did before this change. That picker offers "(none)" and
"Person", and nothing else. Its preview renders a listbox rather than a
single control.

The suite `test/data-source-resolution.test.ts` asserts the resolved
`FieldOption[]` and its order. Two more suites assert the sample shape and
the carve-out: `packages/web/test/studio-fieldPreview.test.ts` and
`packages/web/test/studio-defaultValueLogic.test.ts`. None of them sees
which widget `FieldForm` draws for a resolved person field. None sees the
empty list render as an empty control rather than an error.

### The publish path, in both roles (`studio-publish-gate-and-report`)

Source: `studio-publish-gate-and-report` task 12.4.

Three things here need a browser. The focus trap, the Escape key and the
backdrop all come from `showModal()`. None of the three appears in a rendered
string. The file
`packages/web/test/studio-processHeaderBar-publishGate.test.tsx` asserts the
rest: the gate's own markup, and the banner's alert role.

Sign in as `demo-developer@example.test`. That account holds
`system:developer` and not `system:publish`, so it is the actor the gate
catches. Open a draft.

Pass: Publish still renders in the header bar, outlined and dimmed. One line of label text
leads it on the same row, reading "Needs the publish permission for this
process". Click it. Pass: nothing happens, and the network tab shows no
request.

Tab to Publish. Pass: it takes focus, unlike a natively disabled button. A
screen reader reads the reason with the control, through `aria-describedby`.

Now sign in as an account holding `system:publish` and open the same draft.
Choose Publish. Pass: the dialog names the process and the next version.
The process id and the revision wait in its closed Developer view. It also
states that a published version can never change.

Press Escape. Pass: the dialog closes and no request goes out. Choose Publish
again and click the backdrop outside the dialog. Pass: the dialog stays put,
which is what a native modal does.

Tab and Shift+Tab through the open dialog. Pass: focus wraps between its
first control and Cancel, and never reaches the header bar behind. Click a
fact's text, then press Tab. Pass: a control inside the dialog takes the focus.
Confirm.

Edit the label and choose Publish at once. Pass: the dialog's confirm reads
"Saving…" and ignores a press until the save lands. Confirm once it reads
its own word. Pass: one `PUT` then one `POST`, and no second prompt between
them.

Open the `⋮` menu and choose Discard draft. Pass: a dialog opens naming the
process and its last save, and stating that the published versions stay.
Cancel. Pass: the draft is still open and unchanged.

To see a refusal render, sign back in as `demo-developer` and open the draft.
Publish through the browser console rather than through the gated control.
Pass: the failure renders as a bordered banner with a FAILED stamp. It sits as
its own block below the header bar. A screen reader announces it, with no move
of the focus.

### The header bar's two rows (`studio-header-two-rows`)

Source: `studio-header-two-rows` task 4.3.

Two rows stand over the tab row. The shared header comes first, then the
header bar. The file `packages/web/test/studio-draftToolbarState.test.ts`
reads the state logic as pure functions. It sees no focus, no layout and no
wrapping. Every case below needs a real browser.

Use the production build served from `WEB_ROOT`. The dev server crashes on
the first validation. Sign in as `demo-superuser@example.test` unless a step
names another account.

1. **A clean, published draft.** Open the draft of a process with a published
   version. Pass: the bar reads the back control "← Processes", the name and
   the state line "Saved · v1 published". Test, Publish and the `⋮` trigger
   follow, right-aligned. Pass: no key, id, revision, hash or locale code shows. Pass:
   Publish is the only filled control.
2. **A draft never published.** Create a new process and open its draft.
   Pass: the state line reads "Saved" alone, with no "published" part.
3. **A dirty draft.** Make `PUT /drafts/:id` answer 422 with a playwright
   route, then change a field's label. Pass: the state line reads "Unsaved
   changes · v1 published" in the refusal color, and no Save control stands
   beside it. Pass: Test, Publish and the `⋮` trigger have not moved.
4. **Saving.** Delay the answer of `PUT /drafts/:id` by a few seconds, then
   change a label. Pass: the state line reads "Saving…" in the muted tone,
   with no second `PUT` while it waits. After the answer, the state line reads
   "Saved just now".
5. **The focus rule of Try again.** Make `PUT /drafts/:id` answer 422, change
   a label and Tab to Try again. Unroute the answer and press Enter. Pass: when
   Try again vanishes, the focus ring stands on the state line. The page top
   holds none. Repeat, and click the name input before the answer. Pass: the
   focus stays in the name input.
6. **Just published.** Choose Publish and confirm. Pass: the focus returns to
   Publish. Pass: the state line reads "Saved just now", then "v2
   published", in plain ink. Pass: no stamp and no toast show. Pass: a ghost
   "Versions" button follows the line.
7. **The Versions offer.** Press "Versions". Pass: the Versions screen opens.
   Go back to the draft and publish again.
8. **The offer ends.** Change a label. Pass: the "Versions" button is gone.
   Wait until the line reads "Saved just now". Pass: it does not return. Reload the page. Pass: the line reads
   "Saved · v2 published" and the offer stays away.
9. **A blocked draft.** On this named draft, add a task step named "Loose" and leave it with no way out. Pass: "1 check blocks
   publishing" leads Publish on the bar's row. Choose Publish. Pass: the Checks
   tab opens and holds the focus, with no dialog. Sign in as
   `demo-developer@example.test`. Pass: Publish reads outlined and dimmed, and
   its reason reads "Needs the publish permission for this process".
10. **A conflict.** Make `PUT /drafts/:id` answer 409 with a playwright
    route, then change a label. Pass: about a second later, the conflict banner shows
    below the bar, and the state line reads "Unsaved changes".
11. **The Editing note on Steps.** On the Settings tab's Process view, add
    `de` and pick "German (de)" under "Language you are editing". Open the Steps tab.
    Pass: a ghost button "Editing German" stands beside the state line. Press
    it. Pass: the Process view opens with the language select in reach.
12. **The Editing note on the Access view.** Open Settings, then Access.
    Press "Editing German". Pass: the Process view opens, and the focus stands
    on the Settings tab.
13. **The Editing note in the form editor.** Open a step's form editor. Press
    "Editing German". Pass: the form editor closes and the Process view opens.
14. **The Editing note over the JSON surface.** Open the `⋮` menu and choose
    "Open the JSON surface". Pass: the note is gone, the name input is dimmed
    and cannot take focus, and Test and Publish stay. Leave the JSON surface.
    Pass: the note returns. Pick English again. Pass: the note goes.
15. **A part-typed base language.** On an English draft, type `d` into Base
    language. Pass: the bar names no locale. Complete it to `de`. Pass: the
    content locale moves, and the note stays away while the two match.
16. **A name missing its translation.** In German, type a German name, then
    clear it. Pass: its missing-translation warning stands under the bar, and
    Test, Publish and the `⋮` trigger stay on the bar's row at 1280px.
17. **A long name.** Type a name of 80 characters. Pass: the input stops near
    40 characters wide. Pass: the commands stay on the first row at 1280px.
    Narrow the window to 800px. Pass: the left group wraps inside itself, and
    the trailing group stays on the row. Narrow it to 560px. Pass: the trailing
    group wraps under the left group, and Test, Publish and the `⋮` trigger
    move as one.
18. **The discard dialog's focus return.** Open the `⋮` menu. Pass: it holds
    two groups, Views and Draft, and Draft holds "Discard draft" in an accent
    outline. Choose it. Pass: the focus ring sits on Cancel. Cancel. Pass: the
    focus ring stands on the `⋮` trigger. Repeat with Escape and get the same
    result.
19. **The menu over the field matrix.** Open the Fields tab, Where fields
    appear, at 1280px. Scroll the grid so its sticky headers sit under the
    menu panel, then open the menu. Pass: a press on "Discard draft" reaches
    that entry, and the dialog opens. Repeat on the Map tab at 400px wide.
20. **Test and Back.** Make `PUT /drafts/:id` answer 422, change a label,
    then press Test. Pass: the dialog "Leave this draft?" opens, and Cancel
    keeps the draft. Repeat with the back control. Unroute the answer and press
    Try again, then press Test. Pass: the Player opens without a prompt.
21. **The warning below the bar, with the placeholder.** In German, clear the
    name. Pass: the warning stands as a block under the bar, left of the
    advisory rule, and the bar keeps one row. Pass: the name input reads the
    English name as its placeholder, in place of "(untitled process)". Pass: a
    screen reader names the input "Process name". Clear the English name too
    on a draft with no German name. Pass: the placeholder reads "(untitled
    process)".
22. **The Process view's language words.** Open Settings, Process, with `de`
    added. Pass: the select reads "English (en)" and "German (de)", and a
    German entry with gaps reads "German (de) — 2 missing". Pass: "Add another
    language" labels the input above it, whose placeholder reads "Language
    code, such as de", beside a button reading "Add". Type `xx!` and press Add.
    Pass: "That is not a language code. Try one such as de or fr-CH." stands under
    the field, a screen reader announces it, and the input is marked invalid.
    Open the Publish dialog. Pass: its Languages fact reads the same
    "English (en)" and "German (de)" words.

### Where a confirmation dialog leaves the focus (`studio-publish-gate-and-report`)

Source: `studio-publish-gate-and-report` task 13.19.

Measured on 2026-09-13 against the production build served from `WEB_ROOT`.

A rendered string carries no active element. So the file
`packages/web/test/studio-processHeaderBar-publishGate.test.tsx` asserts which
control the markup primes, and nothing beyond that. Where the focus sits, and
where it goes on close, needs a browser.

Open a draft as an account holding `system:publish`. Test and Publish stand as
their own controls on the header bar, ahead of the `⋮` menu trigger. Discard
draft sits in that menu, under Draft.

Choose Publish. Pass: the focus ring sits on Cancel, not on Publish. Press
Enter without moving. Pass: the dialog closes and no `POST`
goes out.

Open the `⋮` menu and choose Discard draft. Pass: the focus ring
sits on Cancel, never on Discard draft. This one matters most: the studio
carries no undo, and Discard draft is the first focusable control in DOM
order.

Now close each dialog by each of its routes, and watch where the focus lands
every time. Cancel it. Press Escape. Confirm a publish and let it finish.

Pass: the publish dialog opens from Publish, and the discard dialog from the
`⋮` menu. Every route returns the focus ring to the control that started it:
Publish, or the `⋮` trigger for Discard draft. The menu closes when the author
picks the entry, so the trigger takes the focus. It never lands on the top of the
page, and never on nothing at all.

Press Tab straight after each close. Pass: the next stop sits right after
whichever control opened it, not the first control on the screen.

Press Tab and Shift+Tab inside each open dialog. Pass: the focus wraps between
its controls and never reaches the page behind. Click a fact's text and press
Tab. Pass: a control inside the dialog takes the focus.

Click the backdrop on each dialog in turn. Pass: the dialog stays open and
the focus stays inside it.

### Keyboard access to the canvas (`studio-canvas-keyboard`)

Source: `studio-canvas-keyboard-and-labels` task 10.1.

`packages/web` carries no DOM harness. Every component test there reads the
string `renderToStaticMarkup` returns. A role, a `tabindex` and an `aria-label`
show up in that string. A focus move does not, and neither does a painted ring
nor a spoken name.

Build the production bundle and open a draft on the engine's own port. The
draft needs an initial step, a terminal step and a manual path. It also needs
an automatic fan of two, an expanded group and a collapsed group. The studio
dev-mode crash the `instance-transition-action` entry records applies to this
walk too.

Press Tab from the top of the page until the canvas takes the stop. Pass: the
focus ring sits on the step `workflow.initialStep` names. Run this whole entry
twice, once in Chrome and once in Firefox.

A `tabindex` on an SVG `<g>` is a browser vendor's own behavior, and it is what
the previous check tests. Pass: the node group holds the focus in both
browsers. A node that never takes focus is the defect this entry exists for.

Press Right, then Right again. Pass: focus moves to the step's first outgoing
path, then on to that path's target. Press Left twice. Pass: it walks back the
same way.

Press Up and then Down on a focused step. Pass: focus moves through the order
`workflow.steps` holds, which the field matrix draws as its column order. Press
Up and Down on a focused path. Pass: focus walks the fan that path belongs to.

Scroll the page so the canvas sits below the fold, then press each arrow. Pass:
focus moves and the page holds still. An arrow that scrolls the page means a
missing `preventDefault`.

Focus a step and press Enter. Pass: the Steps tab opens on that step and the
steps rail marks it. The focus ring sits on the Name input.

Press Escape from that node. Pass: the outline lands on the `<svg>` itself.
Press Tab. Pass: the stop leaves the canvas and reaches the control after it,
rather than another node.

From the canvas press Escape, then Tab, then Shift+Tab, then Right. Pass: the
Shift+Tab lands on the `<svg>` root, and Right moves from there to the step
stamped Start. It does not return to the node you left.

Focus a node and count the rings on it. Pass: exactly one draws, an accent
rectangle held off the node's edge. No second bounding box sits beside it. Do
the same on a focused path.

The `<svg>` root and each disclosure button keep the global outline instead.
Pass: focusing either one draws that outline. Neither carries a ring element of
its own.

Focus a manual path. Pass: its `5 4` dash still reads through the accent, and
about 2px of accent shows on each side of the line. A path drawn as one solid
accent stroke is the defect here.

Select a second path with the pointer, then focus the manual one again. Pass:
the two read differently. A focused path carries a band around the line, and a
selected path carries a recolored line.

Set the browser zoom to 200 percent and focus a node. Pass: the ring is still
there, and it still measures 2px. A ring that thickens with the zoom means a
missing `vector-effect`.

Start a screen reader and focus a step. Pass: it reads the text the node
prints, the kind phrase and the count of ways out: "2 ways out", say. A step
carrying a stamp adds the stamp's words, "Start" or "End: rejected". It reads
no step key.

Focus a group's disclosure button with that reader running. Pass: it names the
group the button opens, and reports that group's open or collapsed state.
A button announced as "button" alone is the defect.

Keep NVDA running and press each arrow inside the canvas. Pass: focus moves.
Browse mode taking the key for itself is what `role="application"` exists to
stop.

Change the content locale on the Settings tab's Process view and watch the nodes. Pass: every label
repaints in the locale you chose. A label with no entry there falls back to the
draft's base locale.

Press a group's disclosure button and hold the pointer down. Pass: the group
does not travel with the pointer. The press belongs to the button, never to the
box's own drag handlers.

Route a path across the box's bottom-right corner, then press the button. Pass:
the button takes the press, and no path becomes selected. The 12-wide hit area
under the route is what would otherwise take it.

Move a step until a way out's sentence lies over that same corner, or drag a
waypoint handle there. Then press the button again. Pass: the button still
takes it. Both of those draw before the
disclosure pass does.

Move focus to the button and look at the box corner. Pass: the outline is
findable against the box edge behind it. A ring around the whole box is the
recorded upgrade where it is not.

Collapse a group whose name runs long. Pass: the chevron draws whole, and no
glyph of the name runs under it. The name starts 152 units to the left of that
band.

Focus the button and press Down. Pass: focus moves on to the next entry in the
step order. Press Enter on the button instead. Pass: the group toggles, and the
chevron turns.

Click a node with the pointer, then press an arrow key. Pass: focus walks from
the node you clicked, not from the one the keyboard last held.

Click a group's disclosure with the pointer, then press Enter. Pass: the group
toggles and nothing else happens. A stop left on a step would let that one
Enter toggle the group and open the step.

These two stay manual. A pointer press and a focus move are both invisible to
`renderToStaticMarkup`, and the web package carries no DOM harness.

The smoke flows in `e2e/canvas-keyboard.e2e.ts` cover what follows. At 200
percent, Down leaves the frame's scroll offsets at 0. Enter and a double-click
land on a Name input. The `c` key and Enter add a way out. End then Enter asks the new step's name, and "Approve" adds it. After `+` the live
region reads "Map at 125 percent", and Escape in the menu returns to the step.

The entry for `studio-map-labels` walks each double-click.

Pan the canvas with a drag on its background, or zoom in. A step then sits past the frame's edge. Tab onto the
canvas. Pass: the canvas pans until the step shows whole, with its ring.
Click a step that sits half outside the frame. Pass: the canvas does not pan.

Press `+` until the level stops, then `-` until it stops, then `0`. Pass: each
press announces the level it holds, `0` returns to the fit, and a press at a
bound still speaks. Hold Ctrl and press `+`. Pass: the browser zooms the page
and the canvas stays as it was.

Press `c` on a focused step. Pass: the menu opens under the step with the first
item focused. Press a letter. Pass: focus jumps to the next item that starts
with it. Press Down at the last item. Pass: focus wraps to the first.

Press Tab inside the menu. Pass: the menu closes and the focus returns to the
step.

Open the menu, then click the canvas background. Pass: the menu closes, no way
out appears and the focus stays where the click put it.

Shrink the window until the menu cannot fit under the step, then press `c`.
Pass: the menu opens above the step and stays inside the window. Tab onto the
canvas in that window. Pass: the focused step shows whole.

Press `c` on an end. Pass: "An end has no way out." appears at the step's top
centre. Repeat at a fit scale other than 1. Pass: the message still sits at
that point.

Take a call to another process with one numbered automatic way out. Press `c` on it, then drag from one of its docking points to a step. Pass: both show the sentence about a way out that happens by itself. On a step at the top of the view, the box shows whole.

### The StyleX pilot: computed styles, not source (`stylex-phase-0-tooling`)

Source: `stylex-phase-0-tooling` tasks 6.1 and 7.5. `web-styling` requires
this probe for every migrated screen. A `bun:test` render string cannot read
a compiled class hash or a computed value, so this stays manual.

Build the production bundle and open it on the engine's own port, per
`WEB_ROOT`. Open DevTools and inspect the shell header in each of the four
areas.

Pass: the header and the register tab carry hash-only classes, such as
`x1a2b3c4`. Neither carries `shell-header` or `shell-tab`. Read the computed
`background-color`, `border-bottom-color`, `padding` and the tab's
`clip-path`. Pass: each equals the value `shell.css` declared on `main`
before this change.

The header's wrap has its own entry further down this file, "The shell header
wraps at every width". Hover the register tab, then Tab to it. Pass: both
states still paint, unaffected by the move out of `shell.css`.

Open a process draft's field catalog. Select a text field. Read "How it will
look". Pass: the rendered control's computed `font-size`, `padding` and
`border` equal the values named below, in "The form-ui field renderer".

### The form-ui field renderer: Player and Task screens probe identical (`stylex-phase-1-form-ui`)

Source: `stylex-phase-1-form-ui` task 6.1. `form-ui`'s field renderer and
`PathButtons` compile from StyleX; this probe is that change's exit
criterion.

Build the production bundle and open it on the engine's own port. Open a
running instance in the studio area's Player. Open the same step on the
app area's Task screen. A third site renders the same component: the
field catalog's "How it will look" preview. Select a text field's input
in DevTools on each.

Pass: the computed `font-size` is 14px, `padding` is `var(--space-2)`,
and `border` is `1px solid var(--color-border)`. All three sites match,
identically. `form-ui.css` declared these values before this change. The
compiled style must equal them exactly.

Open `PathButtons`. Pass: the wrapper's computed `gap` is `var(--space-2)`.
The button element still carries the literal `btn btn-primary` class,
unmigrated.

Resize the Player's own pane, and the Task screen's container, below
34rem. Pass: a two-column form's fields collapse to one column on both,
at the same width. The container query reads the form's own width, not
the viewport's.

Throughout: zero console errors on either screen.

### The four areas: outbox badge, duration bar, and two stamp mechanisms (`stylex-phase-2-areas`)

Source: `stylex-phase-2-areas` task 7.1. The shell, app, admin and
reporting areas compile from StyleX now. `shell.css`, `app/app.css`,
`admin/app.css` and `reporting/app.css` carry only their D10/D11 literal
blocks. Every rule that once lived in them is a compiled style now. Seed
the database before this check, per `docs/decisions.md`'s seed script.

Build the production bundle and open it on the engine's own port. Open
the account menu in the shell header, from any area. Pass: the menu still
opens as a native `:popover-open` state, unaffected by the move of
`.shell-nav` into `packages/web/src/shell/navStyles.ts`.

Open the app area's My-tasks screen. Pass: each row's status stamp reads
`stampTone`, exhaustive over the four `statusTone` values. Its computed
`border`, `padding` and letter-spacing match what `app.css` declared
before this change. Hover a task's step name. Pass: the underline
paints, whether the browser applies it through
`stylex.when.ancestor(':hover')` or a plain descendant hover. Both
compile to the same visible result.

Open the admin area's Outbox screen. Pass: each row's status badge reads
`badgeTone`, an open-ended lookup keyed by the row's own status string.
A status with no matching tone, such as `claimed`, renders the bare
badge shape with no extra style. That matches the pre-migration
fallback. Open the Instances screen. Pass: each row's status badge reads
the exhaustive `InstanceStatus`-keyed `badgeTone` instead, with the same
five tones the design language names.

Open the reporting area's cycle-time or bottleneck view. Pass: each
duration rule's fill still sets its width through a literal inline
`style`, not a compiled value (design.md D5). The fill's computed
`background-color` and the rule's `border-bottom` match `app.css`'s
pre-migration values.

Throughout: zero console errors on any of the four screens.

### Studio, non-canvas: form editor, panels, dialogs (`stylex-phase-3-studio`)

Source: `stylex-phase-3-studio` task 10.1. Every studio screen outside
`canvas/` compiles from StyleX now. Its `app.css` carries only its
`canvas/`-owned rules, plus the reduced-motion block and
`.studio-dialog::backdrop` (design.md D11/D12/D14). Seed the database
first, per `docs/decisions.md`'s seed script.

Build the production bundle and open it on the engine's own port, not
`bun run dev` (Studio's dev-mode crash is pre-existing and unrelated,
`docs/decisions.md`). Open a draft's form editor. Pass: the field
list and the canvas both render with no console error. Toggle the
column count. Pass: the canvas's computed `grid-template-columns`
switches between `1fr` and two tracks, matching `app.css`'s
pre-migration `[data-columns="2"]` rule.

Open the panels screen from the steps register. Pass: the index rail, the
open view and the checks rail render as three columns. Their widths
match what `app.css` declared before this change. Switch between the
field catalog, data sources, contract and field matrix views. Pass:
each view keeps its own edit state across the switch.

Open the Versions screen, then the publish dialog's Changes row, in turn.
Pass: each renders with no console error.

Open each of the four dialogs in turn. Publish-confirm opens from the
header bar's Publish control, and discard-confirm from its `⋮` menu. Two open from
the Processes screen, promotion-preview and start-picker. Pass: each
opens as a native `<dialog>`, with a visible `::backdrop` behind it.

Read the backdrop's computed `background-color` in DevTools. Pass:
it matches `rgb(0 0 0 / 45%)`, `app.css`'s own pre-migration value,
still literal per D12. Close each dialog. Pass: no console error, on
any of the four.

Throughout: zero console errors on any studio screen this phase
touched.

### Studio canvas: CanvasView.tsx compiled (`stylex-phase-4-canvas`)

Source: `stylex-phase-4-canvas` task 6.5/6.6. `canvas/CanvasView.tsx`
compiles from StyleX now. `app.css` carries only two
permanent, non-canvas rules: the reduced-motion block and
`.studio-dialog::backdrop`. Build the production bundle and open it on
the engine's own port. Do not use `bun run dev`: Studio's dev-mode crash
is pre-existing and unrelated (`docs/decisions.md`). Seed the database
first, per `docs/decisions.md`'s seed script.

**The two deleted CSS-text tests, read visually instead.** Open a draft's
canvas. Pass: the SVG does not clip the graph at its own edge. Its
computed `overflow` reads `visible`. `.canvas-wrap` clips it instead, at
a computed `overflow` of `hidden`.

Read the wrap's computed `background-image` in DevTools. Pass: it is the
dot-grid gradient, and the SVG itself carries none. Pan and zoom. Pass:
the dots track the transform. A node dragged onto a dot stays under it at
any zoom.

Expand a group. Pass: its disclosure button's computed size is 20 by 20,
inset 4 inside its 28-by-28 `<foreignObject>` host. Read the button's own
computed `width` and `height` in DevTools. `app.css` no longer carries
the rule.

**Keyboard walk, in Chromium and in Firefox.** Tab into the canvas. Pass:
focus lands on the initial step. The canvas takes one stop in the page's
tab order. Arrow to a second step, then Right onto one of its outgoing
paths.

Pass: the focused node draws its dashed accent ring. The focused path
draws its accent halo. Both match the visual weight this phase's
stylesheet declared, in both browsers.

Press Escape, then Tab. Pass: focus leaves the canvas. Double-click a
group's rename label inside the selection summary (select a group's
members first). Pass: the cursor over the label still reads as a grab
hand. D5 folded this into `EditScreen.tsx`'s own compiled style, closing
out `stylex-phase-3-studio`'s deferral.

**Drag probe: Panzoom exclusion.** Start a pointer drag on a step node.
Pass: the node moves; the canvas does not pan. Start a drag on an edge's
route, a waypoint handle, and a way out's sentence. Pass: none of the three
pans the canvas either.

Start a drag on empty canvas space. Pass: the canvas pans. This confirms
the exclusion covers exactly the elements that need it, not the whole
surface.

Throughout: zero console errors, in both browsers.

### Shell and area stylesheets deleted (`stylex-phase-5-cleanup`)

Source: `stylex-phase-5-cleanup`, the migration's last phase.
`shell.css` and the four areas' `app.css` files are gone. `global.css`
now carries every rule they still held. Three things moved in: the
shell's own flex frame, one `prefers-reduced-motion` block, and
`.studio-dialog::backdrop`.

This change dedupes the reduced-motion block from four copies to one.
It picks the near-zero-duration technique reporting already used.
`boundaries.test.ts` no longer carries its own class-collision test. A
compiled StyleX class cannot collide across areas the way a
hand-written one could.

Build the production bundle and open it on the engine's own port. Do
not use `bun run dev`: Studio's dev-mode crash is pre-existing and
unrelated (`docs/decisions.md`). Seed the database first, per
`docs/decisions.md`'s seed script.

**One screen per area, no visual regression.** Open My-tasks in the app
area. Pass: the shell frame still fills the viewport, and the screen
still centers under its own `max-width`. Open the instances list in the
admin area. Pass: a status badge still renders its stamp, and a focused
row control still shows the accent ring.

Open a report screen in the reporting area. Pass: the `DurationRule`
hairline still renders with its accent fill. Open the process list, then
one open draft's edit screen, in the studio area. Pass: a `<dialog>`
(the publish dialog, or the rename dialog) still darkens the page behind
it through its `::backdrop`.

**Reduced-motion probe.** Set the browser's `prefers-reduced-motion` to
`reduce`. Trigger a transition in one screen per area. Try the shell's
account menu, an admin table row, a reporting tab, and the studio
checks rail. Pass:
none shows visible motion, in any of the four.

The three areas that switched technique, from `transition: none` to
`animation-duration`/`transition-duration: 0.01ms`, read exactly as
instant as reporting. Reporting used the near-zero technique already.

Throughout: zero console errors, in every area.

### The Fields view's move gesture (`studio-field-authoring-surface`)

Source: `studio-field-authoring-surface` task 9.3.

Open `purchase_requisition`'s draft at `/edit/fields`. The rail lists
29 rows: nine top-level entries (eight groups and the plain field
`po_status`) and twenty children spread across those eight groups.

Select `po_status`'s row, the rail's sixth. Tab forward, counting every
stop. Pass: 23 stops cross the rest of the rail, from `request` through
`invoice_amount`; the 24th lands on "+ Add field"; the last four reach the
editor: Label, Description, Key, then the move control. 28 stops in all.
No stop lands on a row's kind icon or its issue mark; neither takes focus.

Open the control. Pass: it lists "Top level" and all eight groups the
catalog carries. Its own value reads "Top level", `po_status`'s place
today.

Pick `Line Item`. Pass: `po_status` indents under `Line Item`, its fifth
child, and the rail marks `po_status` alone. The live region reads "PO
Status moved into Line Item." Focus stays on the same control, and the
card still shows `po_status`.

Pick "Top level" on that same control. Pass: `po_status` un-indents, back
to a top-level row after `invoice`. The region reads "PO Status moved out
of Line Item, to the top level." Focus stays put.

A move out appends the field to the end of the top level. It does not return
it to the place it came from. That is what the helper writes, and the rail
shows it.

Drag `po_status`'s row onto `Line Item`'s row with the pointer. Pass: the
same indent and the same announcement. Now drag `finance_note`'s row onto
`po_status`'s row, a row that is no group. Pass: the same move
out. Both gestures reach one helper, and both reach the same destinations.

The "+ Add field" row takes no drop. Measured 2026-09-12.

Now select `discrepancy_note`, the one child of `resolution`. Pass: it
opens its own `FieldEditor`, the same one a top-level field opens. Its move
control sits after the Label, the Description and the Key, like every
field's.

Open the control and pick "Top level". Pass: `discrepancy_note` un-indents
to a top-level row, after `finance_note`. The tab keeps it selected. Keyboard
focus lands on the move control inside the field's own editor.

The `FieldEditor` for `discrepancy_note` was already open before the move.
The live region reads "Discrepancy Note moved out of Resolution, to the top
level."

The control is the whole visible move UI now; no rail row carries one. Its
accessible name comes from the `<label>` wrapping it, "Move this field to".
A catalog with no group at all still renders it, disabled, holding "Top
level" alone.

Neither gesture survives a `renderToStaticMarkup` test. A real Tab sequence
and a real focus read both need a live draft store and a live DOM. An HTML5
drag needs a real pointer too. The web package has no DOM harness.

### The Fields view at a narrow width (`studio-field-authoring-surface`)

Source: `studio-field-authoring-surface` task 9.3.

Open the same route and narrow the window to 900px, then to 420px.

Pass: the three regions stack in the reading order list, definition, effect.
The rail stands above the editor as an open list, with no disclosure button,
and it drops its right-hand rule. The rail caps at 20rem. It scrolls inside
that cap rather than pushing the editor off screen.

Pass: `document.documentElement.scrollWidth` equals `clientWidth` at 1440,
900 and 420. The page never scrolls sideways. Measured 2026-09-04 and again
2026-09-13: 1440/1440, 900/900, 420/420.

A media query is invisible to a static render, and so is the width that
triggers it.

### The Fields view in German (`studio-field-authoring-surface`)

Source: `studio-field-authoring-surface` task 9.3.

The studio catalog ships English alone. The German reading therefore arrives
two ways. One is an authored label in a German content locale. The other is a
`studio`/`de` override on the UI-strings screen. Both make the same demand.
No control on this screen may take its width from an English label.

Open the same route with German text in place of every label this view draws.
Use "Wonach dieses Feld fragt", "Woher die Werte kommen", "Auf der
Zeichenfläche anzeigen" and "Dieses Feld verschieben nach". Use the kind
words "Ja/Nein", "Mehrfachauswahl" and "Gruppe".

Pass: no heading, no button and no rail row clips. A label that wraps to two
lines is correct; one cut off at its container's edge is not. Pass: the page
still scrolls only downward at 1440 and at 420.

Measured 2026-09-04: zero elements reported `scrollWidth` past `clientWidth`
at either width. That count covered every element inside both halves and the
rail.

Read the editor's move control last. Its "Dieses Feld verschieben nach"
label fits on one line or wraps, the same rule the screen's other controls
follow. The closed select stays inside its own half, with no horizontal
scroll. The rail has no visible kind word any more. The icon that leads a
label takes no width of its own. Its name reaches only a tooltip and a
screen reader.

A `bun:test` assertion covers the catalog's key set. It cannot see a clipped
control, and it cannot see a German sentence that reads wrong beside its own
control.

### The Fields view's kind icons (`fields-rail-kind-icons`)

Source: `fields-rail-kind-icons` task 4.2.

Open `it_offboarding`'s draft at `/edit/fields`. The rail lists 51
rows: 7 groups and 44 fields.

Pass: every field row leads with an 18px icon ahead of its label, and no
row carries a select. The row for `immediate_lock_written_confirmation`
truncates its label with an ellipsis. The rail's 20rem width does not fit
the whole sentence, "Written confirmation of the immediate lock obtained".
The label's `title` attribute still carries that whole sentence. The
button's accessible name reads the whole label, the kind word and the
group's name regardless.

Hover that row's icon. Pass: a native tooltip reads "Yes/no". Select the
row. Pass: its accessible name reads "Written confirmation of the immediate
lock obtained Yes/no in Processing (Fabrikam)". The kind word and the group's name
sit in it, though nothing paints either.

Repeat the tooltip check on `forwarding_until` (tooltip "Date") and on
`auto_reply_text` (tooltip "One choice"). Repeat it once more on a group's
own row: its icon reads "Group".

Select a group. Pass: its children indent once, each with its own icon.
None of the 51 rows carries a select of any kind. No row offers a keyboard
route to move a field. The Fields view's move gesture walk above covers
that route through the editor instead.

Open the Fields tab's Where values come from view on the same draft. Pass: its
rail column also measures 20rem, the width the Catalog view's holds too.
Check the computed width in devtools, or confirm the two rails share one
right edge.

Repeat the icon and tooltip checks with the OS or browser color scheme set
to dark. Pass: every icon renders in the muted-text role. The label keeps
its own text color, in the light and the dark scheme alike. No icon reads
invisible against its row in either scheme.

At a window about 1040px wide, just above the 64rem `NARROW` breakpoint,
open a field's editor and its Developer view. Pass: its Key input and its
move control both stay inside their own column. Pass:
`document.documentElement.scrollWidth` equals `clientWidth` at that width
too.

### The Fields view inside a group (`group-child-own-editor`)

Source: `group-child-own-editor` tasks 4.4 and 4.5.

Open the IT Offboarding draft on the Fields tab, at
`/studio/processes/<id>/edit/fields`. The entity rail lists 51 rows: 7 groups
and 44 fields.

Choose "Forward to this address" in "Data backup and email". Pass: that
entry alone carries the current mark (`aria-current`), and the group's own
entry and its siblings carry none. The view shows the field's own
card. The entry's accessible name carries "in Data
backup and email", though the rail prints no group name.

Scroll that field's card down to More, then choose "Hardware". Pass: the
new card opens at its top, at the name line. A group field shows the
"Fields inside this group" section below Asked on.

Scroll the rail so "Processing (Fabrikam)" (18 fields) shows and its last field,
"Backup data deleted on", does not. Choose "Processing (Fabrikam)", then press
"+ Add field to this group".

Pass: the group now holds 19 fields, and the new entry, "(unnamed field)",
carries the current mark. A focus ring shows around its own label input.
The rail shows that same entry, scrolled no further than it needed to.
Nothing animates: the rail lands there at once.

Scroll the rail back up until the four fields inside "Hardware", and the
"Permissions" entry right after them, both show. Choose "Hardware" again
and press "+ Add field to this group" once more. Pass: the rail keeps its
scroll position exactly, and the new entry still carries the current mark.

The new field inside "Hardware" stays selected. Scroll its editor to the end.
Press the editor's own "+ Add field", below "Remove field". Pass: the tab
selects a new top-level "(unnamed field)", unindented, the rail's last entry.
Keyboard focus sits in its label input, and the rail shows its entry.

The group "Notification" holds four fields. Choose its first field, "Early
notice already on file", and click "Remove field". Pass: a dialog opens,
with "Steps showing it" reading 2 and no other row. Click its own "Remove
field" to confirm. Pass: "Remarks", the field that followed it, becomes
selected, with keyboard focus on its rail entry. "Notification" now holds
three fields.

Choose "Submitted on", now the last of those three, and click "Remove
field". Pass: a dialog opens, with "Steps showing it" reading 1 and no
other row. Click its own "Remove field" to confirm. Pass: "Submitted by",
the field before it, becomes selected, with keyboard focus on its rail
entry. "Notification" now holds two fields, "Remarks" and "Submitted by".

Choose "Remarks" in the rail, then change its key to `my-field`. Pass: the
check stands beside the name line, and the Developer view in More opens. Its own rail entry carries the issue mark,
and the "Notification" entry and editor carry none for it.

Choose "Permissions". In its own move control, "Move this field to", pick
"Hardware". Pass: "Permissions" indents once under "Hardware". The live
region reads "Permissions moved into Hardware." The rail shows the moved
entry, and focus stays on the move control.

Choose "Access Excel updated or prepared", the only field inside
"Permissions". Pass: the rail's two-level cap treats that entry like a
top-level row, unindented. It draws right after the "Permissions" entry,
and it opens its own editor, with both halves.

Click "Remove field" there. Pass: a dialog opens, with "Steps showing it"
reading 4 and no other row. Click its own "Remove field" to confirm. Pass:
"Permissions", now empty, becomes selected. Keyboard focus lands on its
rail entry too, since the removed field was its only child.

Choose `immediate_lock_written_confirmation` ("Written confirmation of the
immediate lock obtained"). Pass: the rail entry truncates on one line. The
editor's heading shows the whole label, wrapped rather than clipped. The
label input's value holds the whole label too. A person reads the rest by
moving the caret to the end.

Narrow the window below 64rem. Pass: the rail stands above the editor, in
that reading order.

Scroll back to "Forward to this address" in "Data backup and email" and
choose it again. Pass: the same current mark and two-halves outcome holds.

Scroll to "Processing (Fabrikam)" so its own entry shows while its last field
stays hidden. Choose it. Press "+ Add field to this group" again. Pass: the
same focus, current mark and no-scroll-animation outcomes hold, and the
group now holds 20 fields.

Last, open `/studio` and press "+ New process", then "Empty process". The
new draft has no field yet. Open its Fields tab, at
`/studio/processes/<id>/edit/fields`. Pass: the editor shows the start state,
"This process collects nothing yet". Press "Add the first field". Pass:
keyboard focus sits in the new field's label input, and its entry carries the
current mark.

Focus, scroll position and the current mark need a live draft store and a
real DOM.

### A key change rewrites its readers and the Read by zone lists them (`studio-field-key-follows-name`)

Source: `studio-field-key-follows-name` tasks 8.7 to 8.9.

Seed the database and open a `purchase-requisition` draft on the Fields tab.
The seeded process stands published at version 1, so its fields count as
published.

Add a field with "+ Add field" and label it `Budget`. Open the field's
Developer view. Pass: the view stands closed on open, and it reads "The key
follows the label until the first publish." Key reads `budget`.

On the Steps tab, give a way out of the first step an "Only if" that reads
Budget. Return to the Fields tab and choose Budget. Pass: the Read by section
holds one row, "On {first step}: way out {way out}". A sentence about Budget
stands under it.

Change the label to `Total budget`. Pass: Key reads `total_budget`. The line
under the label reads "Updated 1 condition." The way out still reads Budget
in its row. Open the way out's Developer view on the Steps tab. Pass: its CEL
reads `data.total_budget`.

Choose `quantity`, which two seeded guards read. Open its Developer view.
Pass: it reads "This field is in a published version. The label no longer
sets its key." Change the label to `Amount`. Pass: Key still reads
`quantity`.

Wait until the header bar reads "Saved just now".

Select the text in Key, type `qty` and press Tab. Pass: the unsaved mark
appears, and the line under the label reads "Updated 2 conditions." Choose
the Steps tab, then the two routing steps. Pass: each way out whose guard read
`quantity` now reads `data.qty`.

Type `other` into Key and press Escape. Pass: Key reads `qty` again.

Type each of the following into Key and press Enter. Pass: Key keeps the typed
text and the draft keeps `qty`. A warning callout stands under the input, and
the input carries `aria-invalid`. The callout carries `role="alert"`, so a
screen reader reads it out on Enter and on Tab alike.

- Nothing at all. The callout reads "Type a key, or press Escape to keep the
  current one."
- `Total Amount`. The callout reads "A key starts with a letter or an
  underscore and holds only lower-case letters, digits and underscores."
- `true`. The callout reads "Conditions read this word as a value. Pick
  another key."
- The key of another field, such as `unit_price`. The callout reads "Unit
  Price already uses this key."

Type one more character. Pass: the callout goes. Press Escape to put `qty`
back.

Open the Read by section of `qty`. Pass: it lists two rows, each with a place
and a sentence in words. No row prints `data.`, a key or an id. Choose a field
nothing reads, such as `justification`. Pass: the section reads "No condition
reads this field."

Press Publish, then Show in the dialog's Changes row. Pass: a Fields row for
the field with its Key changed from `quantity` to `qty`. A row for each way
out whose condition changed stands beside it, with its Only if changed from
`data.quantity` to `data.qty`. Press Cancel.

Type `Total Amount` into Key and press Enter, so a callout stands. Close the
Developer view. Pass: the callout and the typed text leave the screen. Open
the view again. Pass: both stand as left, since closing hides them and clears
neither. KEYFOLLOW-6 in the decisions file records this.

### Removing a field that reaches past the field catalog confirms first (`remove-field-takes-its-references`)

Source: `remove-field-takes-its-references` tasks 2.2, 3.2 and 3.3.

Measured on 2026-09-13 against the production build served from `WEB_ROOT`.

Open the IT Offboarding draft's Fields tab. Choose the group "Processing
(Fabrikam)". Click "Remove field". Pass: a modal dialog opens, titled `Remove
the group “Processing (Fabrikam)”?`. It names `processing_fabrikam` beside the label.

Its facts read "Fields inside it" 18 and "Steps showing it" 10, no other
row. Its first note reads "Removing it also clears every step entry and
reference that names it." A second reads "Every field inside the group
leaves with it." Focus opens on "Cancel". The confirming "Remove group"
control never holds it.

Press Escape. Pass: the dialog closes. The draft still holds "Processing
(Fabrikam)" and its 18 fields. Focus returns to "Remove field" on the group's
own editor.

Click "Remove field" again. Click "Cancel". Pass: the dialog closes. The draft
still holds "Processing (Fabrikam)" and its 18 fields. Focus returns to "Remove
field" on the group's own editor.

Open the Map tab, then the Fields tab, so the browser's Back has a known
destination. Choose "Processing (Fabrikam)". Click "Remove field". With the dialog
open, press the browser's Back. Pass: the Map tab shows, and the page holds
no `dialog[open]`.

Press the browser's Forward. Pass: the Fields tab shows with no dialog open,
and the entity rail still lists "Processing (Fabrikam)".

Click the Map tab in the tab row, then the Fields tab. Pass: each tab opens
on its click. A tab click adds a history entry and drops any Forward entry, so
the clicks come after the Forward. No `bun:test` case can hold the pending
removal from outside the tab, so this step is the check.

Click "Remove field" again. Click its own "Remove group" to confirm. Pass:
the entity rail no longer lists "Processing (Fabrikam)" or its 18 fields. Focus
lands on "Notification", the top-level entry before it, and the entity rail
scrolls that entry into view. The live region reads "Processing (Fabrikam)
removed, with the 18 fields inside it."

Pass: the `<dialog>` element leaves the page's DOM. Only the selected
field's own preview container carries `inert`, exactly as it does for any
selected field. Press Tab once. Pass: focus moves off "Notification"'s
rail entry, to the next control in the tab order.

Open the Expense Approval draft's Fields tab. Choose "Booking Status".
Click "Remove field". Pass: the dialog titles `Remove “Booking Status”?`,
beside `booking_status` in mono.

Its facts read "Steps showing it" 2 and "Actions and mappings writing it" 1.
They add "Contract entries" 1 and "CEL expressions reading it" 2. It has no
"Column mappings targeting it" row and no "Plugin settings naming it" row.
Its notes state "Removing it also clears every step entry and reference
that names it." They add "CEL expressions and plugin settings keep their
text." and "Check each one before you publish."

Click its own "Remove field" to confirm. Pass: the live region reads
"Booking Status removed." Open the Checks tab. Pass: it lists two new
rows under Steps, one per guard.

The guard on the path from Book to Booked still reads `data.booking_status
== 'booked'`. The guard on the path from Book to Booking Error still reads
`data.booking_status == 'failed'`.

Back on the IT Offboarding draft, open its Fields tab. Click "+ Add field"
twice. Pass: each new "(unnamed field)" entry lands at the top level. Each
takes the current mark and keyboard focus in its own label input, in turn.

Choose the entity rail's last entry, the second new row, and click "Remove
field". Pass: no dialog opens, since it has no reach. The live region
clears to empty, then reads "(unnamed field) removed."

Choose the entity rail's new last entry, the first new row, and click "Remove
field" again. Pass: no dialog opens either. The live region clears to
empty again, then reads "(unnamed field) removed." once more. A screen
reader hears that sentence twice.

Open `/studio` and click "+ New process", then "Empty process". Open the
new draft's Fields tab. Pass: it shows the start state, "This process
collects nothing yet". Click "Add the first field". Pass: a new field
exists, selected.

Click "Remove field". Pass: no dialog opens, since the new field has no
reach. The start state returns, "This process collects nothing yet", and
keyboard focus lands on "Add the first field".

### Borders and fills that the compiler dropped (`stylex-shorthand-repair`)

StyleX emits no `border` rule and no `background` rule, so 113 declarations
compiled away and 80 of them asked for something that should paint. The suite
now bans both keys at the source. It cannot see a border, since the harness
lays out nothing and resolves no custom property.

Open the Fields tab's Where fields appear view on a process with several fields. Pass: the
legend's three swatches each draw a 10px box with a 1px frame and a fill. Scroll
the grid sideways and down. Pass: the sticky row and column headers carry a
solid fill, and no cell shows through them.

Open the Map tab. A step node is an SVG group. It paints by stroke and
fill, so no CSS border reaches it. What this change restored here is the frame
around the canvas itself. Pass: the viewport draws a 1px frame and the muted
fill under its dot grid.

Drag on empty canvas to pull a selection marquee. Pass: the marquee draws a
dashed accent frame over an 8% accent tint.

Open the JSON view from the header bar's `⋮` menu. Pass: the text area draws a
1px frame, and it sits on the surface fill rather than the page ground.

Force an error on the process surface. A save the engine refuses is the
quickest route: a playwright route that answers `PUT /drafts/:id` with status 422. Pass: the banner draws a 2px refusal frame, and its stamp
draws a 2px frame in the current color.

Then leave the studio. Hover a row on My tasks, on the admin instances list, and
on a reporting list. Pass: each row fills with the muted surface under the
pointer. That fill reached no list screen before this change.

### The field matrix's three-state badge and its keyboard (`field-matrix-operability`)

A bulk press cannot be undone, and the badge said nothing about its reach. It
also read two states over three-state data. A column with some cells set then
looked exactly like a column with none.

Open the Fields tab's Where fields appear view on a process whose steps disagree about a
flag. The process `expense_approval` does. Pass: some badges draw filled in
the flag's color. Some draw as an outline in that color. Some draw a plain
neutral outline. The seeded process shows nine of the middle kind.

Point at one badge. Pass: the tooltip names the step or the field, the count
the press writes, and the count already set. Point at a badge on a different
step. Pass: the tooltip names that step instead.

Now put the pointer away and use the keyboard. Tab toward the grid. Pass:
focus lands on the scroll region, then on one cell, and never on a badge. It
took thirty stops before.

Arrow up from the top row. Pass: focus reaches the column header. Press
Enter, then Tab. Pass: the badges in that header take the keyboard.

Open a process that declares no field. Pass: the tab says so in words and
draws no table. Engage Hide inert columns where every step is inert. Pass:
the words name the filter instead.

Press Hide inert columns. Pass: the control's own look changes, alongside the
state it announces.

Point at a checkbox the studio gates, on a technical field's row. Pass: it
says the definition contract rejects that flag there.

### The Checks tab's colored count (`checks-status-consolidation`)

The area nav's own Checks control is gone. Its severity signal moved onto
the Checks tab's own count in the tab row instead. Whether `colors.refusal`
reads well there, in both color schemes, is a visual judgment no `bun:test`
assertion can make. `development-toolchain`'s split rule keeps it here,
since no defect record exists for it yet.

Open a draft with no open issue. Pass: the header bar carries Test, Publish
and the `⋮` trigger, and the area nav stands empty. The tab row's Checks count
reads in the tab row's ordinary color, the same as every other tab's count.

Introduce a blocking issue (an unreachable step works) without leaving the
Steps tab. Pass: the Checks tab's count turns to the refusal color. It
stays visible without switching tabs, while every other tab's count stays
as it was. Switch to the dark scheme and repeat. Pass: the color still
reads well against the tab row's ground, and no light-mode value leaks
through.

Fix the issue. Pass: the count returns to the ordinary color, with no
reload. Introduce an advisory-only issue (a view-flag finding) instead.
Pass: the count stays in the ordinary color. Only a blocker recolors it.

Click the Checks tab. Pass: the full list opens, grouped by subject.

### The Checks count's weight and its announcement (`studio-checks-signal-reach`)

The blocked count now reads in bold beside its color. A screen reader user
away from the tab row hears the transition through a live region. A compiled
class hashes, so no markup assertion can name a weight. An announcement needs
a real assistive technology to judge.

Open a draft with no open issue, on the Map tab. Add a step from the canvas
bar. Type the name "Loose" in its input and press Enter. Leave it unconnected,
so it leads nowhere.

Pass: the Checks count turns bold as well as red, while the Map tab stays
open. Every other tab's count keeps its ordinary weight. Switch to the dark
scheme and repeat.

Run a screen reader and repeat the same edit. NVDA, VoiceOver or Orca each
work. Pass: the reader speaks the blocking-issue sentence once, without
moving focus. Fix the issue. Pass: the reader stays silent, since only the
clear-to-blocker edge announces.

Introduce a second blocker after that fix. Pass: the reader speaks the
sentence again. The falling edge empties the region first. Both edges write
one constant, so a second rise would otherwise re-set identical text and
announce nothing.

### The tab row's roving-tabindex keyboard model (`studio-checks-signal-reach`)

The row is one stop in the page's tab order now. The arrow keys move focus
between tabs, and Enter or Space opens the focused one. The harness mounts no
DOM, so it can dispatch no key and move no focus. Every case below needs a
real browser.

Open a draft. Press Tab from the header bar's Publish control. Pass: focus
steps to the `⋮` menu trigger, then to the open tab. No other tab takes a
stop. Press Tab again. Pass: focus leaves the row entirely, reaching whatever
follows it.

Focus the Map tab. Press the right arrow key five times, then once more.
Pass: focus walks to Settings and then wraps back to Map. The left arrow key
wraps the other way. Pass: no tab opens along the way, and the Map body
stays.

Focus a tab the row does not have open. Press Enter. Pass: that tab opens and
its body stands. Repeat with Space. Pass: Space opens it the same way.

### Publish's pre-click reason (`studio-publish-reason-in-flow`)

Both reasons the Publish control carries now read on the header bar's own
row, as the action cluster's leading item. The line sat beneath the button
before, out of flow. The bar's 2px bottom border struck it at mid-cap height
there.
Whether the row still reads as one line with a ninth item on it is a visual
judgment.

Open a draft holding a blocker, as an actor with the publish permission.
Pass: the reason reads on the row itself, in the refusal color, on the state
line's baseline. Nothing renders beneath the buttons. The bar's bottom border runs
unbroken. The Checks tab's count reads in the refusal color,
bold. Publish draws outlined at full strength, and a click opens the Checks tab.

Watch the buttons while the blocker appears. Pass: Publish and every button
beside it hold the position they held, and the bar keeps its height. An
in-cluster placement measured a 167-pixel shift. That is why the line carries
the row's auto-margin instead.

Open the same draft as an actor lacking the permission. Pass: that reason
reads in the same place, in the muted tone. Publish draws outlined and dimmed,
and reports itself disabled.

Narrow the window until the header wraps, and keep narrowing to 375. Pass: at
every width the action cluster stays right-aligned and the reason wraps with
it. The reason collides with neither the tab row below nor the status items
beside it.

A line placed beside the cluster rather than inside it fails exactly here.
The cluster loses its auto-margin to that line, and strands at the row's left
edge. That measured Publish at x 191 instead of x 1129.

### The structurally-invalid banner's color (`studio-checks-signal-reach`)

The banner for a draft that fails structural validation now reads in the
refusal color. It read as plain text before. Whether it reads as a warning
without a border or a stamp is a visual judgment.

Open a draft with two fields sharing one id, written on the JSON surface.
No surface places that check. Pass: the banner text reads in the refusal
color, with no border and no rotated stamp around it. Switch to the dark
scheme. Pass: the color still reads against the screen's ground.

### An issue's source as a label (`studio-checks-signal-reach`)

`studio-checks-by-subject` moved the source out of the rows. It now stands in
each check row's Developer view as a mono label, with no brackets. A step
page and a field card print the sentence alone. The entry "Checks by subject"
walks the rows.

Open the Checks tab on a draft holding checks from two sources. Open one
row's Developer view. Pass: the first line prints the source as a small
uppercase mono label at weight 400. The raw message and the location follow
it in mono.

### Canvas node label (`canvas-node-label-clamp`)

The node label was one SVG `<text>` at a fixed baseline, which neither wraps
nor truncates. It is two nested `<div>`s in a `<foreignObject>` now, wrapped
over at most two lines and clamped with an ellipsis. Whether the result reads
as a label rather than as a cut glyph is a visual judgment.

Open Studio and a draft. Rename a step to "Confirm Completion to Contoso".
Pass: the label sits inside its node, over two lines, both centred against the
node's top and bottom edges. Watch for the defect: text crossing the right
border, or a line sitting flush against the node's top.

Rename the same step to something past two lines, "Confirm Completion to
Contoso and Notify the Requesting Department" say. Pass: the second line ends
in an ellipsis. Point at the node. Pass: a tooltip prints the whole label.

Point at a node short enough to skip the clamp. Pass: no tooltip appears at
all. The tooltip rides the measurement, so one on every node would stop
meaning that more text is hiding.

Switch the content locale to German and rename a step to a single long
compound, `Arbeitsunfähigkeitsbescheinigungsprüfung`. Pass: the word breaks
across two lines. Watch for the defect: one line cut mid-glyph with no
ellipsis. That reads as a name rather than as a truncation. It was the state
before `overflow-wrap: anywhere` landed.

Edit a step's label on the Steps tab, then switch back to Map. Pass: a
label the clamp cut carries its tooltip. Watch for the defect: no tooltip on
a visibly cut label. Every tab body stays mounted and the hidden one is
`display: none`. The canvas therefore lays out at zero while the Steps tab
is open, and a one-shot measurement reads that zero as "it fits".

Put a one-line label beside a two-line one. Pass: each label sits centred
between its own node's top and bottom edges. Watch for the defect: the
two-line label sitting low in its node and closing on the bottom border.

Point at a node with a two-line label. Pass: neither line runs under a
docking point on its right side, and each point draws whole. Drag from one.
Pass: the connect gesture still starts.

Drag the node by its label. Pass: the node moves and the canvas does not pan.
Double-click the label. Pass: the Steps tab opens on that step. Back on Map,
click the label once. Pass: the node selects, and the tab stays Map.

Switch the content locale to German on a draft carrying translations. Pass:
each node prints its German label under the same clamp. German runs up to 40%
longer, so a label fitting one line in English may take two here.

Zoom away from 1 in both directions. Pass: the label scales with the node and
stays inside it. Switch to the dark scheme. Pass: the label reads against the
node's ground.

### Tabbed step form: the editor's strip, the preview pane and the participant (`form-view-tabs`)

`packages/form-ui/test/tabs.test.tsx` covers `nextTabIndex`, `drawnTabs` and
`firstTabWithIssue` as pure functions. `studio-formTabStrip.test.tsx` and
`tabs.test.tsx` render both strips through `renderToStaticMarkup`,
which fires no real key event. Neither suite reaches a real `keydown` on a
mounted strip, so that is what this walk exercises. It also covers the
strip's plain-button tab order, `spa-accessibility`'s named exception from
the process tab row's own roving one.

Build the production bundle and open it on the engine's own port. Do not use
`bun run dev`: Studio's dev-mode crash is pre-existing, per this file's
`instance-transition-action` entry above. Seed the database first, per
`docs/decisions.md`'s seed script.

**The author's strip.** Open Studio, `purchase-requisition`, step
`finance_review`, the form editor. This step now carries two tabs, "Review"
and "Decision". Pass: the canvas draws a strip above the field list, under
the columns control. Both tabs draw as plain buttons, and the open one
carries the accent rule underneath.

Press Tab from the columns control. Pass: focus lands on the first tab, one
stop in the page's own tab order. Press Tab again. Pass: focus lands on the
second tab, still ahead of "Add a tab" in that same order. Every tab is its
own stop, so `Tab` walks the strip one tab at a time.

With a tab focused, press the right arrow, then the left arrow. Pass: focus
moves to the neighboring tab each time, and wraps at either end. The open
tab stays put throughout. Press `Home`, then `End`. Pass: focus jumps to the
first tab, then the last.

Press `Enter` on a focused, unopened tab. Pass: that tab opens, and the
canvas below swaps to its entries. Focus the other tab and press `Space`.
Pass: it opens the same way.

Choose "Add a tab". Pass: a third tab appears, named "New tab", open. Choose
"Remove tab". Pass: it disappears and a neighboring tab opens in its place.
Restore the step to its original two tabs before leaving, or discard the
draft.

From `authoring-command-ink-advisory-role` tasks 4.13 to 4.15. Hover "Add a
tab", then hold it down, in both schemes. After each read, move the pointer
off the control with `page.mouse.move`, then call `page.mouse.up()`. Pass:
"Add a tab" reads ink text over the ledger wash, then over the press wash.
Pass: the strip still holds two tabs after each release.

Choose "Review" first, so the first tab stands open. Hover "Move left",
which stands disabled there, in both schemes. Pass: its text stays slate,
`rgb(96, 93, 93)` light and `rgb(155, 151, 151)` dark. Pass: its ground
stays transparent.

Under `playwright-cli`, this `run-code` function walks both paragraphs. It
releases each press over the strip's own top padding, which has no click
handler:

```js
async (page) => {
  const addTab = page.getByRole("button", { name: "Add a tab" });
  const strip = addTab.locator("xpath=../..");
  const moveLeft = strip.getByRole("button", { name: "Move left" });
  const read = (control) =>
    control.evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, backgroundColor: s.backgroundColor, disabled: el.disabled };
    });
  const pointAt = async (control) => {
    const box = await control.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(200);
  };
  const rest = async () => {
    const box = await strip.boundingBox();
    await page.mouse.move(box.x + 1, box.y + 1);
  };
  const result = {};
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await pointAt(addTab);
    const hover = await read(addTab);
    await page.mouse.down();
    await page.waitForTimeout(200);
    const press = await read(addTab);
    await rest();
    await page.mouse.up();
    await page.waitForTimeout(200);
    result[scheme] = { hover, press, tabs: await strip.getByRole("tab").count() };
  }
  await strip.getByRole("tab", { name: "Review", exact: true }).click();
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await pointAt(moveLeft);
    result[scheme].moveLeft = await read(moveLeft);
    await rest();
  }
  await page.emulateMedia({ colorScheme: null });
  return result;
}
```

A passing run returns these values. Chrome prints a transparent ground as
`rgba(0, 0, 0, 0)`:

```json
{
  "light": {
    "hover": { "color": "rgb(32, 30, 29)", "backgroundColor": "rgb(234, 233, 233)", "disabled": false },
    "press": { "color": "rgb(32, 30, 29)", "backgroundColor": "color(srgb 0.12549 0.117647 0.113725 / 0.14)", "disabled": false },
    "tabs": 2,
    "moveLeft": { "color": "rgb(96, 93, 93)", "backgroundColor": "rgba(0, 0, 0, 0)", "disabled": true }
  },
  "dark": {
    "hover": { "color": "rgb(243, 242, 242)", "backgroundColor": "rgb(45, 43, 43)", "disabled": false },
    "press": { "color": "rgb(243, 242, 242)", "backgroundColor": "color(srgb 0.952941 0.94902 0.94902 / 0.14)", "disabled": false },
    "tabs": 2,
    "moveLeft": { "color": "rgb(155, 151, 151)", "backgroundColor": "rgba(0, 0, 0, 0)", "disabled": true }
  }
}
```

**The preview pane matches the canvas.** Use a window wider than 1280px,
where the trailing pane stands beside the canvas. That pane draws the
identical strip, already open on the tab the canvas shows. Click the
canvas's own "Decision" tab. Pass: the preview's own strip switches to
"Decision" too, with no click of its own. One open-tab state drives both.

Click a tab inside the preview pane itself. Pass: nothing moves. The pane
carries `inert`, confirmed in the browser's own inspector, so a click there
reaches no tab at all.

**The two process-level strips never stack.** With the form editor open,
look for the process tab row.

Pass: it stays off screen entirely, the whole time the form editor's own
strip is up. The form editor renders in its place instead, per
`EditScreen.tsx`'s own branch, never beside the process tab row. Choose
Back. Pass: the process tab row returns, and no form tab strip remains.

<!-- antislop: allow long-words -->
<!-- Why: "Purchase Requisition" is examples/purchase-requisition.json's own
     proper name, not a verb to simplify. -->
**The participant's strip, and the issue switch.** Start a Purchase
Requisition instance and drive it to Finance Review. Open the task. Pass:
the same strip draws above the form, opened on "Review". It has no add,
rename or remove control anywhere in it. Repeat the keyboard walk above. The
arrows, `Home`, `End`, `Enter` and `Space` all move and open a tab the same
way.

Stay on "Review" and submit with Finance Note, on "Decision", left empty.
Pass: the submission fails, and the strip switches itself to "Decision", the
tab holding the first reported issue. The studio Player plays the same
draft through the identical `FieldForm`, with its own open-tab state. This
walk does not repeat it there.

Read the page's `[role="status"]` element in the inspector. Pass: it carries
this sentence, and sits off screen rather than hidden.

```
Opened the Decision tab. 1 field still needs an entry.
```

Click "Review" yourself. Pass: that text clears, so a tab you chose announces
nothing. Submit again. Pass: the sentence returns, which is what a screen
reader needs to hear it twice.

Switch the language to German. Submit once more. Pass: the live region reads
this instead.

```
Registerkarte Decision geöffnet. 1 Feld benötigt noch eine Eingabe.
```

**The author's strip holds one line.** Narrow the window to 640px, then to
400px. Pass: the strip stays one line tall at both widths. The 2px divider
stays directly under the tabs. The page itself never scrolls sideways.

The strip's own row scrolls sideways instead. Its trailing commands run off
the right edge rather than wrapping below. Pass: no command ever stands alone
on a line. The five commands read in the muted ink. The two tabs stay the
loudest thing in the row.

Ledger reference: Task 3: minor (deferred): `onTabKeyDown` wiring uncovered.
This walk is where that finding gets exercised.

### Destructive controls outlined in the accent (`destructive-buttons-show-the-accent`)

The destructive rule in `tokens.css` lost to a later rule on every screen. A
`.btn-secondary` rule of equal weight came after it and won the tie. A test
now pins the rule order and the class pairing:
`packages/web/test/btn-destructive-accent.test.ts`. Whether the accent
renders stays a visual judgment, so it lands here.

Measured on 2026-09-13 against the production build served from `WEB_ROOT`.

Build the production bundle and open it on the engine's own port. Seed the
database first. The studio controls need the author role, and the admin
controls need the admin role. The seeded `demo-superuser@example.test` account
holds both.

Eleven controls carry `btn btn-secondary btn-destructive`. The eleventh sits
inside the Fields tab's removal dialog, reached by clicking Remove field on a
field with reach. Read each at rest, under a real pointer hover, while the
pointer holds it down, and under keyboard focus. Read the computed `color`,
`border-color` and `background-color` in the inspector each time. Compare
them with a plain `btn btn-secondary` control on the same screen. Walk all
eleven in the light scheme, then again in the dark.

Most of these controls commit on a click. To read the pressed state, hold the
pointer down on the control. Slide the pointer off the control before you
release it, so no click reaches it.

Pass, at rest: text and border read in the accent over a transparent
background. Pass, on hover: text and border read `--color-accent-on-muted` over
the secondary control's hover wash. That token reads `#ae1800` in light and
`#ff9783` in dark. Pass, pressed: text and border read the same token over the
secondary control's pressed wash. Pass, under focus: the 2px accent ring draws
at a 2px offset.

Measured on 2026-09-11, the hover and pressed text reads 5.60:1 and 4.86:1 in
light, and 6.54:1 and 5.25:1 in dark. Pass: that text stays at 4.5:1 or above
on both washes.

Pass, beside the plain control: the two differ in text color and in border
color. The plain control reads in ink over the divider. Watch for the defect:
ink text over a grey border, the plain control's own look.

In the dark scheme the accent lightens with the ground. Pass: the accent text
still reads on the dark surface.

Redact data and Delete list also reach a disabled state. Pass: each drops to
45% opacity. Its text and border still read in the accent, at rest and under
the pointer.

**Processes list.** Create a draft of any process. Its row shows Discard
draft.

**Draft confirmation dialog.** Open that draft, change a label and read Test in
the header bar. Test is the plain control here, read before the dialog opens.
Then open the `⋮` menu and choose Discard draft. The dialog shows its own Discard draft beside
Cancel. Cancel is a ghost control, and its text reads in the accent too.

Pass: the dialog's Discard draft reads a transparent background. The browser's
own grey button fill showed there before this change. Pass: the border alone
sets it apart from Cancel, and the two still read as two controls.

**Canvas bar.** On the Map tab, click one step. The bar shows Remove step.
Shift-click a second step, and the same control reads Remove steps. Read it
under both labels. Fit to view is the plain control.

**Form editor.** Open a form holding a group, such as the `await_goods` step
of `purchase_requisition`. Each group card's legend holds Move up, Move down
and Remove. On the first card, Move down is the plain control, and Move up
stays disabled.

**Task screen.** Choose Start a process in the app area and start any process.
The task screen opens on the new case and shows Discard case. Upload is the
plain control.

**Outbox.** Discard shows on a row whose status is `dead-letter`, and the seed
creates none. Produce one through a draft instead.

Create a draft of `expense_approval` and open the JSON surface. Add an
`http.request` action to the `submit` path of the `capture` step. Point its
`url` at a host `HTTP_ACTION_ALLOWED_HOSTS` leaves out, such as
`https://refused.example.test/hook`. Remove that step's assignment and its
`required` flags, so the Player can submit it. Apply, then open the
Player and choose Test this draft. Submit the path.

The handler refuses that host before it opens a socket. The outbox row turns
`dead-letter` after one attempt. Open Outbox in the admin area. The row shows
Discard beside Retry. Retry is the plain control.

**Instance screen, running.** Open the case the task screen started, from
Instances. Use that published case for this state and the next. Cancel
instance shows beside Refresh. Refresh is the plain control. Pass: the two
differ in text color and in border color.

Measured on 2026-09-11, cancelling the Player's test instance failed with a
server error. That defect sits outside this change.

**Instance screen, ended.** Choose Cancel instance on that case. Redact data
now shows beside Refresh. Read it enabled. Choose Redact data and confirm.
Pass: Redact data turns disabled.

**Groups.** Open Groups in the admin area. The seeded IT Ops row shows Delete
beside Edit name. Edit name is the plain control.

**Data list detail.** Create a list under Data lists and open it. The list
starts unused, so Delete list shows enabled. Add column is the plain control.

For the disabled state, publish a version whose data source reads that list.
In a draft's JSON surface, add a data source of type `db.list` with the list's
`listKey`. Publish, then reopen the list. Pass: Used by names that version,
and Delete list turns disabled. That version stays, so walk this control last,
on a database you can reseed.

Discard every draft the walk created before you finish.

### Steps rail rows without a summary line (`steps-rail-rows-drop-summary-line`)

Each rail row dropped its grey summary line under the label. A row now
shows a number, a label and its drag grip. No `bun:test` assertion sees
a row's visual layout, so this check lands here.

Build the production bundle and open it on the engine's own port. Seed the
database, then sign in as `demo-superuser@example.test`, password
`seed-demo-password`. The account holds every role the studio needs.

In the Processes list, find the row "IT Offboarding" and choose "Create
draft". Studio opens the draft at
`/studio/processes/<id>/edit`. Choose the Steps tab, at
`/studio/processes/<id>/edit/steps`. Resize the window to 1440px wide.

Pass: each row shows its number, label and grip, with no summary line
under it.

In the rail's foot, under "Add", choose "Add a call to another process".
Type "Call" and press Enter. Pass: the new row's issue badge sits at its trailing edge, showing a
number. Read its `aria-label` in the inspector: pass if it reads that same
number with "open issue" or "open issues".

Select a step. Type "Process offboarding equipment and revoke every system
access" into its LABEL field on the step page. That is 60 characters.
Pass: the label wraps inside its rail row instead of overflowing it.

Narrow the window to 420px wide. Pass: the rail stands above the step page,
capped at 20rem tall, and scrolls inside that cap. Every row still shows
its number, label and grip, and none show a summary line.

Go back to the process list and choose "Discard draft" on the "IT Offboarding"
row. Press Discard draft in the dialog. That leaves no draft behind.

### Steps rail rows in the draft's own order (`steps-rail-follows-author-order`)

Using the same build, database and sign-in as the steps rail section above,
open a fresh `it_offboarding` draft's Steps tab. No `bun:test` assertion
presses a rail button and reads the rendered row order after, so this check
lands here. Run the three steps once at 1440px wide and once at 420px wide,
each on its own fresh draft.

1. Resize the window to the target width. Pass: the rail's first three rows
   read "Submit the Exit Notification", "Execute the Immediate Lock" and
   "Review the Exit Notification". That is the draft's own order.
2. Focus the third row's grip, "Review the Exit Notification", and press
   `Alt+ArrowUp`. Pass: the rail now reads "Submit the Exit Notification",
   "Review the Exit Notification" and "Execute the Immediate Lock". Rows two
   and three traded places.
3. Go back to the process list and choose "Discard draft" on the
   "IT Offboarding" row. Press Discard draft in the dialog. Pass: that row
   reads "No draft" under Draft, with "Create draft" as its one button.

### The Forms tab card miniature (`forms-tab-form-strip`)

Source: `forms-tab-form-strip` tasks 3.5 and 3.6, `forms-tab-card-clarity`
tasks 3.3 and 3.4, and `forms-card-legend` tasks 5.3 to 5.10. Step 12 comes
from `authoring-command-ink-advisory-role` tasks 4.10 to 4.12. The height
budget and a mark's own contrast both come off a screenshot, read by eye
against a real window. No `bun:test` assertion sees either, so this check
lands here.

Build the production bundle and open it on the engine's own port. Seed the
database, then sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find "IT Offboarding" and
choose "Create draft". Open its Forms tab, at
`/studio/processes/<id>/edit/forms`.

1. Resize the window to 1100px wide. Read the Forms tab body's own height in
   the inspector. Resize the window's height until that body measures 635px
   tall. Pass: the legend stands on one line above the grid. The twelfth
   card, last in the four-row grid, reads its open control without scrolling
   the grid.
2. Read "Submit the Exit Notification", the card with the most required
   entries. Pass: an ordinary mark draws as a hairline outline against the
   ledger ground. A required mark draws as a filled block instead. Both read
   apart from each other and from the ground, in the light scheme.
3. Switch the OS or browser to the dark color scheme and read the same card
   again. Pass: the outline and the filled mark still read apart, against
   the dark scheme's own ledger ground.
4. Open "Submit the Exit Notification" from its card's open control. In the
   form editor, add fifteen field entries. Return to the Forms tab.
   Pass: that card's marks continue onto a second line, and every mark stays
   whole and visible.
5. Read the accessibility tree on "Review the Exit Notification", a card
   step 4 leaves untouched. Pass: its control's accessible name reads "Open
   the form Review the Exit Notification". The foot reads "22 fields, 2
   required", with no miniature node in the tree.
6. On its card, choose the open control for "Hold and Close the Account".
   Remove its five field entries. Choose the breadcrumb's first crumb, Forms.
   Pass: back on the Forms tab, that card's foot holds
   "Start the form" alone, at the row's trailing edge. Its accessibility
   tree reads "No fields yet".
7. Read the legend's words above the grid. Then read its tree through
   `ariaSnapshot()`. Pass: a list named "What the marks mean" holds the five
   names and no sample node.

   Resize the window's height until the tab body measures about 400px tall.
   Read three values: the grid's `scrollTop`, the tab body's own `scrollTop`
   and the legend's `getBoundingClientRect().top`. Scroll the grid to its
   end, then read them again. Pass: the grid's `scrollTop` reads above 0
   after the scroll. The tab body's own `scrollTop` reads 0 both times, and
   the legend's `getBoundingClientRect().top` holds its value. Close the step
   by restoring step 1's 635px body.
8. Read the tab's heading outline, then the computed style of one card label.
   Pass: the process name stands at level 1, and each of the twelve labels at
   level 2. Pass: the label computes 15px, weight 800, the body's font family,
   no text transform and zero margin.
9. Read the bounding box of one card's open control. Pass: its height reads
   24px or more.
10. On the "Prepare the Offboarding" card, choose the open control. In the
    form editor, choose the card that reads "Forward to this address". In
    the "Selected field" strip that card opens, under
    required, open the Developer view. Pick CEL in its select. The CEL input
    stands directly under the builder, with no second disclosure. Type
    `data.email_forwarding == true` there.

    Choose the "Forward to this address" card again, so the strip closes and
    opens fresh for the next entry. Author the same condition on the card that
    reads "M365 backup by Fabrikam as standard". That entry is a boolean, so
    its mark draws 8px. Choose the breadcrumb's first crumb, Forms.
    Pass: that card draws two dashed marks in both color
    schemes, and its foot still reads "16 fields".
11. Turn forced colors on through a `run-code` call to
    `page.emulateMedia({ forcedColors: "active" })`. Pass: the legend's four
    sample kinds stay visible and read apart. Those are the outline, the solid
    fill, the dashed outline and the group break. Step 10's two dashed marks
    stay visible too.

    Pass: the 8px dashed mark from step 10 reads apart from an ordinary 8px
    mark on another card, such as the one "Offboarding Closed" draws. Where
    those two do not read apart, the step fails. Clear the emulation at the
    end, with
    `page.emulateMedia({ forcedColors: null })` in a second `run-code` call.
12. Read "Review the Exit Notification", a card steps 4, 6 and 10 leave
    untouched. Hover its open control, then read the control's computed
    `color` and `backgroundColor`. Hold it down through `page.mouse.down()`
    and read both again. After the reads, move the pointer off the control
    with `page.mouse.move`, then call `page.mouse.up()`. Repeat the hover, the
    press and the release in the other color scheme.

    Pass: the text reads `rgb(32, 30, 29)` light and
    `rgb(243, 242, 242)` dark, both times. Pass: the hover ground reads
    `rgb(234, 233, 233)` light and `rgb(45, 43, 43)` dark, and the press
    ground reads ink at alpha 0.14. Pass: the Forms tab stays open after each
    release.

    Then read "Hold and Close the Account", the card step 6 empties. Where
    that card holds fields again, repeat step 6's removal first. Read the
    card's computed border color in both schemes. Pass: it reads
    `rgb(226, 90, 64)` light and `rgb(255, 151, 131)` dark.

Under `playwright-cli`, pass `-s=forms-card-legend` on every call. Step 7
reads the legend through this `run-code` function:

```js
async (page) => {
  const legend = page.getByRole("list", { name: "What the marks mean" });
  return { words: await legend.innerText(), tree: await legend.ariaSnapshot() };
}
```

A passing tree reads as follows:

```yaml
- list "What the marks mean":
  - listitem: field
  - listitem: required
  - listitem: required if a condition holds
  - listitem: section
  - listitem: taller asks for more
```

Step 7's scroll runs through this function, once the tab body stands about
400px tall. A wheel over the grid scrolls it:

```js
async (page) => {
  const body = page.locator('[role="tabpanel"]:not([hidden])');
  const grid = page.getByRole("list", { name: "Forms in this process" });
  const legend = page.getByRole("list", { name: "What the marks mean" });
  const read = async () => ({
    bodyHeight: await body.evaluate((el) => el.clientHeight),
    bodyScrollTop: await body.evaluate((el) => el.scrollTop),
    gridScrollTop: await grid.evaluate((el) => el.scrollTop),
    legendTop: await legend.evaluate((el) => el.getBoundingClientRect().top),
  });
  const before = await read();
  await grid.hover();
  await page.mouse.wheel(0, 5000);
  await page.waitForTimeout(500);
  return { before, after: await read() };
}
```

Step 8 reads the outline and one label's computed style through this one. The
header bar's `h1` holds the process name in a text input, so the outline reads
that input's value:

```js
async (page) => {
  const outline = await page
    .getByRole("heading")
    .evaluateAll((els) =>
      els.map((el) => `${el.tagName} ${el.querySelector("input")?.value ?? el.textContent.trim()}`),
    );
  const label = await page
    .getByRole("list", { name: "Forms in this process" })
    .getByRole("heading", { level: 2 })
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        fontFamily: s.fontFamily,
        bodyFontFamily: getComputedStyle(document.body).fontFamily,
        textTransform: s.textTransform,
        margin: s.margin,
      };
    });
  return { outline, label };
}
```

Step 9 reads the first card's open control through this one:

```js
async (page) => page.getByRole("button", { name: /^Open the form / }).first().boundingBox()
```

Step 12 reads both cards through this one. It releases each press over the
card's own heading, which has no click handler, so the control never opens:

```js
async (page) => {
  const grid = page.getByRole("list", { name: "Forms in this process" });
  const card = (name) =>
    grid.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
  const review = card("Review the Exit Notification");
  const control = review.getByRole("button", { name: /^Open the form / });
  const heading = review.getByRole("heading", { level: 2 });
  const center = async (locator) => {
    const box = await locator.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const read = () =>
    control.evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, backgroundColor: s.backgroundColor };
    });
  const result = {};
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.mouse.move(...(await center(control)));
    await page.waitForTimeout(200);
    const hover = await read();
    await page.mouse.down();
    await page.waitForTimeout(200);
    const press = await read();
    await page.mouse.move(...(await center(heading)));
    await page.mouse.up();
    await page.waitForTimeout(200);
    const emptyBorder = await card("Hold and Close the Account").evaluate(
      (el) => getComputedStyle(el).borderTopColor,
    );
    result[scheme] = { hover, press, emptyBorder, formsTabOpen: page.url().endsWith("/edit/forms") };
  }
  await page.emulateMedia({ colorScheme: null });
  return result;
}
```

A passing run returns these values. Chrome prints the press ground, ink at
alpha 0.14, in `color(srgb …)` notation:

```json
{
  "light": {
    "hover": { "color": "rgb(32, 30, 29)", "backgroundColor": "rgb(234, 233, 233)" },
    "press": { "color": "rgb(32, 30, 29)", "backgroundColor": "color(srgb 0.12549 0.117647 0.113725 / 0.14)" },
    "emptyBorder": "rgb(226, 90, 64)",
    "formsTabOpen": true
  },
  "dark": {
    "hover": { "color": "rgb(243, 242, 242)", "backgroundColor": "rgb(45, 43, 43)" },
    "press": { "color": "rgb(243, 242, 242)", "backgroundColor": "color(srgb 0.952941 0.94902 0.94902 / 0.14)" },
    "emptyBorder": "rgb(255, 151, 131)",
    "formsTabOpen": true
  }
}
```

Choose "← Processes" to return to the process list. Steps 6 and 10
may leave a save waiting. The exit saves it first and opens no dialog. Then choose
"Discard draft" on the "IT Offboarding" row, and press Discard draft in the dialog.

### The advisory role and the change list's command (`authoring-command-ink-advisory-role`)

Source: `authoring-command-ink-advisory-role` tasks 4.16 to 4.19. No DOM test
library exists here, so each computed color lands in this entry.

Build the production bundle and open it on the engine's own port. Seed the
database, then sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find "IT Offboarding" and choose
"Create draft". Under `playwright-cli`, pass `-s=advisory-role` on every call.

1. Open the Settings tab's Process view. Type `de` into the input under
   "Add another language", the one reading "Language code, such as de". Then
   choose "Add". Pass: the warning callout under the header bar draws its
   3px rule in `rgb(226, 90, 64)` light and `rgb(255, 151, 131)` dark.
2. Open the Steps tab and choose "Submit the Exit Notification" in the steps
   rail. In that step page's "Ways out" section, choose "Happens by itself"
   for the first way out's trigger. Under "Only if", choose "+ Add row"
   and leave the row's value empty. Pass: the row's dashed border reads the
   same two colors as the first step.
3. Press Show in the publish dialog's Changes row, which lists the path the
   second step changed. Hover
   "Expand all" and hold it down, in both schemes. After each read, move the
   pointer off the control with `page.mouse.move`, then call
   `page.mouse.up()`. Pass: its text reads ink both times, in the values of
   the Forms tab card entry. Pass: every change row stays folded after each
   release.

Step 1 reads the callout through this `run-code` function. The callout is the
paragraph right after the header bar's `header`:

```js
async (page) => {
  const callout = page.getByRole("heading", { level: 1 }).locator("xpath=ancestor::header[1]/following-sibling::p[1]");
  const result = { text: await callout.innerText() };
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    result[scheme] = await callout.evaluate((el) => {
      const s = getComputedStyle(el);
      return { width: s.borderLeftWidth, style: s.borderLeftStyle, color: s.borderLeftColor };
    });
  }
  await page.emulateMedia({ colorScheme: null });
  return result;
}
```

A passing run returns these values:

```json
{
  "text": "No de translation yet. Publishing still works; a reader of de sees the en text.",
  "light": { "width": "3px", "style": "solid", "color": "rgb(226, 90, 64)" },
  "dark": { "width": "3px", "style": "solid", "color": "rgb(255, 151, 131)" }
}
```

Step 2 reads the new row through this one:

```js
async (page) => {
  const row = page.getByRole("group", { name: "Only if" }).getByRole("listitem").first();
  const result = {};
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    result[scheme] = await row.evaluate((el) => {
      const s = getComputedStyle(el);
      return { style: s.borderTopStyle, color: s.borderTopColor };
    });
  }
  await page.emulateMedia({ colorScheme: null });
  return result;
}
```

A passing run returns `dashed` beside the two colors of step 1:

```json
{
  "light": { "style": "dashed", "color": "rgb(226, 90, 64)" },
  "dark": { "style": "dashed", "color": "rgb(255, 151, 131)" }
}
```

Step 3 runs through this one. It releases each press over the change list's
own heading, which has no click handler, so the command never fires:

```js
async (page) => {
  const command = page.getByRole("button", { name: /^(Expand|Collapse) all$/ });
  const list = command.locator("xpath=../..");
  const heading = command.locator("xpath=..").getByRole("heading", { level: 2 });
  const center = async (locator) => {
    const box = await locator.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const read = () =>
    command.evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, backgroundColor: s.backgroundColor };
    });
  const result = {};
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.mouse.move(...(await center(command)));
    await page.waitForTimeout(200);
    const hover = await read();
    await page.mouse.down();
    await page.waitForTimeout(200);
    const press = await read();
    await page.mouse.move(...(await center(heading)));
    await page.mouse.up();
    await page.waitForTimeout(200);
    result[scheme] = {
      hover,
      press,
      label: await command.innerText(),
      openRows: await list.locator("details[open]").count(),
    };
  }
  await page.emulateMedia({ colorScheme: null });
  return result;
}
```

A passing run returns these values:

```json
{
  "light": {
    "hover": { "color": "rgb(32, 30, 29)", "backgroundColor": "rgb(234, 233, 233)" },
    "press": { "color": "rgb(32, 30, 29)", "backgroundColor": "color(srgb 0.12549 0.117647 0.113725 / 0.14)" },
    "label": "Expand all",
    "openRows": 0
  },
  "dark": {
    "hover": { "color": "rgb(243, 242, 242)", "backgroundColor": "rgb(45, 43, 43)" },
    "press": { "color": "rgb(243, 242, 242)", "backgroundColor": "color(srgb 0.952941 0.94902 0.94902 / 0.14)" },
    "label": "Expand all",
    "openRows": 0
  }
}
```

Choose "← Processes" to return to the process list. Step 2 may
leave a save waiting. The exit saves it first and opens no dialog. Then choose "Discard draft" on the
"IT Offboarding" row, and press Discard draft in the dialog.

### The field matrix's height (`field-matrix-fill-height`)

A `bun:test` assertion already holds the field matrix's layout declarations
in place. Three parts carry them: the matrix column's growth, the invisible
space around the scroll region, and the frame itself. The same test file,
`studio-guidedSurfaceStyle.test.ts`, guards the steps rail's own scroll rule
this way. The harness lays out nothing, so that assertion reads no rendered
height. This entry proves the height those declarations produce.

See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find the row "IT Offboarding"
and choose "Create draft". Studio opens the draft at
`/studio/processes/<id>/edit`. Choose the Fields tab, then Where fields
appear.

1. Resize the window to 1440x900. Pass: the grid's bottom edge sits on the
   tab body's own bottom edge. The tab body itself holds still, with no
   scroll of its own.
2. Scroll that grid down, then narrow the window to 1280x900 and scroll it
   sideways. At 1440 wide the grid has no horizontal overflow (scrollWidth
   1414 equals clientWidth 1414). Pass: the step header row and the field
   header column keep their place. The toolbar stays above the grid the
   whole time.
3. Resize the window to 1440x1200. Pass: the grid grows with the window and
   shows more rows than it did at 900.
4. Resize the window to 1440x600, then scroll the tab body itself (not the
   grid) to its end. Pass: the grid holds 384px, the 24rem floor, and the
   toolbar keeps its own height untouched. The header row plus two field
   rows show inside the grid. A mouse wheel over the grid will not scroll
   the tab body back up from here. Use the tab body's own scrollbar or the
   keyboard instead.
5. Go back to the process list and choose "Discard draft" on the
   "IT Offboarding" row. Press Discard draft in the dialog.
6. Find the row "Access Request" and choose "Create draft". Open its Where
   fields appear view at 1440x1200. First confirm the grid's own height sits between
   384px and the height under the toolbar. Pass: the grid's own frame ends
   right under its last row. The grid draws no vertical scrollbar.
7. Discard the "Access Request" draft the same way step 5 discarded the
   first one.
8. Find the row "Laptop Inventory" and choose "Create draft". Open its Where
   fields appear view at 1440x900. This step comes from
   `field-matrix-short-grid-frame`, for a grid shorter than the 24rem floor.
   Pass: the grid's frame ends right under its last row, with no empty band
   inside it.
9. Discard the "Laptop Inventory" draft the same way step 5 discarded the
   first one.

### Hidden text stays inside its scroll region (visually-hidden-text-page-bounds)

Source: `visually-hidden-text-page-bounds` task 2.1.

The test `packages/web/test/hiddenTextContainment.test.ts` pins
`position: relative` on the four known containers, but `bun:test` lays out
no page. A new scroll container around hidden text needs a browser to catch
it. This probe walks every element in one `page.evaluate`:

```js
() => {
  const isHidden = (el) => { const cs = getComputedStyle(el); return cs.position === 'absolute' && (cs.clipPath === 'inset(50%)' || cs.clip === 'rect(0px, 0px, 0px, 0px)') && el.offsetWidth <= 1; };
  const clips = (el) => { const cs = getComputedStyle(el); return /(auto|scroll|hidden|clip)/.test(cs.overflowX + ' ' + cs.overflowY); };
  const escaped = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!isHidden(el) || el.getBoundingClientRect().width === 0 && el.getClientRects().length === 0) continue;
    let c = el.parentElement; while (c && !clips(c)) c = c.parentElement;
    const cb = el.offsetParent;
    if (c && !(cb && (cb === c || c.contains(cb)))) escaped.push(el.textContent.slice(0, 40));
  }
  const d = document.documentElement;
  return { nodes: document.querySelectorAll('*').length, scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, scrollHeight: d.scrollHeight, clientHeight: d.clientHeight, escaped };
}
```

The `nodes` count is the positive control. A zero there means the probe ran
against no page. The `escaped` list names every hidden element whose
containing block sits outside its nearest clipping ancestor. An element
inside a closed tab body has no client rect, so the probe skips it
there. It passes on an empty `escaped` list, and on `scrollWidth` and
`scrollHeight` equal to their client counterparts.

See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`.

Open the IT Offboarding draft on the Map tab. Add a step from the canvas bar. Type the
name "Loose" in its input and press Enter. Leave it unconnected, so the Checks tab counts a blocker.

Narrow the window to 400px. Run the probe on every tab in turn. Autosave stores the step about a
second after you add it, so a reload keeps it.

Pass: `scrollWidth` equals `clientWidth` on every tab. The Checks tab's
hidden "blocking a publish" text scrolled the page to 900–912 of 400 before
this change. Measured 2026-09-13 at 400x800: 400/400 on all ten tabs.

Open the Fields tab, then the Versions screen, which opens on the draft's
changes. Choose "Expand all" there to open every row. Resize to 1280x720 and
run the probe on both.

Pass: `scrollHeight` equals `clientHeight` on both. The Fields rail
scrolled the page to 2306 of 720 before this change. Measured 2026-09-13:
720/720 on both.

Narrow the window to 400x800 and run the probe on both again.

Pass: `scrollHeight` equals `clientHeight` there too. The Fields rail
reached 2539 of 800 before this change, and the change list's hidden
"Before:"/"After:" text reached 849 of 800. Measured 2026-09-13: 800/800 on
both.

Scroll the entity rail down, inside its own box, on the Fields tab. Read
`getBoundingClientRect().top` of one hidden kind word and its row, before
the scroll and after it. Run the probe again.

Pass: `escaped` stays empty, before the scroll and after it, and the two
rects move together. Measured 2026-09-13: a 400px wheel turn moved one
hidden kind word and its row 400px each.

Add `requester` and `finance-approver` to the account's own roles for this
walk. The auth CLI in `src/auth/cli.ts`'s `set-roles` replaces the whole
list. Note the account's current roles first, on `/admin/users`'s
`demo-superuser@example.test` row. Pass that list back with `requester` and
`finance-approver` appended.

Manager Approval resolves through `org.manager-of-starter`, the starter's
own manager. Set the account's manager to `demo-admin@example.test` with
`set-manager`. Sign in as `demo-admin@example.test` to approve that step,
then back in as the superuser to continue. Restore the superuser's original
roles with `set-roles` when the walk finishes.

Open `purchase-requisition`'s Player at 400px. Create an instance and
drive it to Finance Review (`docs/browser-checks.md:3547`). Claim the step.
Submit from "Review" with Finance Note, on "Decision", left empty.

Pass: `escaped` stays empty, and `scrollWidth` equals `clientWidth`. The
Decision tab's hidden failed-field count renders without widening the
page. Measured 2026-09-13: 400/400, with "1 issue" as the hidden count.

### Create draft writes one draft per press (`process-list-create-once`)

Source: `process-list-create-once` task 4.1. No `bun:test` assertion presses a
rendered button twice and reads the network log. The check stays here, by
`development-toolchain`'s split rule.

Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. Both rows come from the seeded demo data. The "IT
Offboarding" row holds the pressed button. The "Access Request" row is the
other.

The check delays each `PUT` to `/drafts/` by 20000 ms. Two ways work. In the
browser's dev tools, a custom throttling profile with 20000 ms of latency
slows every request. With `playwright-cli`, pass `-s=process-list-create-once`
on every call. Then run this function through `run-code`:

```js
async (page) => {
  await page.route("**/drafts/*", async (route) => {
    if (route.request().method() === "PUT") await page.waitForTimeout(20000);
    await route.continue();
  });
}
```

A locator click waits for an enabled button. The extra press therefore goes
through `page.mouse.click` at the button's center, which dispatches a trusted
event.

Under `playwright-cli`, steps 2 and 3 run as one `run-code` call. Separate
calls each cost an agent turn, and three turns can outlast the delay. The
`getByRole` lookup resolves only while the name reads "Create draft":

```js
async (page) => {
  const row = (name) => page.getByRole("row").filter({ hasText: name });
  const pressed = row("IT Offboarding").getByRole("button", { name: "Create draft", exact: true });
  const other = row("Access Request").getByRole("button", { name: "Create draft", exact: true });
  const read = (button) => button.evaluate((el) => ({ disabled: el.disabled, opacity: getComputedStyle(el).opacity }));
  await pressed.dblclick();
  const result = { pressed: await read(pressed), other: await read(other) };
  const box = await pressed.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  return result;
}
```

In dev tools, blocking the `/drafts/` request URL fails the write in step 6
below. Under `playwright-cli`, this function answers the `PUT` with a 500
instead:

```js
async (page) => {
  await page.unroute("**/drafts/*");
  await page.route("**/drafts/*", (route) =>
    route.request().method() === "PUT" ? route.fulfill({ status: 500 }) : route.continue(),
  );
}
```

1. Reload `/studio/` so the request log starts empty. Read the
   "IT Offboarding" and "Access Request" rows. Pass: each reads "No draft"
   under Draft. Discard a draft first where a row has one.
2. Install the delay. Double-click that row's "Create draft". Read both rows'
   buttons within the 20 seconds. Pass: the pressed button reports
   `disabled`, a computed `opacity` of 0.45 and the accessible name "Create
   draft". The "Access Request" row's button reports no `disabled`.
3. Press the disabled button once more, using `page.mouse.click` for that
   press, then wait for the edit screen. Pass: the log lists one `PUT` to
   `/drafts/<id>`. Before that `PUT` it lists one `GET` of
   `/processes/<id>/versions/<v>`. The `GET` of that URL after the edit
   screen opens is the editor's own base read, `draft/publishedFields.tsx`.
4. Take the delay off. Under `playwright-cli`, a `run-code` call to
   `page.unroute("**/drafts/*")` does that. Edit the process label. Pass:
   the header bar reads "Saved just now" within a few seconds. No conflict
   banner shows.
5. Go back to the process list. Choose "Discard draft" on the
   "IT Offboarding" row. Press Discard draft in the dialog.
6. Install the 500 route. Press that row's "Create draft". Pass: the error
   banner shows its "Failed" stamp. The row still reads "No draft" under
   Draft. Its button reports no `disabled`.
7. Take the 500 route off. Under `playwright-cli`, a `run-code` call to
   `page.unroute("**/drafts/*")` does that. Press "Create draft" once more.
   Pass: the edit screen opens. Discard that draft the way step 5 did.

### The shell header wraps at every width (`studio-narrow-widths`)

Source: `studio-narrow-widths` tasks 5.12 to 5.17. The test
`shell-headerWrap.test.ts` pins the header's declarations, and `bun:test`
lays out no page. The wrap, the clip and the focus order land in this entry,
by `development-toolchain`'s split rule.

See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. That account holds every role `scripts/dev-up.sh`
grants, so all four areas open for it. Under `playwright-cli`, pass
`-s=studio-narrow-widths` on every call. Each function below returns an
object, so an empty printout means it threw.

1. Open the studio's process list at `/studio/`. Run step 1's function there.
   It reads the header's own `scrollWidth` against its `clientWidth` at 1440,
   680, 640, 600, 560, 480 and 400px. It reads the document's width as well,
   which counts at 560px alone. The process list table overflows at 480px and
   below.
   - Pass: at 1440px `lines` reads 1, and `wholeName` reads true. The header
     holds one line, and the identity span shows the whole name.
   - Pass: at every width `clipped` reads 0, and the header's `scrollWidth`
     stays at or under its `clientWidth`. No width clips a header item.
   - Pass: at 680px `lines` reads 1 and `wholeName` reads false. The header
     holds one line, with the name cut to an ellipsis.
   - Record `groupLeavesAt`, the width where the account group first leaves
     the first line. Expect a value between 600 and 650px.
   - Pass: at 560px the document's `scrollWidth` equals its `clientWidth`.
   - Pass: at 560px `lines` reads 2, `divider` reads `2px`, and `background`
     reads a color other than `rgba(0, 0, 0, 0)`. The value `lastLine` reads
     no more than `dividerTop`. The muted background and the 2px divider span
     both lines, with the divider under the second.
   - Pass: at 400px `groupOnFirstLine` and `navUnderFirstLine` both read true.
     The register tab and the account group share the first line.
2. Run step 2's function, which works at 1440px. It reads
   `document.elementFromPoint(x, y).closest('[title]')` over the free header
   room, then over the name. Pass: `room` reads `null`, and `overName` reads
   true. The inner span that holds the name answers over the name.
3. Run step 3's function. It tabs through the header at 1440px, then at
   560px, and lists the text of each control that takes focus. Pass: both
   lists name the nav's buttons first, then "Account", in the same order.
4. Run step 4's function. It repeats step 1's widths in the app, admin and
   reporting areas, in English and then in German. Reporting opens on the
   Cycle time view of `it_offboarding`, picked from its process list. The
   function switches the language in the account menu, and sets English back
   at the end.
   - Pass: `accountInside` reads true at every width, in both locales. The
     Account button's box stands inside the header's box.
   - Record each width where `navOverflow` reads more than 0, per area and
     locale. Record the first width where each header's `lines` reads more
     than 1. The app and admin headers read 3 there, one line per item.

Step 1 runs through this function. It also steps down from 680px in 5px steps
to find `groupLeavesAt`:

```js
async (page) => {
  const read = () => {
    const header = document.querySelector(".shell > header");
    const [tab, nav, group] = header.children;
    const name = group.firstElementChild;
    const box = header.getBoundingClientRect();
    const rects = [...header.children].map((el) => el.getBoundingClientRect());
    let lines = 0;
    let bottom = -Infinity;
    for (const r of [...rects].sort((a, b) => a.top - b.top)) {
      if (r.top >= bottom - 1) lines += 1;
      bottom = Math.max(bottom, r.bottom);
    }
    const t = tab.getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    const g = group.getBoundingClientRect();
    const s = getComputedStyle(header);
    const doc = document.documentElement;
    return {
      header: { scrollWidth: header.scrollWidth, clientWidth: header.clientWidth },
      document: { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth },
      lines,
      clipped: rects.filter((r) => r.left < box.left - 1 || r.right > box.right + 1).length,
      wholeName: name.scrollWidth <= name.clientWidth,
      groupOnFirstLine: g.top < t.bottom,
      navUnderFirstLine: n.top >= Math.max(t.bottom, g.bottom) - 1,
      lastLine: bottom,
      dividerTop: box.bottom - parseFloat(s.borderBottomWidth),
      divider: s.borderBottomWidth,
      background: s.backgroundColor,
    };
  };
  const result = {};
  for (const width of [1440, 680, 640, 600, 560, 480, 400]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(200);
    result[width] = await page.evaluate(read);
  }
  for (let width = 680; width >= 560; width -= 5) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(100);
    const leaves = await page.evaluate(() => {
      const [tab, , group] = document.querySelector(".shell > header").children;
      return group.getBoundingClientRect().top >= tab.getBoundingClientRect().bottom;
    });
    if (leaves) {
      result.groupLeavesAt = width;
      break;
    }
  }
  return result;
}
```

Step 2 runs through this one. It aims at the middle of the free room, between
the nav and the name:

```js
async (page) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.waitForTimeout(200);
  return page.evaluate(() => {
    const [, nav, group] = document.querySelector(".shell > header").children;
    const name = group.querySelector("[title]");
    const n = name.getBoundingClientRect();
    const y = n.top + n.height / 2;
    const roomX = (nav.getBoundingClientRect().right + n.left) / 2;
    const room = document.elementFromPoint(roomX, y).closest("[title]");
    const over = document.elementFromPoint(n.left + n.width / 2, y).closest("[title]");
    return { roomX, nameLeft: n.left, room: room === null ? null : room.outerHTML, overName: over === name };
  });
}
```

Step 3 runs through this one. It starts each walk from the document's start:

```js
async (page) => {
  const walk = async (width) => {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute("tabindex");
    });
    const order = [];
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      const text = await page.evaluate(() => {
        const el = document.activeElement;
        return el && el.closest(".shell > header") ? el.textContent.trim() : null;
      });
      if (text !== null) order.push(text);
      else if (order.length > 0) break;
    }
    return order;
  };
  return { at1440: await walk(1440), at560: await walk(560) };
}
```

Step 4 runs through this one:

```js
async (page) => {
  const origin = page.url().match(/^https?:\/\/[^/]+/)[0];
  const widths = [1440, 680, 640, 600, 560, 480, 400];
  const read = () => {
    const header = document.querySelector(".shell > header");
    const box = header.getBoundingClientRect();
    const account = header.querySelector(".shell-account-button").getBoundingClientRect();
    const nav = header.querySelector("nav").getBoundingClientRect();
    let lines = 0;
    let bottom = -Infinity;
    for (const r of [...header.children].map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top)) {
      if (r.top >= bottom - 1) lines += 1;
      bottom = Math.max(bottom, r.bottom);
    }
    return {
      lines,
      accountInside: account.left >= box.left - 1 && account.right <= box.right + 1 && account.top >= box.top - 1 && account.bottom <= box.bottom + 1,
      navOverflow: Math.max(0, Math.round(nav.right - box.right)),
    };
  };
  const measure = async () => {
    const result = {};
    for (const area of ["app", "admin", "reporting"]) {
      await page.setViewportSize({ width: 1440, height: 800 });
      await page.goto(`${origin}/${area}`);
      if (area === "reporting") {
        await page.getByRole("button", { name: /it_offboarding/ }).click();
        await page.waitForURL(/\/cycle-time$/);
      }
      await page.waitForLoadState("networkidle");
      result[area] = {};
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(200);
        result[area][width] = await page.evaluate(read);
      }
    }
    return result;
  };
  const language = async (menu, label, value) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.getByRole("button", { name: menu, exact: true }).click();
    await page.getByLabel(label).selectOption(value);
    await page.keyboard.press("Escape");
  };
  const en = await measure();
  await language("Account", "Language", "de");
  const de = await measure();
  await language("Konto", "Sprache", "en");
  return { en, de };
}
```

### The form editor's preview turns at 80rem (`studio-narrow-widths`)

Source: `studio-narrow-widths` tasks 5.18 and 5.19. The test
`studio-narrowWidths.test.ts` pins the 80rem query in both files, and it lays
out no grid. This entry reads the turn and a label's line count in a browser.

See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find the row "IT Offboarding"
and choose "Create draft". Open the Forms tab. On the card headed "Submit the
Exit Notification", choose "Open the form". Under `playwright-cli`, pass
`-s=studio-narrow-widths` on every call.

The function below reads the form editor at 1300, 1280 and 1100px wide. Per
width it returns the grid's column tracks, the preview's place and its
divider. It also reads the label "First and last name" on the `full_name`
card. It divides the label's box height by its line height, as `labelLines`.
The card prints no key.

1. Read the result for 1300px. Pass: `columns` lists three tracks, and
   `previewBeside` reads true. Three columns stand, with the preview beside
   the canvas. Pass: `labelLines` reads 1.
2. Read the result for 1280px. Pass: `columns` lists two tracks, and
   `previewUnder` reads true. The preview stands under both columns. Pass:
   `divider` reads `0px` left and `2px` top, on its top edge alone. Pass:
   `labelLines` reads 1.
3. Read the result for 1100px. Pass: the three pass lines of step 2 hold
   here too. The label holds one line at this width as well.
4. Choose the breadcrumb's first crumb, Forms, then "← Processes". Choose
   "Discard draft" on the "IT Offboarding" row and press Discard draft in the dialog.

```js
async (page) => {
  const read = () => {
    const palette = document.querySelector('nav[aria-label="Catalog fields not on this form"]');
    const canvas = document.querySelector('ol[aria-label="Form layout"]');
    const preview = document.querySelector('aside[aria-label="What a participant meets"]');
    const label = [...canvas.querySelectorAll("span")].find((el) => el.textContent === "First and last name");
    const p = palette.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    const v = preview.getBoundingClientRect();
    const ps = getComputedStyle(preview);
    const labelHeight = label.getBoundingClientRect().height;
    const lineHeight = parseFloat(getComputedStyle(label).lineHeight);
    return {
      columns: getComputedStyle(preview.parentElement).gridTemplateColumns,
      previewBeside: v.left >= c.right - 1 && v.top < c.bottom,
      previewUnder: v.top >= Math.max(p.bottom, c.bottom) - 1,
      divider: { left: ps.borderLeftWidth, top: ps.borderTopWidth },
      labelHeight,
      lineHeight,
      labelLines: Math.round(labelHeight / lineHeight),
    };
  };
  const result = {};
  for (const width of [1300, 1280, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(200);
    result[width] = await page.evaluate(read);
  }
  return result;
}
```

### The tab row keeps the open tab in view (`studio-narrow-widths`)

Source: `studio-narrow-widths` tasks 5.20 to 5.31, and step 13 from that
change's final review. The row's pure functions have tests of their own in
`studio-processTabRow.test.tsx`. No DOM test library exists here. The scroll,
the drawn edge fade and the pointer press therefore land in this entry.

See this file's "Before you start" section for the build and the address.
Step 9 needs a classic scrollbar under the row. Headed Chrome on Windows draws
one, as the MATRIX-1 run did. Open the session headed, with
`playwright-cli -s=studio-narrow-widths open --headed`, and pass
`-s=studio-narrow-widths` on every later call.

Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find the row "IT Offboarding"
and choose "Create draft". Studio opens the draft at
`/studio/processes/<id>/edit`.

Run the setup function below once, before step 1. It installs three helpers on
the open page and on every page the session loads after it. The helper
`tabRowProbe` reads one tab against the row. Its `leading` and `trailing` give
the tab's distance from each edge of the row's view, in CSS px. A tab 32px
clear of an edge, to within one pixel, reads 31 or more there. Each function
returns an object, so an empty printout means it threw.

1. Open the draft at `/studio/processes/<id>/edit/forms` in a 400x800 window.
   Pass: `open` reads true, and `leading` and `trailing` each read 31 or
   more. The Forms tab's box stands inside the row's box, 32px or more from
   each edge.
2. Move the row's `scrollLeft` to its start, its middle and its end. After
   each move the function waits two animation frames, then reads the row's
   computed `mask-image`.
   - Pass: at the start its first gradient runs `to left` from one
     transparent stop. The trailing edge fades alone.
   - Pass: in the middle that gradient runs `to right`, with a transparent
     stop at both ends. Both edges fade.
   - Pass: at the end it runs `to right` from one transparent stop. The
     leading edge fades alone.
3. Open the draft at `/edit/map` in a 1440px window. Pass: `wide` reads
   `none`. The function then opens Forms with a click, and narrows the window
   to 400px. Pass: `narrow` reads 31 or more for `leading` and `trailing`, so
   the Forms tab stands whole in view.
4. The function opens `/studio/processes/<id>/edit/settings` in a 400x800
   window. It waits until the Steps tab's count prints.
   - Pass: `atEnd` reads true, `leading` reads 31 or more and `trailing` reads
     -1 or more. The Settings tab stands whole in view, with the row at its
     end.
5. The function opens `/edit/forms` at 400px, then opens Map with a click.
   It then presses the browser's Back button. Pass: `forms.open` reads true,
   and its `leading` and `trailing` each read 31 or more. Pass: `scrolls`
   holds one value, equal to `forms.scrollLeft`. Forms opens again and stands
   whole in view, and the row jumps with no animated scroll.
6. Walk the row by keyboard. The function focuses Forms and presses the right
   arrow key twice. Pass: `focused` and `atEnd` read true for Settings,
   `leading` reads 31 or more and `trailing` reads -1 or more. Focus stands
   on Settings, the last tab, whole in view with the row at its end.
7. Press a tab through `run-code`. The function scrolls the row to its start
   and waits two animation frames. It presses 12px inside the row's trailing
   edge with `page.mouse.down()` and `page.mouse.up()`.
   - Pass: `point.tab` reads a tab's id, so `elementFromPoint` finds the tab
     partly past the trailing edge at that point.
   - Pass: `during`, the row's `scrollLeft` read between down and up, equals
     `point.scrollLeft`, its value before the press.
   - Pass: `after.open` reads true, and its `leading` and `trailing` each read
     31 or more. That tab then opens and stands whole in view.
8. At 400px, the function sets the row's `scrollLeft` to 0 and waits two
   animation frames. It focuses Fields and presses Enter. Pass: `scrollLeft`
   still reads 0. Pass: `open` reads true, so Fields is open.
9. This step needs the headed session from
   `playwright-cli -s=studio-narrow-widths open --headed`. The function scrolls
   the row to its middle and saves a 64px-wide screenshot of each faded edge.
   Pass: `scrollbar` reads more than 0, so a classic scrollbar stands under
   the row. Open both files and zoom in. Pass: the scrollbar's arrows and the
   2px divider keep full strength under each fade.
10. The function emulates forced colors through `page.emulateMedia`, then
    clears the emulation. Pass: `forced` reads `none` at 400px. Both `before`
    and `cleared` hold a gradient, the positive control.
11. At 400px, with Forms open, the function sets the row's `scrollLeft`. It
    takes the Forms button's `offsetLeft + offsetWidth`, minus the row's
    `clientWidth`, minus 8px. Forms then stands 8px past the trailing edge,
    and the function waits two animation frames. It focuses the header bar's
    `⋮` menu button, named "More actions", then presses Tab.
    - Pass: `before.trailing` reads about -8.
    - Pass: `after.focused` reads true, and `after.leading` and
      `after.trailing` each read 31 or more. Focus stands on Forms, whole in
      view and 32px clear of the edge, to within one pixel.
12. In a 400x800 window, the function opens `/edit/forms` and sets the row's
    `scrollLeft` to 0. It waits two animation frames, then clicks Fields. It
    sets the Steps button's `style.minWidth` to its `offsetWidth` plus the
    row's `clientWidth`, and waits two animation frames again. Pass:
    `after.leading` and `after.trailing` each read 31 or more. The Fields tab
    stands whole in view and 32px clear of the edge, to within one pixel.
13. At 400px, with Forms open, the function sets the row's `scrollLeft` to 0.
    Forms then stands past the trailing edge, as a scroll by hand leaves it.
    It waits two animation frames. It sets the Steps button's `style.minWidth`
    to its `offsetWidth` plus 40px, and waits two animation frames again.
    - Pass: `before.open` reads true, and `before.trailing` reads less than 0.
    - Pass: `grew` reads 40 or more, so the Steps tab widened.
    - Pass: `after` reads 0. A tab's width change leaves the scrolled row
      where it stands.
14. Go back to the process list and choose "Discard draft" on the
    "IT Offboarding" row. Press Discard draft in the dialog.

The setup function:

```js
async (page) => {
  const install = () => {
    window.tabRow = () => document.querySelector('[role="tablist"][aria-label="Process surface"]');
    window.twoFrames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    window.tabRowProbe = (name) => {
      const row = window.tabRow();
      const tab = document.getElementById(`studio-tab-${name}`);
      const r = row.getBoundingClientRect();
      const b = tab.getBoundingClientRect();
      const max = row.scrollWidth - row.clientWidth;
      return {
        scrollLeft: row.scrollLeft,
        atStart: row.scrollLeft <= 1,
        atEnd: max - row.scrollLeft <= 1,
        leading: b.left - r.left,
        trailing: r.left + row.clientWidth - b.right,
        open: tab.getAttribute("aria-selected") === "true",
        focused: document.activeElement === tab,
        mask: getComputedStyle(row).maskImage,
      };
    };
  };
  await page.addInitScript(install);
  await page.evaluate(install);
  return page.evaluate(() => typeof window.tabRowProbe);
}
```

Step 1:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/forms"));
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.twoFrames());
  return page.evaluate(() => window.tabRowProbe("forms"));
}
```

Step 2:

```js
async (page) => {
  const result = {};
  for (const [edge, share] of [["start", 0], ["middle", 0.5], ["end", 1]]) {
    await page.evaluate((f) => {
      const row = window.tabRow();
      row.scrollLeft = Math.round((row.scrollWidth - row.clientWidth) * f);
    }, share);
    await page.evaluate(() => window.twoFrames());
    result[edge] = await page.evaluate(() => getComputedStyle(window.tabRow()).maskImage);
  }
  return result;
}
```

Step 3:

```js
async (page) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/map"));
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.twoFrames());
  const wide = await page.evaluate(() => getComputedStyle(window.tabRow()).maskImage);
  await page.locator("#studio-tab-forms").click();
  await page.setViewportSize({ width: 400, height: 800 });
  await page.waitForTimeout(200);
  await page.evaluate(() => window.twoFrames());
  return { wide, narrow: await page.evaluate(() => window.tabRowProbe("forms")) };
}
```

Step 4:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/settings"));
  await page.waitForFunction(() => document.getElementById("studio-tab-steps")?.children.length > 1);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.twoFrames());
  return page.evaluate(() => window.tabRowProbe("settings"));
}
```

Step 5:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/forms"));
  await page.waitForLoadState("networkidle");
  await page.locator("#studio-tab-map").click();
  await page.evaluate(() => window.twoFrames());
  await page.evaluate(() => {
    window.rowScrolls = [];
    window.tabRow().addEventListener("scroll", (e) => window.rowScrolls.push(e.currentTarget.scrollLeft));
  });
  await page.goBack();
  await page.waitForURL(/\/edit\/forms$/);
  await page.waitForTimeout(500);
  return {
    scrolls: await page.evaluate(() => window.rowScrolls),
    forms: await page.evaluate(() => window.tabRowProbe("forms")),
  };
}
```

Step 6:

```js
async (page) => {
  await page.locator("#studio-tab-forms").focus();
  for (let i = 0; i < 2; i += 1) await page.keyboard.press("ArrowRight");
  await page.evaluate(() => window.twoFrames());
  return page.evaluate(() => window.tabRowProbe("settings"));
}
```

Step 7:

```js
async (page) => {
  await page.evaluate(() => {
    window.tabRow().scrollLeft = 0;
  });
  await page.evaluate(() => window.twoFrames());
  const point = await page.evaluate(() => {
    const row = window.tabRow();
    const r = row.getBoundingClientRect();
    const x = r.left + row.clientWidth - 12;
    const y = r.top + row.clientHeight / 2;
    const tab = document.elementFromPoint(x, y)?.closest('[role="tab"]');
    return { x, y, scrollLeft: row.scrollLeft, tab: tab ? tab.id : null };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.evaluate(() => window.twoFrames());
  const during = await page.evaluate(() => window.tabRow().scrollLeft);
  await page.mouse.up();
  await page.evaluate(() => window.twoFrames());
  const opened = point.tab.replace("studio-tab-", "");
  return { point, during, after: await page.evaluate((tab) => window.tabRowProbe(tab), opened) };
}
```

Step 8:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.evaluate(() => {
    window.tabRow().scrollLeft = 0;
  });
  await page.evaluate(() => window.twoFrames());
  await page.locator("#studio-tab-fields").focus();
  await page.keyboard.press("Enter");
  await page.evaluate(() => window.twoFrames());
  return page.evaluate(() => window.tabRowProbe("fields"));
}
```

Step 9 saves its two files in the session's working directory:

```js
async (page) => {
  await page.evaluate(() => {
    const row = window.tabRow();
    row.scrollLeft = Math.round((row.scrollWidth - row.clientWidth) / 2);
  });
  await page.evaluate(() => window.twoFrames());
  const box = await page.evaluate(() => {
    const row = window.tabRow();
    const r = row.getBoundingClientRect();
    return {
      x: r.left,
      y: r.top,
      width: r.width,
      height: r.height,
      scrollbar: row.offsetHeight - row.clientHeight - 2,
      mask: getComputedStyle(row).maskImage,
    };
  });
  await page.screenshot({ path: "tab-row-leading-edge.png", clip: { x: box.x, y: box.y, width: 64, height: box.height } });
  await page.screenshot({ path: "tab-row-trailing-edge.png", clip: { x: box.x + box.width - 64, y: box.y, width: 64, height: box.height } });
  return box;
}
```

Step 10:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.evaluate(() => window.twoFrames());
  const mask = () => page.evaluate(() => getComputedStyle(window.tabRow()).maskImage);
  const before = await mask();
  await page.emulateMedia({ forcedColors: "active" });
  const forced = await mask();
  await page.emulateMedia({ forcedColors: null });
  const cleared = await mask();
  return { before, forced, cleared };
}
```

Step 11:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/forms"));
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const row = window.tabRow();
    const forms = document.getElementById("studio-tab-forms");
    row.scrollLeft = forms.offsetLeft + forms.offsetWidth - row.clientWidth - 8;
  });
  await page.evaluate(() => window.twoFrames());
  const before = await page.evaluate(() => window.tabRowProbe("forms"));
  await page.getByRole("button", { name: "More actions", exact: true }).focus();
  await page.keyboard.press("Tab");
  await page.evaluate(() => window.twoFrames());
  return { before, after: await page.evaluate(() => window.tabRowProbe("forms")) };
}
```

Step 12 sets the Steps button's width back when it finishes:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/forms"));
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    window.tabRow().scrollLeft = 0;
  });
  await page.evaluate(() => window.twoFrames());
  await page.locator("#studio-tab-fields").click();
  await page.evaluate(() => window.twoFrames());
  const before = await page.evaluate(() => window.tabRowProbe("fields"));
  await page.evaluate(() => {
    const steps = document.getElementById("studio-tab-steps");
    steps.style.minWidth = `${steps.offsetWidth + window.tabRow().clientWidth}px`;
  });
  await page.evaluate(() => window.twoFrames());
  const after = await page.evaluate(() => window.tabRowProbe("fields"));
  await page.evaluate(() => {
    document.getElementById("studio-tab-steps").style.minWidth = "";
  });
  return { before, after };
}
```

Step 13 sets the Steps button's width back as well:

```js
async (page) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(page.url().replace(/\/edit.*$/, "/edit/forms"));
  await page.waitForFunction(() => document.getElementById("studio-tab-steps")?.children.length > 1);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    window.tabRow().scrollLeft = 0;
  });
  await page.evaluate(() => window.twoFrames());
  const before = await page.evaluate(() => window.tabRowProbe("forms"));
  const grew = await page.evaluate(async () => {
    const steps = document.getElementById("studio-tab-steps");
    const was = steps.offsetWidth;
    steps.style.minWidth = `${was + 40}px`;
    await window.twoFrames();
    return steps.offsetWidth - was;
  });
  const after = await page.evaluate(() => window.tabRow().scrollLeft);
  await page.evaluate(() => {
    document.getElementById("studio-tab-steps").style.minWidth = "";
  });
  return { before, grew, after };
}
```

### The blocked Discard control and the cancel-any bypass (`instance-cancel-behavior`)

Source: `instance-cancel-behavior` task 8.1.

Author a process, fresh or from an existing draft. Clear the process-wide
cancellable checkbox on the Settings tab's Process view. It has no per-step override. Its first step is then
non-cancellable for its own starter already. The author account may lack
`system:publish`. Switch to one that has it for that single click.

<!-- antislop: allow passive-voice -->
<!-- Why: quotes the product's own on-screen copy verbatim, itself passive. -->
Start an instance as a participant. Open its task screen. Pass: "Discard
case" carries `aria-disabled="true"`. The native `disabled` attribute stays
unset: `el.disabled` reads `false`, and `tabIndex` stays `0`.
Pass: `aria-describedby` names a sibling `<span>` holding real, visible
text ("This case can no longer be discarded from here."). That reason text
is real, visible DOM content, distinct from a `title` attribute.

Log in as an actor holding `system:cancel-any` alone. Pass: the account menu
offers no area switch, and `/admin` states the account has no access there.
`system:cancel-any` does not reach the admin UI on its own. From that same
session, reusing its own bearer token the way `api/client.ts::request` sends
it, POST the blocked instance's `/cancel` route directly. Pass: it still
returns 200, and the instance's status flips to `cancelled`. A plain `GET` of
that instance can 403 for the same actor right up until the moment it
cancels. Read authorization and cancel
authorization are separate checks.

`test/runtime-api.test.ts` and `test/http.test.ts` already cover
`canCancel`'s resolution and the route's own authorization gate: a starter
refused, `system:cancel-any` and a per-process cancel grant both still
cancel, `system:admin` alone not enough. Neither reaches the rendered
control. Whether the disabled state is the native attribute or
`aria-disabled`, and whether the reason is real DOM or a `title`, both need a
browser to see.

### A field card's key and its move/remove row (`studio-field-label-wrapping`)

Source: `studio-field-label-wrapping` tasks 3.2 and 4.3.

Open the form editor for a step whose view carries a group with several
underscore-keyed fields. Use a browser width around 1440px. The seeded
`it_onboarding` process already has this shape: the "Submit the Service
Request" step's `personal_details` group holds `full_name`,
`email_address`, `person_category`, `role_area`, `start_date`, and
`end_date`.

Pass: each field's key renders on one line, unwrapped. The required/span
marks (e.g. "required 1/2") and the type label (e.g. "string") sit beside
the key on that same line when there is room. They wrap to their own
second line beneath it when there is not. Neither ever forces the key
itself down to a sliver.

The field card's own Move up, Move down and Remove render as small mono
ghost controls. They match the group legend's own Move up and Move down.
The group's own `Remove ({count})` stays the larger, outlined,
destructive-red control: it keeps that look instead of the smaller ghost
style.

Resize the window down to roughly 900px. That is narrow enough that a key
no longer fits its card on one line. Pass: the key wraps immediately after
a `_` (e.g. `full_` / `name`). It never wraps mid-syllable. A single
underscore-delimited run can still be too wide for the card on its own.
Only that one run then falls back to a mid-word break (e.g.
`person_category`'s `categ` / `ory`). Every other run in the same key
still breaks at its own `_` first.

This stays manual because it is a pixel-layout judgment. Whether marks and
type reflow instead of crushing the key, and where a wrap lands, are not
`bun:test`-observable properties. This is the second try at this specific
defect within the same change. A first fix, changing the key's own
flex-basis, passed its own task review on CSS-mechanism reasoning alone.
A live browser check then found it made no measurable difference. That
history is the reason this check belongs here, alongside the unit tests
rather than in their place.

### The palette matches the Fields tab's entity rail (`studio-form-palette-rows`)

Source: `studio-form-palette-rows` tasks 2.1 and 2.2.

Open the form editor for the "Submit the Service Request" step of
`it_onboarding`. This is the same step the sibling check above uses.

Pass: every entry under "AVAILABLE FIELDS" shows a Lucide kind icon and a
resolved, human-readable label. One example is "Processing (Fabrikam)". No
entry shows a raw snake_case key or a raw type word as visible text.

The catalog's "Processing (Fabrikam)" group sits unplaced next to its own
unplaced member, "Ticket no. (Fabrikam)". That member's row indents 24px
under the group's row. The "Handover" group gives its own unplaced member,
"Handover type", the same 24px indent.

Dragging a palette entry still places that field on the form. This check
dragged "Ticket no. (Fabrikam)" onto the placed `full_name` card to confirm
it. Clicking a palette entry still places it in a new group at the end.
This check clicked "Handover type" to confirm that.

The "Add a field to the process" section below lists the sixteen field
kinds. Each row shows the kind's Lucide icon and its name, such as "Text",
"Long text" or "Date and time". The change `studio-form-editor-names-fields`
rewrote this entry on 2026-11-01.

A placed field's card shows its label and, under it, the kind's icon and
name. The `full_name` card under "Personal
details" reads "First and last name" over "Text", with no `key` on it. It
keeps its Move up, Move down and Remove controls. A Required or Read-only
mark shows only where the step sets one.

The Fields tab's entity rail renders the same "Processing (Fabrikam)" /
"Ticket no. (Fabrikam)" pair. It uses the same icon, the same label text and
the same 24px indent. The two rails agree. The check found zero console
errors.

This stays manual because it is a padding-alignment judgment. A `bun:test`
run cannot observe whether a nested row's padding lines up with its parent
group's row.

### The path row's field order and the target select's chevron (`studio-path-row-field-order`)

Open Studio, a draft of `credit_check`, the Steps tab. Select the `Decide`
step. It carries two automatic paths. Read its "Ways out" section.

Pass: each way-out row shows Name above "Leads to". No key shows in the
mono face beside either caption. The row's "Leads to" select shows a slate
chevron in place of the browser's own dropdown arrow. The target selector
under "+ Add a way out" shows the same chevron. Both sit flush against their select's own
trailing edge.

This walk caught a defect no rendered-string test can see. `selectWrap`
stretches to the flex column's full width. A bare `<select>` sizes to its
own option text instead. The select stayed narrow while its wrapper
stretched. The chevron then sat well past the select's own right border, over
empty space. `PathsPanel.tsx`'s `select` style now declares `width: "100%"`.
`studio-guidedSurfaceStyle.test.ts` cannot see this. Every suite in
`packages/web/test/` assumes no DOM, so nothing there reads a resolved width
or position.

### The steps rail's drag-and-drop and keyboard reorder (`studio-steps-rail-drag-reorder`)

Open Studio, a draft carrying ten or more steps. The seeded `it_offboarding`
process has twelve. Open its Steps tab.

Drag a row's trailing grip onto the upper half of a row several positions
away. Pass: the dragged step lands right before that row. Every row between
the two shifts by one, and the numbers renumber from 1.

Drag a row onto the lower half of the last row. Pass: the dragged step
lands after every other row, in the last position. Drag a row onto the
upper half of the first row. Pass: the dragged step lands in the first
position.

During a drag, the dragged row's opacity drops to 0.45. A drop gap marks the
top edge of the row right after it, with a `boxShadow` accent line. Aiming
between rows four and five marks row five's top edge. The last gap, after
the final row, has no next row to carry that mark. There the line falls
back to the last row's own bottom edge.

Read the mark off `getComputedStyle` on the row it lands on. A snapshot
shows no class name for the mark. After the drop, the dragged row's opacity
returns to `1`.

Tab to a row's grip, or click it, then press `Alt+ArrowUp` on the first
row. Pass: the step stays in place. The live region keeps the text it held
before the press: empty, on a fresh load. Press `Alt+ArrowDown` on that
same row. Pass: the step moves down one position.

The rail's own `<nav aria-label="Steps">` holds a visually hidden
`role="status"` region. It now reads `"<label> moved to position <n>"`
(`stepsRail.movedAnnouncement`), naming the step's new position. Focus
stays on that step's own grip after the move. The row keeps its React key
across the reorder, so the button stays the same DOM node.

Repeat at the far end. Press `Alt+ArrowDown` on the last row: the step
stays in place, and the announcement stays the same. Press `Alt+ArrowUp` on
the last row: the step moves up one position, with a fresh announcement
naming its new position.

Read the actual `workflow.steps` order back after each move. The rendered
numbers alone do not prove the array itself changed. Open the `⋮` menu's
Views group, then "Open the JSON surface". Read the `workflow.steps`
array's `key` order from the "Draft body (JSON)" textarea. "Leave the JSON
surface" returns to the Steps tab and keeps the rail's state.

This check needed two drag-simulation techniques. `playwright-cli`'s own
`drag` command, a real `elementHandle.dragTo`, reproduced the drop-before
behavior for a drop in the rail's middle. Its `targetPosition` option once
moved the wrong row when aimed at a pixel near a row's bottom edge.
`dragTo` scrolls the target into view after the initial mousedown, which
shifts the layout mid-gesture.

Dropping at the last gap needed a hand-dispatched
`dragstart`/`dragover`/`drop`/`dragend` sequence instead. Real
`DragEvent`s carry a `DataTransfer` and fire from `page.evaluate`. Each
call waits a frame so React's `dragIndex` state commits before the next
event reads it. Firing all four in one synchronous tick left the
component's `dragging` check reading its old value from before
`dragstart`. The whole move attempt then failed silently. The check
confirmed each mechanism against a live, working case before trusting it
for the assertions above.

`/impeccable critique` found one finding tagged P0. The grip's accessible
name, `stepsRail.dragHandle` ("Reorder {step label}"), told a
screen-reader user a step could move, but never said how. Native HTML5
drag gives a screen-reader user no way to operate it. The keyboard path
was that user's only route, and the accessible name never named it. The
catalog string now reads "Reorder {step label}. Alt+Up or Alt+Down moves
it."

`/impeccable audit`'s detector pass, `impeccable detect --json` against
this file, returned zero findings. Its browser-evidence pass measured the
grip's contrast at about 5.8:1 against its row background, past WCAG's
3:1 non-text minimum. It measured the grip's hit target at about 26 by
39.5 CSS pixels. Both already met the bar, so neither needed a change.

### Studio scroll boxes show the whole focus ring (`studio-focus-ring-clipping`)

Open Studio, a draft of `it_offboarding`. Work through the Steps tab, the
Fields tab and the Versions screen. Then narrow the window to 400px for the
tab row check.

Tab to the Steps rail's first row. Pass: the ring's left and top edges sit
flush on the rail's own edges. Open the Fields tab and tab to the entity
rail's first entry, then into the editor pane's first control. Pass: both
rings sit fully inside their own box.

Open the Versions screen and tab to the Expand/Collapse all command. Pass:
its ring's right edge sits inside the screen's own box. These are the four boxes
design.md's own table names: `StepsRail.tsx`'s `rail`, `EntityTabs.tsx`'s
`rail` and `editor`, and `EditScreen.tsx`'s `tabBody`. Each now pads by
`focus.reach`, the token sum of the ring's 2px width and its 2px offset.

Narrow the window to 400px. Tab to the open process tab in
`ProcessTabRow.tsx`'s row. Pass: the ring's top and bottom edges sit inside
the row's own padding box. The open tab's mark moved from an inset shadow
to a 2px accent bar on a `::after` pseudo-element. It sits flush on the
row's own bottom divider.

The sweep tabbed through six more studio boxes at 1300px and 400px. It
covered `ChecksRail`, `FormsTab`, `FormTabStrip`, `StepPage`, `CanvasBar`
and `FormEditorScreen`. Three sites needed a fix beyond the four boxes
above. The canvas bar's row, `CanvasBar.tsx`'s `bar`, clipped "Add step" on
its left edge. Its inline padding now reaches `focus.reach`, matching the
fix for RAIL-3 and FIELDS-4. The form tab strip's row, `FormTabStrip.tsx`'s
`row`, clipped "Add a tab" on its right edge and took the same fix.

The change list's row (`ChangeList.tsx`'s `body`) pulled its ring past its
host's left edge at 400px. Its own `paddingInlineStart` now keeps that room
below 40rem. Three boxes,
`ChecksRail`, `FormsTab` and `FormEditorScreen`, already pad past the
ring's reach on their own. The step page's own `page` box sets no block
padding. Its first and last controls still clear the ring, through the
masthead's own padding and the walk's own padding.

Scroll the Checks tab's rail or the Forms tab's grid partway. Stop so
one control sits half hidden at the scroll box's near edge. Tab onto
it. Pass: the box scrolls that control fully into view. Its ring then
shows in full, clear of the edge it stopped at.

Mouse-click that same half-hidden control instead, before it scrolls
into view. Pass: nothing scrolls. The box stays exactly where the
click left it. The clicked field itself may still show a ring. The
helper `focusScroll.ts` tracks the last input modality. It skips the
scroll after a pointer press.

Open the form editor and scroll the browser window partway down. The
canvas's own box, `formCanvasRegion`, sets no height, so the page
scrolls in its place. Stop so one control sits half hidden at the
window's bottom edge. Tab onto it. Pass: the window scrolls that
control fully into view, its ring clear of the viewport edge.

Mouse-click that same half-hidden control instead. Pass: nothing
scrolls, the same as the boxes above.

This is a manual check because it measures the ring against a real
clip box, across widths. An e2e flow cannot make that measurement;
only a live render, at a real width, shows the clearance. The source
scan test covers only the static half, that the style itself declares
the room.

### Path guards, held condition rows and Add a way out (`fix-condition-and-path-builders`)

Source: `fix-condition-and-path-builders` task 5.2. A `bun:test` run cannot click
a control or read a label off a live canvas. The five findings below stay
manual.

Open Studio at `/studio` and a draft of `purchase_requisition`. Its first step
carries two manual paths, "Submit for approval" and "Withdraw".

#### A manual path keeps its guard (E2-1)

Open the Steps tab and select that first step. In "Ways out", open "Submit for
approval". Choose "Happens by itself" for its trigger. Build one row under "Only
if": `quantity` greater than 5. Choose "A person chooses" for the trigger
again.

Pass: the "Only if" heading and the row stay on screen.

Pass: no `priority` input shows.

Pass: the Map tab draws the sentence "Only if Quantity is greater than 5" on
the path's edge. No rank word shows.

Pass: the preview in that step's form editor, from the Forms tab, names the
path and its condition in words. The line sits under the controls.

Pass: "Withdraw" has no condition line in that preview.

#### A half-built row writes nothing (E2-6)

Open a draft of `purchase_requisition`. On the Fields tab's Where fields
appear view, find the `cost_center` row and clear the "visible" box under
Manager Approval. Open `Cost Center` on the Catalog view. Its Asked on section says the
steps disagree and names Manager Approval.

Pass: a "Clear on <steps>" command stands in the footer, above the Developer
view. It names every step that asks for the field.

Press "+ Add row". Return to Where fields appear.

Pass: the "visible" box under Manager Approval is still clear.

Back on the Catalog view, press "Remove row". Return to Where fields appear.

Pass: the "visible" box under Manager Approval is still clear.

Back on the Fields tab, read the command before you press it.

Pass: the command reads "Clear on Draft Requisition, Manager Approval, Finance
Review". It names every step that asks for `cost_center`.

Press "Clear on <steps>".

Pass: the row shows every "visible" box ticked. The command no longer shows.

#### An unfinished edit keeps the stored condition (E2-6)

Open a draft of `purchase_requisition` and the Steps tab. Select "Draft
Requisition" and open its path "Submit for approval". Under "Only if", build
one row: `Quantity`, `>` and `5`. Then pick `Unit Price` as that row's operand.

Pass: the row turns dashed and shows its incomplete flag.

Pass: the sentence under the rows reads "Until you finish the row, the
condition stays: Quantity is greater than 5."

Open another tab, then return to the Steps tab and the same path.

Pass: the sentence still reads "Until you finish the row, the condition
stays: Quantity is greater than 5."

Repeat the edit once on a field with a rule. Open `Quantity` on the Fields tab.
Open More. Under Validation's `rule`, build one row that compares this answer
with `5`. Then pick another field as the row's operand.

Pass: the row turns dashed and shows its incomplete flag.

Pass: the readout under the rows still shows the rule from before the edit.

#### An integer and a negative number read back as rows (E2-10)

Open a draft of `it_offboarding`. In any path's "Only if", add a row on the
integer field "Backup retention in months". Pick `>` and type `3`. Add a second
row on the same field with `<` and `-5`. Open another tab, then return to the
Steps tab and the same path.

Pass: the first row shows the field, `>` and `3` as a comparison row.

Pass: the second row shows the field, `<` and `-5` as a comparison row.

Pass: no row reads "Written by hand. Edit it as CEL."

#### A new boolean row starts empty (E2-14)

In the `purchase_requisition` draft, press "+ Add row" under any path's "Only
if". Pick the boolean field "Covered by the cost center's remaining budget".

Pass: the value select shows its empty choice as the selected one.

Choose "no".

Pass: the JSON surface carries `data.budget_ok == false` in that path's guard.

#### Add a way out takes the sibling trigger (E2-17)

Open a draft of `credit_check` and select its `Decide` step, which carries two
automatic paths. Pick a target step and press "+ Add a way out".

Pass: the new way out's trigger control reads "Happens by itself".

Open a draft of `loan_application` and select its `check` step, a subprocess
step. Pick a target step and press "+ Add a way out".

Pass: that new way out's trigger control also reads "Happens by itself".

### The condition builder reads as a sentence (`studio-condition-sentence`)

Source: `studio-condition-sentence` tasks 5.7 to 5.10. A `bun:test` run cannot
open a disclosure or read a picker's headings off a live page. The four
findings below stay manual. Use the production build, never `bun run dev`.

Open Studio at `/studio` and a draft of `purchase_requisition`.

#### The rows read back as a sentence

Open the Steps tab and select "Draft Requisition". In the path "Submit for
approval", open "Only if". Build one row: `Quantity`, "is greater than" and
`5`. Press "+ Add row" and build a second: `Unit Price`, "is at most" and `100`.

Pass: the operator select lists words, and no `>` or `<=` symbol shows.

Pass: the second row leads with the word "and". Press it, and it flips to "or".

Pass: a sentence stands under the rows and reads in words, ending on a period.
It names both fields by their labels.

Pass: no CEL, no key and no `data.` text shows on the page.

#### The Developer view holds the CEL

Under the sentence, open the Developer view. Its summary reads "Developer
view" and stands closed before you press it.

Pass: a "CEL" caption stands above a text input holding the guard.

Replace that text with `data.quantity < 3.0`.

Pass: the rows above redraw as one row, and the sentence reads it in words.

Close the Developer view.

Pass: the rows and the sentence stay as they were. Closing writes nothing to
the draft.

#### The operand picker lists labels under headings

Open the Fields tab and the Catalog view. Select `Cost Center` and find the
"Only ask this when" condition in its Asked on section. Press "+ Add row". Open the row's field select.

Pass: the headings read "Fields", "The case" and "The person", in that order.
Under "Fields" the options carry labels alone, with no key in parentheses.

Pass: under "The case" the entry reads "The case's status". Under "The person"
it reads "The person's roles".

#### Source that does not parse opens the Developer view

On the Steps tab, open any path's Developer view under "Only if". Type
`data.quantity >` and nothing after it. Wait until the header bar reads
"Saved just now". Reload the page. Open the same path.

Pass: one line reads "This condition cannot show as rows. Fix it in the
Developer view below." No row and no sentence stand in its place.

Pass: the Developer view stands open, with the CEL input holding the text.

Type `data.quantity > 5.0` into that input.

Pass: the rows and the sentence return. The Developer view stays open.

### The subprocess step editor (`fix-subprocess-step-editor`)

Source: `fix-subprocess-step-editor` task 5.1. A `bun:test` run cannot press a
control, watch focus move or read the Checks tab after an edit. The five
findings below stay manual. Use the production build on `127.0.0.1`, per
"Before you start".

Open Studio at `/studio`. Seed the examples first, so the process list holds
`credit_check` and `loan_application`
(`examples/subprocess-credit-check-child.json` and
`examples/subprocess-loan-parent.json`).

#### A new subprocess step writes a whole spec (E2-3, E2-4)

Start a new draft. Give it a task step as its initial step. On the Fields tab,
add a text field `applicant_name` and a number field `requested_amount`.

On the Map tab, add a subprocess step from the canvas bar's menu. Name it
"Credit check" and press Enter. Add a path from the initial step to it. Select the subprocess step on the Steps tab. Open
"Which process it calls".

Pass: the section shows the process select alone. The binding select, the
version field and both mapping editors stay hidden.

Pick "Credit Check" in the process select.

Pass: the binding select appears and reads "Always this exact version". The
version field shows the newest version of `credit_check`.

Pass: the Checks tab lists no row for the step's spec. No row's Developer
view reads a Zod "Required" message.

Press "+ Add input mapping" under `inputMapping`.

Pass: the row's key select offers `amount`, the child's one input field. It
offers neither `applicant_name` nor `requested_amount`.

Pass: "+ Add input mapping" stays disabled once a row holds `amount`.

Give the row the CEL text `data.requested_amount`.

Pass: the Checks tab lists no row for the step's spec.

Add an end step. Type the name "Done" in its input and press Enter. Add a path
from the subprocess step to it. Publish the draft.

Pass: the publish succeeds.

Discard the draft.

#### Opening the example shows the stored child key (E2-4)

Open a fresh draft of `loan_application`. Select its `check` step. Open "Which
process it calls". The step calls `credit_check` pinned at version 1.

Pass: the `inputMapping` row's select shows `amount`, the key of the stored
child field.

Switch the binding to "The newest version whose contract still matches".

Pass: the row keeps `amount` as its key.

Through the JSON surface, change the stored `inputMapping` key to a field id the
child does not list. Return to the step.

Pass: the row's select shows "(not in the list)" for that key. The row stays
until you remove it or pick a listed key.

Discard the draft.

#### Rows of the shared mapping editor stay distinct (E2-12)

Open a fresh draft of `loan_application`. Select its `check` step. Under
`outputMapping`, both rows hold a target.

Pass: the target select of the first row shows the second row's target as
disabled. The second row's select does the same for the first.

Clear all text in the first row's CEL input.

Pass: the row stays on screen with its target. The JSON surface keeps the
target with an empty `src`.

Press the first row's "remove" control.

Pass: the row goes and the JSON surface drops that target.

Add a `group` field to the draft. Open the target select of a row.

Pass: the select lists the scalar fields and leaves the group field out.

Discard the draft.

#### A step kind switch confirms before it removes keys (E2-5)

Open a fresh draft of `loan_application`. Select its `check` step. Press the
"A step someone works" option in "What this step is".

Pass: a dialog opens with the heading "Switch to “A step someone works”?".

Pass: the dialog counts one "Subprocess call" and states "The studio has no
undo."

Pass: keyboard focus stands on Cancel.

Press Enter.

Pass: the dialog closes and the step stays a subprocess step. Focus returns to
the "A step someone works" option.

Press the same option again, then press Escape.

Pass: the dialog closes, the step stays as it was, and focus returns to the
option.

Open the dialog again from the option. Then press "Switch and remove".

Pass: the step is a task step and the JSON surface shows no `subprocess` key on
it.

Pass: keyboard focus stands on the "A step someone works" option that opened
the dialog.

Pass: the Checks tab lists no row whose Developer view reads "only a
subprocess step may declare a subprocess spec".

Select the `submit` step, a task step with one path. Press the "An end" option.

Pass: the dialog counts one "Outgoing paths". Cancel leaves the path in place.

Open a draft of `purchase_requisition`. Add a task step that has no paths,
time limits, exit actions or cancel actions. Press "An end" on it.

Pass: the step becomes an end step at once and no dialog opens.

#### The contract view trims an outcome (E2-18)

Open a draft of `credit_check`, its Settings tab and What it takes in and
gives back. Under outcomes, type
` approved ` with a space on each side and press "+ Add outcome".

Pass: the list still holds one `approved` and the JSON surface stores
`approved` with no space.

Type ` pending ` and press "+ Add outcome".

Pass: the JSON surface stores `pending`.

### Editor state that follows the draft (`sync-studio-editor-state`)

Source: `sync-studio-editor-state` task 6.1. A `bun:test` run cannot press a
control, watch focus move or count the requests a keystroke sends. The four
findings below stay manual. Use the production build on `127.0.0.1`, per
"Before you start".

Open Studio at `/studio` and a draft with three steps. On the JSON
surface, give it two `db.list` data sources, `countries` and `regions`. Name
`countries` in the `dataSource` of three fields, one of them inside a group.
Give one of those fields a `columnMapping`. Give the first step a timer with
the deadline `data.due_at`. Create two data lists, `countries` and `regions`,
on the admin Data lists screen. Reload the draft after the lists exist.

#### The JSON text follows the config (E2-8)

Open the Fields tab's Where values come from view, and select `countries`. Its "config (JSON)"
textarea reads `{}`.

Pick `countries` in the "data list" select.

Pass: the textarea reads `{ "listKey": "countries" }`.

Click into the textarea, type one character and press Backspace.

Pass: the "data list" select still reads `countries`.

Open the Steps tab on step 1. Pick "A fixed list of people" as the assignment,
type `alice` in the list and press "Edit as JSON". Press "Next".

Pass: the assignment of step 2 reads Nobody in particular and shows no config
box. It does not show `alice`.

#### The walk keeps its focus (E2-8, FIELDS-15)

Press "Next" with the keyboard on step 1.

Pass: "Next" holds the focus on step 2. Pressing it again reaches step 3.

Pass: on step 3 the focus has moved to "Previous step", since "Next" is off.

#### An emptied deadline stays a deadline (E2-13)

On step 1, find the timer in the Time limit section. Clear the text of the
deadline input.

Pass: the kind select still reads "A deadline a condition computes (CEL)" and
the empty input stays on the page.

Pick "A time limit".

Pass: the number and unit controls show, reading 1 and hours.

#### A data source removal clears its references (E2-15, FIELDS-15)

On the Fields tab's Where values come from view, add a data source and press "Remove data source".

Pass: it leaves at once, with no dialog, and the focus lands on a rail row.

Select `countries` and press "Remove data source".

Pass: a dialog counts 3 fields and 1 column mapping, and "Cancel" holds the
focus. Press Escape. The draft keeps the source and "Remove data source" holds
the focus again.

Press "Remove data source" again and confirm.

Pass: the rail row of the next data source holds the focus. The Checks tab
lists no row whose Developer view reads an unresolved `dataSource`. On the JSON surface none of the three
fields holds `dataSource` and the one `columnMapping` is gone.

On the Steps tab, press "Remove this step" on step 2. In the dialog, press
"Remove the step".

Pass: the focus lands on the current row of the steps rail.

#### A process id sends no list request per keystroke (E1-7)

On step 1, add a `process.start` action on entry. In its "config (JSON)"
textarea, place the caret between the quotes of an empty `processId`. Type
`proc_credit_check`, one character at a time, with the network panel open.

Pass: the typing sends no `GET /processes`. It sends one
`GET /processes/proc_credit_check/versions/1` once the id is whole.

Discard the draft.

### The shell survives a malformed address, a hung boot read and a second tab

Source: `harden-shell-session-and-routing` task 4.1.

**1. A malformed escape in the address.** Log in. Open
`/studio/processes/%E0%A4%A/edit` by typing it into the address bar.

Pass: the studio shows the process list, with no "Something went wrong."
fallback. The check settles what the unit tests cannot: whether the browser
leaves the escape unchanged in `location.pathname`. `packages/web/test/` asserts
the matchers. Repeat with `/admin/instances/%E0%A4%A`, `/app/tasks/%E0%A4%A`
and `/reporting/reports/%E0%A4%A`. Each shows its area's default screen.

**2. A `/ui-strings` read that never answers.** In the network panel, block
the request URL `/ui-strings`, or throttle it to offline, then reload `/login`.
Pass: the login screen appears with its built-in wording within about five
seconds. The page never stays white.

This stays manual because it needs a request that hangs rather than fails.
`packages/web/test/i18n-overrides.test.ts` asserts the abort with a stub.

**3. The look of the session notice.** Open `/login` in two tabs of one
browser. Log in as an operator in tab A. Open `/app` in tab B. Log out in tab A.

Pass: tab B shows the login screen on its own. A line above the first field
reads "Your session ended in another tab." It stands beside a 3px rule in the
advisory color, in the ink color, with no icon.

Switch the language to German before the logout. Pass: the line reads in German
and wraps without clipping at a 360px width. Log in again in tab B. Pass: the
line disappears. `e2e/session-tabs.e2e.ts` asserts the sign-out and the text.
This entry keeps only the visual judgment.

### Studio: a late answer and a template replacement (`fix-studio-screen-races`)

**1. A late answer changes nothing.** Open the Player on
`purchase_requisition`. Create two instances and note both ids. Delay every
`GET /instances/<first id>/record` by three seconds with a route intercept.
Open the first instance by id, then the second at once.

Pass: after the delay, the record pane still shows the second instance's
entries. Repeat on `/studio/tools`. Delay the version body of one version,
choose it, then choose the draft. Pass: the scratchpad checks against the
draft's fields after the delay.

This stays manual because no test mounts these screens.
`packages/web/test/shell-latestGate.test.ts` asserts the gate itself.

**2. A create over an existing key asks first.** On `/studio/templates`,
type the key of a template the list already shows. Choose a source and press
Create.

Pass: a confirmation names the key. Cancel it. Pass: the network panel shows
no `PUT /templates/...`, and the form keeps the key and the source. Press
Create again and confirm. Pass: the list shows the replaced template.

### Studio: no mono name after a caption, and a plugin config message (`catalog-studio-literal-strings`)

Source: `catalog-studio-literal-strings` task 4.2, as `studio-vocabulary-no-key-echo`
revised it. The guard test `packages/web/test/studio-panels-literal-text.test.ts`
asserts that no panel holds a literal. This walk covers what it cannot judge:
that no mono name follows a caption. It needs a draft with a step that has an
automatic way out, a timer and an action.

<!-- antislop: allow passive-voice -->
<!-- Why: the paragraph quotes the catalog captions "How it is taken" and "What happens when it is taken" word for word. -->
On the Steps tab, open that step and read one way-out row. Pass: the captions
read Name, Leads to and "How it is taken". No `<code>` element follows any of
them. No caption reads `label`, `key` or `to`.

<!-- antislop: allow passive-voice -->
<!-- Why: the paragraph quotes the catalog legend "What happens when it is taken" word for word. -->
Switch the way out to "Happens by itself". Pass: the caption above the number
input reads "Tried in this order, lowest first". The legend over the action
list reads "What happens when it is taken". No mono name follows either.

Open a step with a time limit. Pass: its captions read Description and "When
it runs out". The last caption reads "The way out it takes when it runs out,
skipping that way out's condition". No mono name follows any caption. The last
one wraps at a 360px width without clipping.

On the Steps tab, open a step and add an action under "What happens when
entered". Pass: the action's captions read "Action" and "Values it writes
back". No mono name follows either.

Choose the type `notification.email`. In the `to` field, type `nobody` on one line. Pass: the message under the
field reads "Enter a valid email address." in the error color. Replace the line
with `a@example.com`. Pass: the message goes.

### Studio: a fresh draft starts clean (`studio-fresh-draft-starts-clean`)

Source: `studio-fresh-draft-starts-clean` tasks 8.7 to 8.9. The bun tests
assert the logic. This walk covers what they cannot judge: the banner
position and the look of the sentences. Use the production bundle.

**1. An empty process opens clean.** On `/studio`, press **+ New process**
and choose **Empty process**. Pass: no banner stands above the tabs. No text
on the page reads "zod". The Checks tab's count reads 0.

The reason line beside Publish states "Publish needs a first step". Publish
draws outlined, and a press opens the Checks tab. That body shows "No step
yet. Add the first step on the Map tab or the Steps tab."

**2. A name sentence stands under the name.** Add an end step and give it a
name. Leave the process unnamed. Pass: "The process needs a name in English.
Type it in the name box at the top of the page." stands under the name,
inside the bar. No banner appears.

At 1024 px the bar's controls keep the first row. At 375 px the cluster wraps
and stays right-aligned. The sentence block stands under it, inside the bar.

**3. The sentence leaves with the name.** Type a process name. Pass: the
sentence leaves.

**4. A named task step keeps the banner away.** Add a task step and give it
a name. Pass: the banner stays away.

### Publish's three looks (`studio-first-steps-stay-calm`)

Source: `studio-first-steps-stay-calm` group 4. The bun tests assert the gate and
the markup. This walk reads what they cannot: the computed fill and opacity.
Use the production bundle at 1440 px.

Open each draft below. In the browser, read Publish's computed `opacity` and
`background-color`.

**1. Fresh.** Open an empty process, as an actor with the publish permission.
Pass: Publish draws outlined, opacity 1, with no `aria-disabled`. The reason
reads "Publish needs a first step". A press opens the Checks tab.

**2. Blocked.** Give the draft a name if it has none. Add a first task step
named "Loose", with no way out yet. Pass: Publish draws outlined, opacity 1. The reason reads "1 check blocks publishing" in the refusal tone. A
press opens the Checks tab, with no dialog and no request.

**3. Ready.** Fix every blocking row. Pass: Publish takes the accent fill,
opacity 1, with no reason. A press opens the dialog.

**4. Permission denied.** Sign in as `demo-developer@example.test`. Pass:
Publish draws outlined, dimmed to opacity 0.45, with `aria-disabled="true"`.
Its reason reads "Needs the publish permission for this process". A press does
nothing.

Pass: of the four, only the ready state reads the accent fill.

### Studio: a new step takes its name first (`studio-first-steps-stay-calm`)

Source: `studio-first-steps-stay-calm` group 6. The bun tests assert the pending
node's markup and the 2.5 scale of its input at a zoom of 0.4. This walk reads
what they cannot: the dashed border, each focus move, the pan and the input's
size on screen.

Use the production bundle. Run every step at 1440 and at 1024 px wide, first in
the light scheme, then in the dark scheme.

**1. The dashed node.** On the Map tab, press Add step in the canvas bar. Pass:
a node with a dashed slate border stands at the visible canvas centre. Its
border shows no accent. Its input holds focus and reads "New step". The draft
has no new step yet.

**2. Esc returns focus.** Press Esc. Pass: the dashed node leaves, the draft
has no new step, and focus stands on Add step. Open the caret's menu and choose
an end. Press Esc. Pass: focus stands on the caret.

Drag Add step onto the canvas. Press Esc. Pass: focus stands on the canvas.
Drag from a step's docking point to empty canvas. Press Esc. Pass: focus stands
on that step.

**3. Enter focuses the new node.** Press Add step. Type "Approve" and press
Enter. Pass: the step "Approve" stands where the dashed node stood, selected.
Focus and the roving stop stand on its node. No structural banner stands.

**4. A press on empty canvas keeps a typed name.** Press Add step and type
"Review". Press empty canvas. Pass: the step "Review" exists. Pass: focus
stands on the canvas, and `document.activeElement` is never the page body.

**5. The menu's new step comes into view.** Pan until a step stands at the
frame's right edge. Focus that step. Press C, then End, then Enter. Pass: the
dashed node stands whole in the frame.

Type "Next" and press Enter. Pass: the new way out holds focus.

Zoom with the wheel, then repeat C, End and Enter on a step at the right edge.
Pass: the dashed node stands whole in the frame. Its name reads at its usual size, and the caret shows.
The pan and the scale share one layout effect, and a scale change defers the
pan by one render. The input's own focus on mount can land in that gap.

**6. The input keeps its size at a small zoom.** Fit the canvas. Zoom out until
the zoom announcement reads about 40 percent. Press Add step. Pass: the input's
text reads at 14px on screen. Its box measures the same height as at
100 percent.

Pass: the dashed node draws at the canvas scale, and the zoom stays where it
was.

**7. The Steps tab.** On the Steps tab, press Add a step at the rail's foot.
Pass: the foot's name input holds focus. Press Esc. Pass: focus returns to Add
a step.

Press Add a step again. Type "Review" and press Enter. Pass: focus stands on the
row of "Review".

### Studio: no key beside a caption (`studio-vocabulary-no-key-echo`)

Source: `studio-vocabulary-no-key-echo` group 4. The bun tests assert the
catalog words. This walk covers what they cannot judge. It catches two
defects. A key stands beside a caption. A Developer view lacks its key.

Use the production build. Seed a process with a task step, a manual way out, an
automatic way out and a form.

**1. The captions are words.** On the Steps tab, open the task step. Pass:
every caption on the step page is a word or a sentence. No `<code>` element
stands beside a caption. The section headers read Who acts, Form, Ways out,
Time limit, When entered or left and More, in that order.

**2. The masthead has no key.** Read the masthead. Pass: it shows Name and
Description and no key input.

**3. The step's Developer view holds the key.** Open More, then the Developer
view at its foot. Pass: it shows Key, then the id, then the JSON. Type a new
key. Pass: the JSON shows the new key at once.

<!-- antislop: allow passive-voice -->
<!-- Why: the step quotes the catalog captions "How it is taken" and "What happens when it is taken" word for word. -->
**4. A way out opens with a sentence.** Open the Ways out section. Pass: each
row opens with a heading that reads "name → step". The row shows Name and
Leads to. It also shows "How it is taken", with the choices "A person chooses"
and "Happens by itself". The condition fieldset follows, then "What happens when it is taken".

**5. A way out holds its key one disclosure away.** Read the foot of a row.
Pass: a closed Developer view stands there. Open it. Pass: it holds Key.

Type a new key. Pass: the draft changes and the row heading stays the same.

**6. The flags read one name.** Open the step's form editor and select a placed
field. Pass: the strip reads Asked, Required, Read-only and Width. On the
Fields tab, open the same field. Pass: the Asked on section's checkbox reads
"Required on every step that asks for it".

Read the legend on the Forms tab. Pass: it reads Required. Read the legend on
the Where fields appear view. Pass: its color entry reads Asked, Required and
Read-only.

### Studio: the process list names its rows (`studio-process-list-names`)

Source: `studio-process-list-names` group 5. The bun tests assert the row
logic, the click rule and the markup. A modified click, a file chooser and a
closed disclosure need a real page.

Use the production bundle and the seeded demo data. Sign in as
`demo-superuser@example.test`, password `seed-demo-password`. Under
`playwright-cli`, pass `-s=process-list-names` on every call.

**1. The rows read as words.** Open `/studio`. Pass: the rows "Access
Request", "IT Offboarding" and "Laptop Inventory" each show their name as one
link. No row shows a key, an id or a hash.

The Published cell reads "v1" and a time such as "2 days ago". The Draft cell
reads "No draft". Hover a time. Pass: the tooltip holds the absolute date.

**2. A row without a draft has one button.** Read the "IT Offboarding" row.
Pass: its one button reads "Create draft". It has no Versions button and no
Open button.

**3. The name link works as a link.** Click "IT Offboarding" with no
modifier. Pass: the Versions screen opens in the same tab. Go back.

Click the name with Ctrl held, or Cmd on a Mac. Pass: Versions opens in a new
tab, and the list stays where it was. Middle-click the name. Pass: the same
new tab opens.

The `playwright-cli` `click` cannot hold a modifier. Use `run-code` with
`page.getByRole("link", { name: "IT Offboarding" }).click({ modifiers:
["Control"] })`. Then read `context.pages()`.

**4. A draft row opens the draft.** Press "Create draft" on the "IT
Offboarding" row, then go back to `/studio`. Pass: the Draft cell reads
"Saved by " and the account's name, then a time. The buttons read "Versions"
and "Discard draft".

Click the name. Pass: the draft opens at `/studio/processes/<id>/edit`.

**5. The Developer view stands closed.** Read the "IT Offboarding" row.
Pass: a closed "Developer view" sits under the name. Tab from the name link.
Pass: focus lands on the Developer view, then on the row's buttons.

Open it. Pass: it lists Key, Process id, Draft revision, Published hash and
Saved by account, in the mono face. A long hash wraps inside the box, and the
box does not scroll.

**6. The import button opens the chooser.** Read the toolbar. Pass: the
secondary button "Import a promoted version" stands beside "+ New process",
which stays the one filled button. No bare file input shows.

Press the import button. Pass: the browser's file chooser opens. Under
`playwright-cli`, read it with `page.waitForEvent("filechooser")` around the
click. Cancel it.

**7. The discard text names the process.** Press "Discard draft" on the "IT
Offboarding" row. Pass: the dialog "Discard this draft?" names the process
"IT Offboarding" and the time of the last save. Press Discard draft. Pass: the
Draft cell reads "No draft".

### Six tabs, the sub-row and the Settings tab (`studio-six-tabs`)

Source: `studio-six-tabs` tasks 6.7 to 6.10a. The bun tests pin the route
matcher, the tab model and the strings. A layout, a reload, a focus move and
a scroll box need a real browser.

See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find the row "IT Offboarding"
and choose "Create draft".

**1. The row.** Read the tab row. Pass: it reads Map, Steps, Fields, Forms,
Checks and Settings, in that order. Map stands open, and the canvas fills its
body.

**2. Where fields appear.** Open Fields. Pass: a sub-row reads Catalog, Where
fields appear and Where values come from, and Catalog stands open. Choose Where fields appear.
Pass: the address ends in `/edit/fields/matrix`.

Reload the page. Pass: the same view opens again. Resize the window to
1440x900. Pass: the grid's bottom edge sits on the tab body's own bottom edge.

**3. Settings.** Open Settings. Pass: a sub-row reads Process, What it
takes in and gives back, and Access. Process stands open.
Pass: the Process view prints no key and no process id.

Open the Process view's Developer view. Pass: the key input and the process
id stand there, in the mono face. Open each of the other two views in turn.
Pass: each view opens its own editor, and the sub-row marks the open entry.

<!-- antislop: allow passive-voice -- the quote is the checkbox's own label -->
**4. The Process view writes.** Open the Process view. Clear "A case can be
cancelled while it runs" and "Participants can attach files to a case". Open
the JSON surface from the `⋮` menu. Pass: the body reads `"cancellable": false`
and `"collaboration": { "attachments": false }`. Pass: `comments` is absent or
reads `true`.

Leave the JSON surface and check both boxes again. Open the JSON surface once
more. Pass: both keys read `true`.

**5. The data sources rail.** Open the Fields tab's Where values come from
view in a 1280x600 window. Add data sources until the rail runs past its box. Scroll the rail.
Pass: the rail scrolls inside its own box, and the editor beside it holds
still.

**6. The retired addresses.** Load each address below on the draft, in turn.
Pass: each one lands on the place beside it.

| Address | Lands on |
|---|---|
| `/edit/canvas` | Map |
| `/edit/paths` | Steps |
| `/edit/matrix` | Fields, Where fields appear |
| `/edit/dataSources` | Fields, Where values come from |
| `/edit/contract` | Settings, What it takes in and gives back |
| `/edit/access` | Settings, Access |
| `/edit/changes` | the Versions screen |

Repeat with `/edit/panels/paths`, `/edit/panels/matrix`,
`/edit/panels/dataSources`, `/edit/panels/contract` and
`/edit/panels/changes`. Pass: each one lands where its `/edit/` twin lands.

**7. A check about a path.** On the Steps tab, open a step's Ways out section.
Clear one way out's key in its Developer view. Open Checks. Reach the Fix
control of the row that names that way out by keyboard.

Press Enter. Pass: Steps opens on the owning step, with Ways out open and that
way out marked. Pass: focus stands on the Ways out header.

**8. The publish dialog's Changes row.** Restore the way out's key. Rename one
field's label on the Catalog view, then press Publish. Pass: the dialog's
facts list carries a Changes row reading "1 change since version K". K is the
draft's base version. Pass: focus opens on Cancel.

Press Shift+Tab. Pass: focus lands on the row's Show summary, so the summary
is a tab stop between the facts and Cancel. Read the summary's accessible
description in devtools. Pass: it reads the Changes row's sentence.

Press Enter. Pass: the summary reads Hide, and the change list names the
renamed field in one row. Press Cancel.

**9. Versions.** Wait until the header bar reads "Saved just now". Open the `⋮` menu and choose Versions. Pass: the
draft's change list stands under the table with no press, and it names the
renamed field.

Go back to the process list and choose "Discard draft" on the "IT
Offboarding" row. Press Discard draft in the dialog.

### The form editor names fields on its cards (`studio-form-editor-names-fields`)

Source: `studio-form-editor-names-fields` tasks 5.6 and 5.6a. The bun tests pin
the draft writes, the catalog strings and the route helper. A focus move, a
breadcrumb, a measured width and a tab row beside an editor need a real
browser.

See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find the row "IT Offboarding"
and choose "Create draft". Under `playwright-cli`, pass
`-s=studio-form-editor-names-fields` on every call. Every step below runs at
1440x900 unless it names another width.

**1. The Form section.** Open the Steps tab and choose "Confirm the
Deactivation Date". Read its Form section. Pass: a sentence in the Forms
card's words gives the count, such as "9 fields". The required count joins
it when one exists. Pass: the control reads "Open the form".

Pass: neither "Build the form" nor an "N / M fields configured" sentence
stands there.

Add a step in the steps rail: type "Review", then press Enter. Pass: its Form section reads "No
fields yet", and the control reads "Start the form".

**2. The editor under the tab row.** Select "Confirm the Deactivation Date"
again and press "Open the form". Pass: the tab row stands above the editor,
with Steps current. Pass: the breadcrumb reads Steps, Confirm the Deactivation
Date, then Form. Pass: the heading reads "The form for Confirm the
Deactivation Date" in the body face.

Pass: the focus stands on that heading. Reload the page
on the editor's address. Pass: the focus stands on the heading again.

Read every card. Pass: no card prints a key, "string", "boolean" or "CEL".
Each card reads its label, with its kind word beneath in capitals.

**3. Mint a Number by click.** Under "Add a field to the process", press
"Number". Pass: a new last card holds an input reading "Number", and the focus
stands in it. Pass: the input's whole text stands selected.

Type "Amount". Pass: the first keystroke replaces the name. Pass: the card
reads "Amount", with NUMBER beneath.

Press Enter. Pass: the input gives way to the card, and the focus stands on
the card's own body button. Choose the Fields tab and open the Catalog view.
Choose "Amount", then its Developer view. Pass: the key reads `amount`.

**4. Choice kinds start with two choices.** Choose Steps, then the same step,
then "Open the form". Press "One choice". Type "Pick" and press Enter.

Then open the Fields tab and choose "Pick". Read its options. Pass: two
options read "Choice 1" and "Choice 2".

**5. A Group takes its name on its legend.** Back in the editor, press
"Group". Pass: a group box draws, and its legend holds the same input with the
focus. Pass: it reads "Group", selected. Type "Bank details" and press Enter.
Pass: the legend reads "Bank details", and the box keeps its Remove control.

**6. The breadcrumb's three crumbs.** The breadcrumb stands above the
heading. Focus the heading and press Shift+Tab until the breadcrumb takes the
focus. Pass: two buttons take a stop, "Confirm the Deactivation Date" then
"Steps". Pass: the third crumb, "Form", takes none, and the accessibility tree
marks it as the current page. Pass: the landmark's accessible name reads
"Breadcrumb".

Press "Steps". Pass: the Steps tab shows the step page of "Confirm the
Deactivation Date", with that step selected. Pass: the focus stands on the
tab button "Steps". Press "Open the form" again, then the crumb "Confirm the
Deactivation Date". Pass: the same step page opens under Steps.

Pass: the focus stands on the tab button "Steps" again. Pass: the page keeps
any text you typed on it before.

**7. The tab row from a Forms card.** Open the Forms tab. On the card headed
"Submit the Exit Notification", choose "Open the form". Pass: Forms stands
current in the tab row. Pass: the breadcrumb's first crumb reads "Forms".

Press that crumb. Pass: the Forms tab opens, and the focus stands on its tab
button. Open the same card once more. Then press the tab "Steps". Pass: the
editor leaves, and Steps opens on the step that card names. Pass: the focus
stands on the tab button "Steps".

**8. Put this field on a step.** Open the Fields tab and its Catalog view.
Press "+ Add field". Name the new field "Spare" and select it. Pass: the Asked on
section reads "No step asks for this field yet." beside "Put this field on a
step".

Press that control. Pass: the form editor opens for "Submit the Exit
Notification", the initial step, under Steps current. Pass: the palette's
first section lists "Spare".

**9. A two-word label at 1100px.** In that editor, press "Text" and type
"Bank account". Press Enter. Resize the window to 1100x800. Pass: the card
reads "Bank account" on one line. Pass: no word breaks mid-word.

**10. A kept name.** Press "Date", then press Enter at once. Pass: the card
reads "Date", with DATE beneath. Pass: no banner reads "Open Checks and fix
this draft's structure, so every check can run.".

**11. A new card's input on a two-column form.** At 1440px, set the Columns
control to Two. Press "Text". Read the new card's input width in devtools
before you type. Pass: the input stands wide enough to show a twelve-letter
word whole, with no horizontal scroll inside it.

Pass: the card's move and Remove controls wrap onto a second row under the
input. Type "Bank account number" and press Enter. Pass: the label stays whole
on the card.

**12. The palette at 1280px.** Resize the window to 1280x800 and scroll the
palette. Pass: all sixteen kind rows read in full, each as an icon and a name.
Pass: the palette's box overlaps neither the canvas nor the preview.

Discard the draft from the process list, on the "IT Offboarding" row, and
press Discard draft in the dialog.

### Studio: selects list labels (`studio-selects-show-labels`)

Source: `studio-selects-show-labels` task 6.6. The bun tests pin the option
text, the numbering of repeats and the key derivation. A select's open list
and the Developer view need a real page.

Use the production build, as "Before you start" describes. Seed the database
and sign in as `demo-superuser@example.test`, password `seed-demo-password`.
Create a draft of a process with at least three steps. Under `playwright-cli`,
pass `-s=selects-show-labels` on every call.

**1. A way out's step selects list labels.** Open the Steps tab and select a
step with a way out. Open the way out's "Leads to" select. Pass: each option
reads a step's label. No option shows a key or an id.

Open "Where the new way out leads". Pass: its options read the same labels.

**2. Two steps named alike take their rail numbers.** Rename a second step to
the first step's label, such as "Review". Open "Leads to". Pass: each of the
two options reads "Review (step N)", N being that step's number in the steps
rail.

Read the heading of the way out that leads to the second step. Pass: it ends
in "→ Review (step N)" with that step's rail number.

**3. A step with no label reads as unnamed.** Drop a new step on the canvas.
Name it "Draft" and press Enter. Then clear its label on the step page. Open "Leads to" on another step. Pass: the new step's
option reads "(unnamed step)".

**4. The time limit lists way-out headings.** Name a way out "Approve". Point
it at a step named "Done". Open the Time limit section of the step that holds
the way out, then its way-out select. Pass: an option reads "Approve → Done". No
option shows a key.

**5. An action lists field labels.** Open an action under "What happens when
entered". Open a target select in "Values it writes back". Pass: the options
read field labels. A group does not appear.

**6. A call lists field labels in both mappings.** Open a step that calls a
process. Open a target select in "Values passed to the child". Pass: the
options read the child process's field labels, and none shows a key.

Open a target select in "Values copied back from the child". Pass: the
options read this process's field labels.

**7. A derived key transliterates.** Add a step in the steps rail, type "Prüfung" and press Enter. Open
the step's Developer view. Pass: the key reads `pruefung`.

Add a step in the steps rail named "Abschluss", then press Enter. Add a way out from "Prüfung" to "Abschluss".
Open that way out's Developer view. Pass: the key reads `pruefung-abschluss`.

**8. A field-map row names its controls.** Add a row under "Values it writes
back". Point it at a field labelled "Credit score". Read the row in the
accessibility tree. Pass: the select reads "Field". The value input reads
"Value for Credit score", and the remove control reads "Remove: Credit score".

**9. The time limit's select spans its column.** Open the Time limit section
of a step with a way out. Pass: the way-out select is as wide as its column.
The slate chevron sits at the select's own trailing edge, inside its border.

**10. A default way-out label names its target once.** Draw a way out on the
canvas from "Antrag" to "Abschluss". Open "Antrag" on the Steps tab. Pass: the
row heading reads "Antrag → Abschluss", with no second "→ Abschluss".

Discard the draft from the process list and press Discard draft in the dialog.

### The step page's accordion (`studio-step-accordion`)

Source: `studio-step-accordion` tasks 4.7 to 4.10. The bun tests pin the
section order, the summaries, the opening section and the dialog's facts. A
tab order, a focus move, a computed style and a wrapped row need a real
browser.

<!-- antislop: allow long-words -->
<!-- Why: "Purchase Requisition" is the seeded process's name, quoted as the list prints it. -->
See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. In the Processes list, find the row "Purchase
Requisition" and choose "Create draft". Under `playwright-cli`, pass
`-s=studio-step-accordion` on every call. Every step below runs at 1440x900
unless it names another width.

**1. Six headers on a task step.** Open the Steps tab and choose "Manager
Approval". Pass: one column of section headers stands under the masthead. They
read Who acts, Form, Ways out, Time limit, When entered or left and More, in
that order.

Pass: each header is a button with `aria-expanded`, and exactly one stands
open. Pass: each header carries a one-line summary beside its name.

**2. One section open at a time.** Press a closed header. Pass: it opens, and
the section open before it closes. Press the same header again. Pass: no
section stands open.

Open Form again. Focus the name input in the masthead and press Tab until the
walk takes the focus. Pass: the focus runs through the masthead, then the
headers in order. The open section's controls follow its own header. The walk's
Previous and Next controls come last.

**3. More, on each kind.** Open More on "Manager Approval". Pass: it holds the
cancelling control, then Comment and Attachments, then the Developer view last.
Pass: the Developer view stands closed, and no key prints until you open it.

Choose "Closed", an end step. Pass: its headers read Who acts, Form, How the
case ends, When entered and More. Pass: its More holds Comment and
Attachments, then the Developer view, and no cancelling control.

Press "Add a call to another process" at the foot of the steps rail. Type
"Call" and press Enter. Pass: the new step's headers read Which process it calls, Ways out, Time limit, When
entered or left and More. Pass: its More holds the cancelling control and the
Developer view, and no Comment or Attachments control.

**4. A fresh task step.** Press "Add a step" at the foot of the steps rail. Type
"Review" and press Enter. Pass: Ways out stands open. Its header reads "No way out yet" and carries a
check badge reading 1. Who acts reads "Nobody in particular" in slate,
carries the word To do and has no Done mark.

Open Who acts. Pick The starter's manager for Done. Pick a fixed list for To do
until it holds a value. This step has no way out, so the config check waits
for a compiling draft. Pass: the header shows the Done mark, a check
icon named "Done". Pass: the summary reads the strategy's name in ink.

**5. The removal dialog.** Choose "Finance Review", a step two ways out lead
to. Press "Remove this step". Pass: the control draws outlined in the accent. A
dialog opens with the heading "Remove “Finance Review”?".

Pass: its facts name the step and read 2 under "Ways out leading here". They
also count the fields on its form. Pass: the note "The studio has no undo."
stands under the facts. Pass: "Cancel" holds the focus, and the confirm control
draws outlined in the accent.

Press Escape. Pass: the dialog closes, the draft keeps the step, and "Remove
this step" holds the focus. Press it again.

Press "Remove the step". Pass: the steps rail no longer lists "Finance
Review". Pass: the focus lands on the current row of the steps rail.

**6. The page at 420px.** Resize the window to 420x900. Pass: the steps rail
stands above the step page, no taller than 20rem. Pass: the page has no scroll
box of its own. Read `getComputedStyle` on the step page's own box. Pass: it
reads `overflow-y: visible`.

Scroll the tab body. Pass: the page moves with it, so the steps rail and the
tab body are the two scroll boxes. Under `playwright-cli`, read the style with
`run-code` and `page.evaluate`, since a worktree refuses `eval`.

**7. The condition row at 1024px.** Resize the window to 1024x800. Choose
"Route by Amount" and open Ways out. Read the condition of "Needs finance
approval". Pass: the condition builder's row wraps inside the page column.
Pass: no control clips.

**8. An unnamed neighbour.** Resize the window back to 1440x900. Choose
"Manager Approval" and note the step after it in the steps rail. Open that
step and clear its name line. Choose "Manager Approval" again. Pass: its Next
control reads "Next: (unnamed step)", and no key shows.

**9. A way out picked on the Map.** Choose "Manager Approval". Close Ways out
where it stands open. Open the Map tab. Double-click one of that step's paths
on the canvas.

Pass: the Steps tab opens, and Ways out stands open. Pass: that path's row
carries the current mark.

Discard the draft from the process list and press Discard draft in the dialog.

### The Map's words and double-click (`studio-map-labels`)

Source: `studio-map-labels` tasks 4.4 to 4.7. The bun tests pin every word
the Map prints and every accessible name. A wrapped stamp, a sentence's place
on its route, a tooltip, a cursor and a double-click need a real browser.

<!-- antislop: allow long-words -->
<!-- Why: "Purchase Requisition" is the seeded process's name, quoted as the list prints it. -->
See this file's "Before you start" section. Use the production build on this
checkout's own engine port. Seed the database and sign in as
`demo-superuser@example.test`, password `seed-demo-password`. Create a draft
of "Purchase Requisition" and one of "Expense Approval". Under
`playwright-cli`, pass `-s=studio-map-labels` on every call. Every step below
runs at 1440x900 unless it names another width.

**1. The two stamps.** Open the requisition draft's Map tab. Pass: "Draft
Requisition" carries a straight stamp reading "Start" at its top-left
corner. "Closed" carries one reading "End: closed" at its top-right corner.

Pass: each stamp prints mono uppercase text inside a 2px rule in ink, on the
surface fill. No stamp tilts. No circle, no four-letter cut and no "•" appears
on the canvas, with the pointer away from every step. Switch to the dark scheme. Pass: both stamps stay legible.

**2. A long outcome.** Open the Settings tab's What it takes in and gives back
view. Add the outcome `escalated_to_management`. On the Steps tab, choose
"Rejected" and pick that outcome under How it ended. Open Map.

Pass: the stamp reads "End: escalated_to_management" over two or more lines.
Its foot keeps its place at the node's top edge, and the extra lines grow
upward. The stamp clips no letter.

**3. Both stamps on one node.** Choose "Rejected" on the Steps tab and press
"Set as the process's first step". Open Map. Pass: "Start" stands at the
node's left corner, and the long end stamp at its right. Neither overlaps the
other. The end stamp wraps inside its half of the width, and "Start" stays one
line.

**4. Fit to view frames a stamp.** Drag "Rejected" above every other step, to
the top edge of the graph. Press Fit to view. Pass: the whole stamp stands
inside the canvas, its top rule included. A stamp cut at the canvas's top
edge is the defect.

**5. The sentences on two maps.** On the requisition draft, read the two ways
out of "Route by Amount". Pass: "Needs finance approval" reads "First,
only if a hand-written rule holds". "Under threshold" reads "Otherwise".

Read the ways out of "Check the Receipt". Pass: the first reads "First, only
if" and then its condition in words, and the second reads "Otherwise". A
manual way out draws no sentence. Open the Expense Approval draft. Read the
ways out of "Book". Pass: they read "First, only if" and "Second, only if",
each with its condition in words.

Pass, on both maps: no CEL, no bare number and no "else" shows on the canvas.
Each sentence stands on its route, as near its middle as the room allows. It
wraps over six lines at most. It stays clear of every node label, every stamp
and every other sentence. A sentence the clamp cut ends in an ellipsis, and
pointing at it shows the whole sentence.

**6. The sentences at 1024.** Resize the window to 1024x800. Press Fit to view
on each draft. Read every sentence again. Pass: the five checks of the
paragraph above hold at this width too.

**7. The docking point.** Point at a docking point on the right side of "Manager
Approval". Pass: a tooltip appears. It reads "Drag to a step to add a way
out, or to empty space to add a new step." The cursor reads crosshair.

Point at a docking point of "Closed". Pass: the tooltip reads "An end has no
way out.", and the cursor reads not-allowed.

Zoom in until a node draws at least 180px wide. Press 10px right of a docking point on the right side of
"Manager Approval". Drag to "Finance Review". Pass: the connect gesture
starts, and a new way out appears on release.

**8. Each double-click.** Double-click "Finance Review". Pass: the Steps tab
opens on "Finance Review", and no text field opens on the canvas. Back on
Map, click a node once. Pass: it selects, and the tab stays Map.

Double-click the line of "Needs finance approval". Pass: the Steps tab opens on
"Route by Amount". Ways out stands open, and that way out's row carries the
current mark. Back on Map, double-click the same way out's sentence. Pass: the
same happens.

Select "Needs finance approval", then double-click its midpoint square. Pass:
the Steps tab opens on "Route by Amount", with Ways out open. Back on Map, the
way out has no new waypoint.

Select a way out and drag its midpoint square aside to add a waypoint.
Double-click the filled square. Pass: the waypoint goes, and the tab stays
Map. The Steps tab opening here is the defect.

**9. A folded Ways out reopens.** Double-click "Under threshold" on Map. On the
Steps tab, close Ways out. Open Map again, where that way out stays selected.
Double-click it again. Pass: Ways out opens, and the row carries the current
mark.

**10. Two gestures the reviews named.** Double-click a docking point of
"Manager Approval". Pass: the Steps tab opens on "Manager Approval". The
point belongs to the node, so its double-click opens the step.

Back on Map, count the steps and the ways out of "Manager Approval". Click one
of its docking points once without moving, then double-click it. Return to Map.
Pass: the counts stay the same. A click and a double-click on a point add
no way out and no step.

Press the sentence of "Under threshold", then press Enter. Pass: the Steps tab
opens on "Route by Amount". The press moved the keyboard's stop to that way
out, as a press on its line does.

Discard both drafts from the process list and press Discard draft in each dialog.

### The field card (`studio-field-card`)

Source: `studio-field-card` tasks 6.7 to 6.13. The bun tests pin every word
the card prints and the order of its sections. A card's width, its scroll
and a stacked layout need a real browser.

See this file's "Before you start" section. Use the production build on this
checkout's own engine port. Seed the database and sign in as
`demo-superuser@example.test`, password `seed-demo-password`.

<!-- antislop: allow long-words -->
<!-- Why: "Purchase Requisition" is the seeded process's name, quoted as the list prints it. -->
Create a draft of "Purchase Requisition". Under `playwright-cli`, pass
`-s=studio-field-card` on every call. Every step below runs at 1440x900 unless
it names another width.

**1. The sections.** Open the draft's Fields tab. Pass: the sub-row reads
Catalog, Where fields appear and Where values come from.

Select a choice field. Pass: the card reads Name, Kind, Choices, Asked on,
Read by and More, top to bottom. More stands closed. The column stays flush
left beside the entity rail and measures at most 61rem.

**2. Choices follow their names.** Press "+ Add a choice" on a choice field.
Name it "In review". Open the Choices section's Developer view. Pass: the
stored value reads `in_review`.

Rename the choice to "In progress". Pass: the stored value follows the name.

Open a choice field that a published version holds. Open the Choices
section's Developer view. Pass: the sentence reads "This field is in a
published version. The name no longer sets its values."

Rename a choice that version holds. Pass: its stored value stays.

**3. Asked on.** Open a field that two steps ask for. Pass: each row prints
the step's label, then Required, Read-only or Not asked as words. A row with a
condition prints its sentence on its own line.

Press "Open the form" on one row. Pass: the form editor opens for that step.

Return to the Fields tab. Press the checkbox "Required on every step that asks
for it". Pass: both steps' views write `required`.

**4. Read by opens the place.** Open a field that a way out reads. Press
"Open" on that Read by row. Pass: the Steps tab opens on that step with the
way out marked.

Return to the Fields tab. Open a field that another field's rule reads. Press
"Open" on that row. Pass: the rail selects the other field, and its More
stands open.

**5. Where values come from.** Open the Fields tab's Where values come from
view. Pass: the editor heads with the source's name. Its key input takes the
caption Name. The kind picker prints "A data list an operator keeps" and
"Cases of another process".

Open the Settings tab. Pass: the sub-row holds three entries: Process, What it
takes in and gives back, and Access. Load `/edit/settings/sources`. Pass: the
Process view opens.

**6. The matrix reads in words.** Open Where fields appear. Pass: a column
header prints the step's label alone. A row header prints the field's label
with its kind word. No header prints a key.

Pass: each bulk badge prints Asked, Required or Read-only on one line, at its
word's width, so Read-only stands widest. A conditional flag prints the stamp
Condition. The legend prints no "CEL".

Open the Forms tab. Pass: the legend reads Group for a form's group.

**7. Narrow widths.** Resize the window to 1024x800. Pass: the entity rail
stands above the card, and the Fields view body scrolls the whole card. In
devtools the card's container reads `overflow-y: visible`.

Resize to 420px. Pass: nothing scrolls sideways.

Discard the draft from the process list and press Discard draft in the dialog.

### Checks by subject (`studio-checks-by-subject`)

Source: `studio-checks-by-subject` tasks 4.3 and 5.3. The `development-toolchain`
split leaves a check off this list when a `bun:test` assertion pins it. The
suite pins every catalog sentence, the scan that finds a message with no rule,
and each landing's target. It also pins a row's subject and severity, the row
order, the Fix label and the refusal text. This walk covers focus, a wrapped
row, a color and a scroll box.

See this file's "Before you start" section. Use the production build on this
checkout's own engine port. Seed the database and sign in as
`demo-superuser@example.test`, password `seed-demo-password`. Create a draft
of any seeded process. Under `playwright-cli`, pass
`-s=studio-checks-by-subject` on every call. Every step below runs at
1440x900 unless it names another width.

**1. Break the draft.** Type `cancel_sink` as one step's key in its Developer
view. Clear another step's name. Remove the step a way out leads to, so its row
reads "(step removed)". On the Fields tab, clear a field's name, and add a data
source with no name.

On the JSON surface, add two fields sharing one id. Delete the process's `key`
line, and give a time limit the length `P1X`. Press Apply, then press the
Checks tab.

Pass: the tab press leaves the JSON surface and opens Checks. Pass: at 1024px and 420px nothing scrolls sideways.

**2. Three subjects.** Pass: the rail draws no box and no "Checks" heading.
Pass: it prints Steps, Fields and Before publishing, each as a heading over a
hairline. Pass: the first two list rows, and the third holds the line.

Pass: a subject with no row prints no heading. Before publishing is the one
exception, since it holds the line. Pass: the steps follow the draft's own order.
Pass: the structural banner stands on every tab but Checks, only because of
the duplicate id.

**3. The words.** Pass: each row opens with the word Must fix in the refusal
color. Add a view flag finding through the JSON surface, for example a field
required and not asked. Pass: its row opens with Worth a look in slate. Pass:
the words read the same in a grayscale screenshot, so color never carries the
severity alone.

**4. The sentences.** Pass: each row prints one sentence that names the step
or field and the place to go. Pass: no row prints a path such as `steps[1]`, a
validator's name or "Invalid input". An unnamed step reads its number, as in
"Step 2", and no sentence reads "key". Pass: a long name wraps inside the column.

Pass: Fix stands beside the sentence's first line as an outlined button. The
word stands above that row, and the Developer view under it.

**5. Fix lands, one row at a time.** Press Fix on each row below and read the
focus ring. Return to Checks between rows.

- A step's key: Steps opens on the step with More open and its Developer view
  open. Focus stands in the key input. Repeat with More closed and another
  section open. Pass: the same landing.
- A step's name: Steps opens on the step. Focus stands on the Name input.
- The way out's target: Steps opens with Ways out open and the way out marked.
  Focus stands on the Ways out header, at the scroll box's top, with the body
  under it in view.
- The time limit's length: Steps opens with Time limit open. Focus stands on its
  header, and the sentence says to remove the limit and add a new one.
- The field's name: Fields opens on Catalog with the field selected. Focus
  stands on the sentence above the Name input, under the name line.
- The data source: Fields opens on Where values come from with the source
  selected. Focus stands on the sentence in its editor.
- The process key: Settings opens on the Process view. Focus stands on the
  Settings tab's own button.
- The process name, once cleared: the tab stays. Focus stands on the name
  input in the header bar.
- A sentence naming the JSON surface, for example a duplicate id: the surface
  opens. The sentence stands above the input as a warning callout. Focus stands
  in the input. Press any tab. Pass: that tab opens. Open the surface from the `⋮`
  menu. Pass: no sentence stands above the input.

Pass: each ring is the 2px accent ring, whole on every side. Pass: the ring on
a sentence list is not clipped. Return to the Checks tab, then to the field.
Pass: the field takes no focus on a second visit.

Pass: each sentence at its spot stands beside a 3px rule, with no list marker,
and reads the row's words. A Worth a look sentence prints in slate.

**6. A mouse press and the keyboard.** Press Fix with the mouse on a Fields
row. Pass: the same landing, and focus stands on the sentence. The ring shows
for a keyboard press and on a text input, since it follows `:focus-visible`.
Reach the Fix control by Tab. Pass: it carries a ring, and a screen reader reads
the sentence as its description.

**7. The Developer view.** Open a row's Developer view. Pass: it opens from
closed. Pass: the source prints as a mono label, then the raw message, then the
location.

Close a step key's More, then press Fix on its row. Pass: More and its
Developer view open again. Close the Developer view by hand. Pass: it stays
closed until the check clears.

**8. The line.** While a source holds back, the line under Before publishing
starts "More checks run once you fix". Open the line's Developer view. Pass: it
lists the held-back sources in mono, then the two held-back notes.

Pass: a source that printed a row of its own stands in no list. Fix every row.
Pass: the line drops its first sentence. It keeps the one that says publishing
checks a few things this list cannot.

**9. The all clear.** With no row open, a 2px ink box reads "No open issues."
and the publish sentence. Pass: Before publishing keeps the line.

Press the Forms tab's check badge on a step. Pass: the rail narrows to that
step and prints "Showing the checks on" with its name. Pass: the line stands in
the narrowed list too. Press "Show every check".

**10. The blocked Publish.** Break the draft again and press Publish. Pass:
the Checks tab opens and holds the focus, with no dialog.

The dialog's warning appears another way. The modal dialog holds the keyboard
and the pointer. The registry has to raise the blocker while the dialog stands.

On a draft with an unknown action type, hold the registry request with a
playwright route. Open Publish. Release the request. Pass: the dialog reads
"This draft cannot go out yet. Open Checks and fix what it marks Must fix."
while it stands. Pass: no text in it reads "the engine".

**11. A refusal.** Give the draft a plugin action whose settings pass the
studio and fail the server. Press Publish and confirm. Pass: the dialog stays
open. It prints "Publishing stopped. Fix these, then publish again:" and one
sentence per located issue.

Pass: the server's own text stands in a closed Developer view under them.
Close the dialog. Pass: the banner holds the same sentences.

**12. A new step asks its name first.** Press Add a step on the Steps tab. Pass:
focus stands on the foot's name input, and the draft has no new step. Type
"Review" and press Enter. Pass: focus stands on the new step's row in the steps
rail.

**13. The rail at 900px.** Resize to 900x800 with thirty rows open. Scroll the
rail partway. Pass: the ring on a row's Fix control stays whole at the top and
the bottom of the scroll. Pass: Fix wraps under the sentence, flush left, once
the row is narrow, with its ring whole.

Below 64rem, select the last step on the steps rail. Pass: the rail scrolls
that row into view.

Discard the draft from the process list and press Discard draft in the dialog.

### One dialog form (`studio-one-dialog-form`)

Source: `studio-one-dialog-form` task 5.4a.

`e2e/dialog.e2e.ts` covers the keyboard hold, the backdrop, Escape, the leave
dialog and the canvas bar's two remove dialogs. It also opens a long dialog by
keyboard in a short window. `e2e/publish.e2e.ts` presses Escape while a request
runs. Four checks stay manual, since only a human eye reads them. Open a draft
with a dirty edit for all four, in the production bundle.

These checks need visible scrollbars. Run them headed, or headless without
`--hide-scrollbars`. Playwright's headless launch passes that flag. A hidden
scrollbar takes no width, so a short gutter reads as 16px.

**1. The gutter at 420px.** Resize to 420px wide and open the Publish dialog.
Pass: 16px of page shows on each side of the dialog. Pass: the facts stack in
one column, with a term above its value. Pass: no text runs past the dialog's
border.

**2. The sticky footer at 1024 by 600.** Resize to 1024x600. Focus Remove field
on a group with many fields, and open the dialog with Enter. A pointer press
sets another input modality and hides a scroll that only a keyboard open causes.
Pass: the heading shows at the top, and the dialog scrolls under the footer.
Pass: Cancel and the confirm stay in view with a hairline above them.

Pass: a list of more than eight names prints five, then "and {count} more". Open
it and Tab to its last line. Pass: the focus ring stands clear of the footer.

**3. The account menu's focus return.** Open the account menu, "Account" in the
header, and choose "Tasks" under "Go to". Pass: the dialog "Leave this draft?"
opens with Cancel focused. Press Cancel. Pass: the focus ring stands on the
account trigger. Repeat with Escape and get the same result.

**4. A closed Developer view has no tab position.** Publish a draft, then change
a step's label. Open the Publish dialog with the change list closed. Tab through
it. Pass: the focus stands on each Developer view's summary, and on nothing
inside a closed one. No e2e flow sees this, since its draft has never published.

### Condition groups and field values (`studio-condition-builder-expansion`)

Source: `studio-condition-builder-expansion` task 3.3.

The unit tests read the rows, the words and the written CEL. A human eye still
reads the indent, the grounds and the flags. Use the production build. Open the
draft of "IT Offboarding" on the Steps tab, at a way out's "Only if". Check
each state below at 1280px and at 1440px. Check it with the color scheme set to
light, then to dark (`prefers-color-scheme`).

- **Condition group**: press "+ Add group". The group's head holds the select
  "how the group's rows combine", with "any of these" and "all of these".
  Its rows stand indented under a 2px left rule, with "+ Add row to this
  group" under them.
- **Unfinished group**: a group with no finished row. It draws the dashed
  border. The group has no flag of its own, and its unfinished row's flag
  says what to do.
- **Field-compared date row**: a date field's row. Press "Compare with a field
  instead", then pick another date field. The command now reads "Type a value
  instead". Press it, and the literal editor comes back empty.
- **List row**: a row on the person's roles with "does not include" and the
  value "manager". The sentence reads "“manager” is not one of the person's
  roles."
- **A lone group reads back flat**: remove every row but one group of two
  finished rows, then reload the page. The rows stand flat, with no group
  head, joined by the group's word.

Pass: an inner row and its group's ground read as distinct in both schemes. No
control runs under the next section at 1280px. The sentence under the rows
reads what the rows say. Each flag reads in the refusal tone, and no border
goes invisible in dark mode.

### Who acts pickers (`studio-who-acts-fixes`)

The unit tests read the pure state logic and the static markup. A human eye
presses the controls. Use the production build. Open a draft on the Steps tab,
on a step with a form, at Who acts. Run `/impeccable critique` and `/impeccable
audit` on the route.

- **Enter and space in the list**: pick "A fixed list of people". Type `alice`,
  press Enter, then type `bob` and press a space. Pass: the text keeps the line
  break and the space, and the caption reads "People or roles, one per line".
- **A switch and back**: pick another strategy, then the fixed list again.
  Pass: the list holds `alice` and `bob` as before.
- **Nobody and back**: on a step that does not end the process, pick "Nobody in
  particular". Pass: the warning "Only the starter or an admin can act on it"
  shows and no config box stands. Pick the fixed list. Pass: the old list returns.
- **Each custom editor**: select the fixed list, a group and a field in turn.
  Pass: each shows its own picker, label above control. None prints
  `candidates`, `groupId` or `fieldId`.
- **Edit as JSON leaves `allowedGroups` alone**: pick a group, press "Edit as
  JSON" and change `groupId` to an id off the list. Pass: `allowedGroups` on the
  JSON surface stays as it was, and Checks shows the group row.
- **A fixed list never typed in**: use a draft that compiles. Take a step with a
  way out that has not held the list. Pick "A fixed list of people" and type
  nothing. Pass: the header shows a count, and Checks lists a row for it.
- **An empty fixed list**: pick "A fixed list of people", type a value, then
  delete it. Pass: the header reads To do, and Checks lists no row for it.
- **A stale key and its Fix**: take a step with a way out. Pick "The starter's
  manager" and press "Edit as JSON". Write a key the type does not own into the
  config. Pass: Checks lists a row. Press its Fix. Pass: focus lands on Who
  acts, and the JSON surface stays closed.
- **A broken assignment on a call**: take a step that holds a group off the
  list. Switch it to a call to another process. Pass: its row names the
  JSON surface. Its Fix opens that surface. A broken config needs more first:
  choose the process and make the way out automatic.
- **A type change at another position**: on an action, pick another type. Pass:
  its config reads `{}` under Edit as JSON. Open another action. Pass: it holds
  nothing of the first. Repeat on a data source.
- **Add and Cancel**: under "The person a field names", press "Add a person
  field". Type a name and press Add. Pass: the field joins the picker and
  focus returns to "Add a person field". Repeat with Cancel. Pass: the picker gains no
  field, and focus returns to "Add a person field".
- **A person field nothing writes**: after "Add a person field", look at the
  header. Pass: it reads To do with no Done mark.
- **A fresh fixed list**: add a step, name it and press Enter. Pick the fixed list. Pass: the
  `required` line reads on the empty list.
- **Styling in the unstyled envelope**: view the section at 1280px and 1440px,
  in light and dark. Pass: each label and select reads like the rest of the
  section.

### Password policy: German hints, 390px and focus after a save (`password-policy`)

Source: `password-policy` task 6.7.

`e2e/password-policy.e2e.ts` covers the save, the hint's number and the
refusal in English. It cannot judge wording in German, a narrow layout or where
focus lands. Open `/admin/users` as an operator, on a tenant with no stored
policy.

Switch the interface language to German. Open "New user". Pass: the line under
the password input starts "Mindestens 15 Zeichen." and reads as plain German.
Open the "Passwortrichtlinie" view. Pass: each setting prints its range and
"NIST-Standard". The status line reads "Es gelten die Standardwerte (NIST SP
800-63B)."

Set the window to 390px wide. Pass on the policy view: the form stays in one
column with no sideways scroll. Each hint wraps under its control, and Save and
Restore stay reachable. Pass on the create row: the password input and its
hint stay readable. The refusal list wraps inside the row.

Change the minimum length and press Save. Pass: the status line takes focus,
is the active element, and a screen reader reads "Richtlinie gespeichert."
Read `document.activeElement` in the dev tools. The status line is no control, so no ring shows.
Press Tab. Pass: focus moves to the first control and does not jump to the page
top.

### Password change at login: German wording, focus, 390px and two tabs (`password-change-at-login`)

Source: `password-change-at-login` task 9.2.

`e2e/password-change.e2e.ts` covers the step in English: sign-in, the new
password, the area and a second sign-in. It cannot judge wording in German,
focus, a narrow layout or a second tab. Open `/login` and sign in as an account
an operator marked "Must change the password at next login".

Switch the interface language to German. Pass: the step's heading, reason
sentence and both field labels read as plain German. The button reads as one
action.

Pass on focus: the step's heading is the active element when the step opens.
Read `document.activeElement` in the dev tools. Press Tab. Pass: focus moves to
the first password field.

Set the window to 390px wide. Pass: the step stays in one column with no
sideways scroll. The rule hint wraps under its field, and both buttons stay
reachable.

Open the profile page as an account with a local password. Pass: the Password
section stands below the form with three fields. A federated account shows no
section. Change the password with a wrong current one. Pass: the first field
names the error.

Sign in as an operator and go to `/admin/users`. Press "Password" on an exempt account.
Pass: the must-change box in the first group starts unticked and disabled. A
line says why, and a screen reader reads that line with the box. Set a
password without touching the box. Pass: the set password sends no mark.

Open the studio edit screen in tab A and type into a field without waiting for
the autosave. Open the profile page in tab B and change the password. Pass in
tab A: the screen stays open, the unsaved input stays in place, and the next
save succeeds. Pass in tab B: the status line says the other sessions ended.
Reload tab A. Pass: the page loads signed in.

Change the password in tab A. In tab B, act before its screen refreshes, so
the request from tab B carries the old token. Pass: tab B stays signed in and
its next action works.

### Page language (`page-language-follows-locale`)

Source: `page-language-follows-locale` task 3.2.

The `e2e/page-language.e2e.ts` flows read the `lang` attributes. They cannot
hear a screen reader. This check covers what only a person hears.

Open the studio with the interface set to German. Open a dialog, such as
Publish. Pass: the dialog's nearest `[lang]` reads `en`. Read it in the
element inspector: select the dialog, then walk up to the first `lang`.

Start a screen reader with a German voice installed. Open the admin area in
German. Pass: the screen reads in the German voice.

Open a studio screen in the same session. Pass: the screen's text reads in the
English voice. The register tab and the account menu still read in the German voice.

### Write results on the task screen and the Player (`close-write-path-authorization-gaps`)

Source: `close-write-path-authorization-gaps` task 5.3.

Submit answers a write result, never the instance, as claim and release already did. The
screens must read the instance again after each call. This check covers what
a stale screen would hide.

Open a task as a candidate on a published process. Claim it. Release it. Claim
it again. Fill the form and submit. Pass: the screen shows the new state after
each press, and the submit moves the task on.

Open the same step as a second candidate in another browser and claim it
there first. Press Claim in the first browser. Pass: the claim request answers
403 with type `already-claimed`, and the screen returns to the task list. A
reader keeps the typed refusal. A caller who may not read gets `authorization`.

Open the studio Player on a draft. Start a test case as its author. Claim
the first step. Submit it. Pass: the Player shows the next step, and no
error appears.

### The repair screen for a malformed draft (`guard-draft-shape-on-every-load`)

Source: `guard-draft-shape-on-every-load` task 5.3.

The flows in `e2e/draft-repair.e2e.ts` cover the issue list, both discards, a
repaired Apply and a conflict on Apply. They also cover a malformed reload, a
malformed save point restore and a damaged kept copy. The flow in
`e2e/json-surface-refusal.e2e.ts` covers the same list on the JSON surface. Three
things stay with a person.

Open a draft whose stored body has `"steps": {}`. Narrow the window to 375 px,
then to 320 px. Pass: the issue list, the text box and both buttons stay inside
the window. A long path wraps and never scrolls the page sideways.

Start a screen reader. Open the same draft. Pass: it reads the banner on open.
Press Apply with the text unchanged. Pass: it reads how many issues there are to fix.

Open the JSON surface on a long draft. Press Apply on a refused text. Pass: a screen reader reads the count sentence on each press, a repeated one too. The focus stays on Apply.

### Which version a call takes (`contract-signature-covers-reads`)

Source: `contract-signature-covers-reads` task 8.4, design D10, D11, D13, D14 and D15.

The unit tests cover the plan, the rewrite and the check as pure logic. This
entry covers what only a browser shows. That is the focus, the polite result
region and the warning callout. It also covers the Fix landing and the change
list's text.

**Setup.** Make two processes. The child is "Credit check". Open its Settings
tab and the view "What it takes in and gives back". Tick "Other processes can
call this one". Add a field labelled Decision, so its key reads `decision`. Give it the kind
"One choice", with the choices Approved and Rejected.

Tick it under "What it gives back". Add one outcome and bind the end step to it. Publish it as version 1.

The parent has a first step and a step of kind subprocess, named "Check". On
"Check", open "Which process it calls" and pick "Credit check". Set "Which
version it calls" to "The newest version whose contract still matches". Give
"Check" a way out with the guard `child.data.decision == "approved"`. Type it
in the way out's Developer view. Publish the parent as version 1.

Reload the parent after every child publish. The studio reads each version
list once per mount.

Open the call step. Pass: the line under "Which version it calls" reads the
sentence below, and no command stands under it.

<!-- antislop: allow sentence-length -->
<!-- Why: the quoted catalog sentence stays verbatim. -->
"Calls version 1, the newest version of “Credit check”."

Pass: no hex digest shows in the section. Open its Developer view, which
stands last and starts closed. Pass: the input captioned "Contract signature"
holds the digest.

**A key rename.** Open the child's draft. On the Fields tab, select Decision.
Open the Developer view of More. Type the key `verdict` in the Key input.
Publish it as version 2. Reload the parent and open the call step.

<!-- antislop: allow sentence-length -->
<!-- Why: the quoted catalog sentence stays verbatim. -->
Pass: the line reads "Calls version 1 of “Credit check”. Version 2 changed what it takes in or gives back." The button "Call the newest version" stands under it. The guard still reads `child.data.decision`.

Press "Call the newest version". Pass: the focus moves to the select "Which
version it calls". The button leaves the page.

Pass: the line now reads "Calls version 2, the newest version of “Credit
check”." The region under it reads "This step now calls version 2. Updated 1
condition." Open the JSON surface. Pass: the guard reads `child.data.verdict`.
Pass: `contractRef` holds a new digest.

**The Publish dialog.** With the call at version 2, press Publish. Pass: the
change list holds a row on "Check" named "Contract signature", with the value
"Changed". No digest shows. Open that row's Developer view. Pass: it lists the
raw path and both digests. Close the dialog without publishing.

**A choice value change.** In the child's draft, select Decision again. Open the
Developer view of Choices. Type the Stored value `granted` for Approved.
Publish it as version 3. Reload the parent.

Open another step, then the call step again, so the result region stands
empty. Pass: the line names version 2. It says version 3 changed what it
takes in or gives back.

**A waiting body.** Delay only the request for the body of version 3, the
path that ends in `/versions/3`. Reload the parent and open "Check". Pass: the command stands disabled. A sentence under
it reads "Reading version 3…" while the read waits.

Block the request for the body of version 3, then reload and open "Check".
Pass: after the read fails, the sentence reads "Version 3 could not load. A
change to the draft tries again."

Remove the block and the throttle. Reload, then open "Check".

Press the button. Pass: the region reads "This step now calls version 3. No
condition needed a change." The guard still reads `"approved"`, since the
studio guesses no value.

Open the Checks tab. Pass: one Worth a look row names "Check" and the called
process's field. It says a condition compares that field with "approved", a
value none of its choices stores. It ends "Under Ways out, fix the condition." Open the row's
Developer view. Pass: it holds the path of the guard.

Press the row's Fix. Pass: the Steps tab opens on "Check", with the section
"Ways out" open. Change the literal to `"granted"`. Pass: the row goes.

Set "Which version it calls" to "Always this exact version" and type 3 in
"Version". Set the literal back to `"approved"`. Pass: the same row shows for
the pinned call. Restore `"granted"`.

**A call with no matching version.** Set the binding back to the newest-version
entry. Open the Developer view of the section. Replace the signature with `x`.
Open another step, then "Check" again. Pass: the line reads "No version of
“Credit check” takes in and gives back what this step expects."

Pass: the line shows in the refusal colour, beside a 3px rule in the advisory
colour. The command shows.

Press the command. Pass: the region reads "This step now calls version 3."
It shows no count, since the move maps no key.

Set the guard to `child.data.missing == "x"`. Replace the signature with `x`
again, and reopen the step. Press the command. Pass: the region adds a second
sentence, "1 condition reads a value version 3 does not give back." The guard
stays as typed.

**An uncontracted newest version.** In the child, untick "Other processes can
call this one". Open the child's end step and clear its "How it ended" textbox. Pass: the Checks tab lists no Must fix row. Publish
version 4. Reload the parent and open "Check".

Pass: the line says version 4 takes in and gives back nothing, so this step
stays here. No command shows.

### The steps rail filter and the step page layout (`adopt-studio-steps-layout`)

Source: `adopt-studio-steps-layout` tasks 4.3 and 5.1. The bun tests pin the
filter's rules, the kind words and the chevrons. A scroll box, a focus ring, a
tooltip and a column width need a real browser.

<!-- antislop: allow long-words -->
<!-- Why: "Purchase Requisition" is the seeded process's name, quoted as the list prints it. -->
See this file's "Before you start" section for the build and the address.
Seed the database and sign in as `demo-superuser@example.test`, password
`seed-demo-password`. Create a draft of "Purchase Requisition". Under
`playwright-cli`, pass `-s=adopt-studio-steps-layout` on every call.

Open the Steps tab at 1280x800. Add steps with "Add a step" at the rail's foot
until the rail lists 25 steps. Give each a numbered name, from "Filler 1"
upward. Enter adds the step.

**1. The rail filter.** Read the rail's top. Pass: an input with the
placeholder "Filter steps…" stands there, and it stays put while the rows
scroll.

Type " FILLER " with the outer spaces. Pass: only the Filler rows show, each
with its number from the whole draft. Pass: every grip stands disabled. Pass:
the rail's status region reads the shown count, then "of 25 steps".

Type `_`, which stands in step keys and in no label. Pass: the rail reads "No
matching steps." and the region reads "0 of 25 steps".

Empty the input. Pass: all 25 rows show, every grip stands enabled, and the
region reads nothing.

**2. A typed query keeps the current step.** Choose "Manager Approval", then
type "Filler". Pass: the query stays, and the step page still holds "Manager
Approval".

**3. A step added from the foot clears the query.** With "Filler" still typed,
press "Add a step". Type "Archive" and press Enter. Pass: the filter is empty,
and the "Archive" row holds the keyboard focus.

**4. A move to a hidden step clears the query.** Choose "Manager Approval" and
type "Manager Approval" in the filter. Press the Next control at the step
page's foot. Pass: the filter is empty, and the rail marks the next step's row
in view.

**5. Kind marks.** Press "Add a call to another process", type "Call" and press
Enter. Read the first step's row, the "Closed" row and the "Call" row. Pass:
each carries a slate icon after its label.

Hover each icon. Pass: the tooltips read "First step", "End" and "Calls another
process". Pass: each row's accessible name holds its label and the same words.
Pass: a Filler row has no icon.

**6. Chevrons.** Choose "Manager Approval". Pass: the open section header's
chevron points down, and every closed one points right. Pass: the open header
carries the current mark and the ledger wash. Press it again. Pass: every
chevron points right.

**7. The column at 1600px.** Resize the window to 1600x900. Pass: the step
page's column measures at most 61rem and stands flush left beside the rail.

Open the Fields tab and select a field. Pass: the card stands as wide as the
step page's column. Return to the Steps tab.

**8. The page at 1280px.** Resize the window to 1280x800 and choose "Finance
Review". Pass: the name line and the step-kind picker stand side by side. Pass:
the description is a text area under both, two rows high. Pass: "Set as the
process's first step" stands in the kicker row.

Name the step "Genehmigungsprüfung durch die Abteilungsleitung". Pass: neither
column of that row overflows.

Scroll the rail's rows to the top. Pass: the foot's three add controls stand in
view under the rows. Scroll to the bottom. Pass: the foot and the rail filter
stay put.

**9. The page at 420px.** Resize the window to 420x900. Pass: the step-kind
picker stands under the name line. Pass: the rail stands above the step page,
no taller than 20rem. Pass: nothing scrolls sideways.

Scroll the rail. Pass: the rail filter stays at its top. Pass: the foot stands
after the last row and scrolls with the list.

**10. Focus rings.** Resize the window to 1280x800. Tab to the rail's first
row. Pass: its whole focus ring shows, clear of the rail filter. Tab to the
last row. Pass: its whole ring shows, clear of the foot.

Resize to 420x900. Tab to the first row, then to the last row. Pass: each whole
ring shows inside the rail.

Scroll the rail until a middle row sits half hidden at its bottom edge. Tab
onto that row from the row before it. Pass: the rail scrolls the row into view,
and its whole ring shows.

Discard the draft from the process list and press Discard draft in the dialog.
