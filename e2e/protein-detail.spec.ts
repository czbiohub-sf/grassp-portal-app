import { expect, test } from "@playwright/test";
import {
	SEC61B_ENSEMBL,
	SEC61B_GENE,
	SEC61B_UNIPROT,
} from "./fixtures/test-data";

test.describe("protein detail page", () => {
	test("renders SEC61B header and metadata", async ({ page }) => {
		await page.goto(`/proteins/${SEC61B_UNIPROT}`);
		await expect(
			page.getByRole("heading", { name: new RegExp(SEC61B_GENE) }),
		).toBeVisible();
		await expect(page.getByText("Homo sapiens").first()).toBeVisible();
	});

	test("external DB link-outs have correct hrefs", async ({ page }) => {
		await page.goto(`/proteins/${SEC61B_UNIPROT}`);

		const uniprotLink = page
			.getByRole("link", { name: SEC61B_UNIPROT })
			.first();
		await expect(uniprotLink).toHaveAttribute(
			"href",
			`https://www.uniprot.org/uniprotkb/${SEC61B_UNIPROT}`,
		);

		const stringLink = page.getByRole("link", { name: /STRING/ });
		await expect(stringLink).toHaveAttribute(
			"href",
			new RegExp(`string-db\\.org.*${SEC61B_UNIPROT}.*species=9606`),
		);

		const openCellLink = page.getByRole("link", { name: /OpenCell/ });
		await expect(openCellLink).toHaveAttribute(
			"href",
			`https://opencell.sf.czbiohub.org/gene/${SEC61B_ENSEMBL}`,
		);

		const hpaLink = page.getByRole("link", { name: /Human Protein Atlas/ });
		await expect(hpaLink).toHaveAttribute(
			"href",
			new RegExp(`proteinatlas\\.org/${SEC61B_ENSEMBL}`),
		);
	});

	test("unknown protein id renders not-found state", async ({ page }) => {
		await page.goto("/proteins/NOTAPROTEIN_XYZ");
		await expect(
			page.getByRole("heading", { name: /protein not found/i }),
		).toBeVisible();
	});
});
