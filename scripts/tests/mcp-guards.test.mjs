import assert from "node:assert/strict";
import { test } from "node:test";
import {
	clampLimit,
	collectWithinBudget,
	findDisallowedCollection,
	findForbiddenOperator,
	isAllowedCollection,
	MAX_RESULT_DOCS,
	tokenMatches,
	withResultLimit,
} from "../../lib/server/mcp/guards.ts";

function fakeCursor(docs) {
	const state = { read: 0, closed: false };
	return {
		state,
		async *[Symbol.asyncIterator]() {
			for (const doc of docs) {
				state.read += 1;
				yield doc;
			}
		},
		async close() {
			state.closed = true;
		},
	};
}

test("only the data collections are allowed", () => {
	assert.equal(isAllowedCollection("proteins"), true);
	assert.equal(isAllowedCollection("datasets"), true);
	assert.equal(isAllowedCollection("orthologs"), true);
	assert.equal(isAllowedCollection("integrated_maps"), true);
	assert.equal(isAllowedCollection("integrated_map_imports"), false);
	assert.equal(isAllowedCollection("system.users"), false);
	assert.equal(isAllowedCollection(""), false);
});

test("finds write and server-side JavaScript operators at any depth", () => {
	assert.equal(findForbiddenOperator([{ $match: { a: 1 } }]), undefined);
	assert.equal(findForbiddenOperator([{ $out: "copy" }]), "$out");
	assert.equal(
		findForbiddenOperator([{ $facet: { x: [{ $merge: { into: "copy" } }] } }]),
		"$merge",
	);
	assert.equal(
		findForbiddenOperator([
			{ $lookup: { from: "proteins", pipeline: [{ $match: { $where: "sleep(1)" } }], as: "p" } },
		]),
		"$where",
	);
	assert.equal(
		findForbiddenOperator([{ $project: { x: { $function: { body: "", args: [], lang: "js" } } } }]),
		"$function",
	);
	assert.equal(
		findForbiddenOperator([{ $group: { _id: null, x: { $accumulator: {} } } }]),
		"$accumulator",
	);
	assert.equal(
		findForbiddenOperator([
			{ $group: { _id: null, x: { $_internalJsReduce: { data: {}, eval: "" } } } },
		]),
		"$_internalJsReduce",
	);
	assert.equal(
		findForbiddenOperator([{ $project: { x: { $_internalJsEmit: { eval: "", this: "$$ROOT" } } } }]),
		"$_internalJsEmit",
	);
	assert.equal(findForbiddenOperator([{ $match: { name: "$out" } }]), undefined);
});

test("diagnostic stages are rejected", () => {
	for (const stage of ["$planCacheStats", "$indexStats", "$collStats", "$listCatalog"]) {
		assert.equal(findForbiddenOperator([{ [stage]: {} }]), stage);
	}
	assert.equal(
		findForbiddenOperator([{ $facet: { x: [{ $collStats: { count: {} } }] } }]),
		"$collStats",
	);
});

test("nested stages may only read the allowed collections", () => {
	assert.equal(
		findDisallowedCollection([
			{ $lookup: { from: "orthologs", localField: "a", foreignField: "b", as: "o" } },
			{ $unionWith: "datasets" },
			{ $unionWith: { coll: "proteins", pipeline: [{ $limit: 1 }] } },
			{ $graphLookup: { from: "proteins", startWith: "$a", connectFromField: "a", connectToField: "b", as: "g" } },
		]),
		undefined,
	);
	assert.equal(findDisallowedCollection([{ $lookup: { from: "secrets", as: "s" } }]), "secrets");
	assert.equal(findDisallowedCollection([{ $unionWith: "system.views" }]), "system.views");
	assert.equal(findDisallowedCollection([{ $unionWith: { coll: "other" } }]), "other");
	assert.equal(findDisallowedCollection([{ $graphLookup: { from: "other", as: "g" } }]), "other");
	assert.equal(
		findDisallowedCollection([{ $facet: { x: [{ $lookup: { from: "hidden", as: "h" } }] } }]),
		"hidden",
	);
	assert.equal(
		findDisallowedCollection([
			{ $lookup: { from: "proteins", as: "p", pipeline: [{ $unionWith: "hidden" }] } },
		]),
		"hidden",
	);
	assert.equal(
		findDisallowedCollection([{ $lookup: { from: { db: "admin", coll: "system.users" }, as: "u" } }]),
		'{"db":"admin","coll":"system.users"}',
	);
	assert.equal(
		findDisallowedCollection([{ $lookup: { pipeline: [{ $documents: [{ a: 1 }] }], as: "d" } }]),
		undefined,
	);
});

