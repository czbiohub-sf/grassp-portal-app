import {
	DropdownMenu,
	Icon,
	InputDropdown,
	Link,
	Tag,
	Tooltip,
} from "@czi-sds/components";
import type { MouseEvent, ReactNode, SyntheticEvent } from "react";
import { useState } from "react";
import { compartmentColor } from "../../lib/compartment-colors";
import { grasspvizUrlForMap } from "../../lib/grasspviz";
import { useThemeMode } from "../../theme-context";
import type {
	AnnotationStats,
	GrasspAnnotationKey,
	IntegratedMapAnnotation,
	IntegratedMapAnnotationVariant,
	UniProtMetadata,
} from "../../types/proteins";
import {
	DEFAULT_GRASSP_ANNOTATION,
	GRASSP_ANNOTATION_OPTIONS,
} from "../../types/proteins";
import { AnnotationPieChart } from "./AnnotationPieChart";
import { AnnotationWordCloud } from "./AnnotationWordCloud";

type ChartMode = "wordcloud" | "piechart";

interface ProteinStatsSectionProps {
	uniprotId: string;
	metadata: UniProtMetadata | undefined;
	annotations: AnnotationStats;
	subcellularLocations: string[];
	ensemblGeneId: string | null;
	entryName: string | undefined;
	integratedMapAnnotation: IntegratedMapAnnotation | null;
	// TEMPORARY: owned by the page so the datasets table follows the same column.
	annotationColumn: GrasspAnnotationKey;
	onAnnotationColumnChange: (value: GrasspAnnotationKey) => void;
}

