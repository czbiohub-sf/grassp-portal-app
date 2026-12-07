import { expect, test } from "@playwright/test";
import { SEC61B_GENE, SEC61B_UNIPROT } from "./fixtures/test-data";
import { ProteinsSearchPage } from "./pages/proteins-search-page";

test.describe("proteins search page", () => {
	test("empty state without query", async ({ page }) => {
		const proteinsPage = new ProteinsSearchPage(page);
		await proteinsPage.goto();
		await expect(page.getByText(/enter a gene name/i)).toBeVisible();
	});

	test("typing shows suggestions dropdown with SEC61B", async ({ page }) => {
		const proteinsPage = new ProteinsSearchPage(page);
		await proteinsPage.goto();
		await proteinsPage.searchInput.click();
		await proteinsPage.searchInput.pressSequentially(SEC61B_GENE, {
			delay: 30,
		});
		await expect(proteinsPage.suggestions).toBeVisible({ timeout: 8000 });
		await expect(
			proteinsPage.suggestions.getByText(SEC61B_GENE).first(),
		).toBeVisible();
	});

	test("submitting search loads results page with ?q=", async ({ page }) => {
		const proteinsPage = new ProteinsSearchPage(page);
		await proteinsPage.goto(`?q=${SEC61B_GENE}`);
		await expect(page).toHaveURL(new RegExp(`q=${SEC61B_GENE}`));
		await expect(
			page.getByText(new RegExp(`results? for "${SEC61B_GENE}"`, "i")),
		).toBeVisible();
	});

	test("clicking a result navigates to /proteins/$id", async ({ page }) => {
		const proteinsPage = new ProteinsSearchPage(page);
		await proteinsPage.goto(`?q=${SEC61B_GENE}`);
		await page
			.getByRole("link", { name: new RegExp(SEC61B_UNIPROT) })
			.first()
			.click();
		await expect(page).toHaveURL(new RegExp(`/proteins/${SEC61B_UNIPROT}`));
	});
});
