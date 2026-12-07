import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import * as Sentry from "@sentry/nextjs";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { MongoServerError } from "mongodb";
import { z } from "zod";
import { getMcpMongoCollection } from "../../../../lib/server/db";
import {
	collectionError,
	collectWithinBudget,
	EXPORT_MAX_TIME_MS,
	findDisallowedCollection,
	findForbiddenOperator,
	isAllowedCollection,
	MAX_RESULT_CHARS,
	MAX_RESULT_DOCS,
	QUERY_BATCH_SIZE,
	QUERY_MAX_TIME_MS,
	tokenMatches,
	withResultLimit,
} from "../../../../lib/server/mcp/guards";

function errorResult(text: string) {
	return { isError: true, content: [{ type: "text" as const, text }] };
}

// Mongo's own query errors help callers fix their pipeline. Anything else (connection,
// config) can name internal hosts, so prod callers get a generic message, as in
// lib/server/with-error-sanitizer.ts.
let lastPoolFullWarning = 0;

function errorMessage(error: unknown): string {
	if (error instanceof MongoServerError) return error.message;
	// The MCP connection pool is full (lib/server/db.ts). At most one warning a minute per
	// pod, so a burst of calls shows up in Sentry without flooding it.
	if (error instanceof Error && error.name === "MongoWaitQueueTimeoutError") {
		if (Date.now() - lastPoolFullWarning > 60_000) {
			lastPoolFullWarning = Date.now();
			Sentry.captureMessage(
				"MCP connection pool is full; callers are getting 'busy'",
				"warning",
			);
		}
		return "The grassp MCP server is busy. Try again in a few seconds.";
	}
	Sentry.captureException(error);
	if (process.env.NODE_ENV === "production") return "Something went wrong";
	return error instanceof Error ? error.message : String(error);
}

