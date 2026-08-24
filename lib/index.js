/**
 * dsh-token-heatmap-wyz — server half.
 *
 * Registers one read-only, loopback-only endpoint on the web server:
 *   GET /api/dsh-token-heatmap-wyz/usage — per-day + per-model token usage
 *
 * Usage aggregation is INCREMENTAL: per-session fold state (day/model
 * buckets plus the last usage sample) is cached in memory and persisted to
 * `<DSH_HOME>/storages/dsh-token-heatmap-wyz-cache.json`. On each request only
 * the events added since the last fold are processed — live sessions fold
 * their in-memory tail, while persisted sessions are read from the storage
 * backend and refold from scratch when the log tail is not contiguous.
 *
 * The endpoint lives under the `/api` prefix as an exact route, so it wins
 * over the connection plugin's `/api` prefix handler; the handler applies
 * its own peer-socket loopback fence (the exact routes bypass the RPC trust
 * fence); the Host header is checked only as additional defense.
 *
 * @module dsh-token-heatmap-wyz
 */

import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { applyUsageDelta, createUsageState, dayKey, mergeInto, renderUsage, totalTokens } from "./usage.js";

/** Stable Cordis plugin name. */
const name = "dsh-token-heatmap-wyz";

/** Services required before this plugin serves data. */
const inject = ["webServer", "sessions", "sessionPersistence"];

export const USAGE_PATH = "/api/dsh-token-heatmap-wyz/usage";

const CACHE_VERSION = 1;
const CACHE_NAME = "dsh-token-heatmap-wyz-cache.json";

/**
 * Retention for persisted fold state: the annual calendar view renders 52
 * weeks and the "cumulative" chip sums every retained day, so retention
 * covers a full year plus a margin (≈14 months). Older day buckets are
 * unreferencable from the UI and are dropped before every cache write —
 * bounded file growth instead of one entry per day forever.
 */
const RETENTION_DAYS = 365 + 55; // = 420 days

/** Cache file location under the dsh home. */
function cachePath() {
	const home = process.env.DSH_HOME ?? join(homedir(), ".dsh");
	return join(home, "storages", CACHE_NAME);
}

/** Serialize one session's fold state (Maps → plain objects). */
function serializeSession(state) {
	const days = {};
	for (const [date, entry] of state.days) {
		const models = {};
		for (const [label, buckets] of entry.models) models[label] = { ...buckets };
		days[date] = { totals: { ...entry.totals }, models };
	}
	return {
		kind: state.kind ?? "persisted",
		consumed: state.consumed ?? 0,
		days,
		lastSample: state.lastSample === null ? null : {
			key: state.lastSample.key,
			day: state.lastSample.day,
			label: state.lastSample.label,
			buckets: { ...state.lastSample.buckets }
		}
	};
}

/** Parse a serialized session entry back into fold state (lenient). */
function parseSession(raw) {
	const state = createUsageState();
	if (raw === null || typeof raw !== "object") return state;
	state.kind = typeof raw.kind === "string" ? raw.kind : "persisted";
	state.consumed = Number.isSafeInteger(raw.consumed) ? raw.consumed : 0;
	if (raw.days !== null && typeof raw.days === "object") {
		for (const [date, entry] of Object.entries(raw.days)) {
			if (entry === null || typeof entry !== "object") continue;
			const target = { totals: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }, models: new Map() };
			const totals = entry.totals;
			if (totals !== null && typeof totals === "object") {
				for (const key of ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"]) {
					target.totals[key] = Number.isFinite(totals[key]) ? totals[key] : 0;
				}
			}
			if (entry.models !== null && typeof entry.models === "object") {
				for (const [label, buckets] of Object.entries(entry.models)) {
					if (buckets === null || typeof buckets !== "object") continue;
					const acc = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
					for (const key of ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"]) {
						acc[key] = Number.isFinite(buckets[key]) ? buckets[key] : 0;
					}
					target.models.set(label, acc);
				}
			}
			state.days.set(date, target);
		}
	}
	if (raw.lastSample !== null && typeof raw.lastSample === "object") {
		state.lastSample = {
			key: typeof raw.lastSample.key === "string" ? raw.lastSample.key : "",
			day: typeof raw.lastSample.day === "string" ? raw.lastSample.day : "",
			label: typeof raw.lastSample.label === "string" ? raw.lastSample.label : "unknown",
			buckets: {
				inputTokens: Number.isFinite(raw.lastSample.buckets?.inputTokens) ? raw.lastSample.buckets.inputTokens : 0,
				outputTokens: Number.isFinite(raw.lastSample.buckets?.outputTokens) ? raw.lastSample.buckets.outputTokens : 0,
				cacheReadTokens: Number.isFinite(raw.lastSample.buckets?.cacheReadTokens) ? raw.lastSample.buckets.cacheReadTokens : 0,
				cacheWriteTokens: Number.isFinite(raw.lastSample.buckets?.cacheWriteTokens) ? raw.lastSample.buckets.cacheWriteTokens : 0
			}
		};
	}
	return state;
}

