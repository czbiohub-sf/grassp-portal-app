import { Icon, Link, Tooltip } from "@czi-sds/components";
import type { DatasetListItem } from "../../types/datasets";
import { formatDate } from "../../utils/formatDate";

// Shared with the column headers in DatasetTable.tsx.
const TECHNIQUE_TOOLTIP =
	"The subcellular proteomics technique used to produce the data. Describes the subcellular enrichment method.";
const FRACTIONS_TOOLTIP =
	"Number of fractions or pull-downs used to separate subcellular compartments. This number does not include replicate runs.";
const PROTEINS_TOOLTIP =
	"Number of unique proteins, counted by UniProt identifier.";
const MASS_SPEC_TOOLTIP =
	"Specifies the mass spectrometry method or quantification approach used, for example DDA, DIA, TMT, or SILAC. DDA and DIA imply label-free quantification.";
const cellosaurusLink = (text: string) => (
	<Link href="https://www.cellosaurus.org/" target="_blank">
		{text}
	</Link>
);
const TISSUE_TOOLTIP = (
	<>
		Manually curated tissue of origin of the profiled cells. Broad tissue,
		followed by a more fine-grained tissue if available. Tissues are specified
		through Uberon ontology IDs; a list of allowed broad tissues can be found{" "}
		<Link
			href="https://github.com/czbiohub-sf/grassp-ontology-guide/blob/9990ccc6d193ad43f49bb67cceba91d6b75c3b13/ontology-assets/tissue_general_list.json"
			target="_blank"
		>
			here
		</Link>
		. Cell lines are assigned tissues according to the{" "}
		{cellosaurusLink("Cellosaurus")} resource.
	</>
);
const CELL_TYPE_TOOLTIP = (
	<>
		Manually curated cell type of the profiled cells. Cell lines are assigned
		cell types according to the {cellosaurusLink("Cellosaurus")} resource.
	</>
);
const CELL_LINE_TOOLTIP = (
	<>
		Manually curated cell line specified by a {cellosaurusLink("Cellosaurus")}{" "}
		ID.
	</>
);
const DISEASE_TOOLTIP =
	"Any underlying disease (e.g. cancer type for cancer cell lines) that is not directly induced by the experimenters.";
const PERTURBATION_TOOLTIP =
	"Experimental perturbation applied to the profiled cells, mainly to study resulting protein localization changes.";
const SYSTEM_TOOLTIP = (
	<>
		Biological system that the profiled cells belong to. This is a broad label
		specified through Uberon ontology terms. Allowed terms can be found{" "}
		<Link
			href="https://github.com/czbiohub-sf/grassp-ontology-guide/blob/9990ccc6d193ad43f49bb67cceba91d6b75c3b13/ontology-assets/system_list.json"
			target="_blank"
		>
			here
		</Link>
		.
	</>
);

interface DatasetDetailsPanelProps {
	dataset: DatasetListItem;
}

interface MetaField {
	label: string;
	value?: string;
	tooltip?: React.ReactNode;
}

function toDoiUrl(doi: string): string {
	return doi.startsWith("http") ? doi : `https://doi.org/${doi}`;
}

// e.g. "Nature Communications (2026-12-01)" — the DOI link text.
export function getPublicationLabel(
	dataset: Pick<DatasetListItem, "publication_journal" | "publication_date">,
): string | undefined {
	const date = dataset.publication_date
		? formatDate(dataset.publication_date)
		: undefined;
	if (dataset.publication_journal) {
		return date
			? `${dataset.publication_journal} (${date})`
			: dataset.publication_journal;
	}
	return date;
}

// Link straight to the Cellosaurus accession page when we have a CVCL id;
// otherwise fall back to a name search.
function cellosaurusUrl(cellLine: { name: string; id?: string }): string {
	if (cellLine.id?.startsWith("CVCL_")) {
		return `https://www.cellosaurus.org/${cellLine.id}`;
	}
	return `https://www.cellosaurus.org/search?input=${encodeURIComponent(cellLine.name)}`;
}

const LABEL_CLASS =
	"prose-sds-body-xs-600-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary-inverse";
const VALUE_CLASS = "prose-sds-body-xs-400-wide";

function MetaRow({
	label,
	tooltip,
	children,
}: {
	label: string;
	tooltip?: React.ReactNode;
	children: React.ReactNode;
}) {
	return (
		<>
			<dt className={LABEL_CLASS}>
				{tooltip ? (
					<Tooltip title={tooltip} arrow>
						<span className="inline-flex items-center">
							{label}
							<Icon
								sdsIcon="InfoCircle"
								sdsSize="xs"
								className="ml-sds-xxs mb-[1px]"
							/>
						</span>
					</Tooltip>
				) : (
					label
				)}
			</dt>
			<dd className={VALUE_CLASS}>{children}</dd>
		</>
	);
}

