import { interpolateViridis } from "d3";
import { useEffect, useId, useRef, useState } from "react";
import {
	DOT_PLOT_AXES,
	type DotPlotAxis,
	type ProteinTissueLocalization,
} from "@/types/dotplot";

interface ProteinTissueDotPlotProps {
	data: ProteinTissueLocalization;
}

// Layout constants (px). Column width is sized so all columns fit the available
// width (no horizontal scroll), capped so few columns don't drift too far apart.
const CELL_W_MAX = 96;
const CELL_W_FALLBACK = 48; // used before the container width is measured (SSR)
const CELL_H = 34;
// Bottom margin holds: vertical column labels (TICK_ZONE), then the group
// bracket line, then the angled group name (which needs its own vertical extent).
const TICK_ZONE = 80;
const GROUP_LINE_DY = TICK_ZONE + 8;
const GROUP_NAME_DY = TICK_ZONE + 16;
const MARGIN = { top: 24, right: 110, bottom: TICK_ZONE + 114, left: 180 };
// The left margin grows with the longest row label, up to this width.
const MARGIN_LEFT_MAX = 300;
// Average width of a character in a 12px row label.
const ROW_LABEL_CHAR_W = 6.6;
const R_MIN = 3;
const R_MAX = 15;
// Max chars per label line before wrapping to a second line.
const LABEL_MAX_CHARS = 16;
const LABEL_FONT = 10;

const AXIS_LABEL: Record<DotPlotAxis, string> = {
	tissue: "Cell Line by Tissue",
	organ: "Organ",
	system: "Cell Line by Biological System",
};

