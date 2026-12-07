import { DropdownMenu, InputDropdown, InputSearch } from "@czi-sds/components";
import MouseOutlined from "@mui/icons-material/MouseOutlined";
import OpenWithOutlined from "@mui/icons-material/OpenWithOutlined";
import PinchOutlined from "@mui/icons-material/PinchOutlined";
import SwipeOutlined from "@mui/icons-material/SwipeOutlined";
import ThreeDRotationOutlined from "@mui/icons-material/ThreeDRotationOutlined";
import TouchAppOutlined from "@mui/icons-material/TouchAppOutlined";
import ZoomInOutlined from "@mui/icons-material/ZoomInOutlined";
import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { GRASSP_ANNOTATION_OPTIONS } from "../../types/proteins";
import {
	ScatterPlotProvider,
	useScatterPlot,
	useScatterPlotContainer,
} from "./umap/ScatterPlotContext";
import type { ScatterPlotConfig } from "./umap/scatterplot";

const BASE_URL = process.env.NEXT_PUBLIC_UMAP_BASE_URL ?? "";

// An integrated map carries two annotations the per-dataset viewer does not
// offer; they are named by their vocabulary.
const MAP_VOCABULARY_LABELS: Record<string, string> = {
	ind_diff_compartments: "COMPARTMENTS",
	ind_diff_gocc: "GO CC",
};

// The names an integrated map's annotations carried before the map was
// aligned with the per-dataset maps, so either version of the file reads the
// same in the menu.
const LEGACY_MAP_ATTRIBUTES: Record<string, string> = {
	ann_uniprot_resolved: "ind_diff_uniprot_coarse",
	ann_uniprot_fine_resolved: "ind_diff_uniprot_fine",
	ann_compartments_resolved: "ind_diff_compartments",
	ann_gocc_resolved: "ind_diff_gocc",
};

// Defaults tuned for the per-dataset maps, whose UMAP layouts span ~17 units.
// An integrated map's layout is several times smaller, so its page overrides
// both (see ThreeDUmapProps).
const config: ScatterPlotConfig = {
	pointSize: 0.3,
	camera: {
		fov: 75,
		near: 0.1,
		far: 5000,
		position: { x: 0, y: 0, z: 10 },
	},
	bloom: {
		threshold: 0,
		strength: 0.2,
		radius: 0.5,
	},
	autoRotate: {
		enabled: true,
		speed: 2,
	},
	dimFactor: 0.03,
};

interface ThreeDUmapProps {
	id: string;
	/** Raw attribute name to select when the map first loads. */
	defaultAttribute?: string;
	/** Visible label for the attribute selector. */
	attributeLabel?: string;
	/** Point radius in layout units. Smaller layouts (and denser ones) want less. */
	pointSize?: number;
	/** Initial camera distance in layout units — lower is more zoomed in. */
	cameraDistance?: number;
}

export function ThreeDUmap({
	id,
	defaultAttribute,
	attributeLabel = "Attribute",
	pointSize,
	cameraDistance,
}: ThreeDUmapProps) {
	const viewerConfig = useMemo<ScatterPlotConfig>(
		() => ({
			...config,
			pointSize: pointSize ?? config.pointSize,
			camera: {
				...config.camera,
				position: {
					...config.camera.position,
					z: cameraDistance ?? config.camera.position.z,
				},
			},
		}),
		[pointSize, cameraDistance],
	);
	const [umapStatus, setUmapStatus] = useState<
		"checking" | "available" | "unavailable"
	>("checking");
	const [pointNames, setPointNames] = useState<string[] | null>(null);
	const [pinnedGenes, setPinnedGenes] = useState<string[]>([]);
	const [previewedGene, setPreviewedGene] = useState<string | null>(null);
	const umapContainerRef = useRef<HTMLDivElement>(null);

	// Probe the UMAP endpoint to check availability
	useEffect(() => {
		const abortController = new AbortController();
		fetch(`${BASE_URL}${id}/`, { signal: abortController.signal })
			.then((res) => {
				setUmapStatus(res.ok ? "available" : "unavailable");
			})
			.catch((err) => {
				if (err instanceof Error && err.name !== "AbortError") {
					setUmapStatus("unavailable");
				}
			});
		return () => abortController.abort();
	}, [id]);

	useEffect(() => {
		if (umapStatus !== "available") return;
		const abortController = new AbortController();
		fetch(`${BASE_URL}${id}/names.json`, { signal: abortController.signal })
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (data) setPointNames(data);
			})
			.catch(() => {});
		return () => abortController.abort();
	}, [id, umapStatus]);

	// Build gene name → point indices map
	const geneIndexMap = useMemo(() => {
		if (!pointNames) return new Map<string, number[]>();
		const map = new Map<string, number[]>();
		for (let i = 0; i < pointNames.length; i++) {
			const name = pointNames[i];
			const existing = map.get(name);
			if (existing) {
				existing.push(i);
			} else {
				map.set(name, [i]);
			}
		}
		return map;
	}, [pointNames]);

	if (umapStatus === "checking") {
		return null;
	}

	if (umapStatus === "unavailable") {
		return (
			<div className="flex flex-col items-center justify-center h-full w-full gap-sds-s">
				<ThreeDRotationOutlined sx={{ fontSize: 48, opacity: 0.4 }} />
				<p className="prose-sds-body-s-400-wide text-white/60">
					3D UMAP not available
				</p>
			</div>
		);
	}

	return (
		<ScatterPlotProvider config={viewerConfig}>
			<div ref={umapContainerRef} className="relative h-full w-full">
				<div className="absolute top-0 left-0 md:m-sds-l p-sds-xxs z-[100]">
					<div className="w-[300px] bg-black/50 backdrop-blur-md p-sds-m flex flex-col gap-sds-m rounded [&_*]:!text-white [&_label]:!text-white/70 [&_input]:!text-white [&_svg]:!text-white [&_.MuiTextField-root]:!bg-transparent">
						<Controls attributeLabel={attributeLabel} />
						{pointNames && (
							<GeneSearch
								geneIndexMap={geneIndexMap}
								pinnedGenes={pinnedGenes}
								setPinnedGenes={setPinnedGenes}
								setPreviewedGene={setPreviewedGene}
							/>
						)}
					</div>
				</div>
				<ScatterPlotCanvas id={id} defaultAttribute={defaultAttribute} />
				{(pinnedGenes.length > 0 || previewedGene) && (
					<PinnedGeneLabels
						pinnedGenes={pinnedGenes}
						previewedGene={previewedGene}
						geneIndexMap={geneIndexMap}
						containerRef={umapContainerRef}
					/>
				)}
				<ConnectorLine />
				<HoverTooltip pointNames={pointNames} />
				<NavigationHelp />
			</div>
		</ScatterPlotProvider>
	);
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

