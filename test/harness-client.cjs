/**
 * Local harness: execute the dsh-token-heatmap-wyz client bundle the way the
 * browser module loader would (window.__ModuleLoader__), run apply() against
 * a mock Cordis client ctx, and unit-test the pure UI helpers.
 *
 * Requires the dsh CLI to be installed globally (React is resolved from its
 * node_modules). Override the resolution root with the DS_NODE env var if
 * your install lives elsewhere.
 */
const fs = require("fs");
const path = require("path");
const os = require("os");

const DS_NODE = process.env.DS_NODE || path.join(os.homedir(), "AppData", "Roaming", "npm", "node_modules", "@deepseek-ai", "dsh", "node_modules");
global.window = { __ModuleLoader__: { load: (spec) => { global.__SPEC = spec; } } };
globalThis.fetch = () => { throw new Error("no network in harness"); };

const code = fs.readFileSync(path.join(__dirname, "..", "client", "client.js"), "utf8");
eval(code);

if (!global.__SPEC) { console.error("FATAL: bundle did not call __ModuleLoader__.load"); process.exit(1); }

const requireStub = (name) => {
	if (name === "react") return require(path.join(DS_NODE, "react"));
	throw new Error("unexpected require: " + name);
};
const bundleExports = global.__SPEC.factory(requireStub);

// ---- mock ctx for apply()
const captured = {};
const ctx = {
	effect: (fn, id) => { captured["effect:" + id] = true; try { fn(); } catch (e) { captured["effect:" + id] = "ERR " + e.message; } },
	locale: {
		register: (ns, dicts) => { captured.namespace = ns; captured.dicts = dicts; },
		bind: (ns) => (key, vars) => {
			const t = (captured.dicts && captured.dicts.zh && captured.dicts.zh[key]) || key;
			if (!vars) return t;
			return t.replace(/\{(\w+)\}/g, (_, w) => (vars[w] !== undefined ? String(vars[w]) : `{${w}}`));
		}
	},
	slots: {
		inject: (slotName, fn) => { captured.slot = slotName; captured.injectFn = fn; },
		register: (entry, factory) => { reg.entry = entry; reg.factory = factory; }
	}
};
bundleExports.apply(ctx);

console.log("name:", bundleExports.name);
console.log("inject:", bundleExports.inject);
console.log("effects:", Object.keys(captured).filter(k => k.startsWith("effect:")).join(", "));
console.log("namespace:", captured.namespace);
if (Object.values(captured).some(v => typeof v === "string" && v.startsWith("ERR "))) { console.error("APPLY FAIL"); process.exit(1); }

// ---- run the settings.section registration factory
const reg = {};
captured.injectFn();
console.log("slot:", reg.entry.name, "id:", reg.entry.id, "order:", reg.entry.order, "locale:", reg.entry.locale);
console.log("label:", typeof reg.entry.label === "function" ? reg.entry.label() : reg.entry.label);
console.log("factory typeof:", typeof reg.factory);
if (reg.entry.name !== "settings.section" || reg.entry.id !== bundleExports.name) { console.error("REG FAIL"); process.exit(1); }

// ---- unit tests on pure helpers
const days = [
	{ date: "2026-08-20", tokens: 100, models: [{ label: "llama/70b", tokens: 60, inputTokens: 30, outputTokens: 30, cacheReadTokens: 0, cacheWriteTokens: 0, share: 60 }, { label: "a/b", tokens: 40, inputTokens: 10, outputTokens: 30, cacheReadTokens: 0, cacheWriteTokens: 0, share: 40 }] },
	{ date: "2026-08-19", tokens: 1000, models: [{ label: "llama/70b", tokens: 700, inputTokens: 400, outputTokens: 300, cacheReadTokens: 0, cacheWriteTokens: 0, share: 70 }] }
];
const agg = bundleExports.aggregateModels(days);
const t1 = agg[0].label === "llama/70b" && agg[0].tokens === 760 && Math.abs(agg[0].share - 69.1) < 0.001;
const grid = bundleExports.buildGrid(days);
console.log("grid weeks:", grid.weeks.length, "activeDays:", grid.activeDays, "windowTotal:", grid.windowTotal);
console.log("max cell color sane:", /^rgba\(31,111,235,0\.\d{3}\)$/.test(bundleExports.cellColor(1000, 1000)) || bundleExports.cellColor(1000, 1000));
console.log("zero color:", bundleExports.cellColor(0, 1000));
const compactOk = bundleExports.compact(999) === "999" && bundleExports.compact(12345) === "12.3k" && bundleExports.compact(3400000) === "3.4M";
// window bounds must keep today (and both test days) inside
const now = new Date();
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const winOk = grid.windowEnd === todayKey && grid.windowStart <= "2026-08-19";
const inWindow = days.filter((d) => d.date >= grid.windowStart && d.date <= grid.windowEnd);
const winFull = inWindow.length === 2;
console.log("compact OK:", compactOk, "| aggregate OK:", t1, "| window OK:", winOk, "| inWindow days:", inWindow.length);
if (!t1 || !compactOk || !winOk || !winFull || grid.weeks.length !== 26 || grid.activeDays !== 2 || grid.windowTotal !== 1100) { console.error("HELPER FAIL"); process.exit(1); }

// ---- grid builder: default 26 weeks; an explicit week count is still honoured
const gridY = bundleExports.buildGrid(days, 52);
console.log("explicit 52-week grid:", gridY.weeks.length, "windowStart:", gridY.windowStart);
const paramOk =
	bundleExports.WEEKS === 26 &&
	grid.weeks.length === 26 &&
	gridY.weeks.length === 52 &&
	gridY.windowEnd === todayKey;
if (!paramOk) { console.error("GRID PARAM FAIL"); process.exit(1); }

console.log("ALL CLIENT HARNESS CHECKS PASSED");
