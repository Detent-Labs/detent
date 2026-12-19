## ADDED Requirements

### Requirement: Concurrent schema runs on one database run one after the other

`initSchema` SHALL hold a database advisory lock for its whole run. A second
run against the same database SHALL wait for that lock, then find the schema
in place. Two engine processes that start together therefore SHALL both reach
ready, with no failed statement.

#### Scenario: Two runs at once both succeed

- **WHEN** two `initSchema` runs start at once against an empty database
- **THEN** both complete without an error, and the database holds the whole
  schema

#### Scenario: A run waits while another holds the lock

- **WHEN** a connection holds the schema lock, and `initSchema` starts
- **THEN** the run stays pending until that connection releases the lock

### Requirement: The schema lock ends with its session and binds one database

The schema lock SHALL be a session lock on one reserved connection. The run
SHALL release it when it ends or fails. A process that dies mid-run SHALL
release it with its session.

The lock SHALL bind one database alone, so each tenant database locks on its
own.

#### Scenario: A failed run releases the lock

- **WHEN** an `initSchema` run fails partway
- **THEN** the next run against that database acquires the lock and proceeds

#### Scenario: A run against another database does not wait

- **WHEN** a connection to another database on the same cluster holds the
  schema lock's key
- **THEN** an `initSchema` run against the engine's database proceeds without
  waiting
