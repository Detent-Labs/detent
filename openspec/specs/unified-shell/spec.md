# unified-shell Specification

## Purpose
One browser package presents the whole installation at one address: one login,
one session, one build, with each audience's screens under its own URL prefix
and behind its own role gate. It owns what the four separate SPAs each used to
own a copy of, and it owns nothing an area's screens are responsible for.

## Requirements

### Requirement: One workspace package produces the whole frontend

`packages/web` SHALL be the only workspace package that produces a browser
bundle. It SHALL carry one `vite.config.ts`, one `index.html`, one `main.tsx`,
one routing module, one session module, one `LoginScreen` and one
`ErrorBoundary`.

Its source SHALL be laid out as `src/shell/` (routing, session, login, error
boundary, area navigation, chrome styles), `src/api/` (the API base, the client
error type, error-body parsing, authenticated fetch), `src/i18n/` (locale
selection and persistence) and `src/areas/<area>/`, one directory per area,
each holding that area's own screens, its own API route functions and its own
`types.ts`.

`packages/form-ui` SHALL stay a separate package.

#### Scenario: Exactly one package builds

- **WHEN** the workspace is inspected for packages that produce a browser bundle
- **THEN** `packages/web` is the only one, and no `packages/app`,
  `packages/admin`, `packages/studio` or `packages/reporting` exists

### Requirement: An area never imports from another area

No source file under `src/areas/<a>/` SHALL import from `src/areas/<b>/` for any
other area `<b>`. An area SHALL import only upward, from `src/shell/`,
`src/api/` or `src/i18n/`, or from a declared package dependency.

A test SHALL enforce this by scanning the source, not leave it to review.

#### Scenario: A cross-area import fails the suite

- **WHEN** a file under one area's directory imports from another area's
  directory
- **THEN** the boundary test fails and names the importing file

### Requirement: Every area lives under its own URL prefix

The URL scheme SHALL be `/login` for the login screen, `/profile` for the
profile page, and `/app/*`, `/admin/*`, `/studio/*`, `/reporting/*` for the
four areas.

`/login` and `/profile` name no area. The shell SHALL match each of them as a
whole first segment. It SHALL do so before it reads a first segment as an
area.

The shell SHALL split the first path segment off as the area. It SHALL pass
only the remainder to that area's own route matcher. It SHALL prepend the
same prefix to whatever that area's own path builder returns. An area's
route table therefore SHALL NOT know its own prefix.

An area path builder that returns `/` SHALL produce the bare prefix, with no
trailing slash.

#### Scenario: A deep area route round-trips

- **WHEN** the browser is at `/studio/processes/proc_x/migrate/1/2`
- **THEN** the shell resolves the area as `studio`, and that area's matcher
  receives `/processes/proc_x/migrate/1/2`
- **AND** building that same route again yields the original URL

#### Scenario: An area's own root has no trailing slash

- **WHEN** an area builds a route whose local path is `/`
- **THEN** the resulting URL is the bare prefix, such as `/studio`

#### Scenario: The profile path matches as a whole segment

- **WHEN** the browser is at `/profile`
- **THEN** the shell resolves the profile page
- **AND** a deeper path such as `/profile/settings` names no area and
  redirects to `/`

#### Scenario: An unknown prefix does not dead-end

- **WHEN** the browser is at a first segment that names no area, and names
  neither `login` nor `profile`
- **THEN** the shell redirects to `/`

### Requirement: Navigation can replace the current history entry

The shell's navigation SHALL support a mode that replaces the current
history entry instead of pushing a new one. A route can carry a
one-shot target and clear that target from its own address on read.
That clearing step SHALL use the replace mode.

Pushing in that case would leave the target's own URL as a live
history entry. A later Back would return to it, and re-trigger
whatever the target consumed. It would then push the cleared address
again, so Back could never reach the screen the navigation came from.

#### Scenario: A one-shot target clears without trapping Back

- **WHEN** a route carries a one-shot target, consumes it, and clears
  it from the address using the replace mode
- **THEN** the browser's Back control returns to the screen the
  navigation came from, not to the now-cleared target's own URL

### Requirement: The root path redirects by role, client-side

`/` SHALL resolve to the first area the signed-in actor may see, chosen
client-side. The engine SHALL NOT issue a redirect for it, because the engine
must not need to know its own outward address.

An actor with no session at `/` SHALL reach the login screen.

#### Scenario: An operator lands in the admin area

- **WHEN** an actor holding only `system:admin` opens `/`
- **THEN** the browser ends up under `/admin`, with no request to the engine for
  a redirect

#### Scenario: A participant lands in the app area

- **WHEN** an actor holding no reserved role opens `/`
- **THEN** the browser ends up under `/app`

### Requirement: One session carries the token, actor and roles

The shell SHALL persist one session under one storage key. It SHALL hold
the bearer token, the actor id, and the actor's roles. It SHALL also hold
the actor's `displayName` and `locale` once hydrated.

The token, actor id, and roles SHALL come from a session answer:
`{token, expiresAt, actor: {id, roles}}`. Both `POST /auth/login` and
`POST /account/password` send one.

