/**
 * The **password change at login** flow (`password-change-at-login`, design
 * D10). An account marked must-change signs in, meets the change step, chooses
 * a new password and reaches its area. A second sign-in with the new password
 * reaches the area with no step.
 *
 * The account is created through the admin API as the suite operator. The flow
 * starts with an empty storage state and never writes `e2e/.auth/state.json`.
 */
import { test, expect } from "./fixtures.js";

const OPERATOR_EMAIL = "e2e-operator@example.test";
const EMAIL = "must-change-flow@example.test";
/** 23 characters, off the common list, and no part of the account's email. */
const FIRST_PASSWORD = "ochre harbor 4821 quill";
const NEW_PASSWORD = "birch meadow 7305 ferry";

test.use({ storageState: { cookies: [], origins: [] } });

test("a marked account chooses a new password at login and signs in with it", async ({ page, request }) => {
  const operatorPassword = process.env.E2E_PASSWORD;
  if (!operatorPassword) throw new Error("E2E_PASSWORD is not set. Run `bun run e2e`, which creates the suite account.");

  const login = await request.post("/auth/login", { data: { email: OPERATOR_EMAIL, password: operatorPassword } });
  expect(login.ok()).toBe(true);
  const { token } = (await login.json()) as { token: string };
  const created = await request.post("/admin/users", {
    headers: { authorization: `Bearer ${token}` },
    data: { email: EMAIL, password: FIRST_PASSWORD, roles: ["employee"], mustChange: true },
  });
  expect(created.status()).toBe(201);

  const loginHeading = page.getByRole("heading", { name: "Log in" });
  const changeHeading = page.getByRole("heading", { name: "Choose a new password" });
  const accountMenu = page.getByRole("button", { name: "Account", exact: true });

  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(FIRST_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(changeHeading).toBeVisible();
  await expect(changeHeading).toBeFocused();
  await expect(page.getByText("Your administrator asks you to choose a new password.")).toBeVisible();

  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Repeat new password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Change password and sign in" }).click();

  await expect(changeHeading).toBeHidden();
  await expect(page).toHaveURL(/\/app/);
  await expect(accountMenu).toBeVisible();

  await accountMenu.click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await expect(loginHeading).toBeVisible();

  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/app/);
  await expect(accountMenu).toBeVisible();
  await expect(changeHeading).toHaveCount(0);
});
