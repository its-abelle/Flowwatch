import { test, expect } from "@playwright/test";
test("synthetic replay, evidence, review persistence, and shared-pool control", async ({
  page,
}) => {
  await page.goto("/?scenario=B");
  await page.getByRole("button", { name: "Replay scenario B" }).click();
  await expect(page.getByRole("status")).toContainText(
    "persisted in PostgreSQL",
  );
  await expect(
    page.getByRole("cell", { name: "4,800 demo USDC" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Review →" }).click();
  await expect(
    page.getByRole("heading", { name: "Shared funding detected" }),
  ).toBeVisible();
  await expect(page.locator(".evidence-table tbody tr")).toHaveCount(6);
  await page.getByRole("button", { name: /demo-B-sender-2/ }).click();
  await expect(page.locator(".selected-evidence")).toContainText(
    "fictional-customer-B-02",
  );
  await expect(page.locator(".selected-evidence")).toContainText("24 hours");
  await expect(
    page
      .locator(".selected-evidence")
      .getByRole("link", { name: /Inspect transfer/ }),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "Inspect current snapshot" }).click();
  await expect(page.locator(".receipt-panel")).toContainText(
    "Synthetic evidence",
  );
  await expect(page.locator(".receipt-panel pre")).not.toContainText(
    "fictional-customer",
  );
  await expect(
    page.getByRole("button", { name: "Download snapshot" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Publish evidence receipt" }),
  ).toBeDisabled();
  await page
    .getByLabel("Review reason")
    .fill("Fictional business context reviewed in browser test");
  await page.getByRole("button", { name: "Dismiss with reason" }).click();
  await expect(page.locator(".success")).toContainText("dismissed");
  await page.getByRole("link", { name: /Case inbox · Scenario B/ }).click();
  await page.getByRole("button", { name: "Replay scenario B" }).click();
  await page.getByRole("link", { name: "Review →" }).click();
  await expect(page.locator(".success")).toContainText(
    "Fictional business context",
  );
  await page.screenshot({
    path: "test-results/synthetic-case-evidence.png",
    fullPage: true,
  });
  await page.goto("/?scenario=D");
  await page.getByRole("button", { name: "Replay scenario D" }).click();
  await expect(
    page.getByRole("heading", { name: "No shared-wallet-funder cases" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "6 deposits excluded from common-funder candidates",
    }),
  ).toBeVisible();
  await page.goto("/genuine");
  await expect(
    page.getByRole("heading", { name: "Genuine DeFi evidence" }),
  ).toBeVisible();
  await expect(
    page.getByText("Public evidence only", { exact: true }),
  ).toBeVisible();
});

test("workspace navigation and layout fit a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?scenario=B");
  await expect(
    page.getByRole("heading", { name: "Deposit review" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Case inbox", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflows).toBe(false);
  await page
    .getByRole("link", { name: "Genuine DeFi evidence", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Genuine DeFi evidence", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});