test("a trailing $limit caps results even when the pipeline sets a larger one", () => {
	const pipeline = [{ $match: {} }, { $limit: 100000 }];
	assert.deepEqual(withResultLimit(pipeline, 100000).at(-1), { $limit: MAX_RESULT_DOCS });
	assert.deepEqual(withResultLimit(pipeline, 5).at(-1), { $limit: 5 });
	assert.deepEqual(withResultLimit(pipeline, 0).at(-1), { $limit: 1 });
	assert.deepEqual(withResultLimit(pipeline, -3).at(-1), { $limit: 1 });
	assert.equal(pipeline.length, 2, "does not mutate the caller's pipeline");
});

test("limits clamp to 1..100 and non-numbers fall back to 100", () => {
	assert.equal(clampLimit(0), 1);
	assert.equal(clampLimit(0.5), 1);
	assert.equal(clampLimit(-3), 1);
	assert.equal(clampLimit(7.9), 7);
	assert.equal(clampLimit(500), MAX_RESULT_DOCS);
	assert.equal(clampLimit(Number.NaN), MAX_RESULT_DOCS);
	assert.equal(clampLimit(Number.POSITIVE_INFINITY), MAX_RESULT_DOCS);
});

test("the budget counts the indentation the results array adds", async () => {
	const docs = Array.from({ length: 3 }, (_, i) => ({ i, v: Array(790).fill([1]) }));
	const { docs: kept, tooLarge } = await collectWithinBudget(fakeCursor(docs), 50_000);
	assert.equal(tooLarge, true);
	assert.ok(JSON.stringify(kept, null, 2).length <= 50_000);
});

test("output that fits the budget is never longer than the budget", async () => {
	for (const n of [1, 5, 20, 60]) {
		const docs = Array.from({ length: n }, (_, i) => ({ i, nested: { a: [i, { b: "x".repeat(30) }] } }));
		const { docs: kept } = await collectWithinBudget(fakeCursor(docs), 5_000);
		assert.ok(JSON.stringify(kept, null, 2).length <= 5_000, `n=${n}`);
	}
});

test("stops reading the cursor once output passes the budget", async () => {
	const big = "x".repeat(400);
	const cursor = fakeCursor(Array.from({ length: 100 }, (_, i) => ({ i, big })));
	const { docs, tooLarge } = await collectWithinBudget(cursor, 2_000);
	assert.equal(tooLarge, true);
	assert.ok(docs.length < 5, `kept ${docs.length} docs`);
	assert.ok(cursor.state.read < 10, `read ${cursor.state.read} docs`);
	assert.equal(cursor.state.closed, true);
});

test("returns every document when output fits", async () => {
	const cursor = fakeCursor([{ a: 1 }, { a: 2 }]);
	const { docs, tooLarge } = await collectWithinBudget(cursor, 50_000);
	assert.equal(tooLarge, false);
	assert.deepEqual(docs, [{ a: 1 }, { a: 2 }]);
	assert.equal(cursor.state.closed, true);
});

test("token comparison", () => {
	assert.equal(tokenMatches("secret-token", "secret-token"), true);
	assert.equal(tokenMatches("secret-token", "secret-tokeN"), false);
	assert.equal(tokenMatches("secret-token", "short"), false);
});
