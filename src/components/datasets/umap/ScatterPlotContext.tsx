"use client";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useState,
} from "react";
import {
	type AnimationOptions,
	type HighlightChangeEventDetail,
	type LayersChangedEventDetail,
	type PointData,
	type PointHoverEventDetail,
	type ScatterPlotConfig,
	type SearchResults,
	ThreeDimScatterPlot,
} from "./scatterplot";
export interface ScatterPlotContextValue {
	instance: ThreeDimScatterPlot | null;
	isReady: boolean;
	pointCount: number;
	hoveredPoint: PointData | null;
	hoveredScreenPosition: {
		x: number;
		y: number;
	} | null;
	hoveredPosition: {
		x: number;
		y: number;
		z: number;
	} | null;
	hoverSource: "mouse" | "touch" | null;
	projectToScreen: (position: { x: number; y: number; z: number }) => {
		x: number;
		y: number;
	} | null;
	config: ScatterPlotConfig | null;
	setPointSize: (value: number) => void;
	setBloomThreshold: (value: number) => void;
	setBloomStrength: (value: number) => void;
	setBloomRadius: (value: number) => void;
	autoRotate: boolean;
	setAutoRotate: (enabled: boolean) => void;
	colorLayers: {
		label: string;
		id: number;
	}[];
	activeColorLayerId: number | null;
	setActiveColorLayer: (layerId: number) => void;
	categories: string[];
	categoryColors: Record<string, string>;
	refreshCategories: () => void;
	getPointData: (index: number) => PointData | null;
	isSearching: boolean;
	searchMatchedCategories: string[];
	searchPointCount: number;
	searchCategories: (query: string) => SearchResults;
	highlightPoints: (indices: number[], options?: AnimationOptions) => void;
	highlightedCategory: string | null;
	highlightByCategory: (category: string | null) => void;
	clearHighlight: () => void;
	showRings: (pointIndices: number[]) => void;
	clearRings: () => void;
	loadZarr: (
		store: string,
		path: string,
		name: string,
		displayType: "positions" | "colors",
		label: string,
		autoActivate?: boolean,
		colorMap?: Record<string, string>,
	) => Promise<void>;
}
export interface ScatterPlotProviderProps {
	children: ReactNode;
	config: ScatterPlotConfig;
	autoResize?: boolean;
	resizeDebounceMs?: number;
}
const ScatterPlotContext = createContext<ScatterPlotContextValue | null>(null);
const ScatterPlotContainerContext = createContext<
	((element: HTMLDivElement | null) => void) | null