The shell SHALL NOT
store the response's `expiresAt`. The shell SHALL hydrate `displayName` and
`locale` separately, with a call to `GET /account/me` made once a session
exists. Login SHALL NOT block on that call. The shell SHALL treat the
session as established as soon as the login response arrives. It SHALL
fill in `displayName`/`locale` when the hydration call resolves.

A stored session that carries neither `displayName` nor `locale` SHALL
stay valid. The shell SHALL hydrate the two missing fields on next use,
rather than discard the session as malformed.

The shell SHALL NOT track the token's expiry client-side, in storage or
otherwise. A `401` from any API call stays the sole signal that a session
has ended.

The shell SHALL NOT read the four previous per-package storage keys. The
shell SHALL provide no session migration.

#### Scenario: Logging in once reaches every permitted area

- **WHEN** an actor holding `system:admin` and `system:developer` logs in
  once
- **THEN** both `/admin` and `/studio` are reachable without logging in
  again

#### Scenario: A stored expiry gates nothing

- **WHEN** a persisted token is past the lifetime the login response's
  `expiresAt` named
- **THEN** the shell still uses the token, and the session ends only when
  an API call answers `401`

#### Scenario: The shell discards a malformed stored session

- **WHEN** the stored value is not parseable, or lacks the token, actor id
  or roles
- **THEN** the shell treats the actor as signed out

#### Scenario: A session hydrates its name and locale after login

- **WHEN** an actor logs in
- **THEN** the shell establishes the session at once from the login
  response
- **AND** it then calls `GET /account/me` and fills in `displayName` and
  `locale` once that call resolves

#### Scenario: A pre-existing session without a name or locale stays valid

- **WHEN** the shell loads a pre-existing stored session with no
  `displayName` or `locale`
- **THEN** the shell treats the actor as signed in, not malformed, and
  hydrates the missing fields on next use

### Requirement: Areas are gated by the same roles the HTTP layer enforces

The shell SHALL declare, in one place, the roles that reveal each area. The app
area needs only a session. The admin area needs `system:admin` or
`system:datalists`. The studio area needs `system:developer`, `system:author`
or `system:templates`. The reporting area needs `system:reports`.

The declaration SHALL carry a set of roles per area, and an actor holding any
one of them SHALL enter. The same declaration SHALL drive the area navigation,
the `/` redirect and the guard on a direct hit.

The admin area carries two roles because the data list screens live in it while
their maintainers must not hold `system:admin`. Area entry is therefore the
weaker gate, and each screen keeps its own role check. See the `admin-app`
capability.

The studio area carries three roles for the same reason. The templates screen
lives in it, and a template curator must not hold `system:developer`. The
authoring screens live in it too. An author must not hold `system:developer`
either, since that role also opens migration planning. Area entry is the weaker
gate there too, so the studio area declares a per-screen role map of its own.

This gating is rendering logic. It SHALL NOT be the only enforcement: the
engine still answers `403` to a direct API call.

#### Scenario: The shell refuses a direct hit on a forbidden area

- **WHEN** an actor holding neither `system:admin` nor `system:datalists`
  navigates directly to `/admin`
- **THEN** the shell shows an explanatory state rather than the admin screens

#### Scenario: The data list role opens the admin area

- **WHEN** an actor holding only `system:datalists` navigates to `/admin`
- **THEN** the shell enters the area rather than showing the explanatory state

#### Scenario: The template role opens the studio area

- **WHEN** an actor holding only `system:templates` navigates to `/studio`
- **THEN** the shell enters the area rather than showing the explanatory state

#### Scenario: The author role opens the studio area

- **WHEN** an actor holding only `system:author` navigates to `/studio`
- **THEN** the shell enters the area rather than showing the explanatory state

#### Scenario: The shell refuses a direct hit on the studio area

- **WHEN** an actor holding none of `system:developer`, `system:author` and
  `system:templates` navigates directly to `/studio`
- **THEN** the shell shows an explanatory state rather than the studio screens

#### Scenario: The server is still the enforcement point

- **WHEN** an actor without `system:admin` calls an admin route directly, past
  any browser
- **THEN** the engine answers `403`, unchanged by this capability

### Requirement: The area switcher shows only other permitted areas

The area switcher SHALL sit inside the account menu, beside the language
selector and logout, and SHALL list only the areas the signed-in actor may see
other than the current one. It SHALL be absent for an actor permitted exactly
one area.

The current location SHALL show in the URL prefix and the document title, not
as a label in the header.

#### Scenario: A participant sees no trace of the consolidation

- **WHEN** an actor permitted only the app area opens the account menu
- **THEN** no area switcher is present

#### Scenario: A two-area actor can switch

- **WHEN** an actor holding `system:admin` and `system:developer` is under
  `/admin` and opens the account menu
- **THEN** the switcher lists the studio area and not the admin area

### Requirement: The header names the signed-in actor

The shell header SHALL render the signed-in actor's identity as text
immediately to the left of the account button. The account button SHALL
keep its own label unchanged.

The shell SHALL source the text from the session's `displayName`. Where
`displayName` is unset, the shell SHALL fall back to the session's
`actorId`. Two cases leave `displayName` unset. One is a federated actor,
whose account carries no `displayName`. The other is the window between
login and the `GET /account/me` hydration call resolving.

The shell SHALL render a set `displayName` in the body type face. It SHALL
render an `actorId` fallback in the mono type face.

