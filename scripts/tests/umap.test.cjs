const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function loadModule(name, dependencies = {}, globals = {}) {
	const filename = path.resolve(
		__dirname,
		"../../src/components/datasets/umap",
		name,
	);
	const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2022,
		},
	});
	const context = {
		exports: {},
		require: (dependency) => {
			assert.ok(dependency in dependencies, "Unexpected import: " + dependency);
			return dependencies[dependency];
		},
		...globals,
	};
	vm.runInNewContext(outputText, context, { filename: name });
	return context.exports;
}

function clock() {
	let time = 0;
	let pending = null;
	let cancellations = 0;
	return {
		globals: {
			performance: { now: () => time },
			setTimeout: (callback, delay) => {
				pending = { callback, due: time + delay };
				return pending;
			},
			clearTimeout: (timer) => {
				assert.equal(timer, pending);
				pending = null;
				cancellations++;
			},
		},
		advance: (milliseconds) => {
			time += milliseconds;
			if (pending && pending.due <= time) {
				const callback = pending.callback;
				pending = null;
				callback();
			}
		},
		cancellations: () => cancellations,
	};
}

test("unselected known points dim while unknown points retain their fallback color", async () => {
	const colors = loadModule("colors.ts", { d3: await import("d3") });
	const result = colors.convertIntTypedArrayToCategoryColors(
		new Int32Array([0, -1, -1]),
		false,
		1,
		undefined,
		new Int32Array([0, 1, -1]),
		0.02,
		undefined,
		[
			[200, 100, 50],
			[50, 200, 100],
		],
	);
	assert.deepEqual(Array.from(result), [200, 100, 50, 1, 4, 2, 3, 3, 3]);
});

test("pinned points retain their original color during category filtering", async () => {
	const colors = loadModule("colors.ts", { d3: await import("d3") });
	const result = colors.convertIntTypedArrayToCategoryColors(
		new Int32Array([0, -1]),
		false,
		1,
		undefined,
		new Int32Array([0, 1]),
		0.02,
		new Set([1]),
		[
			[200, 100, 50],
			[50, 200, 100],
		],
	);
	assert.deepEqual(Array.from(result), [200, 100, 50, 50, 200, 100]);
});

test("highlighting uses precomputed category colors", async () => {
	const colors = loadModule("colors.ts", { d3: await import("d3") });
	const result = colors.convertIntTypedArrayToCategoryColors(
		new Int32Array([0, 1]),
		true,
		1,
		1,
		undefined,
		undefined,
		undefined,
		[
			[200, 100, 50],
			[50, 200, 100],
		],
	);
	assert.deepEqual(Array.from(result), [50, 200, 100, 50, 200, 100]);
});

test("rapid color updates keep the latest input and wait for the minimum interval", () => {
	const timer = clock();
	const throttle = loadModule("throttle.ts", {}, timer.globals);
	const state = throttle.createThrottleState();
	const calls = [];
	throttle.throttledExecute(state, () => calls.push("first"));
	timer.advance(100);
	throttle.throttledExecute(state, () => calls.push("outdated"));
	timer.advance(100);
	throttle.throttledExecute(state, () => calls.push("latest"));
	timer.advance(149);
	assert.deepEqual(calls, ["first"]);
	timer.advance(1);
	assert.deepEqual(calls, ["first", "latest"]);
	assert.equal(state.pendingCallback, null);
});

test("clearing the viewer cancels pending updates and permits immediate reuse", () => {
	const timer = clock();
	const throttle = loadModule("throttle.ts", {}, timer.globals);
	const state = throttle.createThrottleState();
	const calls = [];
	throttle.throttledExecute(state, () => calls.push("first"));
	timer.advance(100);
	throttle.throttledExecute(state, () => calls.push("cancelled"));
	throttle.clearThrottle(state);
	throttle.throttledExecute(state, () => calls.push("reused"));
	timer.advance(350);
	assert.deepEqual(calls, ["first", "reused"]);
	assert.equal(timer.cancellations(), 1);
	assert.equal(state.timeoutId, null);
});
