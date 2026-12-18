/** Ids the suite orchestrator (`scripts/e2e.ts`) and the flows share. Holds no import, so the orchestrator can load it. */

/** The draft whose stored body fails the shape check, so the studio opens its repair screen. */
export const E2E_REPAIR_PROCESS_ID = "proc_e2e_repair";

/** The label the malformed draft's body carries, and so its link in the process list. */
export const E2E_REPAIR_DRAFT_LABEL = "E2E repair";

/** A second malformed draft, so the flow that discards one leaves the repair flow its own. */
export const E2E_REPAIR_DISCARD_PROCESS_ID = "proc_e2e_repair_discard";

/** The discard fixture's label in the process list. */
export const E2E_REPAIR_DISCARD_DRAFT_LABEL = "E2E repair discard";
