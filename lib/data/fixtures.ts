/**
 * Typed fixtures used when `USE_DB_FIXTURES=true`. Returned by the lib/data
 * helpers in place of MongoDB queries — gates the entire data layer behind
 * an env flag so CI / dev can run end-to-end without a real database.
 *
 * Every export is typed against the same interfaces the real data layer
 * returns (src/types/datasets.ts, src/types/proteins.ts). If the import
 * pipeline reshapes a field, the fixture file stops compiling and the e2e
 * suite surfaces the drift immediately.
 */

import type {
	DatasetDetailsItem,
	DatasetListItem,
	FilterOptions,
} from "@/types/datasets";
import type { IntegratedMapStats } from "@/types/maps";
import type {
	AnnotationStats,
	DatasetWithProteinInfo,
	IntegratedMapAnnotation,
	ProteinDocument,
	ProteinSearchResponse,
} from "@/types/proteins";
import type { PortalStats } from "./portal-stats";
import type { ProteinDetailData } from "./proteins";

export const USE_FIXTURES = process.env.USE_DB_FIXTURES === "true";

// ---------------------------------------------------------------------------
// Datasets
// ---------------------------------------------------------------------------

const FIXTURE_DATASET_DETAILS_RECORD: Record<string, DatasetDetailsItem> = {
	Itzhak_2016_HeLa: {
		_id: "Itzhak_2016_HeLa",
		protein_count: 5247,
		sample_count: 30,
		publication_title:
			"Global, quantitative and dynamic mapping of protein subcellular localization in HeLa cells",
		publication_authors: "Itzhak DN, Tyanova S, Cox J, Borner GHH",
		publication_date: "2016-06-09T00:00:00.000Z",
		publication_journal: "eLife",
		publication_doi: "https://doi.org/10.7554/eLife.16950",
		uniqueValues: {
			cell_type: ["epithelial cell"],
			tissue: ["cervix"],
			disease: ["adenocarcinoma"],
			subcellular_enrichment_strategy: ["differential centrifugation"],
			organism: ["Homo sapiens"],
			tissue_type: ["cell line"],
			sex: ["female"],
			development_stage: ["adult"],
		},
	},
	Schessner_2023_HELA_BafA: {
		_id: "Schessner_2023_HELA_BafA",
		protein_count: 6300,
		sample_count: 18,
		publication_title:
			"Spatial proteomics of HeLa cells under Bafilomycin A1 treatment",
		publication_authors: "Schessner JP, Borner GHH",
		publication_date: "2023-04-15T00:00:00.000Z",
		publication_journal: "Molecular Systems Biology",
		publication_doi: "https://doi.org/10.15252/msb.202311395",
		uniqueValues: {
			cell_type: ["epithelial cell"],
			tissue: ["cervix"],
			disease: ["adenocarcinoma"],
			subcellular_enrichment_strategy: ["differential centrifugation"],
			organism: ["Homo sapiens"],
			tissue_type: ["cell line"],
			sex: ["female"],
			development_stage: ["adult"],
		},
	},
	Andreyev_2010_RAW264_7_WT: {
		_id: "Andreyev_2010_RAW264_7_WT",
		protein_count: 1575,
		sample_count: 6,
		publication_title: "Subcellular organelle proteomics of mouse macrophages",
		publication_authors: "Andreyev AY, Shen Z, Guan Z, et al.",
		publication_date: "2010-01-01T00:00:00.000Z",
		publication_journal: "Molecular & Cellular Proteomics",
		publication_doi: "https://doi.org/10.1074/mcp.M900432-MCP200",
		uniqueValues: {
			cell_type: ["macrophage"],
			tissue: ["blood"],
			subcellular_enrichment_strategy: ["differential centrifugation"],
			organism: ["Mus musculus"],
			tissue_type: ["cell line"],
			sex: ["male"],
			development_stage: ["adult"],
		},
	},
};

