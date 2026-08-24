/**
 * Render smoke test: drives HeatmapSection with a hand-rolled fake react
 * (useState/useCallback/useEffect/createElement) and a stub fetch, then walks
 * the produced element tree. Covers: loading → ready render on the fixed
 * 26-week grid, the today/this-week/this-month/cumulative chips, and the
 * chip-click scope switching. No reconciler needed — this exercises the real
 * component logic and JSX shape only.
 */
const fs = require("fs");
const path = require("path");

global.window = { __ModuleLoader__: { load: (spec) => { global.__SPEC = spec; } } };

// ---- fake react
let states = [];
let hookIndex = 0;
let lastEffect = null;
const fakeReact = {
	createElement(type, props, ...kids) {
		let el = { type, props: props || {}, children: kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) };
		if (props && props.key !== undefined) el.key = props.key;
		// shallow-render pure function components (Chip, ModelTable, ...)
		if (typeof type === "function") el = type({ ...(props || {}), children: el.children }) || { type: "null", props: {}, children: [] };
		return el;
	},
	useState(initial) {
		if (hookIndex >= states.length) states.push(typeof initial === "function" ? initial() : initial);
		const i = hookIndex++;
		return [states[i], (v) => { states[i] = typeof v === "function" ? v(states[i]) : v; }];
	},
	useCallback(fn) { return fn; },
	useEffect(fn) { lastEffect = fn; const r = fn(); return r; },
	useRef(v) { return { current: v }; }
};

// ---- stub fetch with ready data: today + yesterday tokens
const now = new Date();
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = key(now);
const yest = key(new Date(now.getTime() - 86400000));
const payload = {
	ok: true,
	updated: now.toISOString(),
	sub: 0,
	days: [
		{ date: today, tokens: 1200, topModel: "p/m", usage: { input: 700, output: 500 }, models: [{ label: "p/m", tokens: 1200 }] },
		{ date: yest, tokens: 800, topModel: "p/m", usage: { input: 600, output: 200 }, models: [{ label: "p/m", tokens: 800 }] }
	],
	models: [{ label: "p/m", tokens: 2000, usage: { input: 1300, output: 700 } }],
	total: { tokens: 2000 },
	perDay: {}
};
let fetchCount = 0;
globalThis.fetch = async () => { fetchCount += 1; return { ok: true, json: async () => payload }; };

// ---- execute the bundle
const code = fs.readFileSync(path.join(__dirname, "..", "client", "client.js"), "utf8");
eval(code);
const out = global.__SPEC.factory(() => fakeReact);
if (!out.apply) { console.error("FATAL: no apply"); process.exit(1); }

// ---- mock ctx (same shape as harness-client-test)
const captured = {};
const zh = null;
let dicts = null;
const ctx = {
	effect: (fn) => { fn(); },
	locale: {
		register: (ns, d) => { dicts = d; },
		bind: (ns) => (keyName, vars) => {
			const t = (dicts && dicts.zh && dicts.zh[keyName]) || keyName;
			if (!vars) return t;
			return t.replace(/\{(\w+)\}/g, (_, w) => (vars[w] !== undefined ? String(vars[w]) : `{${w}}`));
		}
	},
	slots: {
		inject: (slotName, fn) => { captured.injectFn = fn; },
		register: (entry) => { captured.entry = entry; }
	}
};
out.apply(ctx);
captured.injectFn();
const t = captured.entry.inject ? (function () { const i = captured.entry.inject(); return i.t; })() : null;
const render = () => { hookIndex = 0; return out.HeatmapSection({ t }); };

const all = (root, pred) => {
	const outEl = [];
	const walk = (el) => {
		if (el === null || el === undefined || typeof el !== "object") return;
		if (typeof el === "string") return;
		if (el.props && pred(el)) outEl.push(el);
		for (const c of el.children || []) walk(c);
	};
	walk(root);
	return outEl;
};
const classOf = (el) => String((el.props && el.props.className) || "");
const textOf = (el) => el.children.map((c) => (typeof c === "string" ? c : textOf(c))).join("");
const find = (root, cls) => all(root, (el) => classOf(el).split(" ").includes(cls));
const labelOf = (chipBtn) => { const s = find(chipBtn, "thm_chipLabel"); return s.length ? textOf(s[0]) : ""; };
const valueOf = (chipBtn) => { const s = find(chipBtn, "thm_chipValue"); return s.length ? textOf(s[0]) : ""; };

let failed = 0;
const check = (label, cond, extra) => { console.log(`${cond ? "PASS" : "FAIL"} ${label}${extra ? " — " + extra : ""}`); if (!cond) failed += 1; };

