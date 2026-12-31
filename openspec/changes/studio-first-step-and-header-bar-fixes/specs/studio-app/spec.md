# Spec Delta

## ADDED Requirements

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
