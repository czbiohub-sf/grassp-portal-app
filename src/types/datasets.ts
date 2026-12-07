import { z } from "zod";

export const datasetsSearchSchema = z.object({
	q: z.string().optional().catch(undefined),
	sortBy: z.string().optional().catch(undefined),
	sortDir: z.enum(["asc", "desc"]).optional().catch(undefined),
	minProteinCount: z.number().optional().catch(undefined),
	maxProteinCount: z.number().optional().catch(undefined),
	minSampleCount: z.number().optional().catch(undefined),
	maxSampleCount: z.number().optional().catch(undefined),
	publicationYear: z.array(z.string()).optional().catch(undefined),
	tissueType: z.array(z.string()).optional().catch(undefined),
	tissue: z.array(z.string()).optional().catch(undefined),
	cellLine: z.array(z.string()).optional().catch(undefined),
	enrichmentStrategy: z.array(z.string()).optional().catch(undefined),
	disease: z.array(z.string()).optional().catch(undefined),
	organism: z.array(z.string()).optional().catch(undefined),
});

export type DatasetsSearch = z.infer<typeof datasetsSearchSchema>;

export interface CellLine {
	name: string;
	id?: string; // Cellosaurus accession, e.g. "CVCL_UD15"
}

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface DatasetListItem {
	_id: string;
	protein_count?: number;
	sample_count?: number;
	publication_title?: string;
	publication_authors?: string;
	publication_date?: string;
	publication_journal?: string;
	publication_doi?: string;
	organism?: string;
	enrichment_strategy?: string;
	tissue?: string[]; // Finegrained Tissue
	tissue_general?: string[]; // Tissue
	cell_line?: CellLine[];
	cell_type?: string[];
	sex?: string[];
	development_stage?: string[];
	system?: string[];
	mass_spec_method?: string[];
	disease?: string[];
	experimental_perturbation?: string[];
}

export interface FilterOption {
	name: string;
}

// Inherits the flat metadata fields from DatasetListItem (organism, tissue,
// cell_line, etc.) and adds the per-sample breakdown in uniqueValues.
export interface DatasetDetailsItem extends DatasetListItem {
	protein_count: number;
	sample_count: number;
	uniqueValues: Record<string, string[]>;
}

// If changed, update OpenAPI response schemas in server/routes/docs/openapi.json.get.ts
export interface FilterOptions {
	publicationYears: FilterOption[];
	tissueTypes: FilterOption[];
	tissues: FilterOption[];
	cellLines: FilterOption[];
	enrichmentStrategies: FilterOption[];
	diseases: FilterOption[];
	organisms: FilterOption[];
	proteinCountLimits: { min: number; max: number };
	sampleCountLimits: { min: number; max: number };
}