function truncate(s: string, n: number): string {
	return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function capitalize(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

// Wrap a column label onto at most two lines, breaking at the space nearest the
// middle (or mid-string if there's no space). Long lines are then truncated.
function splitLabel(s: string): string[] {
	if (s.length <= LABEL_MAX_CHARS) return [s];
	const mid = Math.floor(s.length / 2);
	let breakAt = -1;
	let bestDist = Number.POSITIVE_INFINITY;
	for (let i = 0; i < s.length; i++) {
		if (s[i] === " ") {
			const dist = Math.abs(i - mid);
			if (dist < bestDist) {
				bestDist = dist;
				breakAt = i;
			}
		}
	}
	const [a, b] =
		breakAt === -1
			? [s.slice(0, mid), s.slice(mid)]
			: [s.slice(0, breakAt), s.slice(breakAt + 1)];
	return [truncate(a, LABEL_MAX_CHARS), truncate(b, LABEL_MAX_CHARS)];
}

interface HoverState {
	annotation: string;
	column: string;
	group: string;
	datasetCount: number;
	meanProb: number;
	datasets: { dataset: string; prob: number }[];
	x: number;
	y: number;
}

function radiusFor(count: number, maxCount: number, rMax: number): number {
	const rMin = Math.min(R_MIN, rMax);
	if (maxCount <= 0) return rMin;
	// area-proportional: r ∝ sqrt(count)
	return rMin + (rMax - rMin) * Math.sqrt(count / maxCount);
}

export function ProteinTissueDotPlot({ data }: ProteinTissueDotPlotProps) {
	const [axis, setAxis] = useState<DotPlotAxis>("tissue");
	const [hover, setHover] = useState<HoverState | null>(null);
	const gradientId = useId();

	// Measure the available width so columns can spread to fill it.
	const containerRef = useRef<HTMLDivElement>(null);
	const [containerWidth, setContainerWidth] = useState(0);
	useEffect(() => {
		const el = containerRef.current;
		if (!el) return;
		const ro = new ResizeObserver((entries) => {
			for (const entry of entries) setContainerWidth(entry.contentRect.width);
		});
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	const { columns, groups, annotations, cells, maxDatasetCount } = data[axis];

	// Room for the row labels: the default margin, widened for long names (the
	// fine-resolution vocabulary) up to a cap; anything longer is truncated.
	const longestLabel = Math.max(0, ...annotations.map((a) => a.length));
	const marginLeft = Math.min(
		MARGIN_LEFT_MAX,
		Math.max(MARGIN.left, Math.ceil(longestLabel * ROW_LABEL_CHAR_W) + 16),
	);
	const maxRowLabelChars = Math.floor((marginLeft - 16) / ROW_LABEL_CHAR_W);

	// column key -> index / label / group name lookups
	const colIndex = new Map(columns.map((c, i) => [c.key, i]));
	const colLabel = new Map(columns.map((c) => [c.key, c.label]));
	const colGroup = new Map<string, string>();
	for (const g of groups) {
		for (let i = g.start; i <= g.end; i++) {
			const col = columns[i];
			if (col) colGroup.set(col.key, g.name);
		}
	}

	// Size columns so they all fit the available width (no scroll), capped so a
	// few columns don't drift too far apart. Falls back before measurement (SSR).
	const available = containerWidth - marginLeft - MARGIN.right;
	const cellW =
		columns.length === 0
			? CELL_W_MAX
			: available > 0
				? Math.min(CELL_W_MAX, available / columns.length)
				: CELL_W_FALLBACK;

	// Dots must fit their column; scale the max radius down for narrow columns.
	const rMax = Math.max(4, Math.min(R_MAX, cellW / 2 - 2));

	const plotW = columns.length * cellW;
	const plotH = annotations.length * CELL_H;
	const svgW = marginLeft + plotW + MARGIN.right;
	const svgH = MARGIN.top + plotH + MARGIN.bottom;
	const plotBottom = MARGIN.top + plotH;

	const xFor = (column: string) =>
		marginLeft + (colIndex.get(column) ?? 0) * cellW + cellW / 2;
	const yFor = (annotation: string) =>
		MARGIN.top + annotations.indexOf(annotation) * CELL_H + CELL_H / 2;

	const gridClass =
		"stroke-light-sds-color-semantic-base-border-default dark:stroke-dark-sds-color-semantic-base-border-default";
	const axisTextClass =
		"fill-current text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary";
	const groupLineClass =
		"stroke-current text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary";
	const groupNameClass =
		"fill-current text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary";

	// Vertical colorbar gradient (mean probability 0..1).
	const colorbarStops = Array.from({ length: 11 }, (_, i) => i / 10);

	return (
		<div>
			<AxisTabs axis={axis} onChange={setAxis} />

			{cells.length === 0 ? (
				<div className="flex items-center justify-center py-sds-xl text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary prose-sds-body-s-400-wide">
					No human localization data for this protein.
				</div>
			) : (
				<div className="flex items-start gap-sds-xl">
					{/* Outer wrapper is the positioning context but does NOT clip, so the
					    tooltip can bleed outside the plot (like the word cloud). The inner
					    div owns the horizontal scroll. */}
					<div className="relative min-w-0 flex-1">
						<div ref={containerRef} className="overflow-x-auto">
							<svg
								width={svgW}
								height={svgH}
								viewBox={`0 0 ${svgW} ${svgH}`}
								role="img"
								aria-label={`Protein localization by cell line, grouped by ${axis}`}
							>
								<title>{`Protein localization by cell line, grouped by ${axis}`}</title>

								{/* alternating group shading bands (behind everything) */}
								{groups.map((g, gi) =>
									gi % 2 === 1 ? (
										<rect
											key={`band-${g.name}`}
											x={marginLeft + g.start * cellW}
											y={MARGIN.top}
											width={(g.end - g.start + 1) * cellW}
											height={plotH + TICK_ZONE}
											className="fill-current text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary"
											opacity={0.05}
										/>
									) : null,
								)}

								{/* gridlines */}
								{columns.map((c) => (
									<line
										key={`vx-${c.key}`}
										x1={xFor(c.key)}
										x2={xFor(c.key)}
										y1={MARGIN.top}
										y2={plotBottom}
										className={gridClass}
										strokeWidth={1}
										opacity={0.35}
									/>
								))}
								{annotations.map((a) => (
									<line
										key={`hz-${a}`}
										x1={marginLeft}
										x2={marginLeft + plotW}
										y1={yFor(a)}
										y2={yFor(a)}
										className={gridClass}
										strokeWidth={1}
										opacity={0.35}
									/>
								))}

								{/* y-axis (annotation) labels */}
								{annotations.map((a) => (
									<text
										key={`yl-${a}`}
										x={marginLeft - 10}
										y={yFor(a)}
										textAnchor="end"
										dominantBaseline="central"
										className={axisTextClass}
										style={{ fontSize: 12 }}
									>
										<title>{a}</title>
										{a.length > maxRowLabelChars
											? `${a.slice(0, maxRowLabelChars - 1)}…`
											: a}
									</text>
								))}

								{/* x-axis (column) labels, vertical, wrapped to 2 lines if long */}
								{columns.map((c) => {
									const cx = xFor(c.key);
									const labelY = plotBottom + 8;
									const lines = splitLabel(c.label);
									// Two wrapped lines sit as side-by-side vertical columns.
									const offsets =
										lines.length === 1
											? [0]
											: [-LABEL_FONT / 2, LABEL_FONT / 2];
									return lines.map((line, i) => {
										const lx = cx + (offsets[i] ?? 0);
										return (
											<text
												key={`xl-${c.key}-${line}`}
												x={lx}
												y={labelY}
												textAnchor="end"
												className={axisTextClass}
												style={{ fontSize: LABEL_FONT }}
												transform={`rotate(-90, ${lx}, ${labelY})`}
											>
												{line}
											</text>
										);
									});
								})}

								{/* group brackets + names */}
								{groups.map((g) => {
									const left = marginLeft + g.start * cellW + 4;
									const right = marginLeft + (g.end + 1) * cellW - 4;
									const mid = (left + right) / 2;
									return (
										<g key={`grp-${g.name}`}>
											<line
												x1={left}
												x2={right}
												y1={plotBottom + GROUP_LINE_DY}
												y2={plotBottom + GROUP_LINE_DY}
												className={groupLineClass}
												strokeWidth={1.5}
											/>
											<text
												x={mid}
												y={plotBottom + GROUP_NAME_DY}
												textAnchor="end"
												className={groupNameClass}
												style={{ fontSize: 11, fontWeight: 600 }}
												transform={`rotate(-40, ${mid}, ${plotBottom + GROUP_NAME_DY})`}
											>
												{capitalize(g.name)}
											</text>
										</g>
									);
								})}

								{/* dots */}
								{cells.map((c) => {
									const isHovered =
										hover?.annotation === c.annotation &&
										hover?.column === c.column;
									return (
										// biome-ignore lint/a11y/noStaticElementInteractions: hover-only tooltip on a decorative SVG dot; same data is in the datasets table below
										<circle
											key={`${c.annotation}__${c.column}`}
											aria-label={`${c.annotation} in ${colLabel.get(c.column) ?? c.column}: ${c.datasetCount} datasets, mean probability ${c.meanProb.toFixed(2)}`}
											cx={xFor(c.column)}
											cy={yFor(c.annotation)}
											r={radiusFor(c.datasetCount, maxDatasetCount, rMax)}
											fill={interpolateViridis(c.meanProb)}
											stroke={isHovered ? "#111" : "#00000033"}
											strokeWidth={isHovered ? 1.5 : 0.5}
											style={{ cursor: "pointer" }}
											onMouseEnter={(e) => {
												const rect = (
													e.currentTarget.ownerSVGElement as SVGSVGElement
												).getBoundingClientRect();
												setHover({
													annotation: c.annotation,
													column: c.column,
													group: colGroup.get(c.column) ?? "",
													datasetCount: c.datasetCount,
													meanProb: c.meanProb,
													datasets: c.datasets,
													x: e.clientX - rect.left,
													y: e.clientY - rect.top,
												});
											}}
											onMouseMove={(e) => {
												const rect = (
													e.currentTarget.ownerSVGElement as SVGSVGElement
												).getBoundingClientRect();
												setHover((h) =>
													h
														? {
																...h,
																x: e.clientX - rect.left,
																y: e.clientY - rect.top,
															}
														: h,
												);
											}}
											onMouseLeave={() => setHover(null)}
										/>
									);
								})}

								{/* colorbar */}
								<defs>
									<linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
										{colorbarStops.map((s) => (
											<stop
												key={s}
												offset={`${s * 100}%`}
												stopColor={interpolateViridis(s)}
											/>
										))}
									</linearGradient>
								</defs>
								{(() => {
									const barW = 14;
									const barX = marginLeft + plotW + 28;
									// Span the full dot-grid height so the colorbar lines up with the dots.
									const barY = MARGIN.top;
									const barH = plotH;
									return (
										<g>
											<text
												x={barX + barW / 2}
												y={barY - 8}
												textAnchor="middle"
												className={axisTextClass}
												style={{ fontSize: 10 }}
											>
												mean prob
											</text>
											<rect
												x={barX}
												y={barY}
												width={barW}
												height={barH}
												fill={`url(#${gradientId})`}
												stroke="#00000033"
												strokeWidth={0.5}
											/>
											<text
												x={barX + barW + 4}
												y={barY}
												dominantBaseline="hanging"
												className={axisTextClass}
												style={{ fontSize: 10 }}
											>
												1
											</text>
											<text
												x={barX + barW + 4}
												y={barY + barH}
												dominantBaseline="auto"
												className={axisTextClass}
												style={{ fontSize: 10 }}
											>
												0
											</text>
										</g>
									);
								})()}
							</svg>
						</div>

						{hover && (
							<div
								className="absolute pointer-events-none z-10 px-sds-s py-sds-xs rounded-md shadow-lg border max-w-[280px]
								bg-white dark:bg-gray-800
								border-light-sds-color-semantic-base-border-default
								dark:border-dark-sds-color-semantic-base-border-default"
								style={{
									left: `${hover.x + 12}px`,
									top: `${hover.y - 12}px`,
									transform: "translate(0, -100%)",
								}}
							>
								<div className="prose-sds-body-xs-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
									{hover.annotation}
								</div>
								<div className="prose-sds-body-xxs-600-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mb-sds-xxs">
									{colLabel.get(hover.column) ?? hover.column}
									{hover.group ? ` · ${hover.group}` : ""} ·{" "}
									{hover.datasetCount} dataset
									{hover.datasetCount !== 1 ? "s" : ""} · mean prob{" "}
									{hover.meanProb.toFixed(2)}
								</div>
								<div className="prose-sds-body-xxs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary space-y-[1px]">
									{hover.datasets.slice(0, 10).map((d) => (
										<div
											key={d.dataset}
											className="flex justify-between gap-sds-s"
										>
											<span className="truncate">{d.dataset}</span>
											<span className="tabular-nums">{d.prob.toFixed(2)}</span>
										</div>
									))}
									{hover.datasets.length > 10 && (
										<div>+{hover.datasets.length - 10} more</div>
									)}
								</div>
							</div>
						)}
					</div>

					{/* size legend */}
					<SizeLegend maxDatasetCount={maxDatasetCount} rMax={rMax} />
				</div>
			)}
		</div>
	);
}

function AxisTabs({
	axis,
	onChange,
}: {
	axis: DotPlotAxis;
	onChange: (axis: DotPlotAxis) => void;
}) {
	const active =
		"prose-sds-body-xs-600-wide border-b-2 border-light-sds-color-semantic-base-accent-border-default dark:border-dark-sds-color-semantic-base-accent-border-default text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary";
	const inactive =
		"prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary hover:text-light-sds-color-semantic-base-text-secondary dark:hover:text-dark-sds-color-semantic-base-text-secondary";

	return (
		<div className="mb-sds-m">
			<div className="flex items-baseline gap-sds-s">
				<span className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
					Group by:
				</span>
				<div className="flex gap-sds-l border-b border-light-sds-color-semantic-base-border-default dark:border-dark-sds-color-semantic-base-border-default">
					{DOT_PLOT_AXES.map((a) => (
						<button
							key={a}
							type="button"
							className={`pb-sds-xs px-sds-xxs -mb-px ${axis === a ? active : inactive}`}
							onClick={() => onChange(a)}
						>
							{AXIS_LABEL[a]}
						</button>
					))}
				</div>
			</div>
		</div>
	);
}

function SizeLegend({
	maxDatasetCount,
	rMax,
}: {
	maxDatasetCount: number;
	rMax: number;
}) {
	const refs = Array.from(
		new Set(
			[1, Math.round(maxDatasetCount / 2), maxDatasetCount].filter(Boolean),
		),
	).sort((a, b) => a - b);
	const d = rMax * 2;
	return (
		<div className="flex shrink-0 flex-col items-start gap-sds-xs pt-sds-xs">
			<span className="prose-sds-body-xxs-400-wide whitespace-nowrap text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
				# datasets
			</span>
			{[...refs].reverse().map((n) => {
				const r = radiusFor(n, maxDatasetCount, rMax);
				return (
					<div key={n} className="flex items-center gap-sds-xs">
						<svg width={d} height={d} aria-hidden="true">
							{/* fixed mid-grey: legible on both light and dark backgrounds */}
							<circle cx={rMax} cy={rMax} r={r} fill="#9ca3af" />
						</svg>
						<span className="prose-sds-body-xxs-400-wide tabular-nums text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
							{n}
						</span>
					</div>
				);
			})}
		</div>
	);
}
