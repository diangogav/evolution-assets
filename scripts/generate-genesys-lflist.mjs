import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import * as cheerio from "cheerio";

import { formatGenesysLflist } from "./format-genesys-lflist.mjs";
import {
	applyBlogDeltas,
	extractGenesysPostUrls,
	extractPostDate,
	parseGenesysBlogPost,
} from "./parse-genesys-blog.mjs";
import { correctCardIdentities, readCardIdentity } from "./resolve-card-identity.mjs";
import { addEdoproCodes, readEdoproNames } from "./resolve-edopro-codes.mjs";
import { CardLookupUnavailableError, fetchCardId, parsePreviousCodes } from "./resolve-card-code.mjs";
import { normalizeCardName, overrideCardCode } from "./resolve-card-name.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = join(__dirname, "..", "lflist", "genesys.lflist.conf");
const STATE_PATH = join(__dirname, "..", "lflist", "genesys-blog-state.json");

// The repo tracks only the gzipped database; the raw file exists solely on a
// machine that has decompressed it itself (e.g. after build-rush-cdb.mjs).
const CDB_RAW_PATH = join(__dirname, "..", "cdb", "base.en.cdb");
const CDB_PATH = existsSync(CDB_RAW_PATH) ? CDB_RAW_PATH : `${CDB_RAW_PATH}.gz`;

const SOURCE_URL = "https://www.yugioh-card.com/en/genesys/";
const BLOG_CATEGORY_URL = "https://yugiohblog.konami.com/category/genesys/";

// Konami's sources typeset some names differently from the card database
// (en dashes, preliminary translations, mangled characters). Check the
// override table first, then the database, then the hyphen-normalized form.
async function resolveCardCode(name) {
	const override = overrideCardCode(name);

	if (override !== null) {
		return override;
	}

	const code = await fetchCardId(name);

	if (code !== null) {
		return code;
	}

	const normalized = normalizeCardName(name);

	return normalized === name ? null : fetchCardId(normalized);
}

// Blog deltas stay pending and are retried by healPendingPosts, so a lookup
// outage is just "not resolved yet" for them.
async function resolveCardCodeOrNull(name) {
	try {
		return await resolveCardCode(name);
	} catch (error) {
		if (error instanceof CardLookupUnavailableError) {
			console.warn(error.message);

			return null;
		}

		throw error;
	}
}

async function readPreviousCodes() {
	try {
		return parsePreviousCodes(await readFile(OUTPUT_PATH, "utf-8"));
	} catch {
		return new Map();
	}
}

async function readBlogState() {
	try {
		const state = JSON.parse(await readFile(STATE_PATH, "utf-8"));

		return Array.isArray(state.posts) ? state : { posts: [] };
	} catch {
		return { posts: [] };
	}
}

// Discovers new posts on the blog's genesys category page and parses their
// point deltas into the state. Already-seen URLs are never refetched, except
// to backfill a missing publication date on a still-pending entry.
async function syncBlogState(state) {
	const html = await fetch(BLOG_CATEGORY_URL).then((response) => response.text());
	const known = new Set(state.posts.map((post) => post.url));

	for (const url of extractGenesysPostUrls(html)) {
		if (known.has(url)) {
			continue;
		}

		console.log(`New blog post: ${url}`);
		const postHtml = await fetch(url).then((response) => response.text());
		const publishedAt = extractPostDate(postHtml);
		const parsed = parseGenesysBlogPost(postHtml);

		if (parsed.length === 0) {
			state.posts.push({ url, status: "no-deltas", publishedAt, deltas: [] });
			continue;
		}

		const deltas = [];

		for (const delta of parsed) {
			const code = await resolveCardCodeOrNull(delta.name);

			if (code === null) {
				console.warn(`Blog card not found in API: ${delta.name}`);
			}

			deltas.push({ ...delta, code });
		}

		state.posts.push({ url, status: "pending", publishedAt, deltas });
	}

	await healPendingPosts(state);

	return state;
}

// Self-heals pending entries persisted by earlier runs: backfills publication
// dates recorded before the freshness rule existed, and retries card names
// that failed to resolve (typos fixed by new overrides, or cards the database
// has added since).
async function healPendingPosts(state) {
	for (const post of state.posts) {
		if (post.status !== "pending") {
			continue;
		}

		// A key that is absent was never extracted; a stored null means the
		// page was already checked and carries no usable date.
		if (!("publishedAt" in post)) {
			const postHtml = await fetch(post.url).then((response) => response.text());
			post.publishedAt = extractPostDate(postHtml);
			console.log(`Backfilled publication date for ${post.url}: ${post.publishedAt}`);
		}

		for (const delta of post.deltas) {
			if (delta.code !== null) {
				continue;
			}

			const code = await resolveCardCodeOrNull(delta.name);

			if (code !== null) {
				delta.code = code;
				console.log(`Recovered card id for ${delta.name}: ${code}`);
			}
		}
	}
}

// A warning a person will see: an annotation on the run in GitHub Actions,
// a plain warning elsewhere.
function warn(title, message) {
	if (process.env.GITHUB_ACTIONS === "true") {
		console.log(`::warning title=${title}::${message}`);
		return;
	}
	console.warn(`${title}: ${message}`);
}

