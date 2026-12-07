// Integrated ("special") maps — per-organism consensus maps built by integrating
// every unperturbed map of that organism, e.g. the pan-human consensus map.
// Per-protein annotations live in the `integrated_maps` collection; these are the
// map-level roll-ups the map's own page shows.

export interface IntegratedMapVocabularyStats {
	key: string;
	label: string;
	// Distinct terms this vocabulary actually resolves to across the map.
	compartmentCount: number;
	// Proteins the vocabulary assigns a term to (a protein can go unlabelled in a
	// fine vocabulary while still carrying a coarse call).
	proteinCount: number;
}

export interface IntegratedMapStats {
	mapId: string;
	organismAdjective: string;
	organismName: string;
	// grasspViz dataset param + the obs column it colours by, for the explore link.
	grasspvizDataset: string;
	defaultColorBy: string;
	// Proteins covered by the map's default (coarse) annotation.
	proteinCount: number;
	// Every protein in the map file, including those without a default annotation;
	// null until the importer has recorded it.
	mapProteinCount: number | null;
	vocabularies: IntegratedMapVocabularyStats[];
}