#### Scenario: A hydrated actor's name shows beside the account button

- **WHEN** the signed-in actor's session carries a `displayName`
- **THEN** the header shows that name to the left of the account button, in
  the body face

#### Scenario: A federated actor's id shows beside the account button

- **WHEN** the signed-in actor holds a federated account, so the session
  never carries a `displayName`
- **THEN** the header shows the actor's `actorId` to the left of the account
  button, in the mono face

#### Scenario: The pre-hydration window shows the actor id

- **WHEN** an actor has logged in and the `GET /account/me` hydration call
  has not yet resolved
- **THEN** the header shows the actor's `actorId` to the left of the account
  button
- **AND** the header switches to the hydrated `displayName` once hydration
  resolves

### Requirement: The header wraps at every width

The shell header SHALL wrap at every width and in every area. An item its
line cannot hold SHALL move to a further line. An item wider than a whole
line SHALL stay on one line. An area nav wider than the header therefore
still overflows it. In the studio, no header item SHALL clip. There the
header SHALL NOT push the page into a sideways scroll, down to a window 400px
wide.

The identity span beside the account button SHALL shorten to its 6rem floor
before the row breaks. Its text ends in an ellipsis once it shortens. Where
even the floor leaves too little room, the account group SHALL move to its
own line. There it keeps to the header's trailing edge, with the identity
span immediately left of the account button.

At 30rem and below, the register tab and the account group SHALL share the
first line. The area nav SHALL take a line of its own under them.

The header's muted background and its 2px divider SHALL span every line,
with the divider under the last one. A wrap SHALL NOT change the order in
which keyboard focus or a screen reader reaches the header's controls.

#### Scenario: A wide window keeps the header on one line

- **WHEN** an actor opens the studio in a window 1440px wide
- **THEN** the header holds one line
- **AND** the actor's name stands in full beside the account button

#### Scenario: The name shortens before the line breaks

- **WHEN** the actor `demo-superuser@example.test` opens the studio in a
  window 680px wide
- **THEN** the header still holds one line
- **AND** the actor's name ends in an ellipsis

#### Scenario: The account group moves to a second line

- **WHEN** the studio opens in a window 560px wide
- **THEN** the register tab and the area nav hold the first line
- **AND** the account group holds a second line, at the header's trailing
  edge
- **AND** no header item clips, and the page does not scroll sideways

#### Scenario: A phone window puts the nav under the account group

- **WHEN** the studio opens in a window 400px wide
- **THEN** the register tab and the account group share the first line
- **AND** the area nav holds the line under them
- **AND** the page does not scroll sideways because of the header

#### Scenario: A wrap keeps the focus order

- **WHEN** a keyboard user tabs through the header in a window 560px wide
- **THEN** focus reaches the area nav's buttons first and the account button
  last, the same order as at 1440px

### Requirement: The shell's screen slot can fill the window's remaining height

The shell SHALL lay out its chrome and the area screen below it as one
vertical stack. That stack is at least as tall as the window. The header
keeps its own height and never shrinks.

An area screen fills the height the header leaves only when that screen
asks for it. A screen that asks for nothing SHALL keep the height its own
content gives it. The page SHALL then scroll as it scrolls today. The
shell offers the height, and the screen decides.

#### Scenario: A screen that asks for no growth keeps what it shows today

- **WHEN** a screen of the app, admin or reporting area loads in a window
  taller than its content
- **THEN** the screen keeps its content height, its width and its
  centering, and empty space stays below it

#### Scenario: A screen that asks to grow reaches the bottom of the window

- **WHEN** a screen that asks to fill the remaining height loads in a
  window taller than its content
- **THEN** the screen's bottom edge is the window's bottom edge, and the
  header keeps its place and its height

### Requirement: Each area is its own lazily-loaded chunk

Each area's root component SHALL be loaded through a dynamic import, so the
build emits one chunk per area and a browser downloads only the areas it
visits.

#### Scenario: A participant does not download the Studio canvas

- **WHEN** a browser loads `/app` and visits no other area
- **THEN** the Studio area's chunk is not requested

### Requirement: The build assumes no fixed outward address

The build SHALL use a root-relative base and emit no absolute URL naming its
own origin, so a reverse proxy in front stays possible. Same-origin SHALL stay
the default API base, with `VITE_API_URL` overriding it for development against
a separately-hosted engine.

#### Scenario: The bundle works behind a proxy

- **WHEN** the built bundle is served from a web root behind a reverse proxy
- **THEN** its asset references and its API calls are relative to the serving
  origin, with no build-time origin baked in

### Requirement: The studio area gates each screen by role

The studio area SHALL declare a role map keyed by screen, in
`packages/web/src/areas/studio/routing.ts`. The map SHALL carry a set of roles
per screen. An actor holding any one of them SHALL reach that screen.

The admin area's map carries one role per screen, because its two roles
partition its screens cleanly. The studio area's two authoring roles do not
partition its screens, so its map carries a set.

The map SHALL admit `system:developer` and `system:author` to four screens.
Those four are the process list, the editor, the versions screen and the
player. The map SHALL put the migration screen and the tools screen behind
`system:developer` alone. The map SHALL put the templates screen behind
`system:templates`.