let loadedCache = null;
let loadPromise = null;
let inflight = null;

function loadCache() {
	if (loadedCache !== null) return Promise.resolve(loadedCache);
	if (loadPromise !== null) return loadPromise;
	loadPromise = (async () => {
		const empty = { version: CACHE_VERSION, sessions: {} };
		try {
			const raw = await readFile(cachePath(), "utf8");
			const parsed = JSON.parse(raw);
			if (parsed !== null && typeof parsed === "object" && parsed.version === CACHE_VERSION && parsed.sessions != null) {
				const sessions = {};
				for (const [id, entry] of Object.entries(parsed.sessions)) sessions[id] = parseSession(entry);
				return { version: CACHE_VERSION, sessions };
			}
			return empty;
		} catch {
			return empty;
		}
	})().then((cache) => {
		loadedCache = cache;
		loadPromise = null;
		return cache;
	});
	return loadPromise;
}

async function saveCache(cache) {
	const path = cachePath();
	await mkdir(join(path, ".."), { recursive: true });
	const tmp = path + ".tmp";
	await writeFile(tmp, JSON.stringify({ version: CACHE_VERSION, sessions: Object.fromEntries(Object.entries(cache.sessions).map(([id, state]) => [id, serializeSession(state)])) }), "utf8");
	await rename(tmp, path);
}

/** Serialize concurrent collection passes into one fold. */
function withLock(task) {
	const chain = (inflight ?? Promise.resolve()).then(task, task);
	inflight = chain.catch(() => {});
	return chain;
}

/**
 * Fold every known session into per-day buckets (incremental).
 * Live sessions come from the sessions service; persisted sessions from the
 * sessionPersistence backend. A positional cursor is only valid against the
 * same log: if the tail is not contiguous the session is refolded from
 * scratch, and vanished sessions are dropped.
 */
export async function collectUsage(ctx) {
	return withLock(async () => {
		const cache = await loadCache();
		const live = ctx.get("sessions");
		const attached = new Set();
		if (live !== void 0 && typeof live.list === "function") {
			for (const session of live.list()) {
				attached.add(session.id);
				const state = cache.sessions[session.id] ?? createUsageState();
				if (state.kind !== "live") {
					// Live/persisted transition: refold the whole in-memory log.
					state.days = new Map();
					state.lastSample = null;
					state.consumed = 0;
				}
				const count = session.events?.length ?? 0;
				if (count < (state.consumed ?? 0)) {
					// The in-memory log shrank below the folded cursor (DSH
					// restores sessions from disk as summaries after a
					// restart): refold from scratch.
					state.days = new Map();
					state.lastSample = null;
					state.consumed = 0;
				}
				if ((state.consumed ?? 0) < count) {
					applyUsageDelta(state, session.events.slice(state.consumed ?? 0));
					state.consumed = count;
				}
				state.kind = "live";
				cache.sessions[session.id] = state;
			}
		}
		const persistence = ctx.get("sessionPersistence");
		const persistedIds = new Set();
		if (persistence !== void 0 && typeof persistence.list === "function") {
			const metas = await persistence.list();
			for (const meta of metas) {
				persistedIds.add(meta.id);
				if (attached.has(meta.id)) continue;
				const state = cache.sessions[meta.id] ?? createUsageState();
				const wasPersisted = state.kind === "persisted";
				try {
					const fromSeq = wasPersisted ? (state.consumed ?? 0) : 0;
					const read = await persistence.readFrom(meta.id, fromSeq);
					const events = Array.isArray(read?.events) ? read.events : [];
					if (!wasPersisted) {
						state.days = new Map();
						state.lastSample = null;
						state.consumed = 0;
					}
					const consumed = state.consumed ?? 0;
					const fresh = wasPersisted ? events.filter((event) => (event?.seq ?? 0) > consumed) : events;
					const contiguous = fresh.length === 0 ? consumed === 0 : (fresh[0]?.seq ?? 0) === consumed + 1;
					if (!contiguous && consumed > 0) {
						// Log truncated or rewritten: refold the whole log.
						state.days = new Map();
						state.lastSample = null;
						state.consumed = 0;
						const all = await persistence.readFrom(meta.id, 0);
						const allEvents = Array.isArray(all?.events) ? all.events : [];
						applyUsageDelta(state, allEvents);
						state.consumed = allEvents.length > 0 ? (allEvents[allEvents.length - 1]?.seq ?? 0) : 0;
					} else if (fresh.length > 0) {
						applyUsageDelta(state, fresh);
						state.consumed = fresh[fresh.length - 1]?.seq ?? consumed;
					}
				} catch (error) {
					ctx.logger?.warn?.(`dsh-token-heatmap-wyz: reading persisted session "${meta.id}" failed: ${String(error)}`);
					continue;
				}
				state.kind = "persisted";
				cache.sessions[meta.id] = state;
			}
		}
		for (const id of Object.keys(cache.sessions)) {
			if (!attached.has(id) && !persistedIds.has(id)) delete cache.sessions[id];
		}
		// The heatmap renders 26 weeks; drop fold state older than the
		// retention horizon so the cache file's growth stays bounded. A
		// pending lastSample whose day is now dropped is cleared too — its
		// replacement has nothing left to undo.
		const cutoff = dayKey(Date.now() - RETENTION_DAYS * 86400000);
		if (cutoff !== null) {
			for (const state of Object.values(cache.sessions)) {
				if (state.days instanceof Map) {
					for (const date of state.days.keys()) if (date < cutoff) state.days.delete(date);
				}
				if (state.lastSample !== null && state.lastSample.day < cutoff) state.lastSample = null;
			}
		}
		await saveCache(cache);

		const byDay = new Map();
		for (const state of Object.values(cache.sessions)) {
			if (state.days instanceof Map && state.days.size > 0) mergeInto(byDay, state.days);
		}
		return renderUsage(byDay, Date.now());
	});
}

