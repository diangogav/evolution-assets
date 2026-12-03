// Generates lflist/md.lflist.conf, the Master Duel ban list the duel server
// uses for `md` rooms, from the masterduelmeta.com card API. Card names become
// passcodes through the repo's English card database. The file is rewritten
// only when an entry changed, and then it is named after the current month.
// Any name the database cannot resolve stops the run without writing, so a
// partial list never ships.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

import {
	BAN_STATUS_LIMITS,
	buildNameIndex,
	collectBannedCards,
	entrySignature,
	formatMdLflist,
	listNameFor,
	resolveCards,
} from "./md-lflist.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = join(__dirname, "..", "lflist", "md.lflist.conf");
const CDB_RAW_PATH = join(__dirname, "..", "cdb", "base.en.cdb");
const CDB_PATH = existsSync(CDB_RAW_PATH) ? CDB_RAW_PATH : `${CDB_RAW_PATH}.gz`;

const API_URL = "https://www.masterduelmeta.com/api/v1/cards";
const PAGE_SIZE = 100;

async function fetchStatus(banStatus) {
	const rows = [];

	for (let page = 1; ; page += 1) {
		const url = `${API_URL}?banStatus=${encodeURIComponent(banStatus)}&limit=${PAGE_SIZE}&page=${page}`;
		const response = await fetch(url, { headers: { "user-agent": "evolution-assets md-lflist" } });

		if (!response.ok) {
			throw new Error(`masterduelmeta answered ${response.status} for ${banStatus} page ${page}`);
		}

		const batch = await response.json();

		if (!Array.isArray(batch)) {
			throw new Error(`masterduelmeta sent no card array for ${banStatus} page ${page}`);
		}

		rows.push(...batch);

		if (batch.length < PAGE_SIZE) {
			return rows;
		}
	}
}

function readDatabaseRows(cdbPath) {
	let dbPath = cdbPath;
	let workDir = null;

	if (cdbPath.endsWith(".gz")) {
		workDir = mkdtempSync(join(tmpdir(), "md-lflist-"));
		dbPath = join(workDir, "db.cdb");
		writeFileSync(dbPath, gunzipSync(readFileSync(cdbPath)));
	}

	try {
		const output = execFileSync(
			"sqlite3",
			[
				"-separator",
				"\t",
				dbPath,
				"SELECT d.id, d.alias, t.name, b.name FROM datas d JOIN texts t ON t.id = d.id LEFT JOIN texts b ON b.id = d.alias;",
			],
			{ encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
		);

		return output
			.split("\n")
			.filter((line) => line !== "")
			.map((line) => {
				const [id, alias, name, aliasName] = line.split("\t");

				return { id: Number(id), alias: Number(alias), name, aliasName: aliasName || null };
			});
	} finally {
		if (workDir !== null) {
			rmSync(workDir, { recursive: true, force: true });
		}
	}
}

async function main() {
	const rows = [];

	for (const banStatus of Object.keys(BAN_STATUS_LIMITS)) {
		rows.push(...(await fetchStatus(banStatus)));
	}

	const cards = collectBannedCards(rows);

	if (cards.length === 0) {
		throw new Error("masterduelmeta returned an empty ban list");
	}

	const { entries, unresolved } = resolveCards(cards, buildNameIndex(readDatabaseRows(CDB_PATH)));

	if (unresolved.length > 0) {
		throw new Error(`No passcode for ${unresolved.length} card(s): ${unresolved.join(", ")}`);
	}

	const previous = existsSync(OUTPUT_PATH) ? readFileSync(OUTPUT_PATH, "utf8") : "";
	const next = formatMdLflist(entries, listNameFor(new Date()));

	if (previous !== "" && entrySignature(previous) === entrySignature(next)) {
		console.log(`Master Duel list unchanged (${entries.length} cards).`);
		return;
	}

	writeFileSync(OUTPUT_PATH, next);
	console.log(`Wrote ${OUTPUT_PATH} with ${entries.length} cards.`);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
