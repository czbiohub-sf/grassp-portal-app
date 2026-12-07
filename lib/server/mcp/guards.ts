import { timingSafeEqual } from "node:crypto";

// Kept free of relative imports so `node --test` can load it without a bundler.

// integrated_maps is the pan-human consensus map: the same data as the public download.
export const ALLOWED_COLLECTIONS = [
	"datasets",
	"proteins",
	"orthologs",
	"integrated_maps",
] as const;

export const QUERY_MAX_TIME_MS = 10_000;
// query_and_post is token-only and exports whole collections, so it gets longer. It stays under
// the gateway's 60 s request timeout (stack chart default); mcp-handler's maxDuration only
// applies to SSE and Vercel.
export const EXPORT_MAX_TIME_MS = 50_000;
// Small batches let collectWithinBudget stop early instead of decoding up to 16 MB at once.
export const QUERY_BATCH_SIZE = 10;

export const MAX_RESULT_DOCS = 100;
export const MAX_RESULT_CHARS = 50_000;

// $out/$merge write (the read-only Mongo role blocks them too). $function through
// $_internalJsReduce run server-side JavaScript; the last two are what mapReduce compiles to.
// The stats and catalog stages return other callers' query values (plan cache) and
// internal host names, which the read role still allows.
const FORBIDDEN_OPERATORS = new Set([
	"$out",
	"$merge",
	"$function",
	"$accumulator",
	"$where",
	"$_internalJsEmit",
	"$_internalJsReduce",
	"$planCacheStats",
	"$indexStats",
	"$collStats",
	"$listCatalog",
]);

export function isAllowedCollection(name: string): boolean {
	return (ALLOWED_COLLECTIONS as readonly string[]).includes(name);
}

export function collectionError(name: string): string {
	return `Unknown collection '${name}'. Use one of: ${ALLOWED_COLLECTIONS.join(", ")}.`;
}

// These stages read a second collection, which the top-level `collection` check never sees.
const COLLECTION_STAGES = new Set(["$lookup", "$graphLookup", "$unionWith"]);

// Returns the first collection a nested stage names that isn't allowed. The { db, coll }
// form of `from` is rejected outright, so a stage can't point at another database.
export function findDisallowedCollection(value: unknown): string | undefined {
	if (Array.isArray(value)) {
		for (const item of value) {
			const found = findDisallowedCollection(item);
			if (found) return found;
		}
		return undefined;
	}
	if (value === null || typeof value !== "object") return undefined;
	for (const [key, child] of Object.entries(value)) {
		if (COLLECTION_STAGES.has(key)) {
			const target =
				typeof child === "string"
					? child
					: child !== null && typeof child === "object"
						? ((child as Record<string, unknown>).from ??
							(child as Record<string, unknown>).coll)
						: undefined;
			// $lookup with only a pipeline (it starts with $documents) names no collection.
			if (
				target !== undefined &&
				!(typeof target === "string" && isAllowedCollection(target))
			) {
				return typeof target === "string" ? target : JSON.stringify(target);
			}
		}
		const found = findDisallowedCollection(child);
		if (found) return found;
	}
	return undefined;
}

// Operators can be nested anywhere: $facet, $lookup and $unionWith sub-pipelines, $expr.
export function findForbiddenOperator(value: unknown): string | undefined {
	if (Array.isArray(value)) {
		for (const item of value) {
			const found = findForbiddenOperator(item);
			if (found) return found;
		}
		return undefined;
	}
	if (value !== null && typeof value === "object") {
		for (const [key, child] of Object.entries(value)) {
			if (FORBIDDEN_OPERATORS.has(key)) return key;
			const found = findForbiddenOperator(child);
			if (found) return found;
		}
	}
	return undefined;
}

// A trailing $limit caps the result even when the caller's pipeline has its own, larger $limit.
export function withResultLimit<T extends Record<string, unknown>>(
	pipeline: T[],
	limit: number,
): (T | { $limit: number })[] {
	return [...pipeline, { $limit: clampLimit(limit) }];
}

export function clampLimit(limit: number): number {
	if (!Number.isFinite(limit)) return MAX_RESULT_DOCS;
	return Math.min(Math.max(Math.floor(limit), 1), MAX_RESULT_DOCS);
}

export interface ClosableCursor<T> extends AsyncIterable<T> {
	close(): Promise<void>;
}

export interface CollectedResults<T> {
	docs: T[];
	tooLarge: boolean;
}

// Stops reading once the pretty-printed output passes maxChars, so one oversized result can't
// pull 100 documents of up to 16 MB each into memory before the size check.
export async function collectWithinBudget<T>(
	cursor: ClosableCursor<T>,
	maxChars: number,
): Promise<CollectedResults<T>> {
	const docs: T[] = [];
	let chars = 2;
	try {
		for await (const doc of cursor) {
			const text = JSON.stringify(doc, null, 2);
			// Inside the results array every line gains 2 more spaces of indent, plus ",\n".
			chars += text.length + text.split("\n").length * 2 + 2;
			if (chars > maxChars) return { docs, tooLarge: true };
			docs.push(doc);
		}
		return { docs, tooLarge: false };
	} finally {
		await cursor.close();
	}
}

export function tokenMatches(expected: string, provided: string): boolean {
	const a = Buffer.from(expected);
	const b = Buffer.from(provided);
	return a.length === b.length && timingSafeEqual(a, b);
}