The map SHALL drive the area navigation and the guard on a direct hit. An actor
reaching a screen the map denies SHALL see an explanatory state rather than the
screen. That state SHALL name the roles that admit the screen.

The area's default route is the process list, which the map denies a curator.
The area SHALL therefore move an actor stranded on that default to the
templates screen. The admin area already does this for a maintainer stranded
on the instances list. Without the move, a curator meets a refusal as the
first screen after login. An author needs no such move, because the map admits
that role to the default route.

This gate exists because the area entry now admits three roles. Without the
map, a template curator would reach every authoring screen in the studio area.
An author would reach migration planning.

The map is rendering logic. The engine's role check on each studio route stays
the enforcement.

#### Scenario: A curator sees only the templates screen

- **WHEN** an actor holding only `system:templates` enters the studio area
- **THEN** the navigation offers the templates screen and none of the six others

#### Scenario: A curator lands on the templates screen, not on a refusal

- **WHEN** an actor holding only `system:templates` logs in and the shell
  sends them to the studio area
- **THEN** the templates screen renders
- **AND** the explanatory state for the process list does not render

#### Scenario: A curator cannot open an authoring screen directly

- **WHEN** an actor holding only `system:templates` navigates directly to the
  studio process list
- **THEN** the shell shows an explanatory state rather than the process list

#### Scenario: A developer keeps every authoring screen

- **WHEN** an actor holding only `system:developer` enters the studio area
- **THEN** the navigation offers all six existing screens

#### Scenario: A developer does not reach the templates screen

- **WHEN** an actor holding only `system:developer` navigates directly to the
  templates screen
- **THEN** the shell shows an explanatory state, while the process picker still
  reads `GET /templates` to seed a new process

#### Scenario: An author sees the four authoring screens

- **WHEN** an actor holding only `system:author` enters the studio area
- **THEN** the navigation offers the process list and the tools screen is absent

#### Scenario: An author lands on the process list

- **WHEN** an actor holding only `system:author` logs in and the shell sends
  them to the studio area
- **THEN** the process list renders and no explanatory state renders

#### Scenario: An author cannot open the migration screen directly

- **WHEN** an actor holding only `system:author` navigates directly to a
  migration screen or to the tools screen
- **THEN** the shell shows an explanatory state naming the missing role

#### Scenario: The server still enforces the studio routes

- **WHEN** an actor holding only `system:templates` calls a studio route the map
  hides, past any browser
- **THEN** the engine answers `403`

### Requirement: An area's router ships match, round-trip and half-match coverage

`CLAUDE.md` names an `/admin/*` route collision as one of three defects that
shipped past a green suite. Every area router in `packages/web` SHALL carry
the coverage `admin-routing.test.ts` already has.

A change that adds or edits a route SHALL extend that coverage.

#### Scenario: A new route matches and round-trips

- **WHEN** an area gains a route
- **THEN** a test asserts that the path matches the route
- **AND** a test asserts that the route round-trips through its path builder

#### Scenario: A deeper path does not half-match

- **WHEN** a request path runs deeper than a declared route
- **THEN** a test asserts the router falls back rather than half-matching

#### Scenario: Two prefixes do not collide

- **WHEN** an area declares two routes sharing a leading segment
- **THEN** a test asserts each path reaches its own route
- **AND** an area with no such pair carries no contrived case for it

<!-- antislop: allow synonym-rotation -->

### Requirement: The account menu links to a profile page

The account menu SHALL carry an entry to a dedicated profile page. The
page SHALL live under the shell, outside the four role-gated areas. Identity applies to every signed-in actor.

The page's path SHALL be `/profile`. It SHALL differ from the path of any
API route. The engine matches its route table before static serving. A page on an API route's path would answer a
browser navigation with JSON. The page calls `GET` and `PATCH /account/me`,
`GET /account/password-policy` and `POST /account/password`.

The shell SHALL present the page inside `Chrome`, so the account menu and
the area switcher stay reachable from it.

The page SHALL present the fields `GET /account/me` returns as read-only:
`email`, `roles`, `managerUserId`. It SHALL let the actor change
`displayName` and `locale` through `PATCH /account/me`.

For a federated actor, whose `GET /account/me` response carries
`editable: false`, the page SHALL present the actor's `id` and `roles`
and SHALL present no editable field.

#### Scenario: A signed-in actor opens the profile page from the account menu

- **WHEN** an actor holding any role opens the account menu and selects
  the profile entry
- **THEN** the shell navigates to the profile page
- **AND** the page presents that actor's `email`, `roles`,
  `managerUserId`, `displayName`, and `locale`

#### Scenario: A federated actor sees an identity-only profile page

- **WHEN** a federated actor, whose `GET /account/me` response carries
  `editable: false`, opens the profile page
- **THEN** the page presents that actor's `id` and `roles`
- **AND** the page presents no field the actor can change

### Requirement: The account menu dismisses via native light-dismiss

The header's account menu SHALL open on a click of its trigger button. It
SHALL dismiss on an outside pointer interaction or on the Escape key. Both
SHALL work through the browser's native popover light-dismiss behavior,
never a hand-written document listener.

