import { SITE_URL } from "../../../src/seo";
import { getMongoCollection } from "../../server/db";

export interface ProteinLocalization {
	dataset: {
		h5ad_name: string;
		publication_title: string | null;
		publication_doi: string | null;
		publication_date: string | null;
		dataset_url: string;
	};
	author_compartment: string | null;
	universal_compartment: string | null;
	author_compartment_confidence: number | null;
	universal_compartment_confidence: number | null;
}

export interface ProteinLocalizationsResponse {
	protein: {
		uniprot_id: string;
		gene_name: string | null;
		protein_name: string | null;
		organism_name: string | null;
	};
	localizations: ProteinLocalization[];
}

export async function getProteinLocalizations(
	uniprotId: string,
): Promise<ProteinLocalizationsResponse | null> {
	const proteinsCollection = await getMongoCollection("proteins");
	const normalizedId = uniprotId.toUpperCase();

	const pipeline = [
		{ $match: { uniprot_id: normalizedId } },
		{
			$lookup: {
				from: "datasets",
				localField: "dataset_id",
				foreignField: "h5ad_name",
				as: "dataset",
			},
		},
		{ $unwind: "$dataset" },
		{
			$project: {
				uniprot_id: 1,
				"uniprot_metadata.gene_primary": 1,
				"uniprot_metadata.protein_name": 1,
				"uniprot_metadata.organism_name": 1,
				author_compartment: 1,
				universal_compartment: 1,
				author_compartment_confidence: 1,
				universal_compartment_confidence: 1,
				"dataset.h5ad_name": 1,
				"dataset.publication.publication_title": 1,
				"dataset.publication.publication_doi": 1,
				"dataset.publication.publication_date": 1,
			},
		},
	];

	const results = await proteinsCollection
		.aggregate(pipeline, { allowDiskUse: true })
		.toArray();

	if (results.length === 0) return null;

	const first = results[0] as Record<string, unknown>;
	const metadata = first.uniprot_metadata as
		| Record<string, unknown>
		| undefined;

	const protein = {
		uniprot_id: normalizedId,
		gene_name: (metadata?.gene_primary as string) ?? null,
		protein_name: (metadata?.protein_name as string) ?? null,
		organism_name: (metadata?.organism_name as string) ?? null,
	};

	const localizations: ProteinLocalization[] = results.map((r) => {
		const row = r as Record<string, unknown>;
		const ds = row.dataset as Record<string, unknown>;
		const pub = ds.publication as Record<string, unknown> | undefined;
		const h5adName = ds.h5ad_name as string;

		return {
			dataset: {
				h5ad_name: h5adName,
				publication_title: (pub?.publication_title as string) ?? null,
				publication_doi: (pub?.publication_doi as string) ?? null,
				publication_date: pub?.publication_date
					? pub.publication_date instanceof Date
						? pub.publication_date.toISOString()
						: String(pub.publication_date)
					: null,
				dataset_url: `${SITE_URL}/datasets/${h5adName}`,
			},
			author_compartment: (row.author_compartment as string) ?? null,
			universal_compartment: (row.universal_compartment as string) ?? null,
			author_compartment_confidence:
				(row.author_compartment_confidence as number) ?? null,
			universal_compartment_confidence:
				(row.universal_compartment_confidence as number) ?? null,
		};
	});

	return { protein, localizations };
}