// Sample-derived list fields that the `fetchDatasets` projection flattens but
// the detail query (uniqueValues) doesn't surface — notably the {name, id}
// cell-line pairs. Keyed by dataset id and merged into the list item below.
const FIXTURE_LIST_EXTRAS: Record<string, Partial<DatasetListItem>> = {
	Itzhak_2016_HeLa: {
		tissue: ["cervix"],
		tissue_general: ["uterus"],
		cell_line: [{ name: "HeLa", id: "CVCL_0030" }],
		cell_type: ["epithelial cell"],
		sex: ["female"],
		development_stage: ["adult"],
		system: ["reproductive system"],
		mass_spec_method: ["DDA"],
		disease: ["adenocarcinoma"],
	},
	Schessner_2023_HELA_BafA: {
		tissue: ["cervix"],
		tissue_general: ["uterus"],
		cell_line: [{ name: "HeLa", id: "CVCL_0030" }],
		cell_type: ["epithelial cell"],
		sex: ["female"],
		development_stage: ["adult"],
		system: ["reproductive system"],
		mass_spec_method: ["DIA"],
		disease: ["adenocarcinoma"],
		experimental_perturbation: ["Bafilomycin A1"],
	},
	Andreyev_2010_RAW264_7_WT: {
		tissue: ["blood"],
		tissue_general: ["blood"],
		cell_line: [{ name: "RAW 264.7", id: "CVCL_0493" }],
		cell_type: ["macrophage"],
		sex: ["male"],
		development_stage: ["adult"],
		system: ["immune system"],
		mass_spec_method: ["DDA"],
	},
};

const detailsToListItem = (d: DatasetDetailsItem): DatasetListItem => ({
	_id: d._id,
	protein_count: d.protein_count,
	sample_count: d.sample_count,
	publication_title: d.publication_title,
	publication_authors: d.publication_authors,
	publication_date: d.publication_date,
	publication_journal: d.publication_journal,
	publication_doi: d.publication_doi,
	organism: d.uniqueValues.organism?.join(", "),
	enrichment_strategy:
		d.uniqueValues.subcellular_enrichment_strategy?.join(", "),
	...FIXTURE_LIST_EXTRAS[d._id],
});

export const FIXTURE_DATASETS_LIST: DatasetListItem[] = Object.values(
	FIXTURE_DATASET_DETAILS_RECORD,
).map(detailsToListItem);

export function fixtureDatasetById(id: string): DatasetDetailsItem | null {
	const record = FIXTURE_DATASET_DETAILS_RECORD[id];
	if (!record) return null;
	// Merge in the flat list fields so the detail page renders the same metadata
	// as the inline expanded row (matches the real fetchDatasetById shape).
	return {
		...record,
		organism: record.uniqueValues.organism?.join(", "),
		enrichment_strategy:
			record.uniqueValues.subcellular_enrichment_strategy?.join(", "),
		...FIXTURE_LIST_EXTRAS[id],
	};
}

export const FIXTURE_FILTER_OPTIONS: FilterOptions = {
	publicationYears: [{ name: "2023" }, { name: "2016" }, { name: "2010" }],
	tissueTypes: [{ name: "cell line" }, { name: "primary cell" }],
	tissues: [{ name: "blood" }, { name: "cervix" }],
	cellLines: [{ name: "HeLa" }, { name: "RAW 264.7" }],
	enrichmentStrategies: [{ name: "differential centrifugation" }],
	diseases: [{ name: "adenocarcinoma" }],
	organisms: [{ name: "Homo sapiens" }, { name: "Mus musculus" }],
	proteinCountLimits: { min: 1500, max: 8000 },
	sampleCountLimits: { min: 6, max: 30 },
};

// ---------------------------------------------------------------------------
// Portal stats
// ---------------------------------------------------------------------------

export const FIXTURE_PORTAL_STATS: PortalStats = {
	datasets: 3,
	massSpecRuns: 54,
	species: 2,
	proteins: 13125,
};

// ---------------------------------------------------------------------------
// Proteins (SEC61B is the canonical fixture protein used by the e2e suite)
// ---------------------------------------------------------------------------

const SEC61B_PROTEIN: ProteinDocument = {
	_id: "fixture-sec61b-itzhak",
	dataset_id: "Itzhak_2016_HeLa",
	uniprot_id: "P60468",
	author_compartment: "ER",
	universal_compartment: "Endoplasmic reticulum",
	author_compartment_confidence: 0.95,
	universal_compartment_confidence: 0.95,
	uniprot_metadata: {
		protein_name: "Protein transport protein Sec61 subunit beta",
		gene_names: "SEC61B",
		gene_primary: "SEC61B",
		organism_name: "Homo sapiens",
		organism_id: 9606,
		length: 96,
		mass: 9967,
		sequence:
			"MAAAPAAGPAATTTSTPGGGGGGGGGSAGPNAVPSGGGNGRPRRQAQQLRRESEEAGSGQARNATIGGGGGPSTRMASGEAGEPATAQVQA",
		cc_subcellular_location: "Endoplasmic reticulum membrane",
		subcellular_locations: ["Endoplasmic reticulum membrane"],
		reviewed: true,
		entry_name: "SC61B_HUMAN",
		ensembl_gene_id: "ENSG00000106803",
	},
};