A control nested inside the open menu keeps its own action. A pointer
interaction with that control SHALL NOT dismiss the menu first. Four
controls carry this rule: the language picker, an area-switcher entry,
the profile entry, and the logout button.

#### Scenario: A click outside the open menu closes it

- **WHEN** the account menu is open and the actor clicks anywhere outside
  the menu and its trigger button
- **THEN** the menu closes and no menu action runs

#### Scenario: Escape closes the open menu

- **WHEN** the account menu is open and the actor presses Escape
- **THEN** the menu closes and focus returns to the trigger button

#### Scenario: The language picker inside the menu stays usable

- **WHEN** the account menu is open and the actor changes the language
  picker's selection
- **THEN** the locale changes and the menu stays open for a further
  selection

#### Scenario: Selecting an area-switcher entry closes the menu and navigates

- **WHEN** the account menu is open and the actor clicks another permitted
  area's entry
- **AND** the open area asks for no confirmation or the actor confirms it
- **THEN** the menu closes and the shell navigates to that area

#### Scenario: Selecting the profile entry closes the menu and navigates

- **WHEN** the account menu is open and the actor clicks the profile
  entry
- **AND** the open area asks for no confirmation or the actor confirms it
- **THEN** the menu closes and the shell navigates to the profile page

#### Scenario: Selecting the logout entry closes the menu and signs out

- **WHEN** the account menu is open and the actor clicks the logout
  entry
- **AND** the open area asks for no confirmation or the actor confirms it
- **THEN** the menu closes and the shell signs the actor out

### Requirement: An area may hold the account menu's exits behind its own confirmation

Three handlers reach the header's `Chrome` from the root of the open area. They
serve the area entries, the profile entry and the logout entry. An area that
holds unsaved work MAY ask the actor to confirm first. Declining SHALL close the
menu and leave the actor in the area with the work untouched. The shell SHALL
NOT ask for the area. A `401` is no account menu exit, and it SHALL end the
session at once with no prompt.

#### Scenario: An area asks before the area switch

- **WHEN** the open area holds unsaved work and the actor selects another
  area in the account menu
- **THEN** the area asks for confirmation before the shell navigates
- **AND** declining leaves the actor in the open area

#### Scenario: An area asks before logout

- **WHEN** the open area holds unsaved work and the actor selects the logout
  entry
- **THEN** the area asks for confirmation before the shell signs the actor out

#### Scenario: Declining closes the menu

- **WHEN** the actor declines the confirmation of an area
- **THEN** the account menu stays closed and the actor stays in the area

#### Scenario: A 401 ends the session without a prompt

- **WHEN** an API call from an area that holds unsaved work answers 401
- **THEN** the shell signs the actor out and the login screen appears
- **AND** no confirmation appears

### Requirement: The account menu's language picker persists to the account when signed in

For a signed-in actor, changing the language picker in the account menu
SHALL call `PATCH /account/me` with the chosen `locale`. It SHALL still
write to `localStorage` as before. `localStorage` SHALL stay the source
before login. It SHALL stay the fallback if the account write fails.

#### Scenario: Changing the language picker while signed in updates the account

- **WHEN** a signed-in actor selects a different language in the account
  menu's picker
- **THEN** the shell calls `PATCH /account/me` with that locale
- **AND** the session's `locale` reflects the change

#### Scenario: Locale stays browser-only before login

- **WHEN** no session exists
- **THEN** the shell reads and writes the locale only through
  `localStorage`, and calls no account route

### Requirement: A hydrated account locale wins where the browser holds none

When hydration returns a `locale` and `localStorage` holds no `app.locale`
value, the shell SHALL adopt that locale as the active UI locale. It SHALL
write the adopted value to `localStorage`.

When `localStorage` already holds a supported `app.locale` value, hydration
SHALL leave it alone. A language chosen on this browser stays chosen.

#### Scenario: A new device adopts the account's locale

- **WHEN** an actor whose account holds `locale: "de"` signs in on a browser
  whose `localStorage` holds no `app.locale`
- **THEN** the interface switches to German, and `localStorage` holds `"de"`

#### Scenario: A language chosen on this browser survives hydration

- **WHEN** an actor whose account holds `locale: "de"` signs in on a browser
  whose `localStorage` already holds `"en"`
- **THEN** the interface stays English, and `localStorage` still holds `"en"`

### Requirement: The account menu shows the running build's version

The account menu SHALL show the build version as a bare mono-face line
below the Logout entry. A hairline rule SHALL separate the two. The line
SHALL carry no label. It SHALL show for every signed-in actor, regardless
of role.

The version string SHALL be `Major.Minor.Revision.BuildHash`, read from the
repository's `VERSION` file at `packages/web` build time. It stays fixed
for the life of that build. The line SHALL NOT carry `role="menuitem"`: it
names no action. It sits outside the menu's interactive semantics even
though it renders inside the same popup.

#### Scenario: Any signed-in actor sees the build version

- **WHEN** a signed-in actor holding any role opens the account menu
- **THEN** the menu shows a mono-face line below Logout carrying the
  build's `Major.Minor.Revision.BuildHash` string
- **AND** that line carries no `role="menuitem"`

#### Scenario: The version line survives a rebuild

- **WHEN** `packages/web` is rebuilt against a different `VERSION` file
- **THEN** the account menu's version line shows the new build's string

