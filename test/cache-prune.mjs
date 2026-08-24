// E2E prune test: seed a fake DSHHOME cache with ancient + fresh days,
// run collectUsage with a stub persistence service, assert ancient days are
// gone from BOTH the API document and the rewritten cache file.
import { mkdir, readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

const home = join(tmpdir(), "dsh-prune-test-" + randomUUID());
await mkdir(join(home, "storages"), { recursive: true });
process.env.DSH_HOME = home;

const now = Date.now();
const oldDay = new Date(now - 500 * 86400000).toISOString().slice(0, 10); // ~500 d ago (past the 420 d retention)
const midDay = new Date(now - 300 * 86400000).toISOString().slice(0, 10); // ~300 d ago (inside retention)
const freshDay = new Date(now + 86400000).toISOString().slice(0, 10); // today or tomorrow in any tz

const seed = {
	version: 1,
	sessions: {
		S1: {
			kind: "persisted",
			consumed: 0,
			days: {
				[oldDay]: {
					totals: { inputTokens: 5, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
					models: { "ancient/model": { inputTokens: 5, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 } }
				},
				[midDay]: {
					totals: { inputTokens: 3, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 },
					models: { "mid/model": { inputTokens: 3, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 } }
				},
				[freshDay]: {
					totals: { inputTokens: 10, outputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0 },
					models: { "live/model": { inputTokens: 10, outputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0 } }
				}
			},
			lastSample: { key: "0:0", day: oldDay, label: "ancient/model", buckets: { inputTokens: 5, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 } }
		}
	}
};
writeFileSync(join(home, "storages", "dsh-token-heatmap-wyz-cache.json"), JSON.stringify(seed));

const { collectUsage } = await import("../lib/index.js");

const ctx = {
	get: (name) => {
		if (name === "sessions") return void 0;
		if (name === "sessionPersistence") {
			return {
				list: async () => [{ id: "S1" }],
				readFrom: async () => ({ events: [] })
			};
		}
		return void 0;
	},
	logger: console
};

const rendered = await collectUsage(ctx);
const dates = rendered.days.map((d) => d.date);
const models = rendered.models.map((m) => m.label);

const cacheAfter = JSON.parse(await readFile(join(home, "storages", "dsh-token-heatmap-wyz-cache.json"), "utf8"));
const cacheDays = Object.keys(cacheAfter.sessions.S1.days);

let fail = false;
const check = (label, cond) => { console.log(`${cond ? "PASS" : "FAIL"} ${label}`); if (!cond) fail = true; };

check("ancient day pruned from API doc", !dates.includes(oldDay));
check("ancient model pruned from API doc", !models.includes("ancient/model"));
check("fresh day kept", dates.includes(freshDay));
check("ancient day pruned from cache file", !cacheDays.includes(oldDay));
check("fresh day kept in cache file", cacheDays.includes(freshDay));
check("mid-2026 day KEPT in API doc (inside retention)", dates.includes(midDay));
check("mid-2026 day KEPT in cache file", cacheDays.includes(midDay));
check("stale lastSample cleared", cacheAfter.sessions.S1.lastSample === null);
check("intact totals (10+10 fresh + 3+3 mid)", rendered.total.tokens === 26);

console.log(fail ? "PRUNE TEST FAILED" : "ALL PRUNE CHECKS PASSED");
process.exit(fail ? 1 : 0);
