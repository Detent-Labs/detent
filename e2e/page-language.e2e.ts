/**
 * The **page language** flows (`unified-shell`, `studio-app`, `spa-accessibility`): the root
 * `<html lang>` follows the interface language, and the studio's English text, its dialogs
 * included, sits under `lang="en"` while the header and account menu follow the interface.
 *
 * Flows that change a language use their own accounts, created through the admin API, so the
 * suite operator's stored language stays untouched. The studio flows reuse the operator's
 * saved session and write nothing.
 */
import type { Locator, Page, Route } from "@playwright/test";
import { test, expect } from "./fixtures.js";

const OPERATOR_EMAIL = "e2e-operator@example.test";
const PASSWORD = "ochre harbor 4821 quill";
const DRAFT_NAME = "E2E draft";

/** The nearest ancestor-or-self `lang` of an element. */
function nearestLang(target: Locator): Promise<string | null | undefined> {
  return target.evaluate((el) => el.closest("[lang]")?.getAttribute("lang"));
}

/** The nearest ancestor-or-self carrying a `lang`: its value and its tag name. */
function nearestLangOwner(target: Locator): Promise<{ lang: string | null | undefined; tag: string | undefined }> {
  return target.evaluate((el) => {
    const owner = el.closest("[lang]");
    return { lang: owner?.getAttribute("lang"), tag: owner?.tagName };
  });
}

/** Creates an employee account through the admin API and returns its email. */
async function createAccount(request: Page["request"], tag: string): Promise<string> {
  const operatorPassword = process.env.E2E_PASSWORD;
  if (!operatorPassword) throw new Error("E2E_PASSWORD is not set. Run `bun run e2e`, which creates the suite account.");
  const login = await request.post("/auth/login", { data: { email: OPERATOR_EMAIL, password: operatorPassword } });
  expect(login.ok()).toBe(true);
  const { token } = (await login.json()) as { token: string };
  const email = `page-language-${tag}@example.test`;
  const created = await request.post("/admin/users", {
    headers: { authorization: `Bearer ${token}` },
    data: { email, password: PASSWORD, roles: ["employee"] },
  });
  expect(created.status()).toBe(201);
  return email;
}

/** Signs in on the login screen, whose labels follow `labels`. */
async function signIn(page: Page, email: string, labels: { email: string; password: string; submit: string }): Promise<void> {
  await page.getByLabel(labels.email).fill(email);
  await page.getByLabel(labels.password).fill(PASSWORD);
  await page.getByRole("button", { name: labels.submit }).click();
  await expect(page).toHaveURL(/\/app/);
}

const GERMAN_LOGIN = { email: "E-Mail", password: "Passwort", submit: "Anmelden" };
const ENGLISH_LOGIN = { email: "Email", password: "Password", submit: "Log in" };

test.describe("signed out and signed in with no saved session", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.describe("a German browser", () => {
    test.use({ locale: "de-DE" });

    test("the login screen sets the root language before sign-in", async ({ page }) => {
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "de");
    });

    test("a switch in the account menu changes the root language with no reload", async ({ page, request }) => {
      const email = await createAccount(request, "menu");
      // Stored on the first load only, so the switch below survives any later navigation.
      await page.addInitScript(() => {
        if (localStorage.getItem("app.locale") === null) localStorage.setItem("app.locale", "de");
      });
      await page.goto("/login");
      await signIn(page, email, GERMAN_LOGIN);
      await expect(page.locator("html")).toHaveAttribute("lang", "de");

      // A reload builds a new root element, so the marker proves none happened.
      await page.locator("html").evaluate((root) => root.setAttribute("data-no-reload", ""));
      await page.getByRole("button", { name: "Konto", exact: true }).click();
      // The label's text includes the options, so an exact label match finds nothing.
      await page.getByRole("menu").getByRole("combobox").selectOption("en");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator("html")).toHaveAttribute("data-no-reload", "");
    });
  });

  test.describe("an English browser", () => {
    test.use({ locale: "en-US" });

    test("a language saved on the profile page sets the root language with no reload", async ({ page, request }) => {
      const email = await createAccount(request, "profile");
      await page.goto("/login");
      await signIn(page, email, ENGLISH_LOGIN);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");

      await page.getByRole("button", { name: "Account", exact: true }).click();
      await page.getByRole("menuitem", { name: "Your profile", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
      // A reload builds a new root element, so the marker proves none happened.
      await page.locator("html").evaluate((root) => root.setAttribute("data-no-reload", ""));
      await page.getByLabel("Language", { exact: true }).selectOption("de");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.locator("html")).toHaveAttribute("lang", "de");
      await expect(page.locator("html")).toHaveAttribute("data-no-reload", "");
    });

    test("an account's stored language sets the root language once hydration resolves", async ({ page, request }) => {
      const email = await createAccount(request, "hydrate");
      const login = await request.post("/auth/login", { data: { email, password: PASSWORD } });
      expect(login.ok()).toBe(true);
      const { token } = (await login.json()) as { token: string };
      const patched = await request.patch("/account/me", { headers: { authorization: `Bearer ${token}` }, data: { locale: "de" } });
      expect(patched.ok()).toBe(true);

      await page.goto("/login");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await signIn(page, email, ENGLISH_LOGIN);
      await expect(page.locator("html")).toHaveAttribute("lang", "de");
    });
  });
});

test.describe("the studio under a German interface", () => {
  test.use({ locale: "de-DE" });

  /** The operator's saved session, with the interface forced to German on the first load. */
  async function openStudio(page: Page): Promise<void> {
    await page.addInitScript(() => {
      localStorage.setItem("app.locale", "de");
    });
    await page.goto("/studio");
    await expect(page.getByRole("link", { name: DRAFT_NAME, exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
  }

  test("the screen and nav read English while the header and account menu read German", async ({ page }) => {
    await openStudio(page);
    expect(await nearestLang(page.getByRole("link", { name: DRAFT_NAME, exact: true }))).toBe("en");

    const nav = page
      .getByRole("navigation")
      .filter({ has: page.getByRole("button", { name: "Processes", exact: true }) })
      .filter({ has: page.getByRole("button", { name: "Tools", exact: true }) });
    await expect(nav).toBeVisible();
    expect(await nearestLang(nav)).toBe("en");

    // The register tab and the account menu answer to the header, which carries the interface language.
    const header = page.locator("header").first();
    await expect(header).toHaveAttribute("lang", "de");
    const tab = header.getByText("Studio", { exact: true });
    expect(await nearestLangOwner(tab)).toEqual({ lang: "de", tag: "HEADER" });
    await page.getByRole("button", { name: "Konto", exact: true }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    expect(await nearestLangOwner(menu)).toEqual({ lang: "de", tag: "HEADER" });
  });

  test("a studio dialog reads English", async ({ page }) => {
    // A draft saves itself. The stub keeps the suite's draft as it was.
    await page.route("**/drafts/*", async (route: Route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      const sent = route.request().postDataJSON() as { body: unknown; layout: unknown; revision: number };
      await route.fulfill({ json: { body: sent.body, layout: sent.layout, revision: sent.revision + 1 } });
    });
    await openStudio(page);
    await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Publish this draft" });
    await expect(dialog).toBeVisible();
    expect(await nearestLang(dialog)).toBe("en");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
