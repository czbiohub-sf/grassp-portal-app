import type { ParsedUrlQuery } from "node:querystring";
import type { z } from "zod";

/**
 * Parses Next.js `query` (from `getServerSideProps` ctx, `useRouter().query`,
 * or `req.query` in an API route) against a Zod schema.
 *
 * Coerces array-typed schema fields from CSV strings (`?organism=a,b`) AND
 * native array form (`?organism=a&organism=b`). Coerces number-typed fields
 * from strings.
 */
export function parseSearchParams<T extends z.ZodTypeAny>(
	schema: T,
	query: ParsedUrlQuery | Record<string, string | string[] | undefined>,
): z.infer<T> {
	const shape = getZodShape(schema);
	const coerced: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(query)) {
		if (value === undefined) continue;
		const fieldSchema = shape?.[key];
		coerced[key] = coerceValue(value, fieldSchema);
	}

	return schema.parse(coerced);
}

// biome-ignore lint/suspicious/noExplicitAny: Zod internal type
function getZodShape(schema: any): Record<string, unknown> | undefined {
	const def = schema?._def ?? schema?.def;
	if (def?.typeName === "ZodObject" || def?.type === "object") {
		if (typeof def.shape === "function") return def.shape();
		return def.shape;
	}
	return undefined;
}

// biome-ignore lint/suspicious/noExplicitAny: Zod internal type
function coerceValue(value: string | string[], fieldSchema: any): unknown {
	if (!fieldSchema) return value;
	const inner = unwrap(fieldSchema);
	const def = inner?._def ?? inner?.def;
	const typeName = def?.typeName ?? def?.type;

	if (typeName === "ZodArray" || typeName === "array") {
		if (Array.isArray(value)) return value;
		// Backwards compat with TanStack Router's JSON-encoded array URLs
		// (e.g. ?publicationYear=["2023","2024"]).
		if (value.startsWith("[") && value.endsWith("]")) {
			try {
				const parsed = JSON.parse(value);
				if (Array.isArray(parsed)) return parsed.map(String);
			} catch {
				// fall through to CSV
			}
		}
		return value
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
	}

	if (typeName === "ZodNumber" || typeName === "number") {
		const v = Array.isArray(value) ? value[0] : value;
		const n = Number(v);
		return Number.isNaN(n) ? undefined : n;
	}

	if (Array.isArray(value)) return value[0];
	return value;
}

// biome-ignore lint/suspicious/noExplicitAny: Zod internal type
function unwrap(schema: any): any {
	let current = schema;
	for (let i = 0; i < 8; i++) {
		const def = current?._def ?? current?.def;
		const t = def?.typeName ?? def?.type;
		if (t === "ZodOptional" || t === "optional") {
			current = def.innerType ?? def.unwrap?.();
		} else if (t === "ZodDefault" || t === "default") {
			current = def.innerType;
		} else if (t === "ZodCatch" || t === "catch") {
			current = def.innerType ?? def.schema;
		} else if (t === "ZodNullable" || t === "nullable") {
			current = def.innerType;
		} else {
			break;
		}
	}
	return current;
}
