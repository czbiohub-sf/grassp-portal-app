import {
	Button,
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
	useReactTable,
} from "@tanstack/react-table";
import { useRouter } from "next/router";
import React from "react";
import type { DatasetListItem } from "../../types/datasets";
import { getDatasetDownloadUrl } from "../../utils/downloadUrl";
import DatasetDetailsPanel from "./DatasetDetailsPanel";

// useLayoutEffect on the server warns; fall back to useEffect during SSR.
const useIsomorphicLayoutEffect =
	typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

// Lazily-created offscreen canvas for measuring text width (reused across calls).
let measureCanvas: HTMLCanvasElement | null = null;
function measureTextWidth(text: string, font: string): number {
	if (!measureCanvas) measureCanvas = document.createElement("canvas");
	const ctx = measureCanvas.getContext("2d");
	if (!ctx) return 0;
	ctx.font = font;
	return ctx.measureText(text).width;
}

// Author list fits to one line. First and last authors matter most, so on
// overflow we always keep the last author and drop authors starting from the
// second-to-last toward the first (replaced by an ellipsis): the more leading
// authors that fit, the better — e.g. "Currie A, Smith B, …, Borner GHH".
function TruncatedAuthors({
	authors,
	className,
}: {
	authors: string;
	className?: string;
}) {
	const ref = React.useRef<HTMLDivElement>(null);
	const [text, setText] = React.useState(authors);

	useIsomorphicLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		const list = authors.split(", ").filter(Boolean);

		const compute = () => {
			const width = el.clientWidth;
			if (width === 0) return;
			const cs = getComputedStyle(el);
			const font =
				cs.font || `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
			const fits = (s: string) => measureTextWidth(s, font) <= width;

			const full = list.join(", ");
			if (list.length <= 1 || fits(full)) {
				setText(full);
				return;
			}
			const last = list[list.length - 1];
			// Try the largest leading prefix first, shrinking toward just "…, last".
			for (let prefix = list.length - 2; prefix >= 1; prefix--) {
				const candidate = [...list.slice(0, prefix), "…", last].join(", ");
				if (fits(candidate)) {
					setText(candidate);
					return;
				}
			}
			setText(`…, ${last}`);
		};

		compute();
		const ro = new ResizeObserver(compute);
		ro.observe(el);
		return () => ro.disconnect();
	}, [authors]);

	return (
		<div
			ref={ref}
			title={authors}
			className={`overflow-hidden whitespace-nowrap ${className ?? ""}`}
		>
			{text}
		</div>
	);
}

interface DatasetTableProps {
	datasets: DatasetListItem[];
	totalCount: number;
	isLoading?: boolean;
	datasetsDownloadUrl?: string | null;
}

export function DatasetTable({
	datasets,
	totalCount,
	isLoading = false,
	datasetsDownloadUrl = null,
}: DatasetTableProps) {
	const router = useRouter();
	const [expandedIds, setExpandedIds] = React.useState<Set<string>>(new Set());

	const toggleExpanded = (id: string) => {
		setExpandedIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	};

	const currentSortBy =
		typeof router.query.sortBy === "string" ? router.query.sortBy : undefined;
	const currentSortDir =
		router.query.sortDir === "desc"
			? "desc"
			: router.query.sortDir === "asc"
				? "asc"
				: "asc";

	const handleSort = (columnKey: string) => {
		// Read directly from window.location at click time. router.query can lag
		// behind a recently-pushed URL while the SSR refetch is in-flight, which
		// would make the cycle (asc → desc → unsorted) revert on rapid clicks.
		const params = new URLSearchParams(window.location.search);
		const liveSortBy = params.get("sortBy") ?? undefined;
		const liveSortDir = params.get("sortDir") === "desc" ? "desc" : "asc";

		if (liveSortBy === columnKey) {
			if (liveSortDir === "asc") {
				params.set("sortDir", "desc");
			} else {
				params.delete("sortBy");
				params.delete("sortDir");
			}
		} else {
			params.set("sortBy", columnKey);
			params.set("sortDir", "asc");
		}
		// Use UrlObject form so Next.js handles the empty-query case the same as
		// a populated one — passing the bare string "/datasets" can be treated
		// as a no-op when the router already has query state, which made the
		// asc → desc → unsorted cycle stick at desc in CI.
		const query: Record<string, string> = {};
		params.forEach((v, k) => {
			query[k] = v;
		});
		router.push({ pathname: "/datasets", query }, undefined, {
			scroll: false,
		});
	};

	const sortIcon = (columnKey: string) => {
		const isActive = currentSortBy === columnKey;
		return (
			<Icon
				sdsIcon={
					isActive && currentSortDir === "desc" ? "ChevronDown" : "ChevronUp"
				}
				sdsSize="xs"
				className={`ml-sds-s inline-block mb-[4px] ${isActive ? "opacity-100" : "opacity-0 group-hover/header:opacity-20"}`}
			/>
		);
	};

	const columns: ColumnDef<DatasetListItem>[] = [
		{
			accessorKey: "publication_title",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header"
					hideSortIcon
					onClick={() => handleSort("publication_title")}
					data-testid="column-header-publication_title"
				>
					Publication Title
					{sortIcon("publication_title")}
				</CellHeader>
			),
			cell: (cell) => {
				const row = cell.row.original;
				const isExpanded = expandedIds.has(row._id);
				return (
					<CellComponent className="[&]:!bg-transparent align-top">
						<div className="text-light-sds-color-semantic-accent-text-action group-hover:text-light-sds-color-semantic-accent-text-action-hover dark:text-dark-sds-color-semantic-accent-text-action dark:group-hover:text-dark-sds-color-semantic-accent-text-action-hover">
							<div className="flex items-start gap-sds-xs">
								<span className="line-clamp-2 min-w-0 font-semibold prose-sds-body-s-400-wide">
									{cell.getValue() as string}
								</span>
								<Icon
									sdsIcon={isExpanded ? "ChevronDown" : "ChevronRight"}
									sdsSize="xs"
									className="shrink-0 mt-[2px]"
								/>
							</div>
							{row.publication_authors && (
								<div className="relative mt-sds-xxs h-[16px]">
									<TruncatedAuthors
										authors={row.publication_authors}
										className="absolute inset-x-0 top-0 prose-sds-body-xxxs-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary-inverse"
									/>
								</div>
							)}
						</div>
					</CellComponent>
				);
			},
		},
		{
			accessorKey: "_id",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header w-[200px]"
					hideSortIcon
					onClick={() => handleSort("_id")}
					data-testid="column-header-_id"
				>
					Dataset ID
					{sortIcon("_id")}
				</CellHeader>
			),
			cell: (cell) => {
				// Break only after underscores (keeping the "_" on the previous line)
				// via <wbr/> opportunities — adds no characters, so the copied ID stays
				// clean. E.g. "Currie_2024_hiPSC_CM_Carfilzomib" → wraps to
				// "Currie_2024_hiPSC_CM_" / "Carfilzomib".
				const parts = (cell.getValue() as string).split("_");
				return (
					<CellComponent className="[&]:!bg-transparent align-top w-[200px] max-w-[200px]">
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
			accessorKey: "download",
			header: () => <CellHeader hideSortIcon>h5ad file</CellHeader>,
			cell: (cell) => {
				const row = cell.row;
				const downloadUrl = datasetsDownloadUrl
					? getDatasetDownloadUrl(datasetsDownloadUrl, row.original._id)
					: null;
				return (
					<CellComponent className="[&]:!bg-transparent">
						<div className="inline-flex flex-col gap-sds-xs">
							<div className="flex items-center gap-sds-xs">
								{downloadUrl ? (
									<Button
										sdsType="secondary"
										href={downloadUrl}
										onClick={(e) => e.stopPropagation()}
									>
										Download
									</Button>
								) : (
									<Tooltip
										title="Downloads unavailable in this environment"
										sdsStyle="dark"
										placement="top"
									>
										{/* span wrapper: MUI Tooltip needs a non-disabled child to catch hover.
										    The disabled Button has pointer-events:none, so the click lands on
										    the span — stop propagation here or it bubbles to the row toggle. */}
										{/* biome-ignore lint/a11y/noStaticElementInteractions: inert wrapper, only stops the disabled button's click from bubbling to the row toggle */}
										{/* biome-ignore lint/a11y/useKeyWithClickEvents: not a control — nothing to activate via keyboard, just swallows a bubbled mouse click */}
										<span onClick={(e) => e.stopPropagation()}>
											<Button sdsType="secondary" disabled>
												Download
											</Button>
										</span>
									</Tooltip>
								)}
								<Button
									sdsType="primary"
									onClick={(e) => {
										e.stopPropagation();
										window.open(
											`https://grasspviz.apps.biohub.org/?dataset=${row.original._id}.h5ad`,
											"_blank",
										);
									}}
								>
									Explore
								</Button>
							</div>
							<Button
								sdsType="secondary"
								className="w-full"
								onClick={(e) => {
									e.stopPropagation();
									window.open(`/datasets/${row.original._id}`, "_blank");
								}}
							>
								3D view (beta)
							</Button>
						</div>
					</CellComponent>
				);
			},
		},
		{
			accessorKey: "organism",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header"
					hideSortIcon
					onClick={() => handleSort("organism")}
					data-testid="column-header-organism"
				>
					Organism
					{sortIcon("organism")}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={cell.getValue() as string}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
		{
			accessorKey: "enrichment_strategy",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header"
					hideSortIcon
					onClick={() => handleSort("enrichment_strategy")}
				>
					<Tooltip
						title="The subcellular proteomics technique used to produce the data. Describes the subcellular enrichment method."
						arrow
						sdsStyle="dark"
					>
						<span className="inline-flex items-center">
							Technique
							<Icon
								sdsIcon="InfoCircle"
								sdsSize="xs"
								className="ml-sds-xxs mb-[1px]"
							/>
						</span>
					</Tooltip>
					{sortIcon("enrichment_strategy")}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={cell.getValue() as string}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
		{
			accessorKey: "publication_date",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header"
					hideSortIcon
					onClick={() => handleSort("publication_date")}
				>
					Publication Year
					{sortIcon("publication_date")}
				</CellHeader>
			),
			cell: (cell) => {
				const date = cell.getValue() as string;
				const year = date ? new Date(date).getFullYear().toString() : "N/A";
				return (
					<CellBasic primaryText={year} shouldShowTooltipOnHover={false} />
				);
			},
		},
		{
			accessorKey: "protein_count",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header"
					hideSortIcon
					onClick={() => handleSort("protein_count")}
				>
					Proteins
					{sortIcon("protein_count")}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={String(cell.getValue() as number)}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
		{
			accessorKey: "sample_count",
			header: () => (
				<CellHeader
					className="cursor-pointer group/header"
					hideSortIcon
					onClick={() => handleSort("sample_count")}
				>
					<Tooltip
						title="Number of fractions or pull-downs used to separate subcellular compartments. This number does not include replicate runs."
						arrow
						sdsStyle="dark"
					>
						<span className="inline-flex items-center">
							Fractions
							<Icon
								sdsIcon="InfoCircle"
								sdsSize="xs"
								className="ml-sds-xxs mb-[1px]"
							/>
						</span>
					</Tooltip>
					{sortIcon("sample_count")}
				</CellHeader>
			),
			cell: (cell) => (
				<CellBasic
					primaryText={String(cell.getValue() as number)}
					shouldShowTooltipOnHover={false}
				/>
			),
		},
	];

	const table = useReactTable({
		data: datasets,
		columns,
		getCoreRowModel: getCoreRowModel(),
	});

	return (
		<div className="flex-1 overflow-hidden flex flex-col min-h-0">
			<div className="ml-sds-s prose-sds-body-xxxs-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary-inverse">
				{datasets.length < totalCount
					? `Showing ${datasets.length} of ${totalCount} datasets`
					: `${totalCount} datasets`}
			</div>
			<div className="overflow-auto flex-1">
				<Table className="w-full table-auto [&_*]:![word-break:normal] [&_*]:![overflow-wrap:break-word]">
					<TableHeader>
						{table.getFlatHeaders().map((header) => (
							<React.Fragment key={header.id}>
								{flexRender(
									header.column.columnDef.header,
									header.getContext(),
								)}
							</React.Fragment>
						))}
					</TableHeader>
					<tbody
						className={`transition-opacity duration-300 ease-in-out ${
							isLoading
								? "opacity-50 bg-light-sds-color-semantic-base-bg-subtle dark:bg-dark-sds-color-semantic-base-bg-subtle"
								: "opacity-100"
						}`}
					>
						{table.getRowModel().rows.map((row) => (
							<React.Fragment key={row.id}>
								<TableRow
									className="group cursor-pointer"
									data-testid="dataset-row"
									data-dataset-id={row.original._id}
									onClick={() => toggleExpanded(row.original._id)}
								>
									{row.getVisibleCells().map((cell) => (
										<React.Fragment key={cell.id}>
											{flexRender(
												cell.column.columnDef.cell,
												cell.getContext(),
											)}
										</React.Fragment>
									))}
								</TableRow>
								{expandedIds.has(row.original._id) && (
									<tr data-testid="dataset-row-details">
										<td colSpan={row.getVisibleCells().length} className="p-0">
											<DatasetDetailsPanel dataset={row.original} />
										</td>
									</tr>
								)}
							</React.Fragment>
						))}
					</tbody>
				</Table>
				{datasets.length === 0 && (
					<div className="flex justify-center items-center min-h-75 w-full">
						<div className="text-center prose-sds-body-m-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary-inverse">
							No datasets found with the filters selected.
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
