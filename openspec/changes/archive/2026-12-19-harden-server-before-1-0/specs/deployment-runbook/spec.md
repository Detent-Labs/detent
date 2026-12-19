## ADDED Requirements

### Requirement: The runbook states that a tenant's engine processes may start together

The runbook SHALL state that a tenant may run more than one engine process
against one database. It SHALL state that those processes may start together.
That holds on a new database and after an upgrade, since the schema step takes
a lock.

#### Scenario: An operator starts three replicas on a new database

- **WHEN** an operator reads the runbook before a first start with three
  processes
- **THEN** the runbook lets them start all three at once
- **AND** it says the schema step runs in one process at a time

#### Scenario: An operator plans a second replica

- **WHEN** an operator reads the runbook before starting a second engine
  process for one tenant
- **THEN** the runbook states that a tenant may run more than one process

### Requirement: The runbook names the state an engine process keeps in memory

The runbook SHALL name every piece of state an engine process keeps only in its
own memory. For each piece it SHALL say what a second process and a restart do
to it.

A change that adds such state SHALL add its entry in the same commit. A change
that moves such state into the database SHALL remove its entry there.

#### Scenario: The login windows count as no in-memory state

- **WHEN** an operator reads the runbook before starting a second engine
  process for one tenant
- **THEN** it names no login rate-limit window as state a process keeps
- **AND** the windows live in the tenant's database
- **AND** neither a second process nor a restart moves a login threshold

#### Scenario: The state moves into the database

- **WHEN** a change moves the login rate-limit windows into the database
- **THEN** the same commit removes their entry from the runbook

## REMOVED Requirements

### Requirement: The runbook states how many engine processes a tenant may run

**Reason**: Its rule "start one process first" existed because the schema step took no lock. The owner decided on 2026-09-23 to add that lock (`decide-security-findings-before-1-0`). The lock retires the rule.

**Migration**: None for an operator. Two successors take its place. "The runbook states that a tenant's engine processes may start together" carries the start rule. "The runbook names the state an engine process keeps in memory" keeps the rule about in-memory state.
