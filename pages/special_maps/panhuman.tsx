import { Button, Icon, Tooltip } from "@czi-sds/components";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import type { HTMLAttributes } from "react";
import { fetchIntegratedMapStats } from "../../lib/data/maps";
import { ThreeDUmap } from "../../src/components/datasets/ThreeDUmap";
import { mdxComponents } from "../../src/components/mdx-components";
import PanhumanContent from "../../src/content/panhuman-map.mdx";
import { grasspvizUrlForMapDataset } from "../../src/lib/grasspviz";
import { SITE_NAME, SITE_URL } from "../../src/seo";
import type { IntegratedMapStats } from "../../src/types/maps";
import { getIntegratedMapDownloadUrl } from "../../src/utils/downloadUrl";

const MAP_ID = "panhuman";
// The annotation the page opens with: COMPARTMENTS, under the name the map
// carries now or the one it carried before.
const DEFAULT_ANNOTATIONS = [
	"ind_diff_compartments",
	"ann_compartments_resolved",
];
// Unperturbed human maps the consensus map integrates (grassp paper, Figure 4).
// The map file doesn't record it, so update it with the map.
const SOURCE_MAP_COUNT = 51;

const TITLE = "The Integrated Pan-Human Map";
const DESCRIPTION = `A single map of resting-state human cell organization, integrated from ${SOURCE_MAP_COUNT} unperturbed human subcellular proteomics maps.`;
const INTRODUCTION = `This map integrates ${SOURCE_MAP_COUNT} unperturbed human maps with an unsupervised graph neural network. It resolves subcellular compartments and protein complexes better than any of the individual maps it was built from.`;
const EXPLORE_DESCRIPTION =
	"A 3D UMAP representation of the pan-human map (originally 512-dimensional embeddings). Each point is a protein, and proximity means the protein pair behaved alike across the integrated maps. Color the points by any of the map's annotation vocabularies, or search for a protein to locate it. grasspViz opens the same map with per-protein scores and the underlying profiles.";

function MapSectionHeading(props: HTMLAttributes<HTMLHeadingElement>) {
	return (
		<h2
			className="prose-sds-header-l-600-wide mb-sds-m mt-sds-xl text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary"
			{...props}
		/>
	);
}

function MapSubheading(props: HTMLAttributes<HTMLHeadingElement>) {
	return (
		<h3 className="prose-sds-body-m-600-wide mb-sds-s mt-sds-l" {...props} />
	);
}

const panhumanMdxComponents = {
	...mdxComponents,
	h2: MapSectionHeading,
	h3: MapSubheading,
};

interface PanhumanMapProps {
	stats: IntegratedMapStats | null;
	// Public URL of the map's .h5ad; null where there is no download host
	// (rdev/staging), which disables the button like on the dataset pages.
	downloadUrl: string | null;
}

export const getServerSideProps: GetServerSideProps<
	PanhumanMapProps
> = async () => {
	const stats = await fetchIntegratedMapStats(MAP_ID);
	// Prod CloudFront domain (runtime, server-only), as for the datasets.
	const downloadBase = process.env.DATASETS_DOWNLOAD_URL ?? null;
	const downloadUrl =
		downloadBase && stats?.grasspvizDataset
			? getIntegratedMapDownloadUrl(downloadBase, stats.grasspvizDataset)
			: null;
	return {
		props: {
			stats: stats ? JSON.parse(JSON.stringify(stats)) : null,
			downloadUrl,
		},
	};
};

