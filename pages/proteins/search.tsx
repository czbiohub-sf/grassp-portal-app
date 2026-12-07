import { Button } from "@czi-sds/components";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import { searchProteinsForRoute } from "../../lib/data/proteins";
import { parseSearchParams } from "../../lib/search-params";
import { ProteinSearchBox } from "../../src/components/proteins/ProteinSearchBox";
import { ProteinSearchExamples } from "../../src/components/proteins/ProteinSearchExamples";
import { SITE_NAME, SITE_URL } from "../../src/seo";
import {
	type ProteinSearchResponse,
	type ProteinSearchResult,
	proteinSearchSchema,
} from "../../src/types/proteins";

const PROTEIN_SEARCH_DESCRIPTION =
	"Search for proteins by gene name, UniProt ID, or protein name in the grassp subcellular proteomics database.";

interface ProteinsSearchProps {
	loaderData: ProteinSearchResponse | null;
	q?: string;
	species?: string[];
	page?: number;
}

export const getServerSideProps: GetServerSideProps<
	ProteinsSearchProps
> = async (ctx) => {
	const search = parseSearchParams(proteinSearchSchema, ctx.query);
	const data = await searchProteinsForRoute(search);
	return {
		props: {
			loaderData: data ?? null,
			q: search.q ?? null,
			species: search.species ?? null,
			page: search.page ?? null,
		} as ProteinsSearchProps,
	};
};

export default function ProteinSearchPage({
	loaderData,
	q,
	species,
	page,
}: ProteinsSearchProps) {
	const router = useRouter();
	const currentPage = page ?? 1;

	const [accumulated, setAccumulated] = useState<ProteinSearchResult[]>([]);
	const prevKeyRef = useRef("");

	useEffect(() => {
		if (!loaderData) {
			setAccumulated([]);
			return;
		}
		const key = `${q}|${JSON.stringify(species)}`;
		if (key !== prevKeyRef.current) {
			setAccumulated(loaderData.results);
			prevKeyRef.current = key;
		} else {
			setAccumulated((prev) => [...prev, ...loaderData.results]);
		}
	}, [loaderData, q, species]);

	if (!loaderData) {
		return (
			<>
				<Head>
					<title>{`Search Proteins | ${SITE_NAME}`}</title>
					<meta name="description" content={PROTEIN_SEARCH_DESCRIPTION} />
					<meta
						property="og:title"
						content={`Search Proteins | ${SITE_NAME}`}
					/>
					<meta
						property="og:description"
						content={PROTEIN_SEARCH_DESCRIPTION}
					/>
					<meta
						name="twitter:title"
						content={`Search Proteins | ${SITE_NAME}`}
					/>
					<meta
						name="twitter:description"
						content={PROTEIN_SEARCH_DESCRIPTION}
					/>
					<link rel="canonical" href={`${SITE_URL}/proteins/search`} />
				</Head>
				<div className="container mx-auto p-sds-xl max-w-6xl">
					<h1 className="prose-sds-header-xl-600-wide mb-sds-l">
						Search Proteins
					</h1>
					<div className="max-w-[480px] mb-sds-s">
						<ProteinSearchBox
							placeholder="Enter a gene name, UniProt ID, or protein name"
							showSearchButton
						/>
					</div>
					<ProteinSearchExamples className="prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mb-sds-xl" />
					<p className="prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
						Enter a gene name, UniProt ID, or protein name to search.
					</p>
				</div>
			</>
		);
	}

	const hasMore = accumulated.length < loaderData.total_count;

	return (
		<>
			<Head>
				<title>{`Search Proteins | ${SITE_NAME}`}</title>
				<meta name="description" content={PROTEIN_SEARCH_DESCRIPTION} />
				<meta property="og:title" content={`Search Proteins | ${SITE_NAME}`} />
				<meta property="og:description" content={PROTEIN_SEARCH_DESCRIPTION} />
				<meta name="twitter:title" content={`Search Proteins | ${SITE_NAME}`} />
				<meta name="twitter:description" content={PROTEIN_SEARCH_DESCRIPTION} />
				<link rel="canonical" href={`${SITE_URL}/proteins/search`} />
			</Head>
			<div className="container mx-auto p-sds-xl max-w-6xl">
				<h1 className="prose-sds-header-xl-600-wide mb-sds-m">
					Search Results
				</h1>

				<div className="max-w-md mb-sds-l">
					<ProteinSearchBox
						placeholder="Search again..."
						showSearchButton
						availableSpecies={loaderData.available_species}
					/>
				</div>

				<p className="prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mb-sds-l">
					{loaderData.total_count} result
					{loaderData.total_count !== 1 ? "s" : ""} for &quot;{q}&quot;
					{species && species.length > 0 && (
						<> filtered by {species.join(", ")}</>
					)}
				</p>

				{loaderData.exact_match && (
					<div className="bg-light-sds-color-semantic-accent-surface-tertiary dark:bg-dark-sds-color-semantic-accent-surface-tertiary border border-light-sds-color-semantic-accent-border dark:border-dark-sds-color-semantic-accent-border rounded-sds-m p-sds-m mb-sds-l">
						<p className="prose-sds-body-m-600-wide text-light-sds-color-semantic-accent-text-primary dark:text-dark-sds-color-semantic-accent-text-primary">
							Exact match found:{" "}
							<NextLink
								href={`/proteins/${loaderData.exact_match.uniprot_id}`}
								className="underline hover:no-underline"
							>
								{loaderData.exact_match.uniprot_id}
							</NextLink>
						</p>
					</div>
				)}

				{accumulated.length === 0 ? (
					<p className="prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
						No proteins found matching your search.
					</p>
				) : (
					<>
						<div className="space-y-sds-m">
							{accumulated.map((protein) => (
								<NextLink
									key={`${protein.uniprot_id}-${protein.dataset_id}`}
									href={`/proteins/${protein.uniprot_id}`}
									className="block bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg p-sds-m transition-colors"
								>
									<div className="flex justify-between items-start">
										<div>
											<h2 className="prose-sds-header-s-600-wide">
												{protein.entry_name || protein.uniprot_id}
												{protein.entry_name && (
													<span className="text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary font-normal ml-sds-s">
														({protein.uniprot_id})
													</span>
												)}
											</h2>
											{protein.protein_name && (
												<p className="prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mt-1">
													{protein.protein_name}
												</p>
											)}
											{protein.organism_name && (
												<p className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary italic mt-1">
													{protein.organism_name}
												</p>
											)}
										</div>
									</div>
								</NextLink>
							))}
						</div>

						{hasMore && (
							<div className="flex justify-center mt-sds-l">
								<Button
									sdsType="secondary"
									sdsStyle="outline"
									onClick={() => {
										const nextQuery: Record<string, string | string[]> = {};
										for (const [k, v] of Object.entries(router.query)) {
											if (v === undefined) continue;
											nextQuery[k] = v;
										}
										nextQuery.page = String(currentPage + 1);
										router.push(
											{ pathname: "/proteins/search", query: nextQuery },
											undefined,
											{ scroll: false },
										);
									}}
								>
									Load More
								</Button>
							</div>
						)}
					</>
				)}
			</div>
		</>
	);
}