// The metadata field rows shared by the inline expanded row (3-column "columns"
// layout) and the dataset detail page sidebar ("vertical" layout).
export function DatasetMetadataFields({
	dataset,
	layout = "columns",
}: {
	dataset: DatasetListItem;
	layout?: "columns" | "vertical";
}) {
	const techFields: MetaField[] = [
		{
			label: "Proteins",
			value: dataset.protein_count?.toString(),
			tooltip: PROTEINS_TOOLTIP,
		},
		{
			label: "Fractions",
			value: dataset.sample_count?.toString(),
			tooltip: FRACTIONS_TOOLTIP,
		},
		{
			label: "Technique",
			value: dataset.enrichment_strategy,
			tooltip: TECHNIQUE_TOOLTIP,
		},
		{
			label: "Mass spec",
			value: dataset.mass_spec_method?.join(", "),
			tooltip: MASS_SPEC_TOOLTIP,
		},
	];

	// General tissue first, then any finegrained tissues not already covered.
	const tissueValues = [
		...(dataset.tissue_general ?? []),
		...(dataset.tissue ?? []).filter(
			(t) => !dataset.tissue_general?.includes(t),
		),
	];

	// Drop "unknown" placeholder values; omit the field if nothing remains.
	const knownValues = (values?: string[]) => {
		const filtered = values?.filter((v) => v.toLowerCase() !== "unknown");
		return filtered && filtered.length > 0 ? filtered.join(", ") : undefined;
	};

	const bioFields: MetaField[] = [
		{ label: "Organism", value: dataset.organism },
		{
			label: "Tissue",
			value: tissueValues.join(", ") || undefined,
			tooltip: TISSUE_TOOLTIP,
		},
		{
			label: "Cell type",
			value: dataset.cell_type?.join(", "),
			tooltip: CELL_TYPE_TOOLTIP,
		},
		{ label: "Sex", value: knownValues(dataset.sex) },
		{
			label: "Development stage",
			value: knownValues(dataset.development_stage),
		},
		{
			label: "System",
			value: knownValues(dataset.system),
			tooltip: SYSTEM_TOOLTIP,
		},
	];

	const conditionFields: MetaField[] = [
		{
			label: "Disease",
			value: knownValues(dataset.disease),
			tooltip: DISEASE_TOOLTIP,
		},
		{
			label: "Perturbation",
			value: knownValues(dataset.experimental_perturbation),
			tooltip: PERTURBATION_TOOLTIP,
		},
	];

	const hasCellLines = dataset.cell_line && dataset.cell_line.length > 0;

	const renderRows = (fields: MetaField[]) =>
		fields.map(({ label, value, tooltip }) =>
			value ? (
				<MetaRow key={label} label={label} tooltip={tooltip}>
					{value}
				</MetaRow>
			) : null,
		);

	const dlClass =
		"grid grid-cols-[max-content_1fr] gap-x-sds-l gap-y-sds-xs items-baseline content-start";

	return (
		<div
			className={
				layout === "vertical"
					? "flex flex-col gap-sds-xl"
					: "grid gap-x-sds-xxl gap-y-sds-m sm:grid-cols-2 lg:grid-cols-3 max-w-5xl"
			}
		>
			<dl className={dlClass}>{renderRows(techFields)}</dl>
			<dl className={dlClass}>
				{renderRows(bioFields)}
				{hasCellLines && (
					<MetaRow label="Cell line" tooltip={CELL_LINE_TOOLTIP}>
						<span className="inline-flex flex-wrap gap-x-sds-s gap-y-sds-xxs">
							{dataset.cell_line?.map((line) => (
								<Link
									key={line.name}
									href={cellosaurusUrl(line)}
									target="_blank"
									sdsSize="xs"
								>
									{line.name}
								</Link>
							))}
						</span>
					</MetaRow>
				)}
			</dl>
			<dl className={dlClass}>{renderRows(conditionFields)}</dl>
		</div>
	);
}

export default function DatasetDetailsPanel({
	dataset,
}: DatasetDetailsPanelProps) {
	const publicationLabel = getPublicationLabel(dataset);

	return (
		<div className="px-sds-xl py-sds-l bg-light-sds-color-semantic-base-bg-subtle dark:bg-dark-sds-color-semantic-base-bg-subtle border-b border-light-sds-color-semantic-base-border-table">
			{/* Header: title, authors, journal/date as DOI link */}
			<div className="mb-sds-m">
				{dataset.publication_title && (
					<h3 className="prose-sds-header-m-600-wide mb-sds-xxs">
						{dataset.publication_title}
					</h3>
				)}
				{dataset.publication_authors && (
					<p className="prose-sds-body-xs-400-wide mb-sds-xxs text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary-inverse">
						{dataset.publication_authors}
					</p>
				)}
				{dataset.publication_doi ? (
					<Link
						href={toDoiUrl(dataset.publication_doi)}
						target="_blank"
						sdsSize="xs"
					>
						{publicationLabel ?? "View publication"}
					</Link>
				) : publicationLabel ? (
					<span className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
						{publicationLabel}
					</span>
				) : null}
			</div>

			<DatasetMetadataFields dataset={dataset} layout="columns" />
		</div>
	);
}
