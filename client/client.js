/**
 * dsh-token-heatmap-wyz — browser half.
 *
 * Hand-written `__ModuleLoader__` bundle (no build step): a settings section
 * rendering a GitHub-style 26-week token-usage heatmap (horizontal scroll on
 * narrow screens) with today / this-week / this-month / cumulative total chips
 * and a per-model token-usage table underneath. Clicking a day cell or a total
 * chip
 * pins the table to that scope; "全部" restores the window aggregate. Data
 * comes from
 * the server half's loopback-only endpoint via same-origin fetch.
 *
 * Style tokens follow the dsw-alias CSS variables used across dsh web
 * settings (see dshmarket / dsh-usage-stats), with neutral fallbacks so the
 * section survives theme gaps.
 */
window.__ModuleLoader__.load({
	id: "dsh-token-heatmap-wyz",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		let react = require("react");
		const e = (type, props, ...children) =>
			react.createElement(type, props, ...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));

		//#region css
		const css = [
			".thm_root{box-sizing:border-box;width:100%;max-width:760px;color:var(--dsw-alias-label-primary,#1f2328);font-family:inherit;font-size:14px;line-height:1.5}",
			".thm_root *{box-sizing:border-box}",
			".thm_head{align-items:center;justify-content:space-between;margin:0 0 4px;display:flex}",
			".thm_title{margin:0;font-size:15px;font-weight:600;line-height:1.4}",
			".thm_headRight{align-items:center;gap:10px;display:flex}",
			".thm_updated{color:var(--dsw-alias-label-tertiary,#6e7781);font-size:12px}",
			".thm_btn{cursor:pointer;color:var(--dsw-alias-label-primary,inherit);background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,0.12));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,0.25));border-radius:8px;padding:4px 12px;font:inherit;font-size:12px}",
			".thm_btn:hover{background:var(--dsw-alias-interactive-bg-hover-solid,rgba(128,128,128,0.2))}",
			".thm_sub{color:var(--dsw-alias-label-tertiary,#6e7781);margin:0 0 14px;font-size:12px}",
			".thm_chips{margin:0 0 14px;display:flex;gap:8px;flex-wrap:wrap}",
			".thm_chip{background:var(--dsw-alias-fill-l1,rgba(128,128,128,0.08));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,0.2));border-radius:10px;padding:6px 10px;display:inline-flex;gap:6px;align-items:baseline}",
			".thm_chipLabel{color:var(--dsw-alias-label-tertiary,#6e7781);font-size:12px}",
			".thm_chipValue{font-variant-numeric:tabular-nums;font-size:13px;font-weight:600}",
			".thm_chipBtn{cursor:pointer;text-align:left}",
			".thm_chipBtn[data-active]{border-color:#1f6feb;background:var(--dsw-alias-interactive-bg-hover,rgba(31,111,235,0.1))}",
			".thm_gridWrap{margin:0 0 6px;overflow-x:auto;padding-bottom:2px}",
			".thm_grid{display:flex;gap:6px;flex:0 0 auto}",
			".thm_weekdays{display:flex;flex-direction:column;gap:3px;justify-content:center}",
			".thm_weekday{color:var(--dsw-alias-label-tertiary,#6e7781);width:14px;font-size:10px;line-height:13px;text-align:right}",
			".thm_cells{display:grid;grid-template-rows:repeat(7,13px);grid-auto-columns:13px;grid-auto-flow:column;gap:3px}",
			".thm_cell{cursor:pointer;width:13px;height:13px;border-radius:3px;border:1px solid transparent;background:rgba(128,128,128,0.14)}",
			".thm_cell:hover{border-color:var(--dsw-alias-label-secondary,#57606a)}",
			".thm_cell[data-selected]{border:2px solid #1f6feb;border-width:2px}",
			".thm_cell[data-muted]{cursor:default}",
			".thm_legend{margin:0 0 18px;display:flex;gap:4px;align-items:center;justify-content:flex-end}",
			".thm_legendLabel{color:var(--dsw-alias-label-tertiary,#6e7781);font-size:11px;margin:0 4px}",
			".thm_legendCell{width:11px;height:11px;border-radius:2px}",
			".thm_tableHead{margin:8px 0 10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}",
			".thm_tableTitle{margin:0;font-size:13px;font-weight:600}",
			".thm_scopeChip{cursor:pointer;background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,0.12));border:none;border-radius:8px;padding:3px 10px;font:inherit;font-size:12px;color:var(--dsw-alias-label-primary,inherit)}",
			".thm_table{margin:0 0 6px;border-collapse:collapse;width:100%;font-size:12.5px}",
			".thm_table th{color:var(--dsw-alias-label-tertiary,#6e7781);font-weight:500;text-align:right;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,0.2))}",
			".thm_table th:first-child{text-align:left}",
			".thm_table td{padding:7px 8px;text-align:right;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,0.12));font-variant-numeric:tabular-nums}",
			".thm_table td:first-child{text-align:left;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".thm_modelBar{background:var(--dsw-alias-fill-l1,rgba(128,128,128,0.15));height:6px;border-radius:3px;margin-top:4px;overflow:hidden}",
			".thm_modelBarFill{background:var(--dsw-alias-brand-primary,#1f6feb);height:100%;border-radius:3px}",
			".thm_note{color:var(--dsw-alias-label-tertiary,#6e7781);margin:10px 0 0;font-size:11.5px}",
			".thm_state{padding:28px 0;text-align:center}",
			".thm_stateError{color:var(--dsw-alias-state-error-primary,#cf222e)}"
		].join("\n");
		//#endregion

		//#region helpers
		const API = "/api/dsh-token-heatmap-wyz/usage";
		/** Grid window in weeks: the compact 26-week calendar. */
		const WEEKS = 26;

		/** Local YYYY-MM-DD key for an ms epoch. */
		function keyOf(ms) {
			const d = new Date(ms);
			const m = String(d.getMonth() + 1).padStart(2, "0");
			const day = String(d.getDate()).padStart(2, "0");
			return `${d.getFullYear()}-${m}-${day}`;
		}

		/** Today's local key minus `back` days. */
		function dayBack(back) {
			const d = new Date();
			d.setDate(d.getDate() - back);
			return keyOf(d.getTime());
		}

		/** Compact token count (1234 → 1.2k, 3.4M). */
		function compact(n) {
			if (!Number.isFinite(n)) n = 0;
			const abs = Math.abs(n);
			if (abs >= 1e9) return (n / 1e9).toFixed(1) + "B";
			if (abs >= 1e6) return (n / 1e6).toFixed(1) + "M";
			if (abs >= 1e4) return (n / 1e3).toFixed(1) + "k";
			return n.toLocaleString("en-US");
		}

		/** Full grouped token count. */
		function full(n) {
			return (Number.isFinite(n) ? n : 0).toLocaleString("en-US");
		}

		/** Human date for a YYYY-MM-DD key (local). */
		function dateLabel(key, t) {
			if (typeof key !== "string") return "";
			const [y, m, d] = key.split("-").map(Number);
			if (!(y > 1990)) return key;
			return `${y}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`;
		}

		/** Cell background for a token amount against the window max (log scale). */
		function cellColor(tokens, max) {
			if (!Number.isFinite(tokens) || tokens <= 0) return "rgba(128,128,128,0.14)";
			if (max <= 0) return "rgba(31,111,235,0.7)";
			const r = Math.log1p(tokens) / Math.log1p(max);
			const alpha = 0.18 + 0.82 * Math.pow(Math.max(0, Math.min(1, r)), 0.65);
			return `rgba(31,111,235,${alpha.toFixed(3)})`;
		}

		/**
		 * Build the GitHub-style grid: `weeks` columns (weeks), 7 rows (Sun..Sat),
		 * covering the last weeks*7 days ending today.
		 * Returns `{ weeks[] of 7 {date,total} | null, max, activeDays, windowTotal, windowStart, windowEnd }`.
		 */
		function buildGrid(days, weeks = WEEKS) {
			const byDay = new Map(days.map((d) => [d.date, d]));
			const now = new Date();
			const today = keyOf(now.getTime());
			// First column: the Sunday of the week `weeks-1` weeks before this week,
			// so the final column always contains today. Leading cells may be null.
			const gridStartMs = now.getTime() - now.getDay() * 86400000 - (weeks - 1) * 7 * 86400000;
			const windowStart = keyOf(gridStartMs);
			const cols = [];
			let max = 0;
			let active = 0;
			let windowTotal = 0;
			for (let w = 0; w < weeks; w++) {
				const col = [];
				for (let dow = 0; dow < 7; dow++) {
					const ms = gridStartMs + (w * 7 + dow) * 86400000;
					const date = keyOf(ms);
					if (date < windowStart || date > today) {
						col.push(null);
						continue;
					}
					const day = byDay.get(date);
					const total = day ? day.tokens : 0;
					if (day && total > 0) {
						max = Math.max(max, total);
						windowTotal += total;
						active += 1;
					}
					col.push({ date, total, topModel: day && day.models.length > 0 ? day.models[0].label : null });
				}
				cols.push(col);
			}
			return { weeks: cols, max, activeDays: active, windowTotal, windowStart, windowEnd: today };
		}

		/** Human label for the current detail-table scope. */
		function scopeText(t, scope, weekStart, todayKey) {
			if (scope === null) return t("scopeAll");
			if (scope === "all") return t("scopeCum");
			if (scope === "week") return t("scopeWeek", { range: `${dateLabel(weekStart, t)} – ${dateLabel(todayKey, t)}` });
			if (typeof scope === "string" && scope.indexOf("month:") === 0) return t("scopeMonth", { ym: scope.slice(6) });
			return t("scopeDay", { date: dateLabel(scope, t) });
		}

		/** Aggregate per-model totals over a set of server `days`. */
		function aggregateModels(days) {
			const map = new Map();
			let grand = 0;
			for (const day of days) {
				grand += day.tokens || 0;
				for (const m of day.models || []) {
					const acc = map.get(m.label) ?? { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, tokens: 0 };
					acc.inputTokens += m.inputTokens || 0;
					acc.outputTokens += m.outputTokens || 0;
					acc.cacheReadTokens += m.cacheReadTokens || 0;
					acc.cacheWriteTokens += m.cacheWriteTokens || 0;
					acc.tokens += m.tokens || 0;
					map.set(m.label, acc);
				}
			}
			return [...map.entries()]
				.map(([label, acc]) => ({ label, ...acc, share: grand > 0 ? Math.round((acc.tokens / grand) * 1000) / 10 : 0 }))
				.sort((a, b) => b.tokens - a.tokens);
		}
		//#endregion

		//#region locale dictionaries
		const NS = "dsh-token-heatmap-wyz";
		const zh = {
			nav: "Token 热力图",
			title: "Token 用量热力图",
			sub: "近 {weeks} 周（到本周日对齐）· 聚合自所有会话事件",
			updated: "更新于 {time}",
			refresh: "刷新",
			refreshing: "刷新中…",
			loading: "正在聚合用量数据…",
			error: "用量数据加载失败：{message}",
			retry: "重试",
			chipModel: "主力模型",
			chipDays: "活跃天数",
			chipToday: "今日",
			chipWeek: "本周",
			chipMonth: "本月",
			chipCum: "累计",
			scopeWeek: "只看 {range}",
			scopeMonth: "只看 {ym}",
			scopeCum: "累计全部",
			date: "{date}",
			tokensWord: "tokens",
			legendLess: "少",
			legendMore: "多",
			dayCell: "{date} · {tokens} tokens",
			tableTitle: "模型 Token 用量",
			scopeAll: "全部",
			scopeDay: "只看 {date}",
			colModel: "模型",
			colInput: "输入",
			colOutput: "输出",
			colCacheRead: "缓存读",
			colCacheWrite: "缓存写",
			colTotal: "合计",
			colShare: "占比",
			noData: "暂无用量数据：还没有任何带 usage 样本的会话事件。跑几次会话后再来看。",
			noModels: "该时段没有按模型统计到的用量。",
			unknown: "未知模型",
			note: "数据来自本机会话事件日志的增量聚合（assistant/message 与 usage chunk），按 provider/model 归属；缓存写入 ~/.dsh/storages/dsh-token-heatmap-wyz-cache.json。"
		};
		const en = {
			nav: "Token Heatmap",
			title: "Token usage heatmap",
			sub: "Last {weeks} weeks · aggregated from all session events",
			updated: "Updated at {time}",
			refresh: "Refresh",
			refreshing: "Refreshing…",
			loading: "Aggregating usage…",
			error: "Failed to load usage: {message}",
			retry: "Retry",
			chipModel: "Top model",
			chipDays: "Active days",
			chipToday: "Today",
			chipWeek: "This week",
			chipMonth: "This month",
			chipCum: "Cumulative",
			scopeWeek: "{range} only",
			scopeMonth: "{ym} only",
			scopeCum: "All data",
			date: "{date}",
			tokensWord: "tokens",
			legendLess: "Less",
			legendMore: "More",
			dayCell: "{date} · {tokens} tokens",
			tableTitle: "Per-model token usage",
			scopeAll: "All",
			scopeDay: "{date} only",
			colModel: "Model",
			colInput: "Input",
			colOutput: "Output",
			colCacheRead: "Cache r",
			colCacheWrite: "Cache w",
			colTotal: "Total",
			colShare: "Share",
			noData: "No usage data yet: no session events carry a usage sample. Run a few sessions first.",
			noModels: "No per-model usage in this window.",
			unknown: "Unknown model",
			note: "Data is aggregated incrementally from local session event logs (assistant/message + usage chunks) and attributed by provider/model; cache at ~/.dsh/storages/dsh-token-heatmap-wyz-cache.json."
		};
		//#endregion

		//#region components
		function Chip({ t, label, value }) {
			return e("div", { className: "thm_chip" }, e("span", { className: "thm_chipLabel" }, label), e("span", { className: "thm_chipValue" }, value));
		}

		function ModelTable({ t, rows, title }) {
			if (rows.length === 0) return e("div", { className: "thm_state" }, t("noModels"));
			const max = rows[0].tokens || 1;
			const cols = [
				["colModel", true],
				["colInput", false],
				["colOutput", false],
				["colCacheRead", false],
				["colCacheWrite", false],
				["colTotal", false],
				["colShare", false]
			];
			return e(
				"table",
				{ className: "thm_table" },
				e("thead", null, e("tr", null, cols.map(([key, left]) => e("th", { key, style: left ? { textAlign: "left" } : null }, t(key))))),
				e(
					"tbody",
					null,
					rows.map((row) =>
						e(
							"tr",
							{ key: row.label },
							e(
								"td",
								{ title: row.label },
								row.label === "unknown" ? t("unknown") : row.label,
								e("div", { className: "thm_modelBar" }, e("div", { className: "thm_modelBarFill", style: { width: `${Math.max(2, Math.round((row.tokens / max) * 100))}%` } }))
							),
							e("td", null, compact(row.inputTokens)),
							e("td", null, compact(row.outputTokens)),
							e("td", null, compact(row.cacheReadTokens)),
							e("td", null, compact(row.cacheWriteTokens)),
							e("td", null, e("strong", null, compact(row.tokens))),
							e("td", null, `${row.share ?? 0}%`)
						)
					)
				)
			);
		}

		function HeatmapSection({ t }) {
			const [state, setState] = react.useState({ phase: "loading", data: null, error: null });
			// Detail-table scope: null = the 26-week window; "YYYY-MM-DD" = one
			// day; "week" = this week (the last 7 days ending today);
			// "month:YYYY-MM" = one calendar month; "all" = every available day.
			const [scope, setScope] = react.useState(null);
			const [busy, setBusy] = react.useState(false);

			const load = react.useCallback(async () => {
				setBusy(true);
				try {
					const res = await fetch(API, { headers: { accept: "application/json" } });
					const body = await res.json().catch(() => null);
					if (!res.ok || body === null || body === undefined || body.ok !== true) {
						const message = (body && body.message) || (body && typeof body.error === "string" && body.error) || `HTTP ${res.status}`;
						setState({ phase: "error", data: null, error: message });
						return;
					}
					setState({ phase: "ready", data: body, error: null });
				} catch (error) {
					setState({ phase: "error", data: null, error: error instanceof Error ? error.message : String(error) });
				} finally {
					setBusy(false);
				}
			}, []);

			react.useEffect(() => {
				load();
			}, [load]);

			if (state.phase === "loading") return e("div", { className: "thm_root" }, e("style", null, css), e("div", { className: "thm_state" }, t("loading")));

			if (state.phase === "error") {
				return e(
					"div",
					{ className: "thm_root" },
					e("style", null, css),
					e("div", { className: "thm_head" }, e("h2", { className: "thm_title" }, t("title"))),
					e("div", { className: "thm_state thm_stateError" },
						e("div", null, t("error", { message: state.error ?? "" })),
						e("button", { className: "thm_btn", onClick: load }, t("retry"))
					)
				);
			}

			const data = state.data;
			const grid = buildGrid(data.days || []);
			const allDays = data.days || [];
			// Window filter: the grid spans [windowStart, windowEnd] (windowEnd
			// is today, always inside the last column); keep server days inside.
			const inWindow = grid.windowStart && grid.windowEnd
				? allDays.filter((d) => d.date >= grid.windowStart && d.date <= grid.windowEnd)
				: allDays;

			// Summary totals over ALL available days (unaffected by the grid window).
			const todayKey = dayBack(0);
			const weekStart = dayBack(6);
			const thisMonth = todayKey.slice(0, 7);
			const sumTokens = (list) => list.reduce((s, d) => s + (d.tokens || 0), 0);
			const todayTotal = (allDays.find((d) => d.date === todayKey) || { tokens: 0 }).tokens;
			const weekTotal = sumTokens(allDays.filter((d) => d.date >= weekStart && d.date <= todayKey));
			const monthTotal = sumTokens(allDays.filter((d) => d.date.startsWith(thisMonth)));
			const cumTotal = data.total && Number.isFinite(data.total.tokens) ? data.total.tokens : sumTokens(allDays);

			// Detail-table rows for the active scope.
			const dayRows = (d) => (d.models || []).map((m) => ({ label: m.label, inputTokens: m.inputTokens, outputTokens: m.outputTokens, cacheReadTokens: m.cacheReadTokens, cacheWriteTokens: m.cacheWriteTokens, tokens: m.tokens, share: m.share }));
			let models;
			if (scope === null) {
				models = aggregateModels(inWindow);
			} else if (scope === "week") {
				models = aggregateModels(allDays.filter((d) => d.date >= weekStart && d.date <= todayKey));
			} else if (scope === "all") {
				models = aggregateModels(allDays);
			} else if (typeof scope === "string" && scope.indexOf("month:") === 0) {
				models = aggregateModels(allDays.filter((d) => d.date.startsWith(scope.slice(6))));
			} else {
				const day = allDays.find((d) => d.date === scope);
				models = day ? dayRows(day) : [];
			}

			const topModel = data.models && data.models.length > 0 ? data.models[0].label : null;
			const updated = data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : null;

			return e(
				"div",
				{ className: "thm_root" },
				e("style", null, css),
				e(
					"div",
					{ className: "thm_head" },
					e("h2", { className: "thm_title" }, t("title")),
					e(
						"div",
						{ className: "thm_headRight" },
						updated !== null ? e("span", { className: "thm_updated" }, t("updated", { time: updated })) : null,
						e("button", { className: "thm_btn", disabled: busy, onClick: () => { setScope(null); load(); } }, busy ? t("refreshing") : t("refresh"))
					)
				),
				e("p", { className: "thm_sub" }, t("sub", { weeks: WEEKS })),
				allDays.length > 0 ? (
					e(
						"div",
						{ className: "thm_chips" },
						e("button", { className: "thm_chip thm_chipBtn", "data-active": scope === todayKey ? "1" : null, onClick: () => setScope(scope === todayKey ? null : todayKey), title: dateLabel(todayKey, t) }, e("span", { className: "thm_chipLabel" }, t("chipToday")), e("span", { className: "thm_chipValue" }, `${compact(todayTotal)} ${t("tokensWord")}`)),
						e("button", { className: "thm_chip thm_chipBtn", "data-active": scope === "week" ? "1" : null, onClick: () => setScope(scope === "week" ? null : "week"), title: `${dateLabel(weekStart, t)} – ${dateLabel(todayKey, t)}` }, e("span", { className: "thm_chipLabel" }, t("chipWeek")), e("span", { className: "thm_chipValue" }, `${compact(weekTotal)} ${t("tokensWord")}`)),
						e("button", { className: "thm_chip thm_chipBtn", "data-active": scope === "month:" + thisMonth ? "1" : null, onClick: () => setScope(scope === "month:" + thisMonth ? null : "month:" + thisMonth) }, e("span", { className: "thm_chipLabel" }, t("chipMonth")), e("span", { className: "thm_chipValue" }, `${compact(monthTotal)} ${t("tokensWord")}`)),
						e("button", { className: "thm_chip thm_chipBtn", "data-active": scope === "all" ? "1" : null, onClick: () => setScope(scope === "all" ? null : "all") }, e("span", { className: "thm_chipLabel" }, t("chipCum")), e("span", { className: "thm_chipValue" }, `${compact(cumTotal)} ${t("tokensWord")}`)),
						e(Chip, { t, label: t("chipModel"), value: topModel !== null ? (topModel === "unknown" ? t("unknown") : topModel) : "—" }),
						e(Chip, { t, label: t("chipDays"), value: `${grid.activeDays} / ${WEEKS * 7}` })
					)
				) : null,
				((data.days || []).length === 0 && grid.activeDays === 0) ? (
					e("div", { className: "thm_state" }, t("noData"))
				) : (
					e(
						"div",
						{ className: "thm_gridWrap" },
						e(
							"div",
							{ className: "thm_grid" },
							e(
								"div",
								{ className: "thm_weekdays" },
								["S", "M", "T", "W", "T", "F", "S"].map((label, i) => e("div", { className: "thm_weekday", key: i }, label))
							),
							e(
								"div",
								{ className: "thm_cells" },
									grid.weeks.flatMap((col, w) =>
										col.map((cell, dow) => {
											if (cell === null) return e("div", { key: `${w}-${dow}`, className: "thm_cell", style: { background: "transparent" }, "data-muted": true });
											const hasData = cell.total > 0;
											return e("div", {
												key: `${w}-${dow}`,
												className: "thm_cell",
												style: {
													background: hasData ? cellColor(cell.total, grid.max) : "rgba(128,128,128,0.14)",
													outline: scope === cell.date ? "2px solid #1f6feb" : null
												},
												title: hasData
													? t("dayCell", { date: dateLabel(cell.date, t), tokens: full(cell.total) })
													: t("date", { date: dateLabel(cell.date, t) }),
												"data-muted": hasData ? null : "1",
												"aria-label": cell.date,
												onClick: hasData ? () => setScope(scope === cell.date ? null : cell.date) : null
											});
										})
									)
								)
							)
						)
				),
				e(
					"div",
					{ className: "thm_legend" },
					e("span", { className: "thm_legendLabel" }, t("legendLess")),
					[0, 1, 2, 3, 4].map((level) =>
						e("span", {
							key: level,
							className: "thm_legendCell",
							style: { background: level === 0 ? "rgba(128,128,128,0.14)" : cellColor(Math.pow(grid.max * Math.E, level / 4), grid.max) }
						})
					),
					e("span", { className: "thm_legendLabel" }, t("legendMore"))
				),
				e(
					"div",
					{ className: "thm_tableHead" },
					e("h3", { className: "thm_tableTitle" }, t("tableTitle")),
					e(
						"button",
						{ className: "thm_scopeChip", key: "scope" },
						scopeText(t, scope, weekStart, todayKey)
					),
					scope !== null ? e("button", { className: "thm_scopeChip", key: "clear", onClick: () => setScope(null) }, t("scopeAll")) : null
				),
				e(ModelTable, { t, rows: models }),
				e("p", { className: "thm_note" }, t("note"))
			);
		}
		//#endregion

		//#region plugin body
		const name = "dsh-token-heatmap-wyz";
		const inject = ["slots", "locale"];

		/**
		 * Client plugin body: register the dictionaries and the settings section.
		 * @param ctx - client root context.
		 */
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-token-heatmap-wyz: dictionaries");
			const t = ctx.locale.bind(NS);
			ctx.slots.inject("settings.section", () => {
				const off = ctx.slots.register({
					name: "settings.section",
					id: NS,
					order: 41,
					label: () => t("nav"),
					locale: NS,
					inject: () => ({ t })
				}, () => e(HeatmapSection, { t }));
				if (typeof off === "function") return off;
				return null;
			});
		}
		//#endregion

		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		exports.HeatmapSection = HeatmapSection;
		exports.buildGrid = buildGrid;
		exports.WEEKS = WEEKS;
		exports.cellColor = cellColor;
		exports.aggregateModels = aggregateModels;
		exports.compact = compact;
		return module.exports;
	}
});
