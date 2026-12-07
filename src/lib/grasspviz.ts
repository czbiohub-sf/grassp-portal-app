// Builders for grasspViz "Explore" links. grasspViz highlights a protein by
// gene symbol when available (it resolves the symbol against the h5ad's own
// `gene_symbol` column, so it's guaranteed to match), falling back to the
// precise UniProt id (the var index) otherwise.

export const GRASSPVIZ_BASE = "https://grasspviz.apps.biohub.org/";

function buildUrl(
	dataset: string,
	uniprotId: string,
	geneSymbol?: string | null,
): string {
	const params = new URLSearchParams(
		geneSymbol
			? { dataset, id_type: "gene_symbol", highlight_protein: geneSymbol }
			: { dataset, id_type: "index", highlight_protein: uniprotId },
	);
	return `${GRASSPVIZ_BASE}?${params.toString()}`;
}

/** Link into a regular dataset (dataset param is `${docId}.h5ad`). */
export function grasspvizUrlForDataset(
	datasetDocId: string,
	uniprotId: string,
	geneSymbol?: string | null,
): string {
	return buildUrl(`${datasetDocId}.h5ad`, uniprotId, geneSymbol);
}

/** Link into an integrated map (dataset param comes from the map config). */
export function grasspvizUrlForMap(map: {
	grasspviz_dataset: string;
	gene_symbol: string | null;
	uniprot_id: string;
	color_by: string;
}): string {
	const url = new URL(
		buildUrl(map.grasspviz_dataset, map.uniprot_id, map.gene_symbol),
	);
	url.searchParams.set("color_by", map.color_by);
	return url.toString();
}

/**
 * Link into an integrated map without targeting a protein — the map's own page
 * sends people to the whole map, coloured by one of its annotations.
 */
export function grasspvizUrlForMapDataset(
	dataset: string,
	colorBy?: string,
): string {
	const params = new URLSearchParams({ dataset });
	if (colorBy) params.set("color_by", colorBy);
	return `${GRASSPVIZ_BASE}?${params.toString()}`;
}
