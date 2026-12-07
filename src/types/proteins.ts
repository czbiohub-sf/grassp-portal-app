import { z } from "zod";

export const proteinSearchSchema = z.object({
	q: z.string().optional().catch(undefined),
	page: z.number().optional().catch(undefined),
	species: z.array(z.string()).optional().catch(undefined),
});

export type ProteinSearch = z.infer<typeof proteinSearchSchema>;

export type InputType = "uniprot_id" | "entry_name" | "gene_search";

/**
 * Detect if the input is a UniProt ID, Entry Name, or gene search.
 */
export function detectInputType(input: string): InputType {
	const trimmed = input.trim().toUpperCase();

	// UniProt ID pattern: P05067, Q9Y6K9, A0A024R1R8
	const uniprotPattern =
		/^[OPQ][0-9][A-Z0-9]{3}[0-9]$|^[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}$/;
	if (uniprotPattern.test(trimmed)) {
		return "uniprot_id";
	}

	// Entry Name pattern: A4_HUMAN, BRCA1_MOUSE (GENE_SPECIES format)
	const entryNamePattern = /^[A-Z0-9]+_[A-Z]+$/;
	if (entryNamePattern.test(trimmed)) {
		return "entry_name";
	}

	return "gene_search";
}

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface UniProtMetadata {
	protein_name?: string;
	gene_names?: string;
	gene_primary?: string;
	organism_name?: string;
	organism_id?: number;
	length?: number;
	mass?: number;
	sequence?: string;
	cc_subcellular_location?: string;
	subcellular_locations?: string[];
	function?: string;
	ft_transmem?: string;
	ft_topo_dom?: string;
	ft_intramem?: string;
	reviewed?: boolean;
	entry_name?: string;
	ensembl_gene_id?: string | null;
}

export interface ProteinDocument {
	_id: string;
	dataset_id: string;
	uniprot_id: string;
	author_compartment?: string;
	universal_compartment?: string;
	author_compartment_confidence?: number;
	universal_compartment_confidence?: number;
	uniprot_metadata?: UniProtMetadata;
	all_obs_columns?: Record<string, unknown>;
}

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface ProteinSearchResult {
	uniprot_id: string;
	entry_name: string | null;
	gene_primary: string | null;
	protein_name: string | null;
	organism_name: string | null;
	dataset_id: string;
	match_type: "exact_id" | "exact_gene" | "fuzzy";
	score: number;
}

export interface ProteinSearchResponse {
	results: ProteinSearchResult[];
	exact_match: {
		type: "uniprot_id" | "entry_name";
		uniprot_id: string;
	} | null;
	total_count: number;
	available_species: string[];
}

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface DatasetWithProteinInfo {
	_id: string;
	h5ad_name: string;
	// Per-dataset gene symbol for this protein (from the h5ad's obs `gene_symbol`
	// column). Used to build the grasspViz link so it resolves against the same
	// symbol the dataset actually stores.
	gene_symbol?: string | null;
	protein_count?: number;
	sample_count?: number;
	publication_title?: string;
	publication_authors?: string;
	publication_date?: string;
	publication_journal?: string;
	enrichment_strategy?: string;
	author_compartment?: string;
	universal_compartment?: string;
	author_compartment_confidence?: number;
	universal_compartment_confidence?: number;
	// TEMPORARY: per-dataset label for each selectable grassp annotation column,
	// so the datasets table can follow the chart's column picker.
	grassp_annotations?: Partial<Record<GrasspAnnotationKey, string | null>>;
	// The probability of each of those labels in this dataset (0-1).
	grassp_annotation_probabilities?: Partial<
		Record<GrasspAnnotationKey, number | null>
	>;
}

// One selectable annotation of an integrated map, with its full per-compartment
// probability distribution (from the map h5ad's matching obsm matrix).
export interface IntegratedMapAnnotationVariant {
	key: string;
	label: string;
	color_by: string; // grasspViz obs column to color by for this annotation
	annotation: string | null;
	probability: number | null;
	probabilities: { compartment: string; probability: number }[];
}

