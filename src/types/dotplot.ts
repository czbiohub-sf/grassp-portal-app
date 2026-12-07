// Types and constants for the protein localization dot plot. Kept free of any
// server-only imports (e.g. MongoDB) so the client component can import the
// runtime `DOT_PLOT_AXES` value without pulling the data layer into the bundle.

// The dimension cell-line columns are grouped by (the bracket under the x-axis).
export type DotPlotAxis = "tissue" | "organ" | "system";
export const DOT_PLOT_AXES: DotPlotAxis[] = ["tissue", "system"];

// One x-axis column: a cell line (e.g. "U2OS") or a primary tissue
// (e.g. "cerebral cortex (primary)").
export interface DotPlotColumn {
	/** stable identity used to join cells to columns */
	key: string;
	/** display label */
	label: string;
}

// A contiguous run of columns sharing the same grouping value (tissue / organ /
// system), drawn as a bracket line with the name below.
export interface DotPlotGroup {
	name: string;
	/** inclusive start index into `columns` */
	start: number;
	/** inclusive end index into `columns` */
	end: number;
}

// Per (annotation, column) cell of the dot plot.
export interface DotPlotCell {
	annotation: string;
	column: string;
	/** number of datasets supporting this (column, annotation) — drives dot size */
	datasetCount: number;
	/** mean propagated-annotation probability across datasets — drives dot color */
	meanProb: number;
	/** contributing datasets, sorted by probability desc — shown on hover */
	datasets: { dataset: string; prob: number }[];
}

export interface DotPlotAxisLayout {
	/** x-axis order: cell-line / primary-tissue columns, contiguous within group */
	columns: DotPlotColumn[];
	/** grouping brackets over the columns */
	groups: DotPlotGroup[];
	/** y-axis order: annotations by total dataset support (most-supported last/bottom) */
	annotations: string[];
	cells: DotPlotCell[];
	/** max datasetCount across cells — used to scale dot sizes */
	maxDatasetCount: number;
}

// One layout per grouping dimension; the client switches between them via tabs.
export type ProteinTissueLocalization = Record<DotPlotAxis, DotPlotAxisLayout>;