export function ProteinStatsSection({
	uniprotId,
	metadata,
	annotations,
	subcellularLocations,
	ensemblGeneId,
	entryName,
	integratedMapAnnotation,
	annotationColumn,
	onAnnotationColumnChange,
}: ProteinStatsSectionProps) {
	const organismId = metadata?.organism_id;
	const genePrimary = metadata?.gene_primary;
	const isHuman = organismId === 9606;
	const showOpenCell = isHuman && !!ensemblGeneId;
	const showHpa = isHuman && !!ensemblGeneId;
	const stringUrl = `https://string-db.org/cgi/network?identifiers=${uniprotId}${organismId ? `&species=${organismId}` : ""}`;
	const [chartMode, setChartMode] = useState<ChartMode>("wordcloud");
	// A payload without per-column counts only carries the default column's.
	const grasspAnnotations =
		annotations.harmonizedByColumn?.[annotationColumn] ??
		(annotationColumn === DEFAULT_GRASSP_ANNOTATION
			? annotations.harmonized
			: []);
	return (
		<section className="mb-sds-l">
			<div className="grid grid-cols-1 lg:grid-cols-3 gap-sds-l">
				<div>
					<h1 className="prose-sds-header-xl-600-wide mb-sds-s">
						{metadata?.gene_primary || uniprotId}
						{metadata?.gene_primary && (
							<span className="text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary font-normal ml-sds-s prose-sds-header-l-400-wide">
								({uniprotId}
								{entryName && ` · ${entryName}`})
							</span>
						)}
					</h1>
					{metadata?.protein_name && (
						<p className="prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary mb-sds-xs">
							{metadata.protein_name}
						</p>
					)}
					{metadata?.organism_name && (
						<p className="prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary italic mb-sds-l">
							{metadata.organism_name}
						</p>
					)}

					<h2 className="prose-sds-header-xl-600-wide mb-sds-s text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
						Protein Info (UniProt)
					</h2>
					<dl className="flex flex-wrap gap-x-sds-xl gap-y-sds-xs">
						<div className="flex items-baseline gap-sds-xs">
							<dt className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
								UniProt ID:
							</dt>
							<dd className="prose-sds-body-s-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
								<Link
									href={`https://www.uniprot.org/uniprotkb/${uniprotId}`}
									target="_blank"
									sdsSize="s"
									fontWeight="bold"
									sdsStyle="dashed"
								>
									{uniprotId}
								</Link>
							</dd>
						</div>

						{metadata?.gene_primary && (
							<div className="flex items-baseline gap-sds-xs">
								<dt className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
									UniProt Gene Name:
								</dt>
								<dd className="prose-sds-body-s-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
									{metadata.gene_primary}
								</dd>
							</div>
						)}

						{metadata?.organism_name && (
							<div className="flex items-baseline gap-sds-xs">
								<dt className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
									Organism:
								</dt>
								<dd className="prose-sds-body-s-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
									{metadata.organism_name}
								</dd>
							</div>
						)}

						{subcellularLocations.length > 0 && (
							<div className="flex items-start gap-sds-xs w-full flex-col">
								<dt className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
									Subcellular Location (
									<Link
										href={`https://www.uniprot.org/uniprotkb/${uniprotId}/entry#subcellular_location`}
										target="_blank"
										sdsSize="xs"
										sdsStyle="dashed"
										className="normal-case"
									>
										UniProt
									</Link>
									):
								</dt>
								<dd className="flex flex-wrap gap-sds-xs">
									{subcellularLocations.map((location) => (
										<Tag
											key={location}
											label={location}
											sdsStyle="rounded"
											sdsType="secondary"
											hover={false}
										/>
									))}
								</dd>
							</div>
						)}

						<div className="flex items-start gap-sds-xs w-full flex-col">
							<dt className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
								External Resources:
							</dt>
							<dd className="flex flex-wrap gap-x-sds-l gap-y-sds-xs">
								<Link
									href={stringUrl}
									target="_blank"
									sdsSize="s"
									sdsStyle="dashed"
								>
									STRING
								</Link>
								{showOpenCell && (
									<Link
										href={`https://opencell.sf.czbiohub.org/gene/${ensemblGeneId}`}
										target="_blank"
										sdsSize="s"
										sdsStyle="dashed"
									>
										OpenCell
									</Link>
								)}
								{showHpa && (
									<Link
										href={`https://www.proteinatlas.org/${ensemblGeneId}${genePrimary ? `-${genePrimary}` : ""}`}
										target="_blank"
										sdsSize="s"
										sdsStyle="dashed"
									>
										Human Protein Atlas
									</Link>
								)}
							</dd>
						</div>
					</dl>
				</div>

				<div className="lg:col-span-2 flex flex-col gap-sds-l">
					<ChartModeTabs mode={chartMode} onChange={setChartMode} />

					<div className="grid grid-cols-1 sm:grid-cols-2 gap-sds-l">
						<div className="border border-light-sds-color-semantic-base-border-default dark:border-dark-sds-color-semantic-base-border-default rounded-lg p-sds-l flex flex-col">
							<div className="flex flex-wrap items-center justify-between gap-x-sds-s gap-y-sds-xs mb-sds-s">
								<h3 className="prose-sds-body-s-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
									<Tooltip
										title="Localization assigned by reprocessing every dataset with grassp's independent diffusion algorithm seeded either with the UniProt full subcellular location vocabulary (Fine resolution) or a subset of major organelles (Coarse resolution)."
										arrow
									>
										<span className="inline-flex items-center">
											grassp Annotations
											<Icon
												sdsIcon="InfoCircle"
												sdsSize="xs"
												className="ml-sds-xxs mb-[1px]"
											/>
										</span>
									</Tooltip>
								</h3>
								{/* TEMPORARY: pick which grassp annotation column the charts show. */}
								<AnnotationColumnSelect
									value={annotationColumn}
									onChange={onAnnotationColumnChange}
								/>
							</div>
							<div className="flex-1 flex items-center justify-center">
								{grasspAnnotations.length === 0 ? (
									<p className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary text-center">
										No annotations at this resolution.
									</p>
								) : chartMode === "piechart" ? (
									<AnnotationPieChart
										data={grasspAnnotations}
										width={240}
										height={240}
									/>
								) : (
									<AnnotationWordCloud
										key={annotationColumn}
										data={grasspAnnotations}
										width={350}
										height={200}
									/>
								)}
							</div>
						</div>

						{annotations.author.length > 0 && (
							<div className="border border-light-sds-color-semantic-base-border-default dark:border-dark-sds-color-semantic-base-border-default rounded-lg p-sds-l flex flex-col">
								<h3 className="prose-sds-body-s-600-wide mb-sds-s text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
									<Tooltip
										title="Cellular compartment annotation assigned by the original publication. Only capitalization was unified; synonymous terms are not collapsed."
										arrow
										sdsStyle="dark"
									>
										<span className="inline-flex items-center">
											Author Annotations
											<Icon
												sdsIcon="InfoCircle"
												sdsSize="xs"
												className="ml-sds-xxs mb-[1px]"
											/>
										</span>
									</Tooltip>
								</h3>
								<div className="flex-1 flex items-center justify-center">
									{chartMode === "piechart" ? (
										<AnnotationPieChart
											data={annotations.author}
											width={240}
											height={240}
										/>
									) : (
										<AnnotationWordCloud
											data={annotations.author}
											width={350}
											height={200}
										/>
									)}
								</div>
							</div>
						)}
					</div>
					{integratedMapAnnotation?.harmonized_annotation && (
						<IntegratedMapCard map={integratedMapAnnotation} />
					)}
				</div>
			</div>
			{metadata?.function && (
				<div className="mt-sds-l">
					<h3 className="prose-sds-header-l-600-wide mb-sds-s text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
						Function
					</h3>
					<CollapsibleFunction>
						{renderFunctionWithCitations(metadata.function)}
					</CollapsibleFunction>
				</div>
			)}
		</section>
	);
}

