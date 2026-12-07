import {
	CellBasic,
	CellComponent,
	CellHeader,
	Icon,
	Table,
	TableHeader,
	TableRow,
	Tooltip,
} from "@czi-sds/components";
import {
	type ColumnDef,
	flexRender,
	getCoreRowModel,
	getSortedRowModel,
	type SortingState,
	useReactTable,
} from "@tanstack/react-table";
import React, { useMemo, useState } from "react";
import { grasspvizUrlForDataset } from "../../lib/grasspviz";
import type {
	DatasetWithProteinInfo,
	GrasspAnnotationKey,
} from "../../types/proteins";
import {
	DEFAULT_GRASSP_ANNOTATION,
	GRASSP_ANNOTATION_OPTIONS,
} from "../../types/proteins";

// A dataset row plus the currently selected grassp annotation label and its
// probability.
type DatasetRow = DatasetWithProteinInfo & {
	grassp_annotation?: string | null;
	grassp_annotation_probability?: number | null;
};

// A column title with an info icon; the explanation shows on hover.
function HeaderInfo({ label, info }: { label: string; info: string }) {
	return (
		<Tooltip title={info} arrow>
			<span className="inline-flex items-center whitespace-nowrap">
				{label}
				<Icon
					sdsIcon="InfoCircle"
					sdsSize="xs"
					className="ml-sds-xxs mb-[1px]"
				/>
			</span>
		</Tooltip>
	);
}

interface ProteinDatasetsTableProps {
	datasets: DatasetWithProteinInfo[];
	highlightProteinId: string;
	searchQuery?: string;
	// TEMPORARY: mirrors the grassp Annotations chart's column picker.
	annotationColumn?: GrasspAnnotationKey;
}