export default function PanhumanMapPage({
	stats,
	downloadUrl,
}: PanhumanMapProps) {
	// The 3D UMAP zarr directory is named after the map's h5ad, so the viewer id
	// follows the same config field the grasspViz link uses.
	const umapId = stats?.grasspvizDataset?.replace(/\.h5ad$/, "") ?? "";
	const defaultAnnotation =
		DEFAULT_ANNOTATIONS.find((key) =>
			stats?.vocabularies.some((vocabulary) => vocabulary.key === key),
		) ?? stats?.defaultColorBy;
	const coarse = stats?.vocabularies[0];

	return (
		<>
			<Head>
				<title>{`${TITLE} | ${SITE_NAME}`}</title>
				<meta name="description" content={DESCRIPTION} />
				<meta property="og:title" content={`${TITLE} | ${SITE_NAME}`} />
				<meta property="og:description" content={DESCRIPTION} />
				<meta property="og:type" content="article" />
				<meta name="twitter:title" content={`${TITLE} | ${SITE_NAME}`} />
				<meta name="twitter:description" content={DESCRIPTION} />
				<link rel="canonical" href={`${SITE_URL}/special_maps/panhuman`} />
			</Head>
			<main className="page-wrap py-sds-xxl">
				<h1 className="prose-sds-header-xl-600-wide mb-sds-s text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
					{TITLE}
				</h1>
				<p className="prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mb-sds-l max-w-[70ch]">
					{INTRODUCTION}
				</p>

				{stats && (
					<dl className="grid grid-cols-2 sm:grid-cols-4 gap-sds-l mb-sds-xl">
						<MapStat
							value={(
								stats.mapProteinCount ?? stats.proteinCount
							).toLocaleString("en-US")}
							label="proteins mapped"
						/>
						<MapStat value={String(SOURCE_MAP_COUNT)} label="source maps" />
						<MapStat
							value={String(coarse?.compartmentCount ?? "—")}
							label={`compartments (${coarse?.label ?? ""})`}
						/>
						<MapStat
							value={String(stats.vocabularies.length)}
							label="annotation vocabularies"
						/>
					</dl>
				)}

				<section className="mb-sds-xl">
					<h2 className="prose-sds-header-l-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary mb-sds-s">
						Explore the map
					</h2>
					<div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-sds-m mb-sds-m">
						<p className="prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary max-w-[70ch]">
							{EXPLORE_DESCRIPTION}
						</p>
						{stats && (
							<div className="flex flex-col items-stretch gap-sds-xs shrink-0">
								<Button
									sdsStyle="solid"
									sdsType="primary"
									href={grasspvizUrlForMapDataset(
										stats.grasspvizDataset,
										defaultAnnotation,
									)}
									target="_blank"
									rel="noopener noreferrer"
									endIcon={<Icon sdsIcon="ChevronRight" sdsSize="xs" />}
								>
									Open in grasspViz
								</Button>
								{downloadUrl ? (
									<Button
										sdsType="secondary"
										sdsStyle="solid"
										href={downloadUrl}
									>
										Download
									</Button>
								) : (
									<Tooltip
										title="Downloads unavailable in this environment"
										placement="top"
									>
										{/* span wrapper: MUI Tooltip needs a non-disabled child to catch hover */}
										<span className="flex flex-col">
											<Button sdsType="secondary" sdsStyle="solid" disabled>
												Download
											</Button>
										</span>
									</Tooltip>
								)}
							</div>
						)}
					</div>
					{umapId && (
						<div className="h-[70vh] min-h-[420px] w-full bg-black text-white flex items-center justify-center rounded-lg overflow-hidden">
							<ThreeDUmap
								id={umapId}
								defaultAttribute={defaultAnnotation}
								attributeLabel="Annotation"
								// The map's layout spans ~4 units against a dataset's ~17,
								// and packs 9.5k proteins into it.
								pointSize={0.07}
								cameraDistance={5}
							/>
						</div>
					)}
				</section>

				<PanhumanContent components={panhumanMdxComponents} />
			</main>
		</>
	);
}

function MapStat({ value, label }: { value: string; label: string }) {
	return (
		<div className="border-l-2 border-light-sds-color-semantic-base-border-default dark:border-dark-sds-color-semantic-base-border-default pl-sds-m">
			<dt className="prose-sds-header-l-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary tabular-nums">
				{value}
			</dt>
			<dd className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
				{label}
			</dd>
		</div>
	);
}
