## ADDED Requirements

### Requirement: The inputMapping editor reads the version the binding resolves

The page SHALL read the child's contract from the version the engine would
spawn. A `pinned` binding names its `pinnedVersion`. A `latest-at-spawn`
binding names the highest listed version whose `contractSignature` equals
`contractRef`. A `latest-at-spawn` binding that matches no version SHALL read
no version. The page SHALL read the version list once per process and each
body once per process and version.

#### Scenario: A latest-at-spawn binding reads the matching version

- **WHEN** a subprocess step calls "Credit check" with `latest-at-spawn`
- **AND** versions 3 and 4 carry the step's `contractRef`, and version 5 carries another signature
- **THEN** the editor reads the contract of version 4

#### Scenario: A latest-at-spawn binding that matches nothing reads nothing

- **WHEN** a subprocess step's `contractRef` equals no listed version's signature
- **THEN** the editor reads no version body
- **AND** "+ add" stays disabled

#### Scenario: A pinned binding reads its pinned version

- **WHEN** a subprocess step calls "Credit check" pinned at version 2
- **THEN** the editor reads the contract of version 2

### Requirement: A latest-at-spawn call says which version it calls

On a `latest-at-spawn` step, the section "Which process it calls" SHALL hold
one status line under the binding select. The line SHALL name the version the
binding resolves. It SHALL read one of five states: reading, failed, newest,
older, or none. A pinned binding SHALL show no status line. A process the
picker does not list SHALL show none either.

#### Scenario: The binding points at the newest version

- **WHEN** a step calls "Credit check" with `latest-at-spawn`, and its `contractRef` equals the signature of version 5, the newest
- **THEN** the line reads "Calls version 5, the newest version of “Credit check”."

#### Scenario: The binding points at an older version

- **WHEN** the step's `contractRef` equals the signature of version 3 alone, and version 5 is the newest
- **THEN** the line reads "Calls version 3 of “Credit check”. Version 5 changed what it takes in or gives back."

#### Scenario: The binding points at no version

- **WHEN** the step's `contractRef` equals no listed version's signature
- **THEN** the line reads "No version of “Credit check” takes in and gives back what this step expects."
- **AND** the line stands in the warning callout

#### Scenario: The version list is loading or failed

- **WHEN** the version list of "Credit check" is still loading
- **THEN** the line reads "Reading the versions of “Credit check”."
- **WHEN** that read fails
- **THEN** the line reads "The versions of “Credit check” could not load."

#### Scenario: A pinned binding shows no line

- **WHEN** a step calls "Credit check" pinned at version 2
- **THEN** the section shows no status line

### Requirement: Call the newest version moves the step onto the newest signature

While the line reads older or none, the section SHALL offer the command "Call
the newest version". It SHALL set `contractRef` to the newest version's
signature. In the same write it SHALL move each `child.data.<key>` read in the
step's path guards and `outputMapping` values. The new key is the one the
newest version gives the same field id. A comparison literal SHALL stay as
written.

#### Scenario: A renamed output key moves with the command

- **WHEN** the step binds version 3, whose output field `field_s` has the key `status`
- **AND** version 5, the newest, gives `field_s` the key `state`
- **AND** a path guard reads `child.data.status == "approved"`
- **AND** the author presses "Call the newest version"
- **THEN** the guard reads `child.data.state == "approved"`
- **AND** `contractRef` equals the signature of version 5

#### Scenario: Two swapped keys move at once

- **WHEN** version 5 swaps the keys `a` and `b` of two output fields of version 3
- **AND** a guard reads `child.data.a && !child.data.b`
- **AND** the author presses "Call the newest version"
- **THEN** the guard reads `child.data.b && !child.data.a`

#### Scenario: A choice literal stays as written

- **WHEN** version 5 renames the choice value `open` of an output field to `pending`
- **AND** a guard compares that field with `"open"`
- **AND** the author presses "Call the newest version"
- **THEN** the guard still compares with `"open"`

#### Scenario: The command waits for the newest body

- **WHEN** the line reads older and the newest version's body has not loaded
- **THEN** the command shows disabled

#### Scenario: The newest binding offers no command

- **WHEN** the line reads newest
- **THEN** the section offers no "Call the newest version" command

#### Scenario: An uncontracted newest version offers no command

- **WHEN** the newest version of the called process declares no `contract`
- **THEN** the section offers no "Call the newest version" command

### Requirement: The command says what it moved

After the command, one polite status region under it SHALL say what it moved.
The region SHALL count the expressions it changed. It SHALL add a sentence when
expressions still read a `child.data` key the newest version gives back under
no output field. Both counts SHALL come from the draft before the write. The
region SHALL clear when another step opens.

#### Scenario: Two expressions moved

- **WHEN** the command moves two expressions onto version 5
- **THEN** the region reads "This step now calls version 5. Updated 2 conditions."

#### Scenario: Nothing needed to move

- **WHEN** the command adopts version 5 from version 3, and no read names a renamed key
- **THEN** the region reads "This step now calls version 5. No condition needed a change."

#### Scenario: An adoption from no version maps no key

- **WHEN** the line read none and the author presses the command
- **THEN** the region reads "This step now calls version 5."

#### Scenario: A read the newest version does not give back

- **WHEN** after the command one guard still reads a key no output field of version 5 holds
- **THEN** the region adds "1 condition reads a value version 5 does not give back."

### Requirement: The contract signature stands in the section's Developer view

The section SHALL hold its own Developer view, last in its fieldset and
closed on open. The view SHALL hold the `contractRef` input, captioned
"Contract signature", in the mono face. The input SHALL stay editable. No
other control in the section SHALL print the signature.

#### Scenario: The binding row prints no hash

- **WHEN** an author opens a `latest-at-spawn` step's section "Which process it calls"
- **THEN** no control outside the Developer view prints the `contractRef` value
- **AND** the Developer view stands closed

#### Scenario: A typed signature changes the binding

- **WHEN** the author opens the Developer view and types a signature into "Contract signature"
- **THEN** the step's `contractRef` holds the typed text
- **AND** the status line reads the version that signature resolves

### Requirement: A binding switch keeps the version the step reads

A switch from pinned to `latest-at-spawn` SHALL write the pinned version's
contract signature as `contractRef`. It SHALL write `""` while the version
list is not ready or that version declares no contract. A switch from
`latest-at-spawn` to pinned SHALL write the version the binding resolves as
`pinnedVersion`. It SHALL write the newest listed version when none resolves,
and 1 while the list is not ready.

#### Scenario: Pinned to latest-at-spawn takes the pinned signature

- **WHEN** a step pinned at version 3 switches to `latest-at-spawn`
- **THEN** `contractRef` equals the signature of version 3

#### Scenario: Latest-at-spawn to pinned takes the resolved version

- **WHEN** a `latest-at-spawn` step whose binding resolves version 4 switches to pinned
- **THEN** `pinnedVersion` is 4

## REMOVED Requirements

### Requirement: The inputMapping editor reads the child's contract from the bound version

**Reason**: For `latest-at-spawn` it named the newest listed version. The
engine spawns the newest version whose contract signature matches. The
studio now reads that version.

**Migration**: "The inputMapping editor reads the version the binding
resolves" replaces it. A pinned binding reads as before.