const SEC61B_DATASETS: DatasetWithProteinInfo[] = [
	{
		_id: "Itzhak_2016_HeLa",
		h5ad_name: "Itzhak_2016_HeLa",
		protein_count: 5247,
		sample_count: 30,
		publication_title:
			FIXTURE_DATASET_DETAILS_RECORD.Itzhak_2016_HeLa.publication_title,
		publication_authors:
			FIXTURE_DATASET_DETAILS_RECORD.Itzhak_2016_HeLa.publication_authors,
		publication_date:
			FIXTURE_DATASET_DETAILS_RECORD.Itzhak_2016_HeLa.publication_date,
		publication_journal:
			FIXTURE_DATASET_DETAILS_RECORD.Itzhak_2016_HeLa.publication_journal,
		enrichment_strategy: "differential centrifugation",
		author_compartment: "ER",
		universal_compartment: "Endoplasmic reticulum",
		author_compartment_confidence: 0.95,
		universal_compartment_confidence: 0.95,
		grassp_annotations: {
			ind_diff_uniprot_coarse: "Endoplasmic reticulum",
			ind_diff_uniprot_fine: "Endoplasmic reticulum membrane",
		},
		grassp_annotation_probabilities: {
			ind_diff_uniprot_coarse: 0.93,
			ind_diff_uniprot_fine: 0.71,
		},
	},
];

const SEC61B_ANNOTATIONS: AnnotationStats = {
	harmonized: [
		{ compartment: "Endoplasmic reticulum", count: 1, datasetCount: 1 },
	],
	author: [{ compartment: "ER", count: 1, datasetCount: 1 }],
	harmonizedByColumn: {
		ind_diff_uniprot_coarse: [
			{ compartment: "Endoplasmic reticulum", count: 1, datasetCount: 1 },
		],
		ind_diff_uniprot_fine: [
			{
				compartment: "Endoplasmic reticulum membrane",
				count: 1,
				datasetCount: 1,
			},
		],
	},
	totalRecords: 1,
};

const SEC61B_INTEGRATED_MAP: IntegratedMapAnnotation = {
	map_id: "panhuman",
	organism_id: 9606,
	organism_adjective: "human",
	organism_name: "Homo sapiens",
	grasspviz_dataset: "panhuman_map.h5ad",
	color_by: "ind_diff_uniprot_coarse",
	uniprot_id: "P60468",
	gene_symbol: "SEC61B",
	harmonized_annotation: "Endoplasmic reticulum",
	harmonized_annotation_probability: 0.97,
	annotation_probabilities: [
		{ compartment: "Endoplasmic reticulum", probability: 0.97 },
		{ compartment: "Golgi apparatus", probability: 0.02 },
		{ compartment: "Nucleus", probability: 0.01 },
	],
	annotations: [
		{
			key: "ind_diff_uniprot_coarse",
			label: "UniProt",
			color_by: "ind_diff_uniprot_coarse",
			annotation: "Endoplasmic reticulum",
			probability: 0.81,
			probabilities: [
				{ compartment: "Endoplasmic reticulum", probability: 0.81 },
				{ compartment: "Cytoplasm", probability: 0.1 },
				{ compartment: "Nucleus", probability: 0.08 },
			],
		},
		{
			key: "ind_diff_uniprot_fine",
			label: "UniProt fine",
			color_by: "ind_diff_uniprot_fine",
			annotation: "Endoplasmic reticulum",
			probability: 0.81,
			probabilities: [
				{ compartment: "Endoplasmic reticulum", probability: 0.81 },
				{ compartment: "Endoplasmic reticulum membrane", probability: 0.7 },
			],
		},
		{
			key: "ind_diff_compartments",
			label: "COMPARTMENTS",
			color_by: "ind_diff_compartments",
			annotation: "ENDOPLASMIC RETICULUM",
			probability: 0.77,
			probabilities: [
				{ compartment: "ENDOPLASMIC RETICULUM", probability: 0.77 },
				{ compartment: "ENDOPLASMIC RETICULUM MEMBRANE", probability: 0.73 },
			],
		},
		{
			key: "ind_diff_gocc",
			label: "GO CC",
			color_by: "ind_diff_gocc",
			annotation: "rough endoplasmic reticulum (GO:0005791)",
			probability: 0.47,
			probabilities: [
				{
					compartment: "endoplasmic reticulum (GO:0005783)",
					probability: 0.81,
				},
				{
					compartment: "endoplasmic reticulum membrane (GO:0005789)",
					probability: 0.77,
				},
				{
					compartment: "rough endoplasmic reticulum (GO:0005791)",
					probability: 0.47,
				},
			],
		},
	],
};