export function ProteinDatasetsTable({
	datasets,
	highlightProteinId,
	searchQuery = "",
	annotationColumn = DEFAULT_GRASSP_ANNOTATION,
}: ProteinDatasetsTableProps) {
	const annotationOption =
		GRASSP_ANNOTATION_OPTIONS.find((o) => o.key === annotationColumn) ??
		GRASSP_ANNOTATION_OPTIONS[0];
	const [sorting, setSorting] = useState<SortingState>([]);

	// The selected annotation is flattened onto the row rather than read in an
	// accessor: TanStack caches cell values per row object, so the column would
	// keep showing the previously selected annotation otherwise.
	const filteredDatasets: DatasetRow[] = useMemo(() => {
		const query = searchQuery.trim().toLowerCase();
		return datasets
			.filter(
				(dataset) =>
					!query ||
					dataset.publication_title?.toLowerCase().includes(query) ||
					dataset.h5ad_name?.toLowerCase().includes(query),
			)
			.map((dataset) => ({
				...dataset,
				grassp_annotation: dataset.grassp_annotations?.[annotationColumn],
				grassp_annotation_probability:
					dataset.grassp_annotation_probabilities?.[annotationColumn],
			}));
	}, [datasets, searchQuery, annotationColumn]);

	const columnSortIcon = (sorted: false | "asc" | "desc") => {
		if (!sorted) return null;
		return (
			<Icon
				sdsIcon={sorted === "asc" ? "ChevronUp" : "ChevronDown"}
				sdsSize="xs"
				className="ml-sds-l"
			/>
		);
	};

	const columns: ColumnDef<DatasetRow>[] = [
		{
			accessorKey: "publication_title",
			header: ({ column }) => (
				<CellHeader
					className="w-[300px] cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					Publication
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={
						(cell.getValue() as string) || cell.row.original.h5ad_name
					}
					className="[&>div>div>div>div]:font-semibold! text-light-sds-color-semantic-accent-text-action group-hover:text-light-sds-color-semantic-accent-text-action-hover dark:text-dark-sds-color-semantic-accent-text-action dark:group-hover:text-dark-sds-color-semantic-accent-text-action-hover"
					shouldShowTooltipOnHover={true}
					primaryTextComponentSlotRight={
						<Icon
							sdsIcon="ChevronRight"
							sdsSize="xs"
							className="mb-[2.5px] hidden group-hover:inline-block"
						/>
					}
				/>
			),
		},
		{
			accessorKey: "_id",
			header: ({ column }) => (
				<CellHeader
					className="w-[150px] cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					Dataset ID
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => {
				// Break only after underscores (keeping the "_" on the previous line)
				// via <wbr/> opportunities — adds no characters, so the copied ID stays
				// clean.
				const parts = (cell.getValue() as string).split("_");
				return (
					<CellComponent className="[&]:!bg-transparent align-top w-[150px] max-w-[150px]">
						<span className="prose-sds-code-xs-400-wide">
							{parts.map((part, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: positional segments
								<React.Fragment key={i}>
									{part}
									{i < parts.length - 1 && (
										<>
											_<wbr />
										</>
									)}
								</React.Fragment>
							))}
						</span>
					</CellComponent>
				);
			},
		},
		{
			accessorKey: "publication_date",
			header: ({ column }) => (
				<CellHeader
					className="w-[80px] cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					Year
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => {
				const date = cell.getValue() as string;
				let year = "—";
				if (date) {
					try {
						const dateObj = new Date(date);
						if (!Number.isNaN(dateObj.getTime())) {
							year = dateObj.getFullYear().toString();
						}
					} catch {
						// Keep default "—"
					}
				}
				return (
					<CellBasic primaryText={year} shouldShowTooltipOnHover={false} />
				);
			},
		},
		{
			accessorKey: "enrichment_strategy",
			header: ({ column }) => (
				<CellHeader
					className="w-[120px] cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					<HeaderInfo
						label="Technique"
						info="The subcellular proteomics technique used to produce the data. Describes the subcellular enrichment method."
					/>
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={(cell.getValue() as string) || "—"}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
		{
			accessorKey: "protein_count",
			header: ({ column }) => (
				<CellHeader
					className="w-[80px] cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					<HeaderInfo
						label="Proteins"
						info="Number of proteins quantified in the dataset."
					/>
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={String((cell.getValue() as number) ?? "—")}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
		{
			accessorKey: "sample_count",
			header: ({ column }) => (
				<CellHeader
					className="w-[80px] cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					<HeaderInfo
						label="Fractions"
						info="Number of fractions or pull-downs used to separate subcellular compartments. This number does not include replicate runs."
					/>
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={String((cell.getValue() as number) ?? "—")}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
		{
			accessorKey: "author_compartment",
			header: ({ column }) => (
				<CellHeader
					className="cursor-pointer"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					<HeaderInfo
						label="Author Annotation"
						info="Cellular compartment assigned to this protein by the original publication. Only capitalization was unified; synonymous terms are not collapsed."
					/>
					{columnSortIcon(column.getIsSorted())}
				</CellHeader>
			),
			cell: (cell) => {
				const value = cell.getValue() as string;
				const display = value?.toLowerCase() === "nan" ? "unannotated" : value;
				return (
					<CellBasic
						primaryText={display || "—"}
						className="[&>div>div>div>div]:font-bold"
						shouldShowTooltipOnHover={true}
					/>
				);
			},
		},
		{
			accessorKey: "grassp_annotation",
			header: ({ column }) => (
				<CellHeader
					className="w-[190px] cursor-pointer align-bottom"
					hideSortIcon
					onClick={column.getToggleSortingHandler()}
				>
					<span className="flex flex-col items-start">
						<span className="flex items-center">
							<HeaderInfo
								label="grassp Annotation"
								info="Localization of this protein in the dataset, assigned by reprocessing it with grassp's independent diffusion algorithm seeded either with the UniProt full subcellular location vocabulary (Fine resolution) or a subset of major organelles (Coarse resolution). The number in parentheses is the probability of that label. A dash means no label was assigned."
							/>
							{columnSortIcon(column.getIsSorted())}
						</span>
						<span className="prose-sds-body-xs-400-wide normal-case text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
							{annotationOption.label}
						</span>
					</span>
				</CellHeader>
			),
			cell: (cell) => {
				const label = cell.getValue() as string | null | undefined;
				// Abstained records carry a probability without a label; skip those.
				const probability = label
					? cell.row.original.grassp_annotation_probability
					: null;
				// Part of the text, so it wraps underneath when the label fills the line.
				const text =
					label && typeof probability === "number"
						? `${label} (${probability.toFixed(2)})`
						: label || "—";
				return (
					<CellBasic
						primaryText={text}
						className="[&>div>div>div>div]:font-bold"
						shouldShowTooltipOnHover={true}
					/>
				);
			},
		},
	];

	const table = useReactTable({
		data: filteredDatasets,
		columns,
		state: { sorting },
		onSortingChange: setSorting,
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
	});

	if (filteredDatasets.length === 0) {
		return (
			<div className="flex justify-center items-center min-h-[200px] w-full">
				<div className="text-center prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
					{searchQuery
						? "No datasets match your search."
						: "No datasets found containing this protein."}
				</div>
			</div>
		);
	}

	return (
		<div className="overflow-x-scroll lg:overflow-x-auto">
			<Table className="min-w-[1000px] [&_*]:![word-break:normal] [&_*]:![overflow-wrap:break-word]">
				<TableHeader>
					{table.getFlatHeaders().map((header) => (
						<React.Fragment key={header.id}>
							{flexRender(header.column.columnDef.header, header.getContext())}
						</React.Fragment>
					))}
				</TableHeader>
				<tbody>
					{table.getRowModel().rows.map((row) => (
						<TableRow
							key={row.id}
							className="group cursor-pointer"
							onClick={() => {
								window.open(
									grasspvizUrlForDataset(
										row.original._id,
										highlightProteinId,
										row.original.gene_symbol,
									),
									"_blank",
									"noopener,noreferrer",
								);
							}}
						>
							{row.getVisibleCells().map((cell) => (
								<React.Fragment key={cell.id}>
									{flexRender(cell.column.columnDef.cell, cell.getContext())}
								</React.Fragment>
							))}
						</TableRow>
					))}
				</tbody>
			</Table>
		</div>
	);
}
