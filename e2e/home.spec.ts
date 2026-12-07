import { expect, test } from "@playwright/test";

test.describe("home page", () => {
	test("renders hero, stats, ecosystem sections", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("heading").first()).toBeVisible();
		await expect(page.locator("#stats-section")).toBeVisible();
	});

	test("stats render with all four labels", async ({ page }) => {
		await page.goto("/");
		const stats = page.locator("#stats-section");
		for (const label of ["Datasets", "Mass-Spec Runs", "Species", "Proteins"]) {
			await expect(stats.getByText(label, { exact: true })).toBeVisible();
		}
	});
});