interface LayerOption {
	name: string;
	layerId: number;
}

function Controls({ attributeLabel }: { attributeLabel: string }) {
	const {
		colorLayers,
		activeColorLayerId,
		setActiveColorLayer,
		categories,
		highlightedCategory,
		highlightByCategory,
		searchCategories,
		highlightPoints,
		clearHighlight,
	} = useScatterPlot();
	const searchId = useId();

	// Attribute dropdown state
	const [attrAnchorEl, setAttrAnchorEl] = useState<HTMLElement | null>(null);
	const [attrOpen, setAttrOpen] = useState(false);

	// Highlight search state
	const [searchInput, setSearchInput] = useState("");
	const [showSuggestions, setShowSuggestions] = useState(false);
	const [selectedIndex, setSelectedIndex] = useState(-1);
	const highlightRef = useRef<HTMLDivElement>(null);
	const committedCategoryRef = useRef<string | null>(null);
	const suggestionsRef = useRef<HTMLDivElement>(null);

	const layerOptions = useMemo<LayerOption[]>(
		() => colorLayers.map((l) => ({ name: l.label, layerId: l.id })),
		[colorLayers],
	);

	const activeLayerLabel =
		colorLayers.find((l) => l.id === activeColorLayerId)?.label ?? undefined;

	// Filter categories based on search input
	const filteredCategories = useMemo(() => {
		if (!searchInput) return categories;
		const lower = searchInput.toLowerCase();
		return categories.filter((c) => c.toLowerCase().includes(lower));
	}, [categories, searchInput]);

	// Close suggestions on outside click and restore committed highlight state
	// searchInput tracks the committed category (set by selectCategory)
	// highlightedCategory may reflect a hover preview that wasn't committed
	useEffect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (
				highlightRef.current &&
				!highlightRef.current.contains(e.target as Node)
			) {
				setShowSuggestions(false);
				// Restore to committed category or clear
				highlightByCategory(committedCategoryRef.current);
				setSearchInput(committedCategoryRef.current ?? "");
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [highlightByCategory]);

	const handleSearchChange = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			const value = e.target.value;
			setSearchInput(value);
			setShowSuggestions(true);
			setSelectedIndex(-1);

			// Clear category selection when user modifies search
			if (highlightedCategory) {
				highlightByCategory(null);
			}

			// Live highlight matched points
			if (value) {
				const results = searchCategories(value);
				highlightPoints(results.pointIndices);
			} else {
				clearHighlight();
			}
		},
		[
			highlightedCategory,
			highlightByCategory,
			searchCategories,
			highlightPoints,
			clearHighlight,
		],
	);

	const selectCategory = useCallback(
		(category: string | null) => {
			clearHighlight();
			highlightByCategory(category);
			committedCategoryRef.current = category;
			setSearchInput(category ?? "");
			setShowSuggestions(false);
			setSelectedIndex(-1);
		},
		[highlightByCategory, clearHighlight],
	);

	if (colorLayers.length === 0) return null;

	const MAX_SUGGESTIONS = 50;
	const visibleCategories = filteredCategories.slice(0, MAX_SUGGESTIONS);
	const hasMore = filteredCategories.length > MAX_SUGGESTIONS;

	// "None" is index 0, categories start at index 1
	const totalItems = visibleCategories.length + 1;

	// Preview a category's points on hover/arrow key using dim mode (not yellow)
	const previewCategory = (index: number) => {
		setSelectedIndex(index);
		if (index === 0) {
			// "None" — clear preview
			highlightByCategory(null);
		} else if (index > 0 && index <= visibleCategories.length) {
			const cat = visibleCategories[index - 1];
			highlightByCategory(cat);
		} else {
			// index === -1 — revert to normal colors
			highlightByCategory(null);
		}
	};

	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (!showSuggestions) return;

		switch (e.key) {
			case "ArrowDown":
				e.preventDefault();
				previewCategory(
					selectedIndex < totalItems - 1 ? selectedIndex + 1 : selectedIndex,
				);
				break;
			case "ArrowUp":
				e.preventDefault();
				previewCategory(selectedIndex > 0 ? selectedIndex - 1 : -1);
				break;
			case "Enter":
				if (selectedIndex >= 0) {
					e.preventDefault();
					if (selectedIndex === 0) {
						selectCategory(null);
					} else {
						selectCategory(visibleCategories[selectedIndex - 1]);
					}
				}
				break;
			case "Escape":
				setShowSuggestions(false);
				setSelectedIndex(-1);
				break;
		}
	};

	return (
		<>
			{/* Attribute selector */}
			<div className="flex flex-col gap-sds-xxs">
				<span className="text-xs text-white/70">{attributeLabel}</span>
				<InputDropdown
					label={attributeLabel}
					sdsStyle="rounded"
					sdsType="value"
					value={activeLayerLabel}
					className="!bg-transparent !border !border-white/30"
					onClick={(e: React.MouseEvent<HTMLElement>) => {
						if (attrOpen) {
							setAttrOpen(false);
							setAttrAnchorEl(null);
						} else {
							setAttrAnchorEl(e.currentTarget);
							setAttrOpen(true);
						}
					}}
				/>
				{/* SDS DropdownMenu onChange includes string/array in the union due to MUI's FreeSolo generic */}
				<DropdownMenu
					open={attrOpen}
					anchorEl={attrAnchorEl}
					search={false}
					options={layerOptions}
					onChange={(
						_: React.SyntheticEvent,
						newValue: string | LayerOption | (string | LayerOption)[] | null,
					) => {
						if (
							newValue &&
							!Array.isArray(newValue) &&
							typeof newValue !== "string"
						) {
							setActiveColorLayer(newValue.layerId);
						}
						setAttrOpen(false);
					}}
					onClickAway={() => setAttrOpen(false)}
				/>
			</div>

			{/* Highlight selector with custom search + suggestions */}
			<div ref={highlightRef} className="relative flex flex-col gap-sds-xxs">
				<span className="text-xs text-white/70">Highlight</span>
				<InputSearch
					id={searchId}
					sdsStyle="square"
					label="Highlight"
					customTheme="dark"
					value={searchInput}
					autoComplete="off"
					onChange={handleSearchChange}
					onFocus={() => {
						setSearchInput("");
						setShowSuggestions(true);
					}}
					onKeyDown={handleKeyDown}
				/>
				{showSuggestions && (
					<div
						ref={suggestionsRef}
						className="absolute top-full left-0 right-0 z-10 max-h-[200px] overflow-y-auto rounded bg-black/70 backdrop-blur-md"
					>
						<button
							type="button"
							className={`w-full px-sds-s py-sds-xs text-left text-sm hover:bg-white/10 ${
								selectedIndex === 0 || !highlightedCategory
									? "text-white bg-white/20"
									: "text-white/70"
							}`}
							onClick={() => selectCategory(null)}
							onMouseEnter={() => previewCategory(0)}
						>
							None
						</button>
						{visibleCategories.map((cat, i) => {
							const itemIndex = i + 1;
							const isSelected = selectedIndex === itemIndex;
							const isHighlighted = highlightedCategory === cat;
							return (
								<button
									key={cat}
									type="button"
									ref={
										isSelected
											? (el) =>
													el?.scrollIntoView({
														block: "nearest",
													})
											: undefined
									}
									className={`w-full px-sds-s py-sds-xs text-left text-sm hover:bg-white/10 ${
										isSelected || isHighlighted
											? "text-white bg-white/20"
											: "text-white/90"
									}`}
									onClick={() => selectCategory(cat)}
									onMouseEnter={() => previewCategory(itemIndex)}
								>
									{cat}
								</button>
							);
						})}
						{hasMore && (
							<div className="px-sds-s py-sds-xs text-xs text-white/50">
								{filteredCategories.length - MAX_SUGGESTIONS} more…
							</div>
						)}
					</div>
				)}
			</div>
		</>
	);
}

