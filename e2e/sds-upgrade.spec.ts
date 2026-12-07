import { expect, test } from "@playwright/test";

test("mobile navigation starts closed and opens the selected page", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	const drawer = page.locator(".MuiDrawer-paper");
	await expect(drawer).not.toBeVisible();
	await page
		.getByRole("banner", { name: "Main navigation" })
		.getByRole("button")
		.click();
	await expect(drawer).toBeVisible();
	await drawer.getByRole("button", { name: "Datasets", exact: true }).click();
	await expect(page).toHaveURL(/\/datasets$/);
	await expect(drawer).not.toBeVisible();
});

test("theme switching survives a page reload", async ({ page, context }) => {
	await context.clearCookies();
	await page.emulateMedia({ colorScheme: "light" });
	await page.goto("/");
	const html = page.locator("html");
	const themeButton = page.getByRole("button", { name: /^Theme/ });
	await expect(html).not.toHaveClass(/\bdark\b/);
	await themeButton.click();
	await themeButton.click();
	await expect(html).toHaveClass(/\bdark\b/);
	await page.reload();
	await expect(html).toHaveClass(/\bdark\b/);
	await expect(page.locator("body")).toHaveCSS(
		"background-color",
		"rgb(16, 16, 16)",
	);
});
