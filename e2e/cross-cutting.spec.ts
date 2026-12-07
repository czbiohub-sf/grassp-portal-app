import { expect, test } from "@playwright/test";

test("unknown route renders 404 / NotFound", async ({ page }) => {
	const response = await page.goto("/this-route-does-not-exist");
	expect(response).not.toBeNull();
	await expect(page.getByText(/not found|404/i).first()).toBeVisible();
});

test("home page SSR returns content in initial HTML", async ({ page }) => {
	const response = await page.goto("/", { waitUntil: "commit" });
	const html = await response?.text();
	expect(html).toBeTruthy();
	expect(html?.toLowerCase()).toContain("<main");
});