const mcpHandler = createMcpHandler(
	(server) => {
		// Tool 1: Get Sample Data
		server.tool(
			"get_sample_data",
			"Get sample documents from a MongoDB collection. IMPORTANT: Always use STANDARDIZED COLUMNS first (author_compartment, universal_compartment, sample metadata fields). Only use all_obs_columns, all_var_columns, all_uns_columns as a fallback when standardized fields don't exist. Proteins are in 'proteins' collection, gene orthologs in 'orthologs' collection, the integrated pan-human map in 'integrated_maps'.",
			{
				collection: z
					.string()
					.optional()
					.describe(
						"Collection name: 'datasets' (default), 'proteins', 'orthologs', or 'integrated_maps'",
					),
			},
			async ({ collection = "datasets" }) => {
				if (!isAllowedCollection(collection)) {
					return errorResult(collectionError(collection));
				}
				try {
					const coll = await getMcpMongoCollection(collection);

					// For datasets, limit samples array; for proteins, just limit docs.
					// A map document lists every term's probability for four vocabularies
					// (about 20 KB), so the preview keeps the top three of each list.
					const projection =
						collection === "datasets"
							? { samples: { $slice: 2 } }
							: collection === "integrated_maps"
								? {
										annotation_probabilities: { $slice: 3 },
										"annotations.probabilities": { $slice: 3 },
									}
								: {};

					const sampleDocs = await coll
						.find({}, { projection })
						.limit(2)
						.maxTimeMS(QUERY_MAX_TIME_MS)
						.toArray();

					// countDocuments scans every document; the collection metadata count is instant.
					const documentCount = await coll.estimatedDocumentCount({
						maxTimeMS: QUERY_MAX_TIME_MS,
					});
					const indexes = await coll.indexes();

					const firstDoc = sampleDocs[0];
					const structure = firstDoc
						? {
								topLevelFields: Object.keys(firstDoc),
								hasSamples: Array.isArray(firstDoc.samples),
								sampleCountInPreview: Array.isArray(firstDoc.samples)
									? firstDoc.samples.length
									: 0,
								hasPublication: !!firstDoc.publication,
								hasDatasetId: !!firstDoc.dataset_id,
								hasUniProtMetadata: !!firstDoc.uniprot_metadata,
							}
						: null;

					return {
						content: [
							{
								type: "text",
								text:
									`# MongoDB Collection: ${collection} (LIMITED PREVIEW)\n\n` +
									`**IMPORTANT - STANDARDIZED COLUMNS FIRST:**\n` +
									`- ALWAYS use standardized fields first: author_compartment, universal_compartment, author_compartment_confidence, universal_compartment_confidence\n` +
									`- For samples: biological_replicate, subcellular_enrichment, organism, organism_ontology_term_id, sex, sex_ontology_term_id, development_stage, development_stage_ontology_term_id, disease, disease_ontology_term_id, tissue_type, cell_type, cell_type_ontology_term_id\n` +
									`- For datasets: protein_count, sample_count, publication.publication_doi, publication.publication_title, publication.publication_date, publication.publication_authors\n` +
									`- ONLY use all_obs_columns, all_var_columns, all_uns_columns when you need non-standard/custom columns\n` +
									`- Think of all_*_columns as raw backups - use standardized fields for queries and analysis\n\n` +
									`**Schema Info:**\n` +
									`- Proteins are stored in separate 'proteins' collection with dataset_id reference\n` +
									`- Each protein document includes 'uniprot_metadata' object with enriched data from UniProt\n` +
									`- Datasets contain metadata, publication info, and samples array\n` +
									`- Orthologs collection contains gene orthology mappings across 9 species from Alliance Genome\n` +
									`  - Gene1Symbol/Gene2Symbol map to protein.uniprot_metadata.gene_primary\n` +
									`  - Gene1SpeciesTaxonID/Gene2SpeciesTaxonID map to protein.uniprot_metadata.organism_id\n` +
									`  - Use IsBestScore=true filter for unique matches\n` +
									`- The integrated pan-human map is in 'integrated_maps': one document per protein that the map assigns to a compartment (uniprot_id, gene_symbol)\n` +
									`  - harmonized_annotation / harmonized_annotation_probability: the coarse UniProt compartment and its probability\n` +
									`  - annotations[]: one entry per vocabulary (key: ind_diff_uniprot_coarse, ind_diff_uniprot_fine, ind_diff_compartments, ind_diff_gocc) with annotation, probability and probabilities[] for every term\n` +
									`  - Documents are large (about 20 KB): always $project the fields you need\n\n` +
									`**Collection Info:**\n` +
									`- Total documents: ${documentCount.toLocaleString()}\n` +
									`- Preview documents shown: ${sampleDocs.length} (out of ${documentCount.toLocaleString()})\n\n` +
									`**Indexes:**\n${indexes.map((idx) => `- ${idx.name}: ${JSON.stringify(idx.key)}`).join("\n")}\n\n` +
									(structure
										? `**Document Structure (from preview):**\n` +
											`- Top level fields: ${structure.topLevelFields.join(", ")}\n` +
											(structure.hasSamples
												? `- Samples array: Yes (showing ${structure.sampleCountInPreview} items)\n`
												: "") +
											(structure.hasPublication
												? `- Publication metadata: Yes\n`
												: "") +
											(structure.hasDatasetId
												? `- Dataset ID reference: Yes\n`
												: "") +
											(structure.hasUniProtMetadata
												? `- UniProt metadata: Yes (protein_name, gene_names, sequence, subcellular_location, etc.)\n`
												: "") +
											`\n`
										: "") +
									`**Sample Documents:**\n\`\`\`json\n${JSON.stringify(sampleDocs, null, 2)}\n\`\`\`\n\n` +
									`**Query Examples (USE STANDARDIZED FIELDS):**\n` +
									`- Filter by compartment: { "$match": { "author_compartment": "Cytoplasm" } }\n` +
									`- Get sample metadata: Use samples.organism, samples.tissue_type (NOT all_var_columns). Friendly names (organism, sex, development_stage) are preferred over *_ontology_term_id fields.\n` +
									`- Join proteins with datasets: Use $lookup with localField='dataset_id' and foreignField='_id'\n` +
									`- Find orthologs of a gene: Match on Gene1Symbol + Gene1SpeciesTaxonID with IsBestScore=true\n` +
									`- Cross-species comparison: Use $lookup to join proteins with orthologs on gene_primary=Gene1Symbol\n\n` +
									`**When to use all_*_columns:**\n` +
									`- Only when you need non-standard/custom columns not in the standardized schema\n` +
									`- all_obs_columns: Raw protein metadata columns (usually not needed)\n` +
									`- all_var_columns: Raw sample metadata columns (usually not needed)\n` +
									`- all_uns_columns: Raw dataset-level metadata (usually not needed)`,
							},
						],
					};
				} catch (error) {
					return errorResult(
						`Error getting sample data: ${errorMessage(error)}`,
					);
				}
			},
		);

		// Tool 2: Query and Post to URL
		server.tool(
			"query_and_post",
			"Requires the grassp MCP API token. Execute a MongoDB aggregation and POST the results as JSON to a pre-signed upload URL (e.g., E2B sandbox). Returns full dataset without limits - use for large data exports.",
			{
				pipeline: z
					.array(z.record(z.string(), z.any()))
					.describe("MongoDB aggregation pipeline as array of stage objects"),
				post_url: z
					.string()
					.url()
					.describe(
						"Pre-signed upload URL to POST data to (e.g., from E2B sandbox.uploadUrl())",
					),
				collection: z
					.string()
					.optional()
					.describe("Collection name (defaults to 'proteins')"),
			},
			async ({ pipeline, post_url, collection = "proteins" }, extra) => {
				// The server POSTs to any URL the caller names and has no size cap,
				// so it stays limited to token holders (the Biohub Chatbot).
				if (!extra.authInfo) {
					return errorResult(
						"query_and_post requires the grassp MCP API token. Without a token, use run_aggregation (up to 100 documents).",
					);
				}
				if (!isAllowedCollection(collection)) {
					return errorResult(collectionError(collection));
				}
				const forbidden = findForbiddenOperator(pipeline);
				if (forbidden) {
					return errorResult(`The ${forbidden} operator is not allowed.`);
				}
				const nestedCollection = findDisallowedCollection(pipeline);
				if (nestedCollection) {
					return errorResult(collectionError(nestedCollection));
				}
				try {
					const coll = await getMcpMongoCollection(collection);

					const startTime = Date.now();
					const results = await coll
						.aggregate(pipeline, { maxTimeMS: EXPORT_MAX_TIME_MS })
						.toArray();
					const duration = Date.now() - startTime;

					console.log(
						`[QUERY_AND_POST] Executed query on ${collection}: ${results.length} documents in ${duration}ms`,
					);

					const fileContent = JSON.stringify(results, null, 2);
					const filename = "data.json";

					console.log(
						`[QUERY_AND_POST] Converted to JSON: ${(fileContent.length / 1024).toFixed(2)}KB`,
					);

					const formData = new FormData();
					const blob = new Blob([fileContent], { type: "application/json" });
					formData.append("file", blob, filename);

					const uploadStartTime = Date.now();
					const uploadResponse = await fetch(post_url, {
						method: "POST",
						body: formData,
					});

					const uploadDuration = Date.now() - uploadStartTime;

					if (!uploadResponse.ok) {
						throw new Error(
							`Upload failed: ${uploadResponse.status} ${uploadResponse.statusText}`,
						);
					}

					console.log(
						`[QUERY_AND_POST] Upload successful in ${uploadDuration}ms`,
					);

					return {
						content: [
							{
								type: "text",
								text:
									`# Data Export Successful\n\n` +
									`**Query Info:**\n` +
									`- Collection: ${collection}\n` +
									`- Documents exported: ${results.length.toLocaleString()}\n` +
									`- File size: ${(fileContent.length / 1024).toFixed(2)}KB\n` +
									`- Query duration: ${duration}ms\n` +
									`- Upload duration: ${uploadDuration}ms\n\n` +
									`**Pipeline:**\n\`\`\`json\n${JSON.stringify(pipeline, null, 2)}\n\`\`\`\n\n` +
									`**Result:**\n` +
									`Data successfully uploaded to sandbox as \`${filename}\`\n` +
									`You can now access this file in Python with pandas:\n` +
									`\`\`\`python\nimport pandas as pd\ndf = pd.read_json('${filename}')\n\`\`\``,
							},
						],
					};
				} catch (error) {
					console.error(`[QUERY_AND_POST] Error:`, error);
					return {
						isError: true,
						content: [
							{
								type: "text",
								text:
									`# Data Export Failed\n\n` +
									`**Error:** ${error instanceof Error ? error.message : String(error)}\n\n` +
									`**Pipeline attempted:**\n\`\`\`json\n${JSON.stringify(pipeline, null, 2)}\n\`\`\`\n\n` +
									`**Collection:** ${collection}`,
							},
						],
					};
				}
			},
		);

		// Tool 3: Run Aggregation
		server.tool(
			"run_aggregation",
			"Run a MongoDB aggregation pipeline on the datasets, proteins, orthologs or integrated_maps (integrated pan-human map) collection. Returns at most 100 documents and 50KB of output; queries stop after 10 seconds.",
			{
				pipeline: z
					.array(z.record(z.string(), z.any()))
					.describe("MongoDB aggregation pipeline as array of stage objects"),
				collection: z
					.string()
					.optional()
					.describe("Collection name (defaults to 'datasets')"),
				limit: z
					.number()
					.optional()
					.describe("Limit results (defaults to 100, max 100)"),
			},
			async (
				{ pipeline, collection = "datasets", limit = MAX_RESULT_DOCS },
				extra,
			) => {
				if (!isAllowedCollection(collection)) {
					return errorResult(collectionError(collection));
				}
				const forbidden = findForbiddenOperator(pipeline);
				if (forbidden) {
					return errorResult(`The ${forbidden} operator is not allowed.`);
				}
				const nestedCollection = findDisallowedCollection(pipeline);
				if (nestedCollection) {
					return errorResult(collectionError(nestedCollection));
				}
				try {
					const coll = await getMcpMongoCollection(collection);

					// Token holders (the Biohub Chatbot) keep the old behavior: their own
					// $limit wins. Public callers always get the 100-document cap.
					const capped = !extra.authInfo;
					const finalPipeline = capped
						? withResultLimit(pipeline, limit)
						: pipeline.some((stage) => "$limit" in stage)
							? pipeline
							: withResultLimit(pipeline, limit);
					const lastStage = finalPipeline.at(-1);
					const appliedLimit =
						lastStage && "$limit" in lastStage && finalPipeline !== pipeline
							? Number(lastStage.$limit)
							: undefined;

					const startTime = Date.now();
					const { docs: results, tooLarge } = await collectWithinBudget(
						coll.aggregate(finalPipeline, {
							maxTimeMS: QUERY_MAX_TIME_MS,
							batchSize: QUERY_BATCH_SIZE,
						}),
						MAX_RESULT_CHARS,
					);
					const duration = Date.now() - startTime;

					if (tooLarge) {
						return {
							isError: true,
							content: [
								{
									type: "text",
									text:
										`# Aggregation Error - Output Too Large\n\n` +
										`**Query Info:**\n` +
										`- Collection: ${collection}\n` +
										`- Documents read before hitting the limit: ${results.length}\n` +
										`- Duration: ${duration}ms\n` +
										`- Output size: over the 50KB limit\n\n` +
										`**Solution:** Add a $project stage to your pipeline to select only the fields you need.\n\n` +
										`**Example:**\n\`\`\`json\n[
  { "$match": { "your_criteria": "here" } },
  { "$project": {
      "uniprot_id": 1,
      "compartment": 1,
      "dataset": 1
    } }
]\n\`\`\`\n\n` +
										`**Your Pipeline:**\n\`\`\`json\n${JSON.stringify(finalPipeline, null, 2)}\n\`\`\``,
								},
							],
						};
					}

					return {
						content: [
							{
								type: "text",
								text:
									`# Aggregation Results\n\n` +
									`**Query Info:**\n` +
									`- Collection: ${collection}\n` +
									`- Results: ${results.length} documents` +
									(appliedLimit !== undefined && results.length >= appliedLimit
										? ` (stopped at the ${appliedLimit}-document limit; more may match)\n`
										: "\n") +
									`- Duration: ${duration}ms\n` +
									`- Pipeline stages: ${pipeline.length}\n\n` +
									`**Pipeline:**\n\`\`\`json\n${JSON.stringify(finalPipeline, null, 2)}\n\`\`\`\n\n` +
									`**Results:**\n\`\`\`json\n${JSON.stringify(results, null, 2)}\n\`\`\``,
							},
						],
					};
				} catch (error) {
					return {
						isError: true,
						content: [
							{
								type: "text",
								text:
									`Error running aggregation: ${errorMessage(error)}\n\n` +
									`**Pipeline attempted:**\n\`\`\`json\n${JSON.stringify(pipeline, null, 2)}\n\`\`\``,
							},
						],
					};
				}
			},
		);
	},
	{},
	{
		basePath: "/api/mcp",
		// The SSE transport needs Redis, which no env runs; /api/mcp/mcp (Streamable HTTP) is the endpoint.
		disableSse: true,
		verboseLogs: true,
		maxDuration: 60,
	},
);

