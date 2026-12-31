# Spec Delta

## ADDED Requirements

### Requirement: The publish reason sits on its own wrapping sub-row inside the header bar

`ProcessHeaderBar` SHALL render `PublishReasonLine` on its own sub-row inside the header bar below the actions row. It SHALL align to the trailing edge above the bottom border. Toggling the reason SHALL keep the `Publish` button at the same vertical and horizontal coordinates across narrow and wide viewports. The reason text SHALL wrap cleanly without causing horizontal overflow at 375px.

#### Scenario: Publish keeps its coordinates when a reason appears or clears

- **WHEN** a publish reason appears or clears at 320px, 375px, 420px, 760px to 900px, 1024px, or 1280px
- **THEN** the `Publish` button keeps its exact `top` and `left` position
- **AND** the action buttons stay aligned to the trailing edge

#### Scenario: The permission reason wraps at 375px without horizontal scroll

- **WHEN** a draft loads with `"Needs the publish permission for this process"` visible at a 375px viewport
- **THEN** `PublishReasonLine` wraps inside the header bar above its bottom border
- **AND** `document.documentElement.scrollWidth` stays less than or equal to `window.innerWidth`