### Requirement: The header and register tab render from compiled styles

The shell header and its register tab SHALL render from compiled component
styles. Their rules SHALL leave `shell.css`. The compiled result SHALL match
the previous stylesheet declaration for declaration, apart from the wrap.
That covers the flex layout and gap, the divider border and the muted
background. It also covers the tab's monospace uppercase type, its accent
background and its clipped leading corner.

The header SHALL wrap at every width. The requirement "The header wraps at
every width" states where each item goes.

#### Scenario: The header keeps its look

- **WHEN** a browser renders the header after the migration
- **THEN** its computed `display`, gap, border, background and the tab's
  clip-path equal the values the deleted stylesheet declared

#### Scenario: The header wraps on a narrow viewport

- **WHEN** the viewport is narrower than the header's items at their
  narrowest
- **THEN** the header's items wrap onto more than one line

### Requirement: Global rules live beside the tokens, not among them

`tokens.css` SHALL carry no element selector and no universal selector. The
reset, the `:focus-visible` ring and the element defaults SHALL live in a
separate `global.css`. The shell SHALL import both once, from its entry
module, ahead of any area or form-ui stylesheet.

Shared control classes MAY stay in `tokens.css` until the phase that
migrates them. The `.btn` family has 209 call sites across every area, so it
does not move with the reset.

#### Scenario: A token file selects no element

- **WHEN** a contributor opens `tokens.css`
- **THEN** no rule there selects an element type or `*`

#### Scenario: The reset still applies

- **WHEN** any area renders
- **THEN** the universal `box-sizing` rule and the focus ring still apply

### Requirement: The account group and menu render from compiled styles

The shell's account group and its account menu SHALL render from compiled
component styles. Their rules SHALL leave `shell.css`. The compiled result
SHALL match the previous stylesheet declaration for declaration, with one
exception. The account group SHALL grow into its line's free room, in place
of a leading auto margin. The identity span SHALL contain its inline size,
grow, and align its text to the end.

The match covers the group's gap and alignment, the menu's position, spacing
and border, and each menu row's own layout.

The menu's open state SHALL compile from a StyleX conditional value keyed
on the native `:popover-open` pseudo-class. No hand-written rule SHALL
select on `:popover-open` after migration.

#### Scenario: The account group and menu keep their look

- **WHEN** a browser renders the account group and an open account menu
  after the migration
- **THEN** the group's gap and alignment equal the values the deleted
  stylesheet declared
- **AND** so do the menu's computed layout, spacing and border
- **AND** the group grows into its line's free room, in place of a leading
  auto margin

#### Scenario: The menu still opens and closes through the Popover API

- **WHEN** an actor triggers the account menu
- **THEN** it opens through the native Popover API, unchanged from before
  the migration
- **AND** its open-state layout renders correctly

### Requirement: The rest of shell.css renders from compiled styles

The remaining rules of `shell.css` SHALL render from compiled component
styles. Five things have them. One is the shared nav wrapper every area's
root component renders. The rest are the login screen, the error banner, the
error boundary fallback, and the profile page. The file `shell.css` SHALL
have no rule this migration covers.

The compiled result SHALL match the previous stylesheet declaration for
declaration, with one exception: the nav wrapper SHALL NOT grow.

The shared nav wrapper's class SHALL migrate at every call site together.
That includes the studio area's own root component. Deferring that one call
site would leave it with a literal class no compiled rule matches. Nothing
else in the studio needs to change to make that true.

#### Scenario: The nav wrapper keeps its look everywhere

- **WHEN** a browser renders any area's nav wrapper after the migration,
  studio's included
- **THEN** its computed gap and its 30rem order and basis equal the values
  the deleted stylesheet declared
- **AND** it takes none of the header's free room

#### Scenario: The login, error and profile screens keep their look

- **WHEN** a browser renders the login screen after the migration
- **THEN** its computed layout, spacing, color and border equal the
  values the deleted stylesheet declared
- **AND** the same holds for an error banner, the error boundary
  fallback, and the profile page

### Requirement: The shell's own full-page states cap their content column at 61rem

Every full-page state the shell itself renders SHALL center its content
in a column capped at 61rem. That is the same cap the app area uses.
This covers the login screen, the profile page, and the error boundary
fallback. It also covers the explanatory state shown when an actor's
roles deny the area or screen they reached.

#### Scenario: A wide viewport still keeps the column capped

<!-- WHEN/THEN content stays verbatim per task brief; the word count is inherent to enumerating all 4 protected full-page states. -->
<!-- antislop: allow sentence-length -->
- **WHEN** a participant opens the login screen, the profile page, the
  error boundary fallback, or an explanatory state, on a viewport wider
  than 61rem
- **THEN** the screen's content column renders at 61rem, centered in the
  available width

### Requirement: A session change in another tab ends this tab's session

The shell SHALL watch the stored session for changes another tab makes. A tab holding a session SHALL end it at once when the stored session disappears or names another actor. A new token for the same actor SHALL replace the held one, and the tab keeps its screen. The same token SHALL change nothing.

The shell SHALL NOT write a session to storage that it held before such a change. Ending the session is client-side only and calls no API route.

#### Scenario: A logout in one tab signs the other tab out

