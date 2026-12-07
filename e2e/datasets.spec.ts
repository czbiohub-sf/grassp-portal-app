import { expect, test } from "@playwright/test";
import { DatasetsPage } from "./pages/datasets-page";

test.describe("datasets page", () => {
	test("renders at least one row from real data", async ({ page }) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto();
		await expect(datasetsPage.rows.first()).toBeVisible();
		const count = await datasetsPage.rows.count();
		expect(count).toBeGreaterThan(0);
	});

	test("sort cycle updates URL: unsorted → asc → desc → unsorted", async ({
		page,
	}) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto();
		await datasetsPage.rows.first().waitFor();

		await datasetsPage.sortBy("publication_title");
		await expect(page).toHaveURL(/sortBy=publication_title.*sortDir=asc/);

		await datasetsPage.sortBy("publication_title");
		await expect(page).toHaveURL(/sortDir=desc/);

		await datasetsPage.sortBy("publication_title");
		await expect(page).not.toHaveURL(/sortBy/);
	});

	test("search input syncs to URL ?q=", async ({ page }) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto();
		await datasetsPage.rows.first().waitFor();

		// pressSequentially fires real keyboard events that React's onChange picks up.
		await datasetsPage.searchInput.click();
		await datasetsPage.searchInput.pressSequentially("HeLa", { delay: 30 });
		await expect(page).toHaveURL(/q=HeLa/, { timeout: 5000 });
	});

	test("clearing search removes ?q= from URL", async ({ page }) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto("?q=HeLa");
		await expect(datasetsPage.searchInput).toHaveValue("HeLa");

		await datasetsPage.searchInput.click();
		// Select all + delete to clear.
		await page.keyboard.press("ControlOrMeta+A");
		await page.keyboard.press("Delete");
		await expect(page).not.toHaveURL(/q=/, { timeout: 5000 });
	});

	test("clear all filters returns URL to /datasets", async ({ page }) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto("?publicationYear=%5B%222023%22%5D");
		await datasetsPage.rows.first().waitFor();

		await datasetsPage.clearAllButton.click();
		await expect(page).toHaveURL(/\/datasets$/);
	});

	test("direct URL with ?q= hydrates search input", async ({ page }) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto("?q=HeLa");
		await expect(datasetsPage.searchInput).toHaveValue("HeLa");
	});

	test("clicking publication title expands and collapses row details", async ({
		page,
	}) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto();
		await datasetsPage.rows.first().waitFor();

		await expect(datasetsPage.rowDetails).toHaveCount(0);

		await datasetsPage.toggleRowDetails(0);
		await expect(datasetsPage.rowDetails.first()).toBeVisible();

		await datasetsPage.toggleRowDetails(0);
		await expect(datasetsPage.rowDetails).toHaveCount(0);
	});

	test("explore button opens grasspviz in new tab", async ({
		page,
		context,
	}) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto();
		await datasetsPage.rows.first().waitFor();

		const popupPromise = context.waitForEvent("page", { timeout: 10000 });
		await datasetsPage.rows
			.first()
			.getByRole("button", { name: "Explore" })
			.click();
		const popup = await popupPromise;
		await expect(popup).toHaveURL(/grasspviz\.apps\.biohub\.org/);
		await popup.close();
	});
});
