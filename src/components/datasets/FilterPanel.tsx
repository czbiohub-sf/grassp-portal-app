import {
	Button,
	ComplexFilter,
	Icon,
	InputSearch,
	InputSlider,
	Tooltip,
} from "@czi-sds/components";
import { useRouter } from "next/router";
import { startTransition, useEffect, useId, useRef, useState } from "react";
import { useDebounce } from "../../hooks/useDebounce";
import { useFilterState } from "../../hooks/useFilterState";
import type { FilterOptions } from "../../types/datasets";

interface FilterPanelProps {
	filterOptions: FilterOptions;
	filterComponentKey: number;
	onClearAll: () => void;
}

const FILTER_SCHEMA = {
	minProteinCount: { defaultValue: undefined as number | undefined },
	maxProteinCount: { defaultValue: undefined as number | undefined },
	minSampleCount: { defaultValue: undefined as number | undefined },
	maxSampleCount: { defaultValue: undefined as number | undefined },
	publicationYear: { defaultValue: [] as string[] },
	tissueType: { defaultValue: [] as string[] },
	tissue: { defaultValue: [] as string[] },
	cellLine: { defaultValue: [] as string[] },
	enrichmentStrategy: { defaultValue: [] as string[] },
	disease: { defaultValue: [] as string[] },
	organism: { defaultValue: [] as string[] },
};

