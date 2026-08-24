/**
 * dsh-token-heatmap-wyz — pure per-day, per-model token-usage aggregation over
 * session event logs.
 *
 * Kept free of cordis imports so it can be unit-tested and validated against
 * real logs outside the running harness.
 *
 * Aggregation semantics follow dsh-usage-stats (MIT, Ychris12138) / the
 * `dsh-token-meter` `tokenUsage` projection: a usage sample rides an
 * `assistant/chunk` (`data.chunk.type === "usage"`) or an
 * `assistant/message` (`data.usage`) event; a repeated sample for the same
 * (turn, step) REPLACES the earlier value instead of double counting it, and
 * the replacement is re-attributed to the day of the later event.
 *
 * Each sample is additionally attributed to the model that produced it:
 * `assistant/message` carries `data.message.source.provider/model`; usage
 * chunks fall back to the last `request/header`
 * `data.header.config.provider/model`; samples with no model information
 * land in the `unknown` bucket.
 *
 * @module dsh-token-heatmap-wyz/usage
 */

/** Local-calendar `YYYY-MM-DD` key for a millisecond epoch, or null. */
export function dayKey(timeMs) {
	if (typeof timeMs !== "number" || !Number.isFinite(timeMs) || timeMs <= 0) return null;
	const date = new Date(timeMs);
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

/** Empty token bucket. */
export function zeroBuckets() {
	return {
		inputTokens: 0,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheWriteTokens: 0
	};
}

/** Provider usage → buckets (missing cache fields are absent in some reports). */
export function bucketsOf(usage) {
	if (usage === null || typeof usage !== "object") return zeroBuckets();
	return {
		inputTokens: Number.isFinite(usage.inputTokens) ? usage.inputTokens : 0,
		outputTokens: Number.isFinite(usage.outputTokens) ? usage.outputTokens : 0,
		cacheReadTokens: Number.isFinite(usage.cacheReadTokens) ? usage.cacheReadTokens : 0,
		cacheWriteTokens: Number.isFinite(usage.cacheWriteTokens) ? usage.cacheWriteTokens : 0
	};
}

/** Total tokens across all buckets. */
export function totalTokens(buckets) {
	return (
		(buckets.inputTokens ?? 0) +
		(buckets.outputTokens ?? 0) +
		(buckets.cacheReadTokens ?? 0) +
		(buckets.cacheWriteTokens ?? 0)
	);
}

/** Prompt-side cache hit rate in percent (0–100), or null when no prompt tokens. */
export function cacheHitRate(buckets) {
	const input = buckets.inputTokens ?? 0;
	const cacheRead = buckets.cacheReadTokens ?? 0;
	const cacheWrite = buckets.cacheWriteTokens ?? 0;
	const promptTokens = input + cacheRead + cacheWrite;
	if (promptTokens <= 0) return null;
	return Math.round((cacheRead / promptTokens) * 1000) / 10;
}

function addInto(target, source) {
	target.inputTokens += source.inputTokens;
	target.outputTokens += source.outputTokens;
	target.cacheReadTokens += source.cacheReadTokens;
	target.cacheWriteTokens += source.cacheWriteTokens;
	return target;
}

function subtractInto(target, source) {
	target.inputTokens -= source.inputTokens;
	target.outputTokens -= source.outputTokens;
	target.cacheReadTokens -= source.cacheReadTokens;
	target.cacheWriteTokens -= source.cacheWriteTokens;
	return target;
}

/** Extract the usage sample an event carries, if any. */
function sampleOf(event) {
	if (event === null || typeof event !== "object") return void 0;
	const data = event.data;
	if (event.type === "assistant/chunk" && data?.chunk?.type === "usage" && data.chunk.usage !== void 0) {
		return {
			key: `${data.turn}:${data.step}`,
			usage: data.chunk.usage
		};
	}
	if (event.type === "assistant/message" && data?.usage !== void 0) {
		return {
			key: `${data.turn}:${data.step}`,
			usage: data.usage
		};
	}
	return void 0;
}

/**
 * The `provider/model` attribution key of an event's model context.
 * `assistant/message` carries the exact model that produced it; other event
 * types contribute the model that the last `request/header` announced.
 */
function modelKeysOf(event) {
	const data = event?.data;
	if (event?.type === "assistant/message" && data?.message?.source) {
		const provider = typeof data.message.source.provider === "string" ? data.message.source.provider : "";
		const model = typeof data.message.source.model === "string" ? data.message.source.model : "";
		return { provider, model };
	}
	if (event?.type === "request/header" && data?.header?.config) {
		const provider = typeof data.header.config.provider === "string" ? data.header.config.provider : "";
		const model = typeof data.header.config.model === "string" ? data.header.config.model : "";
		if (provider !== "" || model !== "") return { provider, model };
	}
	return null;
}

function modelLabelOf(provider, model) {
	if (provider === "" || provider === null) return model && model !== "" ? model : "unknown";
	if (model === "" || model === null) return provider;
	return `${provider}/${model}`;
}

/** Per-session fold state. */
export function createUsageState() {
	return {
		kind: "persisted",
		consumed: 0,
		days: new Map(),
		lastSample: null,
		currentModel: null
	};
}

/**
 * Apply a tail of session events to the fold state.
 *
 * Semantics: the newest sample per (turn, step) wins — a repeat REPLACES the
 * earlier value (subtracted from the old day/model buckets, added to the new
 * ones). The tracked model context advances on every `request/header` and
 * `assistant/message` event; usage-chunk samples are attributed to the
 * current context or `unknown`.
 */
export function applyUsageDelta(state, events) {
	if (!Array.isArray(events)) return state;
	for (const event of events) {
		const model = modelKeysOf(event);
		if (model !== null) state.currentModel = model;

		const sample = sampleOf(event);
		if (sample === void 0) continue;

		const day = dayKey(typeof event.time === "number" ? event.time : void 0);
		if (day === null) continue;

		const buckets = bucketsOf(sample.usage);
		if (totalTokens(buckets) <= 0) continue;

		const provider = state.currentModel?.provider ?? "";
		const modelName = state.currentModel?.model ?? "";
		const label = modelLabelOf(provider, modelName);

		// Replacement: undo the previous sample for this (turn, step) key.
		if (state.lastSample !== null && state.lastSample.key === sample.key) {
			const prior = state.lastSample;
			const priorDay = state.days.get(prior.day);
			if (priorDay !== void 0) {
				subtractInto(priorDay.totals, prior.buckets);
				const priorModels = priorDay.models.get(prior.label);
				if (priorModels !== void 0) {
					subtractInto(priorModels, prior.buckets);
					if (totalTokens(priorModels) === 0) priorDay.models.delete(prior.label);
				}
			}
		}

		const entry = state.days.get(day) ?? { totals: zeroBuckets(), models: new Map() };
		addInto(entry.totals, buckets);
		const modelBuckets = entry.models.get(label) ?? zeroBuckets();
		addInto(modelBuckets, buckets);
		entry.models.set(label, modelBuckets);
		state.days.set(day, entry);

		state.lastSample = { key: sample.key, day, label, buckets: zeroBuckets() };
		addInto(state.lastSample.buckets, buckets);
	}
	return state;
}

/** Merge one session's per-day fold into an accumulated by-day map. */
export function mergeInto(byDay, sessionDays) {
	if (sessionDays === null || typeof sessionDays !== "object") return byDay;
	for (const [date, entry] of sessionDays) {
		const target = byDay.get(date) ?? { totals: zeroBuckets(), models: new Map() };
		if (entry.totals !== null && typeof entry.totals === "object") {
			addInto(target.totals, entry.totals);
		}
		if (entry.models !== null && typeof entry.models === "object") {
			for (const [label, buckets] of entry.models) {
				if (buckets === null || typeof buckets !== "object") continue;
				const modelBuckets = target.models.get(label) ?? zeroBuckets();
				addInto(modelBuckets, buckets);
				target.models.set(label, modelBuckets);
			}
		}
		byDay.set(date, target);
	}
	return byDay;
}

/**
 * Render the accumulated by-day map into a stable API document:
 * `days` sorted ascending, each with totals + per-model breakdown (zero
 * buckets dropped), plus an overall `total`.
 */
export function renderUsage(byDay, updatedAt) {
	const days = [...byDay.entries()].map(([date, entry]) => {
		const models = [...entry.models.entries()]
			.map(([label, buckets]) => {
				const total = totalTokens(buckets);
				return {
					label,
					inputTokens: buckets.inputTokens,
					outputTokens: buckets.outputTokens,
					cacheReadTokens: buckets.cacheReadTokens,
					cacheWriteTokens: buckets.cacheWriteTokens,
					tokens: total,
					share: total > 0 ? total : 0
				};
			})
			.filter((entry) => entry.tokens > 0)
			.sort((a, b) => b.tokens - a.tokens);
		const grand = totalTokens(entry.totals);
		for (const m of models) m.share = grand > 0 ? Math.round((m.tokens / grand) * 1000) / 10 : 0;
		return {
			date,
			inputTokens: entry.totals.inputTokens,
			outputTokens: entry.totals.outputTokens,
			cacheReadTokens: entry.totals.cacheReadTokens,
			cacheWriteTokens: entry.totals.cacheWriteTokens,
			tokens: grand,
			cacheHitRate: cacheHitRate(entry.totals),
			models
		};
	})
		.filter((entry) => entry.tokens > 0)
		.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

	const total = zeroBuckets();
	for (const [, entry] of byDay) addInto(total, entry.totals);
	const totalTokensAll = totalTokens(total);

	const models = new Map();
	for (const day of days) {
		for (const m of day.models) {
			const acc = models.get(m.label) ?? zeroBuckets();
			addInto(acc, m);
			models.set(m.label, acc);
		}
	}
	const modelTotals = [...models.entries()]
		.map(([label, buckets]) => {
			const tokens = totalTokens(buckets);
			return {
				label,
				inputTokens: buckets.inputTokens,
				outputTokens: buckets.outputTokens,
				cacheReadTokens: buckets.cacheReadTokens,
				cacheWriteTokens: buckets.cacheWriteTokens,
				tokens,
				share: totalTokensAll > 0 ? Math.round((tokens / totalTokensAll) * 1000) / 10 : 0
			};
		})
		.sort((a, b) => b.tokens - a.tokens);

	return {
		days,
		models: modelTotals,
		total: {
			...total,
			tokens: totalTokensAll,
			cacheHitRate: cacheHitRate(total)
		},
		updatedAt
	};
}