function CollapsibleFunction({ children }: { children: ReactNode }) {
	const [expanded, setExpanded] = useState(false);

	return (
		<div>
			<p
				className={`prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary ${
					expanded
						? ""
						: "line-clamp-3 [mask-image:linear-gradient(to_bottom,#000_60%,transparent)]"
				}`}
			>
				{children}
			</p>
			<button
				type="button"
				onClick={() => setExpanded((v) => !v)}
				className="mt-sds-xs inline-flex items-center gap-sds-xxs prose-sds-body-xs-600-wide text-light-sds-color-semantic-base-accent-text-action dark:text-dark-sds-color-semantic-base-accent-text-action"
				aria-expanded={expanded}
			>
				{expanded ? "Show less" : "Show more"}
				<Icon sdsIcon={expanded ? "ChevronUp" : "ChevronDown"} sdsSize="xs" />
			</button>
		</div>
	);
}

function renderFunctionWithCitations(text: string) {
	const parts = text.split(/(PubMed:\d+)/g);
	return parts.map((part, i) => {
		const match = part.match(/^PubMed:(\d+)$/);
		const key = `${i}-${part}`;
		if (!match) return <span key={key}>{part}</span>;
		const pmid = match[1];
		return (
			<Link
				key={key}
				href={`https://www.uniprot.org/citations/${pmid}`}
				target="_blank"
				sdsSize="s"
				sdsStyle="dashed"
			>
				PubMed:{pmid}
			</Link>
		);
	});
}

// TEMPORARY: annotation-column picker for the grassp Annotations charts.
function AnnotationColumnSelect({
	value,
	onChange,
}: {
	value: GrasspAnnotationKey;
	onChange: (value: GrasspAnnotationKey) => void;
}) {
	return (
		<OptionSelect
			options={GRASSP_ANNOTATION_OPTIONS}
			value={value}
			onChange={(key) => onChange(key as GrasspAnnotationKey)}
			className="shrink-0"
		/>
	);
}