// ---------------------------------------------------------------------------
// GeneSearch
// ---------------------------------------------------------------------------

interface GeneSearchProps {
	geneIndexMap: Map<string, number[]>;
	pinnedGenes: string[];
	setPinnedGenes: React.Dispatch<React.SetStateAction<string[]>>;
	setPreviewedGene: React.Dispatch<React.SetStateAction<string | null>>;
}

function GeneSearch({
	geneIndexMap,
	pinnedGenes,
	setPinnedGenes,
	setPreviewedGene,
}: GeneSearchProps) {
	const {
		highlightPoints,
		clearHighlight,
		highlightedCategory,
		highlightByCategory,
		showRings,
		clearRings,
	} = useScatterPlot();
	const searchId = useId();

	const [searchInput, setSearchInput] = useState("");
	const [showSuggestions, setShowSuggestions] = useState(false);
	const showSuggestionsRef = useRef(false);
	showSuggestionsRef.current = showSuggestions;
	const [selectedIndex, setSelectedIndex] = useState(-1);
	const containerRef = useRef<HTMLDivElement>(null);

	const uniqueGeneNames = useMemo(
		() => [...geneIndexMap.keys()].sort(),
		[geneIndexMap],
	);

	const filteredGenes = useMemo(() => {
		if (!searchInput) return uniqueGeneNames;
		const lower = searchInput.toLowerCase();
		return uniqueGeneNames.filter((g) => g.toLowerCase().includes(lower));
	}, [uniqueGeneNames, searchInput]);

	const MAX_SUGGESTIONS = 50;
	const visibleGenes = filteredGenes.slice(0, MAX_SUGGESTIONS);
	const hasMore = filteredGenes.length > MAX_SUGGESTIONS;
	const totalItems = visibleGenes.length + 1; // +1 for "Clear all"

	// Apply rings whenever pinned genes change
	useEffect(() => {
		if (pinnedGenes.length === 0) {
			clearRings();
			clearHighlight();
			return;
		}
		const combined: number[] = [];
		for (const gene of pinnedGenes) {
			const indices = geneIndexMap.get(gene);
			if (indices) combined.push(...indices);
		}
		showRings(combined);
	}, [pinnedGenes, geneIndexMap, showRings, clearRings, clearHighlight]);

	// Close on outside click and restore 3D state
	useEffect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (
				containerRef.current &&
				!containerRef.current.contains(e.target as Node)
			) {
				const wasPreviewing = showSuggestionsRef.current;
				setShowSuggestions(false);
				setSelectedIndex(-1);
				setPreviewedGene(null);

				// Only restore 3D state if we were actually showing a preview
				if (wasPreviewing) {
					if (pinnedGenes.length > 0) {
						const combined: number[] = [];
						for (const gene of pinnedGenes) {
							const indices = geneIndexMap.get(gene);
							if (indices) combined.push(...indices);
						}
						showRings(combined);
					} else {
						clearRings();
					}
					// Restore category highlight if active, otherwise clear
					if (highlightedCategory) {
						highlightByCategory(highlightedCategory);
					} else {
						clearHighlight();
					}
				}
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [
		setPreviewedGene,
		pinnedGenes,
		geneIndexMap,
		showRings,
		clearRings,
		clearHighlight,
		highlightedCategory,
		highlightByCategory,
	]);

	const pinGene = useCallback(
		(gene: string) => {
			setPinnedGenes((prev) => (prev.includes(gene) ? prev : [...prev, gene]));
			setPreviewedGene(null);
			setSearchInput("");
			setShowSuggestions(false);
			setSelectedIndex(-1);
			// Restore color state (preview overrides it with yellow)
			highlightByCategory(highlightedCategory);
		},
		[
			setPinnedGenes,
			setPreviewedGene,
			highlightedCategory,
			highlightByCategory,
		],
	);

	const unpinGene = useCallback(
		(gene: string) => {
			setPinnedGenes((prev) => prev.filter((g) => g !== gene));
		},
		[setPinnedGenes],
	);

	const clearAll = useCallback(() => {
		setPinnedGenes([]);
		setPreviewedGene(null);
		setSearchInput("");
		setShowSuggestions(false);
		setSelectedIndex(-1);
	}, [setPinnedGenes, setPreviewedGene]);

	// Preview gene on hover/arrow — not wrapped in useCallback to avoid
	// stale closure over visibleGenes (changes on every keystroke)
	const previewGene = (index: number) => {
		setSelectedIndex(index);
		if (index === 0) {
			// "Clear all" — show only pinned
			setPreviewedGene(null);
			if (pinnedGenes.length > 0) {
				const combined: number[] = [];
				for (const gene of pinnedGenes) {
					const indices = geneIndexMap.get(gene);
					if (indices) combined.push(...indices);
				}
				highlightPoints(combined);
			} else {
				clearHighlight();
			}
		} else if (index > 0 && index <= visibleGenes.length) {
			const gene = visibleGenes[index - 1];
			setPreviewedGene(gene);
			const indices = geneIndexMap.get(gene);
			if (indices) {
				// Preview this gene + already pinned
				const combined: number[] = [];
				for (const g of pinnedGenes) {
					const pinIndices = geneIndexMap.get(g);
					if (pinIndices) combined.push(...pinIndices);
				}
				combined.push(...indices);
				highlightPoints(combined);
				showRings(indices);
			}
		}
	};

	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (!showSuggestions) return;

		switch (e.key) {
			case "ArrowDown":
				e.preventDefault();
				previewGene(
					selectedIndex < totalItems - 1 ? selectedIndex + 1 : selectedIndex,
				);
				break;
			case "ArrowUp":
				e.preventDefault();
				previewGene(selectedIndex > 0 ? selectedIndex - 1 : -1);
				break;
			case "Enter":
				if (selectedIndex === 0) {
					e.preventDefault();
					clearAll();
				} else if (selectedIndex > 0 && selectedIndex <= visibleGenes.length) {
					e.preventDefault();
					pinGene(visibleGenes[selectedIndex - 1]);
				}
				break;
			case "Escape":
				setShowSuggestions(false);
				setSelectedIndex(-1);
				setPreviewedGene(null);
				break;
		}
	};

	return (
		<div ref={containerRef} className="relative flex flex-col gap-sds-xxs">
			<span className="text-xs text-white/70">Gene Search</span>
			<InputSearch
				id={searchId}
				sdsStyle="square"
				label="Gene Search"
				customTheme="dark"
				value={searchInput}
				autoComplete="off"
				onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
					setSearchInput(e.target.value);
					setShowSuggestions(true);
					setSelectedIndex(-1);
				}}
				onFocus={() => setShowSuggestions(true)}
				onKeyDown={handleKeyDown}
			/>

			{/* Pinned gene tags */}
			{pinnedGenes.length > 0 && (
				<div className="flex flex-wrap gap-sds-xxs">
					{pinnedGenes.map((gene) => (
						<span
							key={gene}
							className="inline-flex items-center gap-1 px-sds-xs py-0.5 rounded bg-white/20 text-xs text-white"
						>
							{gene}
							<button
								type="button"
								onClick={() => unpinGene(gene)}
								className="text-white/60 hover:text-white"
							>
								<svg
									width="8"
									height="8"
									viewBox="0 0 8 8"
									fill="none"
									aria-hidden="true"
								>
									<path
										d="M1 1L7 7M7 1L1 7"
										stroke="currentColor"
										strokeWidth="1.5"
										strokeLinecap="round"
									/>
								</svg>
							</button>
						</span>
					))}
				</div>
			)}

			{/* Suggestions dropdown */}
			{showSuggestions && searchInput && (
				<div className="absolute top-full left-0 right-0 z-10 max-h-[200px] overflow-y-auto rounded bg-black/70 backdrop-blur-md">
					<button
						type="button"
						className={`w-full px-sds-s py-sds-xs text-left text-sm hover:bg-white/10 ${
							selectedIndex === 0 ? "text-white bg-white/20" : "text-white/70"
						}`}
						onClick={clearAll}
						onMouseEnter={() => previewGene(0)}
					>
						Clear all
					</button>
					{visibleGenes.map((gene, i) => {
						const itemIndex = i + 1;
						const isSelected = selectedIndex === itemIndex;
						const isPinned = pinnedGenes.includes(gene);
						return (
							<button
								key={gene}
								type="button"
								ref={
									isSelected
										? (el) => el?.scrollIntoView({ block: "nearest" })
										: undefined
								}
								className={`w-full px-sds-s py-sds-xs text-left text-sm hover:bg-white/10 ${
									isSelected
										? "text-white bg-white/20"
										: isPinned
											? "text-white/60"
											: "text-white/90"
								}`}
								onClick={() => pinGene(gene)}
								onMouseEnter={() => previewGene(itemIndex)}
							>
								{gene}
								{isPinned && " (pinned)"}
							</button>
						);
					})}
					{hasMore && (
						<div className="px-sds-s py-sds-xs text-xs text-white/50">
							{filteredGenes.length - MAX_SUGGESTIONS} more…
						</div>
					)}
				</div>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------
// PinnedGeneLabels
// ---------------------------------------------------------------------------

interface PinnedGeneLabelsProps {
	pinnedGenes: string[];
	previewedGene: string | null;
	geneIndexMap: Map<string, number[]>;
	containerRef: React.RefObject<HTMLDivElement | null>;
}

function PinnedGeneLabels({
	pinnedGenes,
	previewedGene,
	geneIndexMap,
	containerRef,
}: PinnedGeneLabelsProps) {
	const { getPointData, projectToScreen } = useScatterPlot();

	// Combine pinned + previewed genes for label display
	const labelGenes = useMemo(() => {
		if (!previewedGene || pinnedGenes.includes(previewedGene))
			return pinnedGenes;
		return [...pinnedGenes, previewedGene];
	}, [pinnedGenes, previewedGene]);

	// Collect 3D positions for each point of each gene
	const pointPositions = useMemo(() => {
		const result: {
			gene: string;
			key: string;
			pos: { x: number; y: number; z: number };
		}[] = [];
		for (const gene of labelGenes) {
			const indices = geneIndexMap.get(gene);
			if (!indices?.length) continue;
			for (const idx of indices) {
				const pd = getPointData(idx);
				if (pd) {
					result.push({ gene, key: `${gene}-${idx}`, pos: pd.position });
				}
			}
		}
		return result;
	}, [labelGenes, geneIndexMap, getPointData]);

	// Project each point to screen each frame
	const [labelPositions, setLabelPositions] = useState<
		{ gene: string; key: string; x: number; y: number }[]
	>([]);

	useEffect(() => {
		if (pointPositions.length === 0) {
			setLabelPositions([]);
			return;
		}

		let animationId: number;
		const update = () => {
			const newPositions: {
				gene: string;
				key: string;
				x: number;
				y: number;
			}[] = [];
			for (const { gene, key, pos } of pointPositions) {
				const projected = projectToScreen(pos);
				if (projected)
					newPositions.push({ gene, key, x: projected.x, y: projected.y });
			}
			setLabelPositions(newPositions);
			animationId = requestAnimationFrame(update);
		};
		update();

		return () => cancelAnimationFrame(animationId);
	}, [pointPositions, projectToScreen]);

	const bounds = containerRef.current?.getBoundingClientRect();
	const EDGE_MARGIN = 60; // keep labels away from edges (avoids overlap with sidebar/nav)
	const LABEL_OFFSET = 32; // distance above the point for the label

	return (
		<>
			{labelPositions.map(({ gene, key, x, y }) => {
				if (!bounds) return null;

				const pointX = x;
				const pointY = y;
				// Clamp label position within container bounds
				const clampedX = Math.max(
					bounds.left + EDGE_MARGIN,
					Math.min(x, bounds.right - EDGE_MARGIN),
				);
				const clampedY = Math.max(
					bounds.top + EDGE_MARGIN,
					Math.min(y - LABEL_OFFSET, bounds.bottom - EDGE_MARGIN),
				);
				const isOffScreen =
					pointX < bounds.left ||
					pointX > bounds.right ||
					pointY < bounds.top ||
					pointY > bounds.bottom;

				// Arrow direction: point from clamped label toward the actual point
				const dx = pointX - clampedX;
				const dy = pointY - clampedY;
				const angle = Math.atan2(dy, dx);

				return (
					<div
						key={key}
						className="fixed z-[1000] pointer-events-none"
						style={{ left: clampedX, top: clampedY }}
					>
						<div className="relative -translate-x-1/2 -translate-y-1/2">
							<div className="bg-black/50 backdrop-blur-md text-white px-3 py-2 rounded text-sm font-medium whitespace-nowrap">
								{gene}
							</div>
							{isOffScreen && (
								<div
									className="absolute left-1/2 top-1/2"
									style={{
										transform: `translate(-50%, -50%) translate(${Math.cos(angle) * 44}px, ${Math.sin(angle) * 44}px)`,
									}}
								>
									<svg
										width="12"
										height="12"
										style={{ transform: `rotate(${angle}rad)` }}
										aria-hidden="true"
									>
										<polygon
											points="12,6 0,0 0,12"
											fill="white"
											opacity="0.7"
										/>
									</svg>
								</div>
							)}
						</div>
					</div>
				);
			})}
		</>
	);
}

// ---------------------------------------------------------------------------
// ScatterPlotCanvas
// ---------------------------------------------------------------------------

function ScatterPlotCanvas({
	id,
	defaultAttribute,
}: {
	id: string;
	defaultAttribute?: string;
}) {
	const setContainerRef = useScatterPlotContainer();
	const { isReady, loadZarr } = useScatterPlot();
	const abortControllerRef = useRef<AbortController | null>(null);

	useEffect(() => {
		if (!isReady) return;

		const abortController = new AbortController();
		abortControllerRef.current = abortController;

		const url = new URL(BASE_URL + id, window.location.origin).href;

		async function loadData() {
			try {
				const response = await fetch(url, { signal: abortController.signal });
				const files = (await response.json()) as { name: string }[];

				if (abortController.signal.aborted) return;

				// Always load coordinates first
				const coordsFile = files.find((file) => file.name === "coords.zarr");
				if (coordsFile) {
					await loadZarr(
						url,
						"coords.zarr",
						"coordinates",
						"positions",
						"Coordinates",
					);
				}

				if (abortController.signal.aborted) return;

				// Dynamically load attribute zarr files
				const attributeFiles = files.filter(
					(file) =>
						file.name.startsWith("attribute_") && file.name.endsWith(".zarr"),
				);
				const preferredAttribute =
					defaultAttribute &&
					attributeFiles.some(
						(file) => file.name === `attribute_${defaultAttribute}.zarr`,
					)
						? defaultAttribute
						: undefined;

				// Priority order for dropdown — these appear first if present, rest sorted alphabetically
				const ATTR_PRIORITY = [
					// The first loaded color layer also initializes the selector state.
					...(preferredAttribute ? [preferredAttribute] : []),
					// Integrated maps lead with their own resolved annotations, coarse
					// first; they label nearly every protein, where a marker panel
					// labels only a few hundred.
					"ann_uniprot_resolved",
					"ann_uniprot_fine_resolved",
					"ann_compartments_resolved",
					"ann_gocc_resolved",
					"author_annotation",
					"ind_diff_uniprot_coarse",
					"ind_diff_uniprot_fine",
					"ind_diff_compartments",
					"ind_diff_gocc",
					"author_markers",
					"marker_hein2025",
					"marker_hein2025_gt",
					"marker_panhuman",
					"marker_lilley",
					"marker_christopher",
					"marker_geladaki",
					"marker_itzhak",
					"marker_villaneuva",
				];

				attributeFiles.sort((a, b) => {
					const nameA = a.name.replace("attribute_", "").replace(".zarr", "");
					const nameB = b.name.replace("attribute_", "").replace(".zarr", "");
					const idxA = ATTR_PRIORITY.indexOf(nameA);
					const idxB = ATTR_PRIORITY.indexOf(nameB);
					if (idxA !== -1 && idxB !== -1) return idxA - idxB;
					if (idxA !== -1) return -1;
					if (idxB !== -1) return 1;
					return nameA.localeCompare(nameB);
				});

				for (const attrFile of attributeFiles) {
					if (abortController.signal.aborted) return;

					const attrName = attrFile.name
						.replace("attribute_", "")
						.replace(".zarr", "");

					// The grassp annotations are named as on the protein page; every
					// other column by its title-cased name.
					const grasspOption = GRASSP_ANNOTATION_OPTIONS.find(
						(option) =>
							option.key === (LEGACY_MAP_ATTRIBUTES[attrName] ?? attrName),
					);
					const vocabulary =
						grasspOption?.label ??
						MAP_VOCABULARY_LABELS[LEGACY_MAP_ATTRIBUTES[attrName] ?? attrName];
					const label = vocabulary
						? `grassp Annotation (${vocabulary})`
						: attrName
								.split("_")
								.map(
									(word: string) =>
										word.charAt(0).toUpperCase() + word.slice(1),
								)
								.join(" ");

					const autoActivate =
						attrName === (preferredAttribute ?? "author_annotation");
					await loadZarr(
						url,
						attrFile.name,
						attrName,
						"colors",
						label,
						autoActivate,
					);
				}
			} catch (error) {
				if (error instanceof Error && error.name !== "AbortError") {
					console.error("Failed to load zarr data:", error);
				}
			}
		}

		loadData();

		return () => {
			abortController.abort();
			abortControllerRef.current = null;
		};
	}, [id, defaultAttribute, isReady, loadZarr]);

	return <div ref={setContainerRef} className="h-full w-full" />;
}

// ---------------------------------------------------------------------------
// HoverTooltip
// ---------------------------------------------------------------------------

function HoverTooltip({ pointNames }: { pointNames: string[] | null }) {
	const {
		hoveredPoint,
		hoveredScreenPosition,
		hoveredPosition,
		hoverSource,
		projectToScreen,
	} = useScatterPlot();

	// For touch mode, continuously project the 3D position so tooltip follows the point
	const [projectedPosition, setProjectedPosition] = useState<{
		x: number;
		y: number;
	} | null>(null);

	useEffect(() => {
		if (hoverSource !== "touch" || !hoveredPosition) {
			setProjectedPosition(null);
			return;
		}

		let animationId: number;
		const update = () => {
			const projected = projectToScreen(hoveredPosition);
			setProjectedPosition(projected);
			animationId = requestAnimationFrame(update);
		};
		update();

		return () => cancelAnimationFrame(animationId);
	}, [hoveredPosition, hoverSource, projectToScreen]);

	if (!hoveredPoint) return null;

	const position =
		hoverSource === "touch" ? projectedPosition : hoveredScreenPosition;
	if (!position) return null;

	return (
		<div
			className="fixed z-[1000] pointer-events-none bg-black/50 backdrop-blur-md text-white px-3 py-2 rounded text-sm"
			style={{
				left: position.x + 12,
				top: position.y + 12,
			}}
		>
			{pointNames?.[hoveredPoint.index] && (
				<div className="font-medium">{pointNames[hoveredPoint.index]}</div>
			)}
			{hoveredPoint.category && (
				<div className="text-xs text-white/70">{hoveredPoint.category}</div>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------
// ConnectorLine
// ---------------------------------------------------------------------------

function ConnectorLine() {
	const {
		hoveredPosition,
		hoveredScreenPosition,
		hoverSource,
		projectToScreen,
	} = useScatterPlot();

	const [pointScreenPos, setPointScreenPos] = useState<{
		x: number;
		y: number;
	} | null>(null);

	useEffect(() => {
		if (!hoveredPosition) {
			setPointScreenPos(null);
			return;
		}

		let animationId: number;
		const update = () => {
			const projected = projectToScreen(hoveredPosition);
			setPointScreenPos(projected);
			animationId = requestAnimationFrame(update);
		};
		update();

		return () => cancelAnimationFrame(animationId);
	}, [hoveredPosition, projectToScreen]);

	// Don't show connector line for touch (no cursor to connect to)
	if (!pointScreenPos || !hoveredScreenPosition || hoverSource === "touch")
		return null;

	return (
		<svg
			className="fixed inset-0 w-full h-full pointer-events-none z-[999]"
			style={{ overflow: "visible" }}
			aria-hidden="true"
		>
			<line
				x1={pointScreenPos.x}
				y1={pointScreenPos.y}
				x2={hoveredScreenPosition.x}
				y2={hoveredScreenPosition.y}
				stroke="white"
				strokeWidth="2"
				strokeDasharray="6 3"
				opacity="0.7"
			/>
		</svg>
	);
}

// ---------------------------------------------------------------------------
// NavigationHelp
// ---------------------------------------------------------------------------

const iconSize = 18;

const mouseInstructions = [
	{
		icon: <ThreeDRotationOutlined sx={{ fontSize: iconSize }} />,
		label: "Left-drag to rotate",
	},
	{
		icon: <OpenWithOutlined sx={{ fontSize: iconSize }} />,
		label: "Right-drag to pan",
	},
	{
		icon: <ZoomInOutlined sx={{ fontSize: iconSize }} />,
		label: "Scroll to zoom",
	},
];

const trackpadInstructions = [
	{
		icon: <SwipeOutlined sx={{ fontSize: iconSize }} />,
		label: "Click + drag to rotate",
	},
	{
		icon: <OpenWithOutlined sx={{ fontSize: iconSize }} />,
		label: "Two-finger drag to pan",
	},
	{
		icon: <PinchOutlined sx={{ fontSize: iconSize }} />,
		label: "Pinch to zoom",
	},
];

const touchInstructions = [
	{
		icon: <SwipeOutlined sx={{ fontSize: iconSize }} />,
		label: "Drag to rotate",
	},
	{
		icon: <OpenWithOutlined sx={{ fontSize: iconSize }} />,
		label: "Two-finger drag to pan",
	},
	{
		icon: <PinchOutlined sx={{ fontSize: iconSize }} />,
		label: "Pinch to zoom",
	},
];

const NAV_HELP_DISMISSED_KEY = "umap-nav-help-dismissed";

function NavigationHelp() {
	const [expanded, setExpanded] = useState(true);
	const [isTouchDevice, setIsTouchDevice] = useState(false);

	// Sync with localStorage and detect touch after hydration to avoid SSR mismatch
	useEffect(() => {
		if (localStorage.getItem(NAV_HELP_DISMISSED_KEY) === "true") {
			setExpanded(false);
		}
		setIsTouchDevice(
			window.matchMedia("(pointer: coarse)").matches ||
				"ontouchstart" in window,
		);
	}, []);

	const handleDismiss = useCallback(() => {
		setExpanded(false);
		localStorage.setItem(NAV_HELP_DISMISSED_KEY, "true");
	}, []);

	if (!expanded) {
		return (
			<div className="absolute bottom-0 right-0 md:m-sds-l m-sds-s z-[100]">
				<button
					type="button"
					onClick={() => setExpanded(true)}
					className="w-8 h-8 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center text-sm hover:bg-white/20 transition-colors"
					aria-label="Show navigation help"
				>
					?
				</button>
			</div>
		);
	}

	return (
		<div className="absolute bottom-0 right-0 md:m-sds-l m-sds-s z-[100]">
			<div className="bg-black/50 backdrop-blur-md p-sds-s rounded text-white text-xs">
				<div className="flex items-center justify-between mb-sds-xs">
					<span className="text-white/70 text-[10px] uppercase tracking-wider font-medium">
						Navigate
					</span>
					<button
						type="button"
						onClick={handleDismiss}
						className="text-white/40 hover:text-white transition-colors ml-sds-l"
						aria-label="Close navigation help"
					>
						<svg
							width="10"
							height="10"
							viewBox="0 0 10 10"
							fill="none"
							aria-hidden="true"
						>
							<path
								d="M1 1 L9 9 M9 1 L1 9"
								stroke="currentColor"
								strokeWidth="1.5"
								strokeLinecap="round"
							/>
						</svg>
					</button>
				</div>
				{isTouchDevice ? (
					<div className="flex flex-col gap-sds-xxs">
						{touchInstructions.map(({ icon, label }) => (
							<div key={label} className="flex items-center gap-sds-xs">
								<span className="text-white/60">{icon}</span>
								<span className="text-white/80">{label}</span>
							</div>
						))}
					</div>
				) : (
					<div className="flex gap-sds-l">
						{/* Mouse column */}
						<div className="flex flex-col gap-sds-xxs">
							<div className="flex items-center gap-sds-xxs mb-sds-xxxs text-white/50">
								<MouseOutlined sx={{ fontSize: 14 }} />
								<span className="text-[10px] uppercase tracking-wider font-medium">
									Mouse
								</span>
							</div>
							{mouseInstructions.map(({ icon, label }) => (
								<div key={label} className="flex items-center gap-sds-xs">
									<span className="text-white/60">{icon}</span>
									<span className="text-white/80">{label}</span>
								</div>
							))}
						</div>
						{/* Trackpad column */}
						<div className="flex flex-col gap-sds-xxs">
							<div className="flex items-center gap-sds-xxs mb-sds-xxxs text-white/50">
								<TouchAppOutlined sx={{ fontSize: 14 }} />
								<span className="text-[10px] uppercase tracking-wider font-medium">
									Trackpad
								</span>
							</div>
							{trackpadInstructions.map(({ icon, label }) => (
								<div key={label} className="flex items-center gap-sds-xs">
									<span className="text-white/60">{icon}</span>
									<span className="text-white/80">{label}</span>
								</div>
							))}
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
