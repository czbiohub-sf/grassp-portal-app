import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Manages local filter state that syncs to URL search params.
 *
 * This hook is designed for components that manage their own internal state
 * and may re-fire callbacks when their `value` prop changes during a
 * re-render (e.g., SDS InputSlider, SDS ComplexFilter). By reading from
 * local useState instead of directly from URL search params, the component's
 * value prop stays stable across re-renders triggered by router.push().
 *
 * Data flow:
 *   User interaction → local state → router.push() → URL
 *   URL change (back/forward/paste) → useEffect → local state
 */

type FilterSchema<T extends Record<string, unknown>> = {
	[K in keyof T]: { defaultValue: T[K] };
};

interface UseFilterStateOptions<T extends Record<string, unknown>> {
	schema: FilterSchema<T>;
	/** Optional pathname to navigate to. Defaults to router.pathname. */
	pathname?: string;
}

function coerceArrayParam(value: string | string[] | undefined): string[] {
	if (value === undefined) return [];
	if (Array.isArray(value)) return value;
	// Next.js doesn't natively split CSV, but we accept both forms.
	return value
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

function coerceNumberParam(
	value: string | string[] | undefined,
): number | undefined {
	if (value === undefined) return undefined;
	const v = Array.isArray(value) ? value[0] : value;
	const n = Number(v);
	return Number.isNaN(n) ? undefined : n;
}

export function useFilterState<T extends Record<string, unknown>>({
	schema,
	pathname,
}: UseFilterStateOptions<T>) {
	const router = useRouter();
	const target = pathname ?? router.pathname;

	const getDefaults = useCallback((): T => {
		const defaults = {} as Record<string, unknown>;
		for (const key in schema) {
			defaults[key] = schema[key].defaultValue;
		}
		return defaults as T;
	}, [schema]);

	const fromQuery = useCallback((): T => {
		const result = {} as Record<string, unknown>;
		for (const key in schema) {
			const defaultValue = schema[key].defaultValue;
			const raw = router.query[key];
			if (raw === undefined) {
				result[key] = defaultValue;
			} else if (Array.isArray(defaultValue)) {
				result[key] = coerceArrayParam(raw);
			} else if (typeof defaultValue === "number") {
				result[key] = coerceNumberParam(raw);
			} else {
				result[key] = Array.isArray(raw) ? raw[0] : raw;
			}
		}
		return result as T;
	}, [router.query, schema]);

	const [filters, setFilters] = useState<T>(getDefaults);

	// Initialize / sync from URL once router.isReady (Next.js Pages Router quirk).
	useEffect(() => {
		if (!router.isReady) return;
		const fromUrl = fromQuery();
		setFilters((prev) => {
			if (JSON.stringify(prev) === JSON.stringify(fromUrl)) return prev;
			return fromUrl;
		});
	}, [fromQuery, router.isReady]);

	const setFilter = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
		setFilters((prev) => ({ ...prev, [key]: value }));
	}, []);

	const cleanFilters = useMemo(() => {
		return (
			updated: T,
			extra: Record<string, unknown> = {},
		): Record<string, unknown> => {
			const out: Record<string, unknown> = {};
			for (const key in schema) {
				const value = updated[key];
				const defaultValue = schema[key].defaultValue;
				if (JSON.stringify(value) === JSON.stringify(defaultValue)) continue;
				if (Array.isArray(value)) {
					out[key] = value;
				} else {
					out[key] = value;
				}
			}
			for (const k of Object.keys(extra)) {
				if (extra[k] !== undefined) out[k] = extra[k];
			}
			return out;
		};
	}, [schema]);

	const commitFilters = useCallback(
		(extraParams?: Record<string, unknown>) => {
			const next = cleanFilters(filters, extraParams ?? {});
			router.push(
				{ pathname: target, query: next as Record<string, string | string[]> },
				undefined,
				{ shallow: false, scroll: false },
			);
		},
		[router, target, filters, cleanFilters],
	);

	const clearAll = useCallback(() => {
		const defaults = getDefaults();
		setFilters(defaults);
		router.push({ pathname: target, query: {} }, undefined, {
			shallow: false,
			scroll: false,
		});
	}, [router, target, getDefaults]);

	return {
		filters,
		setFilter,
		setFilters,
		commitFilters,
		clearAll,
		/** Push a partial-state update to URL, stripping defaults. */
		pushPartial: useCallback(
			(updates: Partial<T>, extraParams: Record<string, unknown> = {}) => {
				const merged = { ...filters, ...updates } as T;
				setFilters(merged);
				const next = cleanFilters(merged, extraParams);
				router.push(
					{
						pathname: target,
						query: next as Record<string, string | string[]>,
					},
					undefined,
					{ shallow: false, scroll: false },
				);
			},
			[router, target, filters, cleanFilters],
		),
	};
}
