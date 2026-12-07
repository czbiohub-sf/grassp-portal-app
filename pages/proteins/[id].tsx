import { Icon } from "@czi-sds/components";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import type { ReactNode } from "react";
import { useState } from "react";
import {
	fetchProteinData,
	type ProteinDetailData,
} from "../../lib/data/proteins";
import { ProteinDatasetsSection } from "../../src/components/proteins/ProteinDatasetsSection";
import { ProteinSearchBox } from "../../src/components/proteins/ProteinSearchBox";
import { ProteinStatsSection } from "../../src/components/proteins/ProteinStatsSection";
import { ProteinTissueDotPlot } from "../../src/components/proteins/ProteinTissueDotPlot";
import { SITE_NAME, SITE_URL } from "../../src/seo";
import type { GrasspAnnotationKey } from "../../src/types/proteins";
import { DEFAULT_GRASSP_ANNOTATION } from "../../src/types/proteins";

// How the note above the tissue dot plot names the selected annotation.
const RESOLUTION_WORD: Record<GrasspAnnotationKey, string> = {
	ind_diff_uniprot_coarse: "coarse",
	ind_diff_uniprot_fine: "fine",
};

interface ProteinDetailProps {
	data: ProteinDetailData | null;
}

export const getServerSideProps: GetServerSideProps<
	ProteinDetailProps
> = async (ctx) => {
	const id = typeof ctx.params?.id === "string" ? ctx.params.id : "";
	if (!id) return { notFound: true };
	const data = await fetchProteinData(id);
	return { props: { data: data ?? null } };
};

export default function ProteinDetailPage({ data }: ProteinDetailProps) {
	// TEMPORARY: shared by the grassp Annotations charts and the datasets table.
	const [annotationColumn, setAnnotationColumn] = useState<GrasspAnnotationKey>(
		DEFAULT_GRASSP_ANNOTATION,
	);

	if (!data) {
		return (
			<>
				<Head>
					<title>{`Protein Not Found | ${SITE_NAME}`}</title>
				</Head>
				<div className="container mx-auto p-sds-xl max-w-6xl">
					<PageSearchRow />
					<h1 className="prose-sds-header-xl-600-wide">Protein Not Found</h1>
					<p className="prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mt-sds-m">
						No protein found with this UniProt ID.
					</p>
				</div>
			</>
		);
	}

	const {
		protein,
		datasets,
		annotations,
		organismDatasetCount,
		tissueLocalizationByColumn,
		integratedMapAnnotation,
	} = data;
	// The dot plot follows the annotation chosen for the wordcloud and the table.
	const tissueLocalization =
		tissueLocalizationByColumn[annotationColumn] ??
		tissueLocalizationByColumn[DEFAULT_GRASSP_ANNOTATION];
	const uniprotId = protein.uniprot_id;
	const metadata = protein.uniprot_metadata;
	const displayName = metadata?.entry_name || uniprotId;
	const title = `${displayName} | ${SITE_NAME}`;
	const description = [
		metadata?.protein_name,
		metadata?.organism_name && `(${metadata.organism_name})`,
		metadata?.gene_primary && `Gene: ${metadata.gene_primary}`,
		`Found in ${datasets.length} dataset${datasets.length !== 1 ? "s" : ""}`,
	]
		.filter(Boolean)
		.join(" - ");

	return (
		<>
			<Head>
				<title>{title}</title>
				<meta name="description" content={description} />
				<meta property="og:title" content={title} />
				<meta property="og:description" content={description} />
				<meta property="og:type" content="article" />
				<meta name="twitter:title" content={title} />
				<meta name="twitter:description" content={description} />
				<link rel="canonical" href={`${SITE_URL}/proteins/${uniprotId}`} />
			</Head>
			<div className="container mx-auto p-sds-xl max-w-6xl">
				<PageSearchRow />
				<ProteinStatsSection
					uniprotId={uniprotId}
					metadata={metadata}
					annotations={annotations}
					subcellularLocations={metadata?.subcellular_locations ?? []}
					ensemblGeneId={metadata?.ensembl_gene_id ?? null}
					entryName={metadata?.entry_name}
					integratedMapAnnotation={integratedMapAnnotation}
					annotationColumn={annotationColumn}
					onAnnotationColumnChange={setAnnotationColumn}
				/>

				<section className="mb-sds-l">
					<h2 className="prose-sds-header-xl-600-wide mb-sds-xs text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
						Localization across studies
					</h2>
					<p className="prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mb-sds-xs">
						Consensus localization per tissue, organ, or system across human
						datasets. Dot size = number of supporting datasets; color = mean
						annotation probability.
					</p>
					<CollapsibleNote
						summary={`These results are from grassp's independent diffusion algorithm with the ${RESOLUTION_WORD[annotationColumn]} UniProt vocabulary. They draw on both primary-tissue studies and cell-line experiments; for cell lines the tissue of origin is used as the tissue.`}
					>
						Because this is an aggregation across heterogeneous datasets rather
						than a systematic study, it should be treated as a tool for
						hypothesis generation, not as a definitive result. There are many
						caveats that need to be considered when interpreting these results:
						Different studies have varying resolving power and noise levels.
						Cell lines may not accurately reflect the tissue of origin. The
						number of datasets per tissue is highly variable, and some tissues
						are underrepresented or have a bias in their representation. The
						number of datasets and mean probability cannot be interpreted as
						calibrated uncertainties.
					</CollapsibleNote>
					<div className="border border-light-sds-color-semantic-base-border-default dark:border-dark-sds-color-semantic-base-border-default rounded-lg p-sds-l">
						<ProteinTissueDotPlot data={tissueLocalization} />
					</div>
				</section>

				<ProteinDatasetsSection
					datasets={datasets}
					highlightProteinId={uniprotId}
					organismName={metadata?.organism_name}
					organismDatasetCount={organismDatasetCount}
					annotationColumn={annotationColumn}
				/>
			</div>
		</>
	);
}

// On wide windows the site header carries the protein search (see Header.tsx);
// below that width it would crowd out the navigation, so it sits here instead.
function PageSearchRow() {
	return (
		<div className="min-[1440px]:hidden max-w-[480px] mb-sds-l">
			<ProteinSearchBox
				placeholder="Enter a gene name, UniProt ID, or protein name"
				showSearchButton
				clearOnNavigate
			/>
		</div>
	);
}

// The caveats behind the tissue dot plot are long; only the first sentence is
// shown until the reader asks for the rest.
function CollapsibleNote({
	summary,
	children,
}: {
	summary: string;
	children: ReactNode;
}) {
	const [expanded, setExpanded] = useState(false);

	return (
		<p className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary mb-sds-m">
			<span className="font-semibold">Note:</span> {summary}{" "}
			{expanded && <>{children} </>}
			<button
				type="button"
				onClick={() => setExpanded((v) => !v)}
				className="inline-flex items-center gap-sds-xxs prose-sds-body-xs-600-wide text-light-sds-color-semantic-base-accent-text-action dark:text-dark-sds-color-semantic-base-accent-text-action align-baseline"
				aria-expanded={expanded}
			>
				{expanded ? "Show less" : "Show more"}
				<Icon sdsIcon={expanded ? "ChevronUp" : "ChevronDown"} sdsSize="xs" />
			</button>
		</p>
	);
}
