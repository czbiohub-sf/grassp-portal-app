import { Button, Link, Tooltip } from "@czi-sds/components";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import { fetchDatasetById } from "../../lib/data/datasets";
import {
	DatasetMetadataFields,
	getPublicationLabel,
} from "../../src/components/datasets/DatasetDetailsPanel";
import { ThreeDUmap } from "../../src/components/datasets/ThreeDUmap";
import { NotFound } from "../../src/components/NotFound";
import { SITE_NAME, SITE_URL } from "../../src/seo";
import type { DatasetDetailsItem } from "../../src/types/datasets";
import { getDatasetDownloadUrl } from "../../src/utils/downloadUrl";

interface DatasetDetailProps {
	dataset: DatasetDetailsItem | null;
	datasetsDownloadUrl: string | null;
}

export const getServerSideProps: GetServerSideProps<
	DatasetDetailProps
> = async (ctx) => {
	// Prod CloudFront domain (runtime, server-only). null in rdev/staging → no download link.
	const datasetsDownloadUrl = process.env.DATASETS_DOWNLOAD_URL ?? null;
	const id = typeof ctx.params?.id === "string" ? ctx.params.id : "";
	if (!id) {
		return { props: { dataset: null, datasetsDownloadUrl } };
	}
	const dataset = await fetchDatasetById(id);
	if (!dataset) {
		return { props: { dataset: null, datasetsDownloadUrl } };
	}
	return {
		props: {
			dataset: JSON.parse(JSON.stringify(dataset)),
			datasetsDownloadUrl,
		},
	};
};

export default function DatasetDetailPage({
	dataset,
	datasetsDownloadUrl,
}: DatasetDetailProps) {
	if (!dataset) {
		return <NotFound message="Dataset not found" />;
	}

	const downloadUrl = datasetsDownloadUrl
		? getDatasetDownloadUrl(datasetsDownloadUrl, dataset._id)
		: null;
	const title = dataset.publication_title
		? `${dataset.publication_title} | ${SITE_NAME}`
		: `Dataset ${dataset._id} | ${SITE_NAME}`;
	const description = [
		dataset.publication_title,
		dataset.publication_journal &&
			`Published in ${dataset.publication_journal}`,
		`${dataset.protein_count} proteins, ${dataset.sample_count} fractions`,
	]
		.filter(Boolean)
		.join(". ");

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
				<link rel="canonical" href={`${SITE_URL}/datasets/${dataset._id}`} />
			</Head>
			<div className="flex flex-col-reverse mt-[calc(48px-24px)] lg:mt-0 lg:flex-row gap-sds-xl lg:gap-0">
				<div className="lg:w-[30%] px-sds-xl py-sds-xl lg:overflow-y-auto lg:max-h-[calc(100vh-48px)]">
					<div className="prose-sds-caps-xxs-600-wide mb-sds-xs">Dataset</div>
					<h1 className="prose-sds-header-xl-600-wide mb-sds-xs">
						{dataset.publication_title}
					</h1>
					<p className="prose-sds-body-xs-400-wide mb-sds-xs">
						{dataset.publication_authors}
					</p>
					<div className="mb-sds-xl">
						{dataset.publication_doi ? (
							<Link href={dataset.publication_doi} target="_blank" sdsSize="xs">
								{getPublicationLabel(dataset) ?? "View publication"}
							</Link>
						) : (
							<span className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
								{getPublicationLabel(dataset) ?? "DOI not available"}
							</span>
						)}
					</div>
					<div className="border border-[#e5e7eb] rounded-sds-m p-sds-m mb-sds-xl">
						<p className="prose-sds-body-xs-400-wide mb-sds-s">
							Download the data as an .h5ad file, or explore the data in
							grasspViz.
						</p>
						<div className="flex items-center gap-sds-xs">
							{downloadUrl ? (
								<Button
									sdsType="secondary"
									sdsStyle="solid"
									href={downloadUrl}
									onClick={(e) => {
										e.stopPropagation();
									}}
								>
									Download
								</Button>
							) : (
								<Tooltip
									title="Downloads unavailable in this environment"
									sdsStyle="dark"
									placement="top"
								>
									{/* span wrapper: MUI Tooltip needs a non-disabled child to catch hover */}
									<span>
										<Button sdsType="secondary" sdsStyle="solid" disabled>
											Download
										</Button>
									</span>
								</Tooltip>
							)}
							<Button
								sdsType="primary"
								sdsStyle="solid"
								onClick={(e) => {
									e.stopPropagation();
									window.open(
										`https://grasspviz.apps.biohub.org/?dataset=${dataset._id}.h5ad`,
										"_blank",
									);
								}}
							>
								Explore
							</Button>
						</div>
					</div>
					<h2 className="prose-sds-header-m-600-wide mb-sds-l">Metadata</h2>
					<DatasetMetadataFields dataset={dataset} layout="vertical" />
				</div>

				<div className="h-[50vh] aspect-square lg:aspect-auto lg:h-[calc(100vh-48px)] lg:w-[70%] bg-black text-white flex items-center justify-center -my-sds-xl lg:my-0 lg:mx-0 lg:px-0">
					<ThreeDUmap id={dataset._id} />
				</div>
			</div>
		</>
	);
}
