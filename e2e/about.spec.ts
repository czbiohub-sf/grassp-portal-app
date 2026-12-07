import { expect, test } from "@playwright/test";

test("about page renders MDX content", async ({ page }) => {
	await page.goto("/about");
	await expect(
		page.getByRole("heading", { name: /how to cite/i }),
	).toBeVisible();
	await expect(page.getByRole("heading", { name: /team/i })).toBeVisible();
});