>(null);
export function ScatterPlotProvider({
	children,
	config: initialConfig,
	autoResize = true,
	resizeDebounceMs = 200,
}: ScatterPlotProviderProps) {
	const [instance, setInstance] = useState<ThreeDimScatterPlot | null>(null);
	const [containerElement, setContainerElement] =
		useState<HTMLDivElement | null>(null);
	const [hoveredPoint, setHoveredPoint] = useState<PointData | null>(null);
	const [hoveredScreenPosition, setHoveredScreenPosition] = useState<{
		x: number;
		y: number;
	} | null>(null);
	const [hoveredPosition, setHoveredPosition] = useState<{
		x: number;
		y: number;
		z: number;
	} | null>(null);
	const [hoverSource, setHoverSource] = useState<"mouse" | "touch" | null>(
		null,
	);
	const [config, setConfig] = useState<ScatterPlotConfig | null>(null);
	const [colorLayers, setColorLayers] = useState<
		{
			label: string;
			id: number;
		}[]
	>([]);
	const [activeColorLayerId, setActiveColorLayerIdState] = useState<
		number | null
	>(null);
	const [categories, setCategories] = useState<string[]>([]);
	const [categoryColors, setCategoryColors] = useState<Record<string, string>>(
		{},
	);
	const [highlightedCategory, setHighlightedCategory] = useState<string | null>(
		null,
	);
	const [pointCount, setPointCount] = useState<number>(0);
	const [autoRotate, setAutoRotateState] = useState(
		initialConfig.autoRotate?.enabled ?? false,
	);
	const [isSearching, setIsSearching] = useState(false);
	const [searchMatchedCategories, setSearchMatchedCategories] = useState<
		string[]
	>([]);
	const [searchPointCount, setSearchPointCount] = useState(0);
	const setContainerRef = useCallback((element: HTMLDivElement | null) => {
		setContainerElement(element);
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: Watching instance would dispose the scene immediately after creation.
	useEffect(() => {
		if (!containerElement || instance) return;
		const scatter = new ThreeDimScatterPlot(containerElement, initialConfig);
		setInstance(scatter);
		setConfig(scatter.getConfig());
		setColorLayers(scatter.getColorLayers());
		return () => {
			scatter.dispose();
		};
	}, [containerElement, initialConfig]);
	useEffect(() => {
		if (!instance) return;
		const handleHover = (e: Event) => {
			const customEvent = e as CustomEvent<PointHoverEventDetail>;
			const { pointIndex, screenPosition, position, source } =
				customEvent.detail;
			if (pointIndex === null) {
				setHoveredPoint(null);
				setHoveredScreenPosition(null);
				setHoveredPosition(null);
				setHoverSource(null);
			} else {
				const pointData = instance.getPointData(pointIndex);
				setHoveredPoint(pointData);
				setHoveredScreenPosition(screenPosition);
				setHoveredPosition(position);
				setHoverSource(source ?? "mouse");
			}
		};
		const handleLayersChanged = (e: Event) => {
			const customEvent = e as CustomEvent<LayersChangedEventDetail>;
			const newColorLayers = customEvent.detail.colorLayers;
			Logger.debug("ScatterPlotContext", "handleLayersChanged", {
				colorLayers: newColorLayers,
			});
			setColorLayers(newColorLayers);
			setPointCount(instance.getPointCount());
			if (newColorLayers.length > 0) {
				const firstRealLayer = newColorLayers.find((layer) => layer.id !== -1);
				if (firstRealLayer) {
					setActiveColorLayerIdState((prev) => {
						const newId =
							prev === null || prev === -1 ? firstRealLayer.id : prev;
						Logger.debug("ScatterPlotContext", "setActiveColorLayerIdState", {
							prev,
							newId,
						});
						instance.setActiveColorLayer(newId);
						return newId;
					});
				}
			}
		};
		const handleHighlightChange = (e: Event) => {
			const customEvent = e as CustomEvent<HighlightChangeEventDetail>;
			const { category } = customEvent.detail;
			Logger.debug("ScatterPlotContext", "handleHighlightChange", { category });
			setHighlightedCategory(category);
		};
		const handleHighlightPoints = (e: Event) => {
			const customEvent = e as CustomEvent<{
				pointIndices: number[];
				pointCount: number;
			}>;
			const { pointIndices, pointCount } = customEvent.detail;
			Logger.debug("ScatterPlotContext", "handleHighlightPoints", {
				pointCount,
				indicesLength: pointIndices.length,
			});
			setIsSearching(true);
			setSearchPointCount(pointCount);
		};
		const handleSearchAnimationEnd = (e: Event) => {
			const customEvent = e as CustomEvent<{
				completed: boolean;
			}>;
			Logger.debug("ScatterPlotContext", "handleSearchAnimationEnd", {
				completed: customEvent.detail.completed,
			});
			setIsSearching(false);
		};
		const handleAutoRotateChanged = (e: Event) => {
			const customEvent = e as CustomEvent<{
				enabled: boolean;
			}>;
			setAutoRotateState(customEvent.detail.enabled);
		};
		instance.addEventListener("pointHover", handleHover);
		instance.addEventListener("layersChanged", handleLayersChanged);
		instance.addEventListener("highlightChange", handleHighlightChange);
		instance.addEventListener("highlightPoints", handleHighlightPoints);
		instance.addEventListener("searchAnimationEnd", handleSearchAnimationEnd);
		instance.addEventListener("autoRotateChanged", handleAutoRotateChanged);
		return () => {
			instance.removeEventListener("pointHover", handleHover);
			instance.removeEventListener("layersChanged", handleLayersChanged);
			instance.removeEventListener("highlightChange", handleHighlightChange);
			instance.removeEventListener("highlightPoints", handleHighlightPoints);
			instance.removeEventListener(
				"searchAnimationEnd",
				handleSearchAnimationEnd,
			);
			instance.removeEventListener(
				"autoRotateChanged",
				handleAutoRotateChanged,
			);
		};
	}, [instance]);
	useEffect(() => {
		if (instance && activeColorLayerId !== null && activeColorLayerId !== -1) {
			instance.setActiveColorLayer(activeColorLayerId);
			setCategories(instance.getCategories());
			setCategoryColors(instance.getCategoryColors());
		} else if (
			instance &&
			(activeColorLayerId === null || activeColorLayerId === -1)
		) {
			setCategories([]);
			setCategoryColors({});
		}
	}, [instance, activeColorLayerId]);
	useEffect(() => {
		if (!instance || !containerElement || !autoResize) return;
		let timeoutId: ReturnType<typeof setTimeout>;
		const resizeObserver = new ResizeObserver((entries) => {
			clearTimeout(timeoutId);
			timeoutId = setTimeout(() => {
				for (const entry of entries) {
					const { width, height } = entry.contentRect;
					instance.updateViewportSize(width, height);
				}
			}, resizeDebounceMs);
		});
		resizeObserver.observe(containerElement);
		return () => {
			resizeObserver.disconnect();
			clearTimeout(timeoutId);
		};
	}, [instance, containerElement, autoResize, resizeDebounceMs]);
	const setPointSize = useCallback(
		(value: number) => {
			instance?.setPointSize(value);
			setConfig((prev) => (prev ? { ...prev, pointSize: value } : null));
		},
		[instance],
	);
	const setBloomThreshold = useCallback(
		(value: number) => {
			instance?.setBloomThreshold(value);
			setConfig((prev) =>
				prev ? { ...prev, bloom: { ...prev.bloom, threshold: value } } : null,
			);
		},
		[instance],
	);
	const setBloomStrength = useCallback(
		(value: number) => {
			instance?.setBloomStrength(value);
			setConfig((prev) =>
				prev ? { ...prev, bloom: { ...prev.bloom, strength: value } } : null,
			);
		},
		[instance],
	);
	const setAutoRotate = useCallback(
		(enabled: boolean) => {
			instance?.setAutoRotate(enabled);
			setAutoRotateState(enabled);
		},
		[instance],
	);
	const setBloomRadius = useCallback(
		(value: number) => {
			instance?.setBloomRadius(value);
			setConfig((prev) =>
				prev ? { ...prev, bloom: { ...prev.bloom, radius: value } } : null,
			);
		},
		[instance],
	);
	const setActiveColorLayer = useCallback(
		(layerId: number) => {
			instance?.setActiveColorLayer(layerId);
			setActiveColorLayerIdState(layerId);
			setCategories(instance?.getCategories() ?? []);
			setCategoryColors(instance?.getCategoryColors() ?? {});
		},
		[instance],
	);
	const refreshCategories = useCallback(() => {
		setCategories(instance?.getCategories() ?? []);
		setCategoryColors(instance?.getCategoryColors() ?? {});
	}, [instance]);
	const getPointData = useCallback(
		(index: number) => instance?.getPointData(index) ?? null,
		[instance],
	);
	const projectToScreen = useCallback(
		(position: { x: number; y: number; z: number }) =>
			instance?.projectToScreen(position) ?? null,
		[instance],
	);
	const highlightByCategory = useCallback(
		(category: string | null) => {
			instance?.highlightByCategory(category);
		},
		[instance],
	);
	const clearHighlight = useCallback(() => {
		instance?.clearHighlight();
		setIsSearching(false);
		setSearchMatchedCategories([]);
		setSearchPointCount(0);
	}, [instance]);
	const searchCategories = useCallback(
		(query: string): SearchResults => {
			if (!instance) {
				return { pointIndices: [], matchedCategories: [], pointCount: 0 };
			}
			const results = instance.searchCategories(query);
			setSearchMatchedCategories(results.matchedCategories);
			return results;
		},
		[instance],
	);
	const highlightPoints = useCallback(
		(indices: number[], options?: AnimationOptions) => {
			if (!instance) return;
			instance.highlightPoints(indices, options);
		},
		[instance],
	);
	const showRings = useCallback(
		(pointIndices: number[]) => {
			instance?.showRings(pointIndices);
		},
		[instance],
	);
	const clearRings = useCallback(() => {
		instance?.clearRings();
	}, [instance]);
	const loadZarr = useCallback(
		async (
			store: string,
			path: string,
			name: string,
			displayType: "positions" | "colors",
			label: string,
			autoActivate: boolean = false,
			colorMap?: Record<string, string>,
		) => {
			if (!instance) {
				throw new Error(
					"ScatterPlot instance not initialized. Ensure the container is mounted.",
				);
			}
			await instance.loadZarr(
				store,
				path,
				name,
				displayType,
				label,
				autoActivate,
				colorMap,
			);
		},
		[instance],
	);
	const value: ScatterPlotContextValue = {
		instance,
		isReady: instance !== null,
		pointCount,
		hoveredPoint,
		hoveredScreenPosition,
		hoveredPosition,
		hoverSource,
		projectToScreen,
		config,
		setPointSize,
		setBloomThreshold,
		setBloomStrength,
		setBloomRadius,
		autoRotate,
		setAutoRotate,
		colorLayers,
		activeColorLayerId,
		setActiveColorLayer,
		categories,
		categoryColors,
		refreshCategories,
		isSearching,
		searchMatchedCategories,
		searchPointCount,
		searchCategories,
		highlightPoints,
		highlightedCategory,
		getPointData,
		highlightByCategory,
		clearHighlight,
		showRings,
		clearRings,
		loadZarr,
	};
	return (
		<ScatterPlotContext.Provider value={value}>
			<ScatterPlotContainerContext.Provider value={setContainerRef}>
				{children}
			</ScatterPlotContainerContext.Provider>
		</ScatterPlotContext.Provider>
	);
}
export function useScatterPlot(): ScatterPlotContextValue {
	const context = useContext(ScatterPlotContext);
	if (!context) {
		throw new Error("useScatterPlot must be used within a ScatterPlotProvider");
	}
	return context;
}
export function useScatterPlotContainer(): (
	element: HTMLDivElement | null,
) => void {
	const setRef = useContext(ScatterPlotContainerContext);
	if (!setRef) {
		throw new Error(
			"useScatterPlotContainer must be used within a ScatterPlotProvider",
		);
	}
	return setRef;
}

import { Logger } from "./logger";
