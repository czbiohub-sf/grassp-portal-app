import { expect, type Locator, type Page } from "@playwright/test";

export class DatasetsPage {
	readonly page: Page;
	readonly searchInput: Locator;
	readonly proteinSlider: Locator;
	readonly sampleSlider: Locator;
	readonly publicationYearFilter: Locator;
	readonly clearAllButton: Locator;
	readonly rows: Locator;
	readonly rowDetails: Locator;

	constructor(page: Page) {
		this.page = page;
		this.searchInput = page
			.getByTestId("dataset-search")
			.getByPlaceholder("Search datasets...");
		this.proteinSlider = page.getByTestId("protein-count-slider");
		this.sampleSlider = page.getByTestId("sample-count-slider");
		this.publicationYearFilter = page.getByTestId("publication-year-filter");
		this.clearAllButton = page.getByRole("button", {
			name: /clear all filters/i,
		});
		this.rows = page.getByTestId("dataset-row");
		this.rowDetails = page.getByTestId("dataset-row-details");
	}

	// Clicking the publication title (first cell) toggles the inline details panel.
	async toggleRowDetails(index = 0) {
		await this.rows.nth(index).locator("td").first().click();
	}

	async goto(search = "") {
		await this.page.goto(`/datasets${search}`);
		// Wait for hydration so click handlers are attached.
		await this.page.waitForLoadState("networkidle");
	}

	columnHeader(key: string) {
		return this.page.getByTestId(`column-header-${key}`);
	}

	async sortBy(key: string) {
		// Wait for any in-flight SSR refetch from a previous push to settle so the
		// click handler reads an up-to-date window.location.search.
		await this.page.waitForLoadState("networkidle").catch(() => {});
		// Use Playwright's primary click (re-queries the element at click time and
		// waits for stability) rather than evaluate(el => el.click()). The latter
		// captures the element reference early; if React reconciles the th between
		// locator resolution and evaluate, the click fires on a detached node and
		// no React handler runs. Click events bubble, so hitting a child still
		// triggers the th's onClick via React's event delegation.
		const before = this.page.url();
		await this.columnHeader(key).click();
		await this.page.waitForFunction((b) => window.location.href !== b, before, {
			timeout: 10000,
		});
	}

	async expectRowCount(count: number) {
		await expect(this.rows).toHaveCount(count);
	}
}
