# Spec Delta

## ADDED Requirements

### Requirement: The literal-text scan covers the process list and Versions screens

The suite's literal-text scan SHALL check `ProcessesScreen.tsx` and `VersionsScreen.tsx` alongside the studio panel components. Any bare author-facing JSX text, conditional literal child, or caption attribute in either screen SHALL fail the suite. The failure SHALL name the file and offending text.

#### Scenario: ProcessesScreen and VersionsScreen pass the literal-text scan

- **WHEN** the full test suite runs the literal-text scan over `ProcessesScreen.tsx` and `VersionsScreen.tsx`
- **THEN** both files return zero findings

#### Scenario: A bare literal added to either screen fails the scan

- **WHEN** a developer introduces a bare author-facing JSX string in `ProcessesScreen.tsx` or `VersionsScreen.tsx`
- **THEN** the full test suite fails and names the file and offending text