const EMPTY_DOT_PLOT_LAYOUT = {
	columns: [],
	groups: [],
	annotations: [],
	cells: [],
	maxDatasetCount: 0,
};

const EMPTY_TISSUE_LOCALIZATION = {
	tissue: EMPTY_DOT_PLOT_LAYOUT,
	organ: EMPTY_DOT_PLOT_LAYOUT,
	system: EMPTY_DOT_PLOT_LAYOUT,
};

export function fixtureProteinData(id: string): ProteinDetailData | null {
	if (id.toUpperCase() !== "P60468") return null;
	return {
		protein: SEC61B_PROTEIN,
		datasets: SEC61B_DATASETS,
		annotations: SEC61B_ANNOTATIONS,
		organismDatasetCount: 2,
		tissueLocalizationByColumn: {
			ind_diff_uniprot_coarse: EMPTY_TISSUE_LOCALIZATION,
			ind_diff_uniprot_fine: EMPTY_TISSUE_LOCALIZATION,
		},
		integratedMapAnnotation: SEC61B_INTEGRATED_MAP,
	};
}

const SEC61B_SEARCH_RESPONSE: ProteinSearchResponse = {
	results: [
		{
			uniprot_id: "P60468",
			entry_name: "SC61B_HUMAN",
			gene_primary: "SEC61B",
			protein_name: "Protein transport protein Sec61 subunit beta",
			organism_name: "Homo sapiens",
			dataset_id: "Itzhak_2016_HeLa",
			match_type: "exact_gene",
			score: 10,
		},
	],
	exact_match: null,
	total_count: 1,
	available_species: ["Homo sapiens", "Mus musculus"],
};

const EMPTY_SEARCH_RESPONSE: ProteinSearchResponse = {
	results: [],
	exact_match: null,
	total_count: 0,
	available_species: [],
};

export function fixtureProteinSearch(query: string): ProteinSearchResponse {
	const q = query.trim().toUpperCase();
	if (!q) return EMPTY_SEARCH_RESPONSE;
	// Match SEC61B by gene or uniprot prefix; everything else returns empty
	// (keeps fixtures behaving like a real search instead of accidentally
	// satisfying unrelated tests).
	if (
		q.startsWith("SEC") ||
		q.startsWith("P604") ||
		q === "SEC61B" ||
		q === "P60468"
	) {
		return SEC61B_SEARCH_RESPONSE;
	}
	return EMPTY_SEARCH_RESPONSE;
}

// ---------------------------------------------------------------------------
// Integrated maps (the pan-human consensus map's own page)
// ---------------------------------------------------------------------------

const PANHUMAN_STATS: IntegratedMapStats = {
	mapId: "panhuman",
	organismAdjective: "human",
	organismName: "Homo sapiens",
	grasspvizDataset: "panhuman_map.h5ad",
	defaultColorBy: "ind_diff_uniprot_coarse",
	proteinCount: 8673,
	mapProteinCount: 9530,
	vocabularies: [
		{
			key: "ind_diff_uniprot_coarse",
			label: "UniProt",
			compartmentCount: 21,
			proteinCount: 8673,
		},
		{
			key: "ind_diff_uniprot_fine",
			label: "UniProt fine",
			compartmentCount: 87,
			proteinCount: 8928,
		},
		{
			key: "ind_diff_compartments",
			label: "COMPARTMENTS",
			compartmentCount: 186,
			proteinCount: 9100,
		},
		{
			key: "ind_diff_gocc",
			label: "GO CC",
			compartmentCount: 252,
			proteinCount: 9291,
		},
	],
};

export function fixtureIntegratedMapStats(
	mapId: string,
): IntegratedMapStats | null {
	return mapId === PANHUMAN_STATS.mapId ? PANHUMAN_STATS : null;
}
