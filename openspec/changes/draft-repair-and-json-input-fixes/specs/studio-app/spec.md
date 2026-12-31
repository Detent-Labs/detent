## ADDED Requirements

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
