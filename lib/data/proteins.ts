import type {
	GrasspAnnotationKey,
	IntegratedMapAnnotation,
	ProteinSearch,
	ProteinSearchResponse,
} from "@/types/proteins";
import {
	fixtureProteinData,
	fixtureProteinSearch,
	USE_FIXTURES,
} from "./fixtures";
import { getDatasetCountByOrganism } from "./queries/getDatasetCountByOrganism";
import { getDatasetsByProtein } from "./queries/getDatasetsByProtein";
import { getIntegratedMapAnnotation } from "./queries/getIntegratedMapAnnotation";
import { getProteinAnnotations } from "./queries/getProteinAnnotations";
import { getProteinsByUniprotId } from "./queries/getProteinsByUniprotId";
import {
	getProteinTissueLocalization,
	type ProteinTissueLocalization,
} from "./queries/getProteinTissueLocalization";
import { searchProteins } from "./queries/searchProteins";

export const PROTEIN_SEARCH_PAGE_SIZE = 20;

export async function searchProteinsForRoute(
	search: ProteinSearch,
): Promise<ProteinSearchResponse | null> {
	if (!search.q || search.q.trim().length < 1) {
		return null;
	}
	if (USE_FIXTURES) return fixtureProteinSearch(search.q);

	const currentPage = search.page ?? 1;
	const offset = (currentPage - 1) * PROTEIN_SEARCH_PAGE_SIZE;
	return searchProteins(
		search.q,
		PROTEIN_SEARCH_PAGE_SIZE,
		offset,
		search.species,
	);
}

export async function searchProteinsSuggestions(
	query: string,
	limit?: number,
): Promise<ProteinSearchResponse> {
	if (!query || query.trim().length < 1) {
		return {
			results: [],
			exact_match: null,
			total_count: 0,
			available_species: [],
		};
	}
	if (USE_FIXTURES) return fixtureProteinSearch(query);
	const capped = Math.min(limit ?? 10, 100);
	return searchProteins(query, capped, 0);
}

export interface ProteinDetailData {
	// biome-ignore lint/suspicious/noExplicitAny: serialized payload via JSON roundtrip
	protein: any;
	// biome-ignore lint/suspicious/noExplicitAny: serialized payload via JSON roundtrip
	datasets: any[];
	// biome-ignore lint/suspicious/noExplicitAny: serialized payload via JSON roundtrip
	annotations: any;
	organismDatasetCount: number | null;
	// One dot plot per selectable grassp annotation, so the page can switch
	// between them without a server round-trip.
	tissueLocalizationByColumn: Record<
		GrasspAnnotationKey,
		ProteinTissueLocalization
	>;
	integratedMapAnnotation: IntegratedMapAnnotation | null;
}

export async function fetchProteinData(
	id: string,
): Promise<ProteinDetailData | null> {
	if (USE_FIXTURES) return fixtureProteinData(id);

	const uniprotId = id.toUpperCase();

	const [proteins, datasets, annotations, tissueLocalizationByColumn] =
		await Promise.all([
			getProteinsByUniprotId(uniprotId),
			getDatasetsByProtein(uniprotId),
			getProteinAnnotations(uniprotId),
			getProteinTissueLocalization(uniprotId),
		]);

	if (proteins.length === 0) return null;

	const protein = proteins[0];
	const organismId = protein.uniprot_metadata?.organism_id;
	const [organismDatasetCount, integratedMapAnnotation] = await Promise.all([
		organismId ? getDatasetCountByOrganism(organismId) : Promise.resolve(null),
		organismId
			? getIntegratedMapAnnotation(uniprotId, organismId)
			: Promise.resolve(null),
	]);

	// Convert MongoDB ObjectIds to strings for JSON serialization (getServerSideProps requires plain JSON)
	return JSON.parse(
		JSON.stringify({
			protein,
			datasets,
			annotations,
			organismDatasetCount,
			tissueLocalizationByColumn,
			integratedMapAnnotation,
		}),
	);
}
