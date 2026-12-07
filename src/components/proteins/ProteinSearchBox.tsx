import {
	Button,
	ComplexFilter,
	InputSearch,
	LoadingIndicator,
} from "@czi-sds/components";
import { useRouter } from "next/router";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDebounce } from "../../hooks/useDebounce";
import { useFilterState } from "../../hooks/useFilterState";
import type {
	ProteinSearchResponse,
	ProteinSearchResult,
} from "../../types/proteins";

const SPECIES_FILTER_SCHEMA = {
	species: { defaultValue: [] as string[] },
};

function SpeciesFilter({ availableSpecies }: { availableSpecies: string[] }) {
	const router = useRouter();
	const { filters, setFilter } = useFilterState({
		schema: SPECIES_FILTER_SCHEMA,
		pathname: "/proteins/search",
	});
	const [filterComponentKey] = useState(0);

	const handleSpeciesChange = useCallback(
		(selected: (string | { name: string })[]) => {
			const values = selected.map((option) =>
				typeof option === "string" ? option : option.name,
			);
			setFilter("species", values);
			const nextQuery: Record<string, string | string[]> = {};
			for (const [k, v] of Object.entries(router.query)) {
				if (v === undefined || k === "page" || k === "species") continue;
				nextQuery[k] = v;
			}
			if (values.length > 0) {
				nextQuery.species = values;
			}
			router.push(
				{ pathname: "/proteins/search", query: nextQuery },
				undefined,
				{ scroll: false },
			);
		},
		[setFilter, router],
	);

	return (
		<div className="mt-sds-s">
			<ComplexFilter
				key={`species-${filterComponentKey}`}
				label="Species"
				options={availableSpecies.map((name) => ({ name }))}
				onChange={handleSpeciesChange}
				multiple
				search
				isTriggerChangeOnOptionClick
				value={filters.species.map((name) => ({ name }))}
			/>
		</div>
	);
}

async function fetchSuggestions(
	query: string,
	limit = 10,
): Promise<ProteinSearchResponse> {
	const params = new URLSearchParams({ query, limit: String(limit) });
	const res = await fetch(`/api/proteins/suggestions?${params.toString()}`);
	if (!res.ok) {
		throw new Error(`Suggestions failed: ${res.status}`);
	}
	return res.json();
}

interface ProteinSearchBoxProps {
	placeholder?: string;
	className?: string;
	formClassName?: string;
	showSearchButton?: boolean;
	availableSpecies?: string[];
	// Empty the box after navigating; for a box that outlives the page it sits on.
	clearOnNavigate?: boolean;
	// Render the suggestions outside the box, positioned against the viewport, so
	// a parent that clips its overflow or restyles its children (the site header)
	// cannot cut them off or recolour them.
	floatingSuggestions?: boolean;
}

