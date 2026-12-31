import { expect, test } from "@playwright/test";

test("public AUREN brand page renders without auth and has no horizontal overflow", async ({ page }) => {
  await page.goto("/brand");
  await expect(page.getByRole("heading", { name: /Built to disappear/i })).toBeVisible();
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
});

test("unauthenticated access to protected suite redirects to login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: /Sign in to Stockora/i })).toBeVisible();
});

test("full order lifecycle across Sales, Admin, and Warehouse roles", async ({ page }) => {
  test.skip(
    process.env.E2E_ENABLE_SEEDED_FLOW !== "true",
    "Set E2E_ENABLE_SEEDED_FLOW=true with a seeded disposable MongoDB replica set to execute full login lifecycle E2E.",
  );

  const demoPassword = process.env.DEMO_SEED_PASSWORD ?? "StockoraDemo!2026";

  // 1. Sales logs in, creates and submits an order
  await page.goto("/login");
  await page.getByLabel("Work email").fill("sales@auren.demo");
  await page.getByLabel("Password").fill(demoPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto("/orders/create");
  await page.locator("#order-customer").selectOption({ index: 1 });
  await page.locator("#order-warehouse").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Add" }).first().click();
  await page.getByRole("button", { name: "Create & submit order" }).click();
  await expect(page).toHaveURL(/\/orders\/[a-f0-9]{24}/);
  const orderUrl = page.url();

  // 2. Switch to Admin and approve
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Work email").fill("admin@auren.demo");
  await page.getByLabel("Password").fill(demoPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.goto(orderUrl);
  await page.getByRole("button", { name: /Approve/i }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Approve/i }).click();
  await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();

  // 3. Switch to Warehouse: pack, dispatch, deliver
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Work email").fill("warehouse@auren.demo");
  await page.getByLabel("Password").fill(demoPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.goto(orderUrl);
  await page.getByRole("button", { name: /Mark packed/i }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Mark packed/i }).click();
  await expect(page.getByText("Packed", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: /Dispatch order/i }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Dispatch order/i }).click();
  await expect(page.getByText("Dispatched", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: /Mark delivered/i }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Mark delivered/i }).click();
  await expect(page.getByText("Delivered", { exact: true }).first()).toBeVisible();
});