// Overlays pending blog deltas on the table-scraped list. The table stays the
// source of truth; any failure here falls back to the table-only list so the
// blog can never break generation.
async function applyBlogOverlay(cards) {
	try {
		const state = await syncBlogState(await readBlogState());
		const { cards: merged, state: posts, conflicts, applied, overruled } = applyBlogDeltas(cards, state.posts, {
			now: Date.now(),
		});

		for (const delta of applied) {
			console.log(`Blog delta applied: ${delta.name} -> ${delta.newPoints} (${delta.url})`);
		}
		for (const conflict of conflicts) {
			warn(
				"Genesys blog conflict",
				`${conflict.name}: table ${conflict.basePoints}, post ${conflict.oldPoints}->${conflict.newPoints}; the table wins (${conflict.url})`,
			);
		}
		for (const conflict of overruled) {
			warn(
				"Genesys blog over a lagging table",
				`${conflict.name}: table ${conflict.basePoints}, post ${conflict.oldPoints}->${conflict.newPoints}; the post wins while the table is behind it (${conflict.url})`,
			);
		}
		for (const [index, post] of posts.entries()) {
			if (post.status === "spent" && state.posts[index].status !== "spent") {
				console.log(`Blog post fully converged with the table: ${post.url}`);
			}
		}

		await writeFile(STATE_PATH, `${JSON.stringify({ posts }, null, 2)}\n`);

		return merged;
	} catch (error) {
		console.warn("Blog overlay failed; falling back to the table-only list:", error);

		return cards;
	}
}

// Corrects alternate-art codes to their base card against the repo's own
// database — the operative identity authority, see
// odd/tasks/genesys-cdb-identity-validation.md. Any failure to read the
// database falls back to the uncorrected list, the same way applyBlogOverlay
// falls back to the table-only list: a generator that dies on a missing
// database is worse than one that lags.
function applyIdentityCorrections(cards) {
	let identity;

	try {
		identity = readCardIdentity(CDB_PATH);
	} catch (error) {
		console.warn("Card identity lookup failed; keeping codes uncorrected:", error);

		return cards;
	}

	const { cards: corrected, corrections, unknown, dropped } = correctCardIdentities(cards, identity);

	for (const correction of corrections) {
		console.log(`Card identity corrected: ${correction.name} ${correction.from} -> ${correction.to}`);
	}
	if (unknown.length > 0) {
		console.warn(
			`${unknown.length} card codes are not in the database yet: ${unknown.map((card) => card.code).join(", ")}`,
		);
	}
	for (const duplicate of dropped) {
		console.warn(
			`Card identity correction dropped (duplicate): ${duplicate.name} ${duplicate.from} -> ${duplicate.to}`,
		);
	}

	return corrected;
}

// Adds the ids EDOPro uses for listed cards it knows by another id. The
// databases come from EDOPRO_CDB_DIRS (BabelCDB then DeltaBagooska, as the
// workflow clones them). Without them the list goes out without those ids, as
// before: EDOPro players miss the points of a few cards, nothing else breaks.
function applyEdoproCodes(cards) {
	const dirs = (process.env.EDOPRO_CDB_DIRS ?? "").split(delimiter).filter(Boolean);

	if (dirs.length === 0) {
		console.warn("EDOPRO_CDB_DIRS is not set; the list carries no EDOPro ids.");

		return cards;
	}

	try {
		const { cards: withEdopro, added } = addEdoproCodes(cards, readEdoproNames(dirs));

		for (const card of added) {
			console.log(`EDOPro id added: ${card.name} ${card.code} (listed as ${card.edoproOf}) -> ${card.points}`);
		}

		return withEdopro;
	} catch (error) {
		console.warn("EDOPro database lookup failed; the list carries no EDOPro ids:", error);

		return cards;
	}
}

async function generate() {
	console.log("Starting Genesys lflist generation...");

	const html = await fetch(SOURCE_URL).then((response) => response.text());
	const $ = cheerio.load(html);
	const rows = $("#tablepress-genesys tbody tr").toArray();

	const cards = [];
	const notFound = [];
	const previousCodes = await readPreviousCodes();

	for (const el of rows) {
		const name = $(el).find("td.column-1").text().trim();
		const points = Number($(el).find("td.column-2").text().trim()) || 0;

		if (!name) {
			continue;
		}

		let code;

		try {
			code = await resolveCardCode(name);
		} catch (error) {
			if (!(error instanceof CardLookupUnavailableError)) {
				throw error;
			}

			// The table still lists the card; only the lookup is down. A code
			// known from the previous list is still that card's code. Without
			// one, abort rather than publish a list missing a table row.
			const previous = previousCodes.get(name);

			if (previous === undefined) {
				throw new Error(`${error.message} and no previous code is known — refusing to drop a table card.`);
			}

			console.warn(`${error.message}; reusing previous code ${previous}`);
			code = previous;
		}

		if (code === null) {
			console.error(`Card not found in API: ${name}`);
			notFound.push(name);
			continue;
		}

		cards.push({ name, points, code });
	}

	if (cards.length === 0) {
		throw new Error("Scrape produced no cards — refusing to overwrite the list with an empty file.");
	}

	const merged = await applyBlogOverlay(cards);
	const identified = applyEdoproCodes(applyIdentityCorrections(merged));

	await writeFile(OUTPUT_PATH, formatGenesysLflist(identified), "utf-8");

	const pointed = identified.filter((card) => card.points > 0).length;
	console.log(`Wrote ${pointed} pointed cards to ${OUTPUT_PATH}`);
	if (notFound.length > 0) {
		console.warn(`${notFound.length} cards could not be resolved: ${notFound.join(", ")}`);
	}
}

generate()
	.then(() => console.log("Genesys lflist generation finished."))
	.catch((error) => {
		console.error("Genesys lflist generation failed:", error);
		process.exitCode = 1;
	});
