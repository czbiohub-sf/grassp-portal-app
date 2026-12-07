import type { Locator, Page } from "@playwright/test";

export class ProteinsSearchPage {
	readonly page: Page;
	readonly searchBox: Locator;
	readonly searchInput: Locator;
	readonly suggestions: Locator;
	readonly searchButton: Locator;
	readonly loadMoreButton: Locator;

	constructor(page: Page) {
		this.page = page;
		this.searchBox = page.getByTestId("protein-search-box").first();
		this.searchInput = this.searchBox.getByRole("searchbox");
		this.suggestions = page.getByTestId("protein-suggestions");
		this.searchButton = page.getByRole("button", { name: /search protein/i });
		this.loadMoreButton = page.getByRole("button", { name: /load more/i });
	}

	async goto(search = "") {
		await this.page.goto(`/proteins/search${search}`);
		await this.page.waitForLoadState("networkidle");
	}

	async type(query: string) {
		await this.searchInput.fill(query);
	}

	async submit() {
		await this.searchInput.press("Enter");
	}
}
