import { Button, Icon, LoadingIndicator, Panel } from "@czi-sds/components";
import { useMediaQuery } from "@mui/material";
import type { GetServerSideProps } from "next";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { fetchDatasets, fetchFilterOptions } from "../../lib/data/datasets";
import { parseSearchParams } from "../../lib/search-params";
import { DatasetTable } from "../../src/components/datasets/DatasetTable";
import { FilterPanel } from "../../src/components/datasets/FilterPanel";
import { SITE_NAME, SITE_URL } from "../../src/seo";
import {
	type DatasetListItem,
	datasetsSearchSchema,
	type FilterOptions,
} from "../../src/types/datasets";

const DATASETS_DESCRIPTION =
	"Browse and filter subcellular proteomics datasets in the grassp data portal.";

interface DatasetsPageProps {
	datasets: DatasetListItem[];
	totalCount: number;
	filterOptions: FilterOptions;
	datasetsDownloadUrl: string | null;
}

export const getServerSideProps: GetServerSideProps<DatasetsPageProps> = async (
	ctx,
) => {
	const search = parseSearchParams(datasetsSearchSchema, ctx.query);
	const [result, filterOptions] = await Promise.all([
		fetchDatasets(search),
		fetchFilterOptions(),
	]);
	return {
		props: {
			datasets: JSON.parse(JSON.stringify(result.datasets)),
			totalCount: result.totalCount,
			filterOptions,
			// Prod CloudFront domain (runtime, server-only). null in rdev/staging → no download
			// link (nonprod has no CloudFront / no public download).
			datasetsDownloadUrl: process.env.DATASETS_DOWNLOAD_URL ?? null,
		},
	};
};

export default function DatasetsPage({
	datasets,
	totalCount,
	filterOptions,
	datasetsDownloadUrl,
}: DatasetsPageProps) {
	const router = useRouter();
	const isLoading = false; // BProgressProvider handles the visual indicator
	const isMobile = useMediaQuery("(max-width: 768px)");

	const [showFilters, setShowFilters] = useState(!isMobile);
	const [filterComponentKey, setFilterComponentKey] = useState(0);
	const [routeLoading, setRouteLoading] = useState(false);

	useEffect(() => {
		setShowFilters(!isMobile);
	}, [isMobile]);

	useEffect(() => {
		const start = () => setRouteLoading(true);
		const stop = () => setRouteLoading(false);
		router.events.on("routeChangeStart", start);
		router.events.on("routeChangeComplete", stop);
		router.events.on("routeChangeError", stop);
		return () => {
			router.events.off("routeChangeStart", start);
			router.events.off("routeChangeComplete", stop);
			router.events.off("routeChangeError", stop);
		};
	}, [router]);

	const handleClearAll = () => {
		setFilterComponentKey((prev) => prev + 1);
	};

	return (
		<>
			<Head>
				<title>{`Datasets | ${SITE_NAME}`}</title>
				<meta name="description" content={DATASETS_DESCRIPTION} />
				<meta property="og:title" content={`Datasets | ${SITE_NAME}`} />
				<meta property="og:description" content={DATASETS_DESCRIPTION} />
				<meta name="twitter:title" content={`Datasets | ${SITE_NAME}`} />
				<meta name="twitter:description" content={DATASETS_DESCRIPTION} />
				<link rel="canonical" href={`${SITE_URL}/datasets`} />
			</Head>
			<div className="flex h-[calc(100dvh-48px)] overflow-hidden">
				<Panel
					open={showFilters}
					sdsType="basic"
					sx={{
						"& .MuiDrawer-paper": {
							position: "relative",
							width: showFilters ? undefined : "0px !important",
							minWidth: showFilters ? undefined : "0px !important",
							padding: showFilters ? undefined : "0px !important",
							zIndex: 0,
						},
					}}
				>
					<FilterPanel
						filterOptions={filterOptions}
						filterComponentKey={filterComponentKey}
						onClearAll={handleClearAll}
					/>
				</Panel>
				<div className="flex-1 overflow-hidden flex flex-col">
					<div className="flex md:items-center flex-col md:flex-row gap-sds-s p-sds-s">
						<Button
							sdsType="secondary"
							startIcon={<Icon sdsIcon="Filter" sdsSize="s" />}
							onClick={() => setShowFilters((prev) => !prev)}
						>
							{showFilters ? "Hide" : "Show"} Filters
						</Button>
						{(routeLoading || isLoading) && (
							<div className="mt-0.75">
								<LoadingIndicator sdsStyle="minimal" />
							</div>
						)}
					</div>
					<DatasetTable
						datasets={datasets}
						totalCount={totalCount}
						isLoading={routeLoading || isLoading}
						datasetsDownloadUrl={datasetsDownloadUrl}
					/>
				</div>
			</div>
		</>
	);
}
