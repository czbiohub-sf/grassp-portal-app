import { expect, test } from "@playwright/test";

test("ecosystem page renders MDX content", async ({ page }) => {
	await page.goto("/ecosystem");
	await expect(page.getByRole("heading").first()).toBeVisible();
	await expect(page.locator("main, article, section").first()).toBeVisible();
});
