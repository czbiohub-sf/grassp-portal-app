import { expect, test } from "@playwright/test";
import { DatasetsPage } from "./pages/datasets-page";

test.describe("dataset detail page", () => {
	test("renders publication metadata and download/explore buttons", async ({
		page,
	}) => {
		const datasetsPage = new DatasetsPage(page);
		await datasetsPage.goto();
		await datasetsPage.rows.first().waitFor();
		const datasetId = await datasetsPage.rows
			.first()
			.getAttribute("data-dataset-id");
		expect(datasetId).toBeTruthy();

		await page.goto(`/datasets/${datasetId}`);

		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		// SDS Button with href renders as <a>, so Download is a link.
		await expect(page.getByRole("link", { name: /download/i })).toBeVisible();
		await expect(page.getByRole("button", { name: /explore/i })).toBeVisible();
	});

	test("unknown dataset id renders NotFound", async ({ page }) => {
		await page.goto("/datasets/does-not-exist-xyz");
		await expect(page.getByText(/dataset not found/i)).toBeVisible();
	});
});