/** Write a JSON response. */
function json(res, status, value) {
	const body = JSON.stringify(value);
	res.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"cache-control": "no-cache"
	});
	res.end(body);
}

/** Loopback fence on the PEER SOCKET address (not the client-controllable Host header). */
function isLoopbackAddress(address) {
	if (typeof address !== "string") return false;
	const a = address.toLowerCase();
	if (a === "::1") return true;
	const ipv4 = a.startsWith("::ffff:") ? a.slice(7) : a;
	const octets = ipv4.split(".");
	return (
		octets.length === 4 &&
		octets[0] === "127" &&
		octets.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
	);
}

/** Extract the hostname from a Host header (bracketed or bare literals, optional port). */
function hostNameOf(value) {
	if (typeof value !== "string") return null;
	const host = value.trim().toLowerCase();
	if (host === "") return null;
	if (host.startsWith("[")) {
		const close = host.indexOf("]");
		if (close <= 1) return null;
		const suffix = host.slice(close + 1);
		if (suffix !== "" && !/^:\d*$/.test(suffix)) return null;
		return host.slice(1, close);
	}
	const firstColon = host.indexOf(":");
	const lastColon = host.lastIndexOf(":");
	if (firstColon !== lastColon) return null; // bare IPv6 literal: not loopback-safe to parse
	if (lastColon === -1) return host;
	if (!/^\d+$/.test(host.slice(lastColon + 1))) return null;
	return host.slice(0, lastColon);
}

function isLoopbackHostHeader(req) {
	const name = hostNameOf(req.headers?.host);
	if (name === null) return false;
	return name === "localhost" || isLoopbackAddress(name);
}

/** Refuse non-loopback callers and non-GET methods before any work. */
function rejectForeignCaller(req, res) {
	if (req.method !== "GET") {
		res.writeHead(405, { "content-type": "application/json; charset=utf-8" });
		res.end(JSON.stringify({ ok: false, error: "method-not-allowed" }));
		return true;
	}
	const peer = req.socket?.remoteAddress;
	if (isLoopbackAddress(peer) && isLoopbackHostHeader(req)) return false;
	json(res, 403, { ok: false, error: "forbidden" });
	return true;
}

/** GET /api/dsh-token-heatmap-wyz/usage */
async function handleUsage(ctx, req, res) {
	if (rejectForeignCaller(req, res)) return;
	try {
		const rendered = await collectUsage(ctx);
		json(res, 200, { ok: true, ...rendered });
	} catch (error) {
		ctx.logger?.warn?.(`dsh-token-heatmap-wyz: usage aggregation failed: ${String(error)}`);
		// No error text in the body: keep host-side messages (which may carry
		// host config fragments) out of the HTTP response; they stay in the log.
		json(res, 500, { ok: false, error: "internal" });
	}
}

/**
 * Plugin body: register the usage endpoint exact route.
 * @param ctx - server root context.
 */
export function apply(ctx) {
	const webServer = ctx.get("webServer");
	if (webServer === void 0 || typeof webServer.register !== "function") {
		ctx.logger?.warn?.("dsh-token-heatmap-wyz: webServer service missing; endpoint not registered");
		return;
	}
	ctx.effect(() => webServer.register({
		kind: "exact",
		path: USAGE_PATH,
		handler: (req, res) => handleUsage(ctx, req, res)
	}), "dsh-token-heatmap-wyz: usage route");
}

export { inject, name, totalTokens };