let warnedMissingToken = false;

// No token: anonymous access to the read-only tools. A wrong token gets a 401
// instead, so a misconfigured client doesn't silently lose query_and_post.
const verifyToken = async (
	_req: Request,
	bearerToken?: string,
): Promise<AuthInfo | undefined> => {
	if (!bearerToken) return undefined;

	const expectedToken = process.env.MCP_API_TOKEN;
	if (!expectedToken && !warnedMissingToken) {
		warnedMissingToken = true;
		console.warn(
			"[MCP] MCP_API_TOKEN is not set, so every token is rejected with 401.",
		);
	}
	if (!expectedToken || !tokenMatches(expectedToken, bearerToken)) {
		throw new Error("Invalid MCP API token");
	}

	return {
		token: bearerToken,
		scopes: ["database:read"],
		clientId: "authenticated-client",
	};
};

// While the portal is behind Basic Auth (prelaunch), every MCP call needs the token too,
// so the data isn't queryable before the site is. Removing BASIC_AUTH_* opens both.
// Uses the same check as proxy.ts, which turns Basic Auth on only when both are set.
const sitePasswordProtected = Boolean(
	process.env.BASIC_AUTH_USER && process.env.BASIC_AUTH_PASSWORD,
);

const authHandler = withMcpAuth(mcpHandler, verifyToken, {
	required: sitePasswordProtected,
	requiredScopes: ["database:read"],
});

// mcp-handler parses the JSON body outside a try, so a malformed body leaves the
// response pending forever. Answer it with the JSON-RPC parse error instead.
// proxy.ts rewrites the public /mcp URL to this route, but the request URL keeps /mcp
// and mcp-handler only answers its own basePath, so map it back first.
async function toHandlerPath(req: Request): Promise<Request> {
	const url = new URL(req.url);
	if (url.pathname !== "/mcp") return req;
	url.pathname = "/api/mcp/mcp";
	const hasBody = req.method !== "GET" && req.method !== "HEAD";
	return new Request(url, {
		method: req.method,
		headers: req.headers,
		body: hasBody ? await req.arrayBuffer() : undefined,
	});
}

async function handler(incoming: Request): Promise<Response> {
	const req = await toHandlerPath(incoming);
	const contentType = req.headers.get("content-type") ?? "";
	if (req.method === "POST" && contentType.includes("application/json")) {
		try {
			await req.clone().json();
		} catch {
			return Response.json(
				{
					jsonrpc: "2.0",
					error: { code: -32700, message: "Parse error" },
					id: null,
				},
				{ status: 400 },
			);
		}
	}
	return authHandler(req);
}

export { handler as GET, handler as POST };
