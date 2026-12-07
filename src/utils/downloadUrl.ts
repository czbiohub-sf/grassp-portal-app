// Build the public CloudFront download URL for a dataset's .h5ad. `base` is the per-env prod
// CloudFront URL (DATASETS_DOWNLOAD_URL), injected server-side via getServerSideProps. It folds in
// the ingest prefix as a path segment (e.g. `<domain>/datasets`) so `<base>/<id>.h5ad` resolves to
// the same S3 key the CLI reads (DATASETS_PREFIX + <id>.h5ad). Keep the two in sync per env. Nonprod
// has no CloudFront, so callers pass null there and render no download link.
export function getDatasetDownloadUrl(base: string, datasetId: string): string {
	return `${base.replace(/\/$/, "")}/${encodeURIComponent(datasetId)}.h5ad`;
}

// Integrated maps (the pan-human map) sit in the same bucket, in a sibling folder of the datasets
// prefix. Must match the folder of `s3_key` in the CLI's integrated_maps_config.py.
const INTEGRATED_MAPS_FOLDER = "grasspViz";

// Public download URL for an integrated map's .h5ad. `base` is the same DATASETS_DOWNLOAD_URL as
// above; only its origin is used, since the map is outside the datasets prefix. A base without a
// scheme can't give an origin, so it returns null (no download button) instead of failing the page.
export function getIntegratedMapDownloadUrl(
	base: string,
	mapFile: string,
): string | null {
	if (!URL.canParse(base)) return null;
	return new URL(
		`/${INTEGRATED_MAPS_FOLDER}/${encodeURIComponent(mapFile)}`,
		base,
	).toString();
}