// Per-organism integrated-map annotation for a protein (e.g. the pan-human map).
// Stored in the `integrated_maps` collection, one doc per (organism, protein).
export interface IntegratedMapAnnotation {
	map_id: string;
	organism_id: number;
	organism_adjective: string; // "human" — used in the UI label
	organism_name: string;
	grasspviz_dataset: string; // dataset param for the grasspViz "Explore" link
	color_by: string; // grasspViz obs column to color by (the annotation column)
	uniprot_id: string;
	gene_symbol: string | null;
	harmonized_annotation: string | null;
	harmonized_annotation_probability: number | null;
	// Full per-compartment distribution, sorted by probability descending.
	annotation_probabilities: { compartment: string; probability: number }[];
	// Every annotation the map carries, in config order; the first mirrors the
	// fields above. Absent on documents written before maps grew a choice.
	annotations?: IntegratedMapAnnotationVariant[];
}

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface AnnotationCount {
	compartment: string;
	count: number;
	datasetCount: number;
}

// TEMPORARY: the protein page lets you switch the "grassp Annotations" charts
// between these annotations instead of only showing the harmonized one. Each
// option lists the obs columns (kept verbatim in `all_obs_columns`) that can
// hold it, in priority order: the grassp >= 0.8.0 column first, then the columns
// objects built before 0.8.0 carry. Both choices are independent diffusion
// seeded with a UniProt vocabulary.
interface AnnotationColumn {
	label: string;
	probability: string;
}

interface GrasspAnnotationOption {
	key: string;
	label: string;
	columns: readonly AnnotationColumn[];
}

export const GRASSP_ANNOTATION_OPTIONS = [
	{
		key: "ind_diff_uniprot_coarse",
		label: "Coarse resolution",
		// Same order as UNIVERSAL_ANNOTATION_COLUMNS in the cli's importer.py.
		columns: [
			{
				label: "ind_diff_uniprot_coarse",
				probability: "ind_diff_uniprot_coarse_probability",
			},
			{
				label: "harmonized_annotation_propagated",
				probability: "harmonized_annotation_propagated_probability",
			},
			{
				label: "consensus_annotation",
				probability: "universal_compartment_confidence",
			},
		],
	},
	{
		key: "ind_diff_uniprot_fine",
		label: "Fine resolution",
		columns: [
			{
				label: "ind_diff_uniprot_fine",
				probability: "ind_diff_uniprot_fine_probability",
			},
		],
	},
] as const satisfies readonly GrasspAnnotationOption[];

export type GrasspAnnotationKey =
	(typeof GRASSP_ANNOTATION_OPTIONS)[number]["key"];

const obsPath = (column: string) => `$all_obs_columns.${column}`;

// A record carries a column when either its label or its probability is stored.
// Abstained records keep the probability but drop the label (NaN isn't stored),
// so checking the label alone would hand them to the next, older column.
function carriesColumn(column: AnnotationColumn) {
	return {
		$or: [
			{ $ne: [{ $type: obsPath(column.label) }, "missing"] },
			{ $ne: [{ $type: obsPath(column.probability) }, "missing"] },
		],
	};
}

// Picks the first column the record carries and reads `part` from it, so the
// label and its probability always come from the same annotation.
function firstCarriedColumn(
	option: GrasspAnnotationOption,
	part: keyof AnnotationColumn,
) {
	const [first, ...rest] = option.columns;
	if (rest.length === 0) return obsPath(first[part]);
	return {
		$switch: {
			branches: option.columns.map((column) => ({
				case: carriesColumn(column),
				// biome-ignore lint/suspicious/noThenProperty: MongoDB $switch branch syntax
				then: obsPath(column[part]),
			})),
			default: null,
		},
	};
}

// MongoDB expression for an option's label on one protein record.
export function grasspAnnotationExpression(option: GrasspAnnotationOption) {
	return firstCarriedColumn(option, "label");
}

// The same for the label's probability. Abstained records have a probability
// but no label, so only show it next to a label.
export function grasspAnnotationProbabilityExpression(
	option: GrasspAnnotationOption,
) {
	return firstCarriedColumn(option, "probability");
}

export const DEFAULT_GRASSP_ANNOTATION: GrasspAnnotationKey =
	"ind_diff_uniprot_coarse";

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface AnnotationStats {
	harmonized: AnnotationCount[];
	author: AnnotationCount[];
	// TEMPORARY: one entry per GRASSP_ANNOTATION_OPTIONS key so the page can
	// switch annotation column without a server round-trip.
	harmonizedByColumn: Record<GrasspAnnotationKey, AnnotationCount[]>;
	totalRecords: number;
}