export function ProteinSearchBox({
	placeholder = "Search by gene, UniProt ID, or protein name",
	className,
	formClassName,
	showSearchButton,
	availableSpecies,
	clearOnNavigate,
	floatingSuggestions,
}: ProteinSearchBoxProps) {
	const router = useRouter();
	const searchId = useId();
	const [inputValue, setInputValue] = useState("");
	const [suggestions, setSuggestions] = useState<ProteinSearchResult[]>([]);
	const [loading, setLoading] = useState(false);
	const [showDropdown, setShowDropdown] = useState(false);
	const [selectedIndex, setSelectedIndex] = useState(-1);
	const containerRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const [floatingStyle, setFloatingStyle] = useState<React.CSSProperties>();

	const debouncedInput = useDebounce(inputValue, 500);

	useEffect(() => {
		if (debouncedInput.length < 2) {
			setSuggestions([]);
			setShowDropdown(false);
			return;
		}

		let cancelled = false;
		setLoading(true);
		fetchSuggestions(debouncedInput, 10)
			.then((data) => {
				if (cancelled) return;
				const seen = new Set<string>();
				const uniqueResults = data.results.filter((result) => {
					if (seen.has(result.uniprot_id)) return false;
					seen.add(result.uniprot_id);
					return true;
				});
				setSuggestions(uniqueResults);
				setShowDropdown(uniqueResults.length > 0);
				setSelectedIndex(-1);
			})
			.catch((error) => {
				if (cancelled) return;
				console.error("Search error:", error);
				setSuggestions([]);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, [debouncedInput]);

	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			const target = event.target as Node;
			if (
				containerRef.current &&
				!containerRef.current.contains(target) &&
				// A floating list lives outside the container.
				!listRef.current?.contains(target)
			) {
				setShowDropdown(false);
			}
		};

		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, []);

	useEffect(() => {
		if (!floatingSuggestions || !showDropdown) return;
		const place = () => {
			const rect = containerRef.current?.getBoundingClientRect();
			if (!rect) return;
			setFloatingStyle({
				position: "fixed",
				top: rect.bottom,
				left: rect.left,
				width: rect.width,
				// Above the sticky site header.
				zIndex: 2200,
			});
		};
		place();
		window.addEventListener("resize", place);
		window.addEventListener("scroll", place, true);
		return () => {
			window.removeEventListener("resize", place);
			window.removeEventListener("scroll", place, true);
		};
	}, [floatingSuggestions, showDropdown]);

	const navigateToProtein = useCallback(
		(uniprotId: string) => {
			router.push(`/proteins/${uniprotId}`);
			setShowDropdown(false);
			if (clearOnNavigate) setInputValue("");
		},
		[router, clearOnNavigate],
	);

	const navigateToSearch = useCallback(
		(query: string) => {
			router.push({ pathname: "/proteins/search", query: { q: query } });
			setShowDropdown(false);
			if (clearOnNavigate) setInputValue("");
		},
		[router, clearOnNavigate],
	);

	const handleSubmit = useCallback(
		(e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			const trimmed = inputValue.trim();
			if (!trimmed) return;
			navigateToSearch(trimmed);
		},
		[inputValue, navigateToSearch],
	);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent) => {
			if (e.key === "Enter") {
				e.preventDefault();
				if (showDropdown && selectedIndex >= 0) {
					navigateToProtein(suggestions[selectedIndex].uniprot_id);
				} else {
					const trimmed = inputValue.trim();
					if (trimmed) {
						navigateToSearch(trimmed);
					}
				}
				return;
			}

			if (!showDropdown || suggestions.length === 0) return;

			switch (e.key) {
				case "ArrowDown":
					e.preventDefault();
					setSelectedIndex((prev) =>
						prev < suggestions.length - 1 ? prev + 1 : prev,
					);
					break;
				case "ArrowUp":
					e.preventDefault();
					setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
					break;
				case "Escape":
					setShowDropdown(false);
					break;
			}
		},
		[
			showDropdown,
			suggestions,
			selectedIndex,
			inputValue,
			navigateToProtein,
			navigateToSearch,
		],
	);

	const handleSuggestionClick = useCallback(
		(suggestion: ProteinSearchResult) => {
			navigateToProtein(suggestion.uniprot_id);
		},
		[navigateToProtein],
	);

	const suggestionList = showDropdown &&
		(loading || suggestions.length > 0) && (
			<div
				ref={listRef}
				style={
					floatingSuggestions
						? // Hidden until its position is known, to avoid a flash at the page origin.
							(floatingStyle ?? { visibility: "hidden" })
						: undefined
				}
				className="absolute z-50 w-full mt-sds-xxs bg-white dark:bg-neutral-900 text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary border border-light-sds-color-semantic-base-border-secondary dark:border-dark-sds-color-semantic-base-border-secondary rounded-sds-m shadow-sds-m max-h-80 overflow-y-auto"
				data-testid="protein-suggestions"
			>
				{loading && (
					<div className="flex items-center justify-center px-sds-l py-sds-m">
						<LoadingIndicator sdsStyle="minimal" />
					</div>
				)}
				{!loading &&
					suggestions.map((suggestion, index) => (
						<button
							key={suggestion.uniprot_id}
							type="button"
							className={`w-full px-sds-l py-sds-s text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:bg-neutral-100 dark:focus:bg-neutral-800 focus:outline-none ${
								index === selectedIndex
									? "bg-neutral-100 dark:bg-neutral-800"
									: ""
							}`}
							onClick={() => handleSuggestionClick(suggestion)}
							onMouseEnter={() => setSelectedIndex(index)}
						>
							<div className="flex flex-col">
								<span className="prose-sds-body-s-600">
									{suggestion.gene_primary || suggestion.uniprot_id}
									{suggestion.gene_primary && (
										<span className="text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary ml-sds-s">
											({suggestion.uniprot_id})
										</span>
									)}
								</span>
								{suggestion.protein_name && (
									<span className="prose-sds-body-xs text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary truncate">
										{suggestion.protein_name}
									</span>
								)}
								{suggestion.organism_name && (
									<span className="prose-sds-body-xs text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary italic">
										{suggestion.organism_name}
									</span>
								)}
							</div>
						</button>
					))}
				{!loading && (
					<button
						type="button"
						className="w-full px-sds-l py-sds-s text-left prose-sds-body-s text-light-sds-color-semantic-accent-text-action dark:text-dark-sds-color-semantic-accent-text-action hover:bg-neutral-100 dark:hover:bg-neutral-800 border-t border-light-sds-color-semantic-base-divider dark:border-dark-sds-color-semantic-base-divider"
						onClick={() => navigateToSearch(inputValue)}
					>
						View all results for &quot;{inputValue}&quot;
					</button>
				)}
			</div>
		);

	return (
		<div
			ref={containerRef}
			className={`relative ${className || ""}`}
			data-testid="protein-search-box"
		>
			<form onSubmit={handleSubmit} className={formClassName}>
				<div
					className={
						showSearchButton
							? "flex flex-col gap-sds-s sm:flex-row sm:items-stretch sm:gap-0"
							: undefined
					}
				>
					<div
						className={
							showSearchButton
								? // Side by side, the input and the button are fused into one
									// control: square the corners where they meet.
									"flex-1 sm:[&_.MuiTextField-root]:rounded-r-none! sm:[&_.MuiOutlinedInput-root]:rounded-r-none! sm:[&_fieldset]:rounded-r-none!"
								: undefined
						}
					>
						<InputSearch
							id={searchId}
							placeholder={placeholder}
							label="Search proteins"
							sdsStyle="square"
							value={inputValue}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
								setInputValue(e.target.value);
								if (e.target.value.length >= 2) {
									setShowDropdown(true);
									setLoading(true);
								} else {
									setShowDropdown(false);
									setLoading(false);
								}
							}}
							onFocus={() => {
								if (suggestions.length > 0) {
									setShowDropdown(true);
								}
							}}
							onKeyDown={handleKeyDown}
						/>
					</div>
					{showSearchButton && (
						<Button
							sdsType="primary"
							type="submit"
							className="sm:!h-auto sm:self-stretch sm:rounded-l-none!"
						>
							Search Protein
						</Button>
					)}
				</div>
			</form>

			{availableSpecies && availableSpecies.length > 0 && (
				<SpeciesFilter availableSpecies={availableSpecies} />
			)}

			{suggestionList &&
				(floatingSuggestions
					? createPortal(suggestionList, document.body)
					: suggestionList)}
		</div>
	);
}