(async () => {
	// 1) first render: loading branch kicks off load()
	const el1 = render();
	check("loading render returns a tree", el1 !== null && el1.type === "div");
	// load() is async and its promise is not returned by the effect fn; flush
	// the microtask queue so fetch → json → setState complete before re-render.
	await new Promise((r) => setTimeout(r, 25));

	// 2) re-render after async load settled
	const tree = render();
	check("ready render has title", find(tree, "thm_title").length === 1);
	check("no view toggle block", find(tree, "thm_views").length === 0);
	const cells = find(tree, "thm_cell");
	check("grid has 26*7 cells", cells.length === 182, "got " + cells.length);
	check("no month captions row", find(tree, "thm_monthLabels").length === 0);
	const chips = find(tree, "thm_chipBtn");
	check("four total chips", chips.length === 4, JSON.stringify(chips.map((c) => labelOf(c))));
	check("chip labels today/week/month/cum", chips.map(labelOf).join(",") === "今日,本周,本月,累计", chips.map(labelOf).join(","));
	const scopeChip = find(tree, "thm_scopeChip");
	check("scope chip shows window", scopeChip.length === 1 && textOf(scopeChip[0]) === "全部", scopeChip.length ? textOf(scopeChip[0]) : "missing");

	// chip values: today=1200, week=both days (within 7d)=2000, month=2000, cum=2000
	// compact() renders sub-10k values with a thousands separator ("1,200").
	const chipVals = chips.map((c) => valueOf(c));
	check("today chip value 1,200", chipVals[0].startsWith("1,200"), chipVals.join(" | "));
	check("week chip value 2,000", chipVals[1].startsWith("2,000"), chipVals.join(" | "));
	check("month chip value 2,000", chipVals[2].startsWith("2,000"), chipVals.join(" | "));
	check("cum chip value 2,000", chipVals[3].startsWith("2,000"), chipVals.join(" | "));

	// 3) click "本周" → scope chip = "只看 <range>" with both dates
	const weekChip = chips.find((c) => labelOf(c) === "本周");
	weekChip.props.onClick();
	const tree1b = render();
	const scopeChip1b = find(tree1b, "thm_scopeChip");
	const scopeTxt1b = scopeChip1b.length ? textOf(scopeChip1b[0]) : "";
	check("week scope chip text", scopeTxt1b.startsWith("只看") && (scopeTxt1b.match(/\d{4}/g) || []).length === 2, JSON.stringify(scopeTxt1b));
	check("table still renders under week scope", find(tree1b, "thm_table").length === 1);

	// 4) click "本月" → scope chip = "只看 2026-08..." style
	const monthChip = chips.find((c) => labelOf(c) === "本月");
	monthChip.props.onClick();
	const tree2 = render();
	const scopeChip2 = find(tree2, "thm_scopeChip");
	check("month scope chip text", scopeChip2.length >= 1 && /^只看 \d{4}-\d{2}$/.test(textOf(scopeChip2[0])), scopeChip2.length ? textOf(scopeChip2[0]) : "missing");
	check("table still renders under month scope", find(tree2, "thm_table").length === 1);

	// 5) click "累计" → scope chip = "累计全部"
	const chips2 = find(tree2, "thm_chipBtn");
	const cumChip = chips2.find((c) => labelOf(c) === "累计");
	cumChip.props.onClick();
	const tree3 = render();
	const scopeChip3 = find(tree3, "thm_scopeChip");
	check("cum scope chip text", scopeChip3.length >= 1 && textOf(scopeChip3[0]).includes("累计全部"), scopeChip3.length ? textOf(scopeChip3[0]) : "missing");

	// 6) click a day cell → scope chip = "只看 2026-08-2x"
	const clickableCell = find(tree3, "thm_cell").find((c) => c.props.onClick);
	check("a clickable day cell exists", !!clickableCell);
	clickableCell.props.onClick();
	const tree4 = render();
	const scopeChip4 = find(tree4, "thm_scopeChip");
	// date display uses slashes (dateLabel), so match digits separately
	const scopeTxt4 = scopeChip4.length ? textOf(scopeChip4[0]) : "";
	const scopeDigits = (scopeTxt4.match(/\d+/g) || []).join("-");
	check("day scope chip text", scopeTxt4.startsWith("只看") && /^2026-08-\d\d$/.test(scopeDigits), JSON.stringify(scopeTxt4));
	const hl = find(tree4, "thm_cell").filter((c) => c.props.style && c.props.style.outline);
	check("selected day highlighted", hl.length === 1, "highlighted " + hl.length);

	console.log(failed ? "RENDER SMOKE FAILED (" + failed + ")" : "ALL RENDER SMOKE CHECKS PASSED");
	process.exit(failed ? 1 : 0);
})().catch((err) => { console.error("SMOKE CRASH:", err); process.exit(1); });