- **GIVEN** two tabs signed in with the same session
- **WHEN** the actor logs out in tab A
- **THEN** tab B shows its login screen without any action in tab B
- **AND** tab B writes no session to storage afterwards

#### Scenario: A foreign login in one tab signs the other tab out

- **GIVEN** tab B holds the session of actor X
- **WHEN** a login in tab A stores the session of actor Y
- **THEN** tab B shows its login screen
- **AND** the stored session stays the one of actor Y, even after tab B changes its language

#### Scenario: A rewrite of the same token changes nothing

- **WHEN** another tab stores the same token with a hydrated `displayName` or `locale`
- **THEN** this tab keeps its session and its screen

#### Scenario: A signed-out tab ignores a stored session

- **GIVEN** a tab that shows its login screen
- **WHEN** another tab stores a session
- **THEN** the login screen stays as it is

#### Scenario: A password change in one tab carries the other tab along

- **GIVEN** two tabs signed in with the same session of actor X
- **WHEN** actor X changes the password in tab A, which stores a new token
- **THEN** tab B keeps its screen and sends its next request with the new token

### Requirement: The login screen names a session that another tab ended

When another tab ends the session, the login screen SHALL show the line "Your session ended in another tab." The line SHALL come from the shell catalog in every shipped locale. Screen readers SHALL announce it as a status. It SHALL disappear when the actor logs in.

A logout the actor chooses in this tab SHALL NOT show the line.

#### Scenario: The line shows after the other tab ended the session

- **WHEN** another tab ends this tab's session
- **THEN** the login screen shows "Your session ended in another tab."

#### Scenario: A chosen logout shows no line

- **WHEN** the actor logs out in this tab
- **THEN** the login screen shows no such line

#### Scenario: The line goes with the next login

- **GIVEN** a login screen showing the line
- **WHEN** the actor logs in
- **THEN** the shell shows the area, and a later logout in this tab shows no line

### Requirement: A malformed address resolves to the area's default route

An address whose area path holds a malformed percent escape, such as `%E0%A4%A`, SHALL NOT throw while the shell renders. The `studio`, `admin`, `app` and `reporting` routers SHALL resolve such a path to their default route, as for an unknown path. The default routes are the process list, the instances list, the inbox and the process picker.

#### Scenario: A malformed escape in a studio address

- **WHEN** the address is `/studio/processes/%E0%A4%A/edit`
- **THEN** the studio area shows the process list
- **AND** its error boundary shows no fallback

#### Scenario: A malformed escape in an admin, app or reporting address

- **WHEN** the address is `/admin/instances/%E0%A4%A`, `/app/tasks/%E0%A4%A` or `/reporting/reports/%E0%A4%A`
- **THEN** the area shows its default screen: the instances list, the inbox or the process picker

#### Scenario: A valid escape still decodes

- **WHEN** an address holds a valid escape such as `%20`
- **THEN** the router decodes it as before

### Requirement: The login screen asks for a new password when the login requires one

When the login answers with `passwordChangeRequired: true`, the login screen
SHALL replace its form with a change step. The step SHALL name each reason in
one sentence and list the rules the current password breaks. It SHALL also
state the effective rules. It SHALL hold a new-password field and a repeat field.
A success SHALL sign the actor in with the session the change route answers.

The step SHALL keep the change token in memory alone, never in storage.

#### Scenario: The step names the reason

- **WHEN** an account carrying the must-change mark signs in
- **THEN** the screen shows the change step with the sentence for that reason,
  and focus sits on the step's heading

#### Scenario: A mismatched repeat sends nothing

- **WHEN** the two new-password fields differ, and the actor submits
- **THEN** the step names the mismatch and sends no request

#### Scenario: A refused password keeps the step open

- **WHEN** the change route answers `422` with type `password-policy`
- **THEN** the step lists each broken rule under the new-password field, and
  both fields keep their values

#### Scenario: An expired change token returns to the sign-in form

- **WHEN** the change route answers `401`
- **THEN** the screen shows the sign-in form with a line saying the time to
  choose a new password ran out

### Requirement: The profile page changes the account's own password

The profile page SHALL hold a password section for a local account, and none
for a federated one. It SHALL hold fields for the current password, the new
one and its repeat, with the effective rules from
`GET /account/password-policy`. Its submit control SHALL be secondary.

A success SHALL store the route's session, empty the three fields and
say the other sessions have ended. A wrong current password, a
policy refusal and a rate limit SHALL each present their own line.

#### Scenario: A holder changes the password on the profile page

- **WHEN** a local account submits its current password and an admitted new one
- **THEN** the page stores the new session, empties the fields, and says that
  the other sessions have ended

#### Scenario: A wrong current password keeps the session

- **WHEN** the route answers `422` with type `current-password`
- **THEN** the page names the wrong current password, and the actor stays
  signed in

#### Scenario: A federated account sees no password section

- **WHEN** an account with `editable: false` opens the profile page
- **THEN** the page shows no password section

### Requirement: The page states the interface language

The document's root element SHALL carry the interface language in its `lang`
attribute. That holds from the first rendered screen on, the login screen
included. When the interface language changes, the attribute SHALL change at
once, with no reload. Three paths change the language: the account menu's
picker, the profile page and an account locale adopted at hydration.