// Dropdown over {key, label} options, styled to sit above a chart.
function OptionSelect({
	options: optionList,
	value,
	onChange,
	className = "mb-sds-s",
}: {
	options: readonly { key: string; label: string }[];
	value: string;
	onChange: (value: string) => void;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
	const options = optionList.map((o) => ({ name: o.label, key: o.key }));
	const selected = options.find((o) => o.key === value) ?? options[0];

	return (
		<div className={className}>
			<InputDropdown
				label={selected.name}
				sdsStyle="square"
				sdsType="value"
				value={selected.name}
				className="w-full"
				onClick={(e: MouseEvent<HTMLElement>) => {
					if (open) {
						setOpen(false);
						setAnchorEl(null);
					} else {
						setAnchorEl(e.currentTarget);
						setOpen(true);
					}
				}}
			/>
			{/* SDS DropdownMenu onChange includes string/array in the union due to MUI's FreeSolo generic */}
			<DropdownMenu
				open={open}
				anchorEl={anchorEl}
				search={false}
				options={options}
				value={selected}
				onChange={(
					_: SyntheticEvent,
					newValue:
						| string
						| (typeof options)[number]
						| (string | (typeof options)[number])[]
						| null,
				) => {
					if (
						newValue &&
						!Array.isArray(newValue) &&
						typeof newValue !== "string"
					) {
						onChange(newValue.key);
					}
					setOpen(false);
				}}
				onClickAway={() => setOpen(false)}
			/>
		</div>
	);
}

const MAX_MAP_BARS = 8;

// The integrated map is imported with more annotations than the page offers.
// These two are independent diffusion seeded with the UniProt vocabulary.
const MAP_RESOLUTION_LABELS: Record<string, string> = {
	ind_diff_uniprot_coarse: "Coarse resolution",
	ind_diff_uniprot_fine: "Fine resolution",
	// The names the map carried before it was aligned with the per-dataset maps.
	ann_uniprot_resolved: "Coarse resolution",
	ann_uniprot_fine_resolved: "Fine resolution",
};

// TEMPORARY: the integrated-map card, with a picker over the map's annotations
// (each carries its own per-compartment probabilities, read from the map's obsm).
function IntegratedMapCard({ map }: { map: IntegratedMapAnnotation }) {
	const { isDarkMode: isDark } = useThemeMode();
	// Maps imported before they carried a choice only have the top-level fields.
	const imported: IntegratedMapAnnotationVariant[] = map.annotations?.length
		? map.annotations
		: [
				{
					key: map.color_by,
					label: map.color_by,
					color_by: map.color_by,
					annotation: map.harmonized_annotation,
					probability: map.harmonized_annotation_probability,
					probabilities: map.annotation_probabilities ?? [],
				},
			];
	// Offer only the two UniProt annotations, named by resolution like the
	// charts above. A map that carries neither keeps its own list and labels.
	const byResolution = imported
		.filter((v) => v.key in MAP_RESOLUTION_LABELS)
		.map((v) => ({ ...v, label: MAP_RESOLUTION_LABELS[v.key] }));
	const variants = byResolution.length > 0 ? byResolution : imported;
	const [variantKey, setVariantKey] = useState(variants[0].key);
	const variant = variants.find((v) => v.key === variantKey) ?? variants[0];
	const organism =
		map.organism_adjective.charAt(0).toUpperCase() +
		map.organism_adjective.slice(1);
	const scored = (
		variant.probabilities?.length
			? variant.probabilities
			: variant.annotation
				? [
						{
							compartment: variant.annotation,
							probability: variant.probability ?? 0,
						},
					]
				: []
	).filter((d) => d.probability > 0.05);
	// Fine-grained annotations score hundreds of terms independently (the scores
	// don't sum to 1), so cap the list instead of rendering dozens of bars.
	const bars = scored.slice(0, MAX_MAP_BARS);
	const hiddenBars = scored.length - bars.length;

	return (
		<div className="border border-light-sds-color-semantic-base-accent-border-default dark:border-dark-sds-color-semantic-base-accent-border-default bg-black/[0.02] dark:bg-white/[0.03] rounded-lg p-sds-l">
			<div className="flex items-center justify-between gap-sds-m mb-sds-s">
				<h3 className="prose-sds-body-s-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
					<Tooltip
						title={`High-confidence localization from the integrated pan-${map.organism_adjective} map, a single map built from all unperturbed ${map.organism_adjective} datasets. Annotated by grassp's independent diffusion algorithm seeded either with the UniProt full subcellular location vocabulary (Fine resolution) or a subset of major organelles (Coarse resolution).`}
						arrow
						sdsStyle="dark"
					>
						<span className="inline-flex items-center">
							Integrated Pan-{organism} Map
							<Icon
								sdsIcon="InfoCircle"
								sdsSize="xs"
								className="ml-sds-xxs mb-[1px]"
							/>
						</span>
					</Tooltip>
				</h3>
				<div className="flex items-center gap-sds-m">
					{variants.length > 1 && (
						<OptionSelect
							options={variants}
							value={variant.key}
							onChange={setVariantKey}
							className="shrink-0"
						/>
					)}
					<Link
						href={grasspvizUrlForMap({ ...map, color_by: variant.color_by })}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex items-center gap-sds-xxs whitespace-nowrap"
					>
						Explore
						<Icon sdsIcon="ChevronRight" sdsSize="xs" />
					</Link>
				</div>
			</div>
			{bars.length === 0 ? (
				<p className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
					No {variant.label.toLowerCase()} annotation for this protein.
				</p>
			) : (
				<div className="flex flex-col gap-sds-xs">
					{bars.map((d) => (
						<div key={d.compartment} className="flex items-center gap-sds-s">
							<span
								className="inline-block w-[10px] h-[10px] rounded-full shrink-0"
								style={{
									backgroundColor: compartmentColor(d.compartment, isDark),
								}}
							/>
							<span
								title={d.compartment}
								className="prose-sds-body-s-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary whitespace-nowrap w-[220px] shrink-0 truncate"
							>
								{d.compartment}
							</span>
							<div className="h-[6px] flex-1 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
								<div
									className="h-full rounded-full"
									style={{
										width: `${Math.round(d.probability * 100)}%`,
										backgroundColor: compartmentColor(d.compartment, isDark),
									}}
								/>
							</div>
							<span className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary whitespace-nowrap tabular-nums w-[36px] text-right">
								{d.probability.toFixed(2)}
							</span>
						</div>
					))}
					{hiddenBars > 0 && (
						<p className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
							+{hiddenBars} more above 0.05
						</p>
					)}
				</div>
			)}
		</div>
	);
}

function ChartModeTabs({
	mode,
	onChange,
}: {
	mode: ChartMode;
	onChange: (mode: ChartMode) => void;
}) {
	const active =
		"prose-sds-body-xs-600-wide border-b-2 border-light-sds-color-semantic-base-accent-border-default dark:border-dark-sds-color-semantic-base-accent-border-default text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary";
	const inactive =
		"prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary hover:text-light-sds-color-semantic-base-text-secondary dark:hover:text-dark-sds-color-semantic-base-text-secondary";

	return (
		<div className="flex gap-sds-l border-b border-light-sds-color-semantic-base-border-default dark:border-dark-sds-color-semantic-base-border-default">
			<button
				type="button"
				className={`pb-sds-xs px-sds-xxs -mb-px ${mode === "wordcloud" ? active : inactive}`}
				onClick={() => onChange("wordcloud")}
			>
				Word Cloud
			</button>
			<button
				type="button"
				className={`pb-sds-xs px-sds-xxs -mb-px ${mode === "piechart" ? active : inactive}`}
				onClick={() => onChange("piechart")}
			>
				Pie Chart
			</button>
		</div>
	);
}
