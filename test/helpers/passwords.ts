// Passwords the default password policy admits: at least 15 code points, not on
// the common-password list, and free of any test email local part or display
// name word. Tests that write a password use these. A test that checks a
// refusal keeps its own value.
export const TEST_PASSWORD = "amber kettle orbit lantern";
/** A second distinct value, for tests that change a password. */
export const TEST_PASSWORD_2 = "granite velvet harbor quill";