#### Scenario: A German interface marks the page German

- **WHEN** the interface language is `de` and any screen of any area shows
- **THEN** the document's root element carries `lang="de"`

#### Scenario: The picker changes the page language at once

- **WHEN** the interface language is `de` and the user picks English in the
  account menu
- **THEN** the document's root element carries `lang="en"` with no reload

#### Scenario: The profile page changes the page language at once

- **WHEN** the interface language is `en` and the user saves German as the
  language on the profile page
- **THEN** the document's root element carries `lang="de"` with no reload

#### Scenario: The login screen states the browser's language

- **WHEN** a browser whose language is German opens the login screen, and the
  browser has no stored language
- **THEN** the document's root element carries `lang="de"`

#### Scenario: An adopted account locale changes the page language

- **WHEN** the browser has no stored language and the account's stored locale
  is `de`
- **THEN** after hydration the document's root element carries `lang="de"`

### Requirement: The header keeps the interface language inside an area in another language

An area can state that its own text reads in a language other than the
interface language. The shell SHALL then mark the area with that language, and
mark its own header with the interface language.

#### Scenario: The header keeps the interface language

- **WHEN** the interface language is `de` and the open area states that its
  text reads in English
- **THEN** the register tab's and the account menu's nearest ancestor with a
  `lang` attribute is the header, and it carries `lang="de"`

#### Scenario: An area that states nothing keeps today's markup

- **WHEN** an area of the app, admin or reporting kind shows
- **THEN** neither the shell's frame nor its header carries a `lang` attribute

### Requirement: The shell renders a skip link to main content

`Chrome` SHALL render a skip link as the first focusable child inside `.shell`,
before `<header>`. Its text SHALL read `shell.skipToContent` from the shell
catalog in English and German. The link SHALL stay visually hidden off-screen at rest. It SHALL appear at the top-left on focus with AA contrast in light and dark schemes. Activating the link SHALL move focus to the screen's `<main>` landmark.

#### Scenario: First Tab press reveals the skip link in English

- **WHEN** a signed-in user opens any screen in English and presses Tab once
- **THEN** a visible "Skip to content" link appears at the top-left with AA contrast
- **AND** it stands before the header in DOM and focus order

#### Scenario: First Tab press reveals the skip link in German

- **WHEN** a signed-in user opens any screen in German and presses Tab once
- **THEN** a visible "Zum Inhalt springen" link appears at the top-left with AA contrast

#### Scenario: Activating the skip link focuses the main landmark

- **WHEN** the user activates the focused skip link
- **THEN** the open screen's `<main>` element gains `id="main-content"` if it has no `id`
- **AND** `<main>` gains `tabIndex=-1` if it has no `tabindex`
- **AND** keyboard focus moves to `<main>`

#### Scenario: An area in another language keeps the skip link in the interface language

- **WHEN** the interface language is `de` and the open area sets `contentLang="en"`
- **THEN** the skip link carries `lang="de"` and prints "Zum Inhalt springen"

### Requirement: Stale session writes never overwrite a rotated stored session

Before persisting a changed session from hydration, locale choice, or profile save, the shell SHALL read storage again. If storage is empty, names another actor, or carries another token, the shell SHALL skip the write. Fresh logins and same-tab password replacements still write directly to storage.

#### Scenario: A tab with an older token skips writing back to storage

- **GIVEN** storage already holds a newer token for the signed-in actor
- **WHEN** another tab still holding the older token picks a locale or finishes account hydration
- **THEN** the shell leaves the newer token in storage unchanged

#### Scenario: A tab skips writing after logout clears storage

- **GIVEN** storage has no session after a logout in another tab
- **WHEN** a stale tab finishes account hydration or saves a profile change
- **THEN** storage remains empty

#### Scenario: A matching stored session still receives writes

- **GIVEN** storage holds the same actor and token as the held session
- **WHEN** the actor changes locale or finishes account hydration
- **THEN** the shell writes the changed session to storage

### Requirement: The shell refreshes account roles on route change and HTTP 403

While signed in, the shell SHALL call `GET /account/me` on each route change. It SHALL also call it after an authenticated `403` response. Overlapping triggers for one token SHALL coalesce into a single request. When `roles`, `displayName`, or `locale` changes, the shell SHALL replace the session and persist it if held. Unchanged responses SHALL keep the existing session reference.

#### Scenario: Removing a role on the server refreshes shell access on route change

- **GIVEN** an operator removes `system:admin` from a signed-in actor on the server
- **WHEN** the actor navigates to another route
- **THEN** the shell refreshes `GET /account/me` and replaces the session's `roles`
- **AND** the account menu and route guard drop admin access without a reload

#### Scenario: An authenticated 403 triggers a role refresh

- **GIVEN** an operator removes a role from a signed-in actor on the server
- **WHEN** an authenticated API call answers `403`
- **THEN** the shell refreshes `GET /account/me` and replaces the session's `roles`

#### Scenario: Unchanged account responses cause no extra session write

- **GIVEN** a signed-in actor whose `roles`, `displayName`, and `locale` match `GET /account/me`
- **WHEN** the actor navigates to another route
- **THEN** the shell keeps the existing session reference and performs no storage write