export function FilterPanel({
	filterOptions,
	filterComponentKey,
	onClearAll,
}: FilterPanelProps) {
	const router = useRouter();
	const {
		filters,
		setFilter,
		setFilters,
		commitFilters,
		clearAll,
		pushPartial,
	} = useFilterState({ schema: FILTER_SCHEMA, pathname: "/datasets" });

	const q = typeof router.query.q === "string" ? router.query.q : undefined;
	const searchId = useId();

	// Text search needs local state + debounce because every keystroke would
	// otherwise trigger router.push() → SSR round-trip.
	const [searchInput, setSearchInput] = useState(q ?? "");
	const debouncedSearch = useDebounce(searchInput, 300);

	// Tracks the last value either direction wrote, so the URL→input effect
	// only runs on external nav (back/forward, paste) instead of clobbering
	// what the user has typed since the last debounce fire.
	const lastSyncedRef = useRef(q ?? "");

	useEffect(() => {
		if (!router.isReady) return;
		if (debouncedSearch === lastSyncedRef.current) return;
		lastSyncedRef.current = debouncedSearch;
		startTransition(() => {
			// Build URL string explicitly so empty `q` is removed instead of
			// serialized as `?q=` (Next.js keeps undefined entries in some cases).
			const params = new URLSearchParams(window.location.search);
			if (debouncedSearch) {
				params.set("q", debouncedSearch);
			} else {
				params.delete("q");
			}
			const query: Record<string, string> = {};
			params.forEach((v, k) => {
				query[k] = v;
			});
			router.push({ pathname: "/datasets", query }, undefined, {
				scroll: false,
			});
		});
	}, [debouncedSearch, router]);

	useEffect(() => {
		const urlQ = q ?? "";
		if (urlQ !== lastSyncedRef.current) {
			lastSyncedRef.current = urlQ;
			setSearchInput(urlQ);
		}
	}, [q]);

	const proteinRange: [number, number] = [
		filters.minProteinCount ?? filterOptions.proteinCountLimits.min,
		filters.maxProteinCount ?? filterOptions.proteinCountLimits.max,
	];

	const sampleRange: [number, number] = [
		filters.minSampleCount ?? filterOptions.sampleCountLimits.min,
		filters.maxSampleCount ?? filterOptions.sampleCountLimits.max,
	];

	const handleSliderChange =
		(
			minKey: "minProteinCount" | "minSampleCount",
			maxKey: "maxProteinCount" | "maxSampleCount",
		) =>
		(_: unknown, newValue: number | number[]) => {
			const [min, max] = newValue as [number, number];
			setFilters((prev) => ({ ...prev, [minKey]: min, [maxKey]: max }));
		};

	const handleSliderCommit = () => {
		commitFilters();
	};

	const handleFilterChange =
		(key: keyof typeof FILTER_SCHEMA) =>
		(selected: (string | { name: string })[]) => {
			const values = selected.map((option) =>
				typeof option === "string" ? option : option.name,
			);
			setFilter(key, values);
			pushPartial({ [key]: values } as Partial<typeof filters>);
		};

	const handleClearAll = () => {
		clearAll();
		onClearAll();
	};

	return (
		<>
			<div className="mb-sds-l" data-testid="dataset-search">
				<InputSearch
					id={searchId}
					placeholder="Search datasets..."
					label="Search datasets"
					sdsStyle="square"
					value={searchInput}
					onChange={(e) => setSearchInput(e.target.value)}
				/>
			</div>

			<div className="prose-sds-body-s-600-wide px-sds-s text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
				Proteins
			</div>
			<div
				className="mt-[calc(theme(spacing.sds-l)*2)] mb-sds-l mx-sds-m"
				data-testid="protein-count-slider"
			>
				<InputSlider
					min={filterOptions.proteinCountLimits.min}
					max={filterOptions.proteinCountLimits.max}
					value={proteinRange}
					onChange={handleSliderChange("minProteinCount", "maxProteinCount")}
					onChangeCommitted={handleSliderCommit}
					valueLabelDisplay="on"
				/>
			</div>

			<div className="prose-sds-body-s-600-wide px-sds-s text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
				<Tooltip
					title="Number of fractions or pull-downs used to separate subcellular compartments. This number does not include replicate runs."
					arrow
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
			</div>
			<div
				className="mt-[calc(theme(spacing.sds-l)*2)] mb-sds-l mx-sds-m"
				data-testid="sample-count-slider"
			>
				<InputSlider
					min={filterOptions.sampleCountLimits.min}
					max={filterOptions.sampleCountLimits.max}
					value={sampleRange}
					onChange={handleSliderChange("minSampleCount", "maxSampleCount")}
					onChangeCommitted={handleSliderCommit}
					valueLabelDisplay="on"
				/>
			</div>

			<div className="mb-sds-xxxs" data-testid="publication-year-filter">
				<ComplexFilter
					key={`publication-year-${filterComponentKey}`}
					label="Publication Year"
					options={filterOptions.publicationYears}
					onChange={handleFilterChange("publicationYear")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.publicationYear.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs">
				<ComplexFilter
					key={`tissue-type-${filterComponentKey}`}
					label="Tissue Type"
					options={filterOptions.tissueTypes}
					onChange={handleFilterChange("tissueType")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.tissueType.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs">
				<ComplexFilter
					key={`tissue-${filterComponentKey}`}
					label="Tissue"
					options={filterOptions.tissues}
					onChange={handleFilterChange("tissue")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.tissue.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs">
				<ComplexFilter
					key={`cell-line-${filterComponentKey}`}
					label="Cell Line"
					options={filterOptions.cellLines}
					onChange={handleFilterChange("cellLine")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.cellLine.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs">
				<ComplexFilter
					key={`enrichment-strategy-${filterComponentKey}`}
					label="Technique"
					options={filterOptions.enrichmentStrategies}
					onChange={handleFilterChange("enrichmentStrategy")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.enrichmentStrategy.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs">
				<ComplexFilter
					key={`disease-${filterComponentKey}`}
					label="Disease"
					options={filterOptions.diseases}
					onChange={handleFilterChange("disease")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.disease.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs">
				<ComplexFilter
					key={`organism-${filterComponentKey}`}
					label="Organism"
					options={filterOptions.organisms}
					onChange={handleFilterChange("organism")}
					multiple
					search
					isTriggerChangeOnOptionClick
					closeOnBlur
					value={filters.organism.map((name) => ({ name }))}
				/>
			</div>

			<div className="mb-sds-xxxs mt-sds-xl">
				<Button
					sdsType="primary"
					sdsStyle="solid"
					onClick={handleClearAll}
					fullWidth
				>
					Clear All Filters
				</Button>
			</div>
		</>
	);
}
