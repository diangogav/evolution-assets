// Adds or refreshes the hand-maintained repo assets (edison/jtp lflists and the
// pre-errata overlay cdbs) in version-manifest.json without clobbering the
// entries written by the other workflows (cdb mirror, prerelease, genesys).
//
// These files are edited by regular commits, not by a scheduled mirror, so no
// other workflow ever hashed them into the manifest. The game client can only
// detect updates for GitHub-hosted assets through this manifest
// (raw.githubusercontent.com exposes no CORS-readable validators), so an asset
// missing here is frozen forever on existing installs.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import {
	contentSignature,
	gitCommitInfo,
	sha256File,
	upsertAsset,
} from "./build-version-manifest.mjs";

const MANIFEST_PATH = "version-manifest.json";

// Keys match the client's ResourceId strings (evolution-card-game
// sources.config.ts); paths are the exact repo paths the client downloads, so
// its ManifestProbe can match entries by path. Most are served raw (no .gz),
// so the published sha256 is the hash of the file itself. An asset served as
// gzip names the uncompressed file in `raw`: the hash is taken over that one,
// because the client hashes the bytes it has after decompressing.
export const REPO_ASSETS = [
	{ id: "lflist:evolution:chronicles", path: "lflist/chronicles.lflist.conf" },
	{ id: "lflist:evolution:edison", path: "lflist/edison.lflist.conf" },
	{ id: "lflist:evolution:goat", path: "lflist/goat.lflist.conf" },
	{ id: "lflist:evolution:jtp", path: "lflist/jtp.lflist.conf" },
	{ id: "lflist:evolution:jtp-adv-2007-03", path: "lflist/jtp-advanced-marzo-2007.lflist.conf" },
	// ProjectIgnis' Speed Duel list, copied as published: a whitelist that also
	// names the Skill Cards. The client reads it to build and check Speed Duel
	// decks; rooms run by the EDOPro core announce the same list by its hash.
	{ id: "lflist:evolution:speed", path: "lflist/speed.lflist.conf" },
	// Bridge for a TCG list the YGOPro database has not shipped yet; removed
	// once check-tcg-bridge.mjs reports that MoeCube carries it.
	{ id: "lflist:evolution:tcg", path: "lflist/tcg.lflist.conf" },
	// Unlike the others this one is refreshed by the daily Rush mirror, not by
	// hand. It is listed here so a hand edit still lands, but the mirror cannot
	// rely on repo-assets-manifest.yml's `paths:` filter to pick its push up:
	// GitHub never triggers a workflow from a push made with GITHUB_TOKEN, so
	// that filter has never once fired for this file. mirror-rush-pack.yml runs
	// this script itself, in the same run that moves the file.
	{ id: "lflist:evolution:rush", path: "rush/lflist.conf" },
	{ id: "cdb:pre-errata:en", path: "cdb/pre-errata.en.cdb" },
	{ id: "cdb:pre-errata:es", path: "cdb/pre-errata.es.cdb" },
	// Prompt strings for rooms run by the EDOPro core: the card prompts
	// (build-edopro-prompts.mjs) and EDOPro's own strings.conf, copied from
	// ProjectIgnis/Distribution (config/strings.conf and its Español copy).
	// Refreshed by the daily mirror-edopro-prompts.yml, which runs this script
	// itself for the reason given for the Rush list above.
	{ id: "edopro:prompts", raw: "edopro/prompts.cdb", path: "edopro/prompts.cdb.gz" },
	// The cards of the EDOPro databases the client's base one lacks
	// (build-edopro-cards.mjs), refreshed by the same workflow.
	{ id: "edopro:cards", raw: "edopro/cards.cdb", path: "edopro/cards.cdb.gz" },
	// The EDOPro code of each unreleased card of the YGOPro pool
	// (build-edopro-prerelease-ids.mjs). The server reads it to seat a deck
	// built against that pool in a room run by the EDOPro core.
	{ id: "edopro:prerelease-ids", path: "edopro/prerelease-ids.json" },
	// The other direction, for the client: the code of its own pool for each
	// code only EDOPro uses (build-edopro-deck-ids.mjs). It converts a deck
	// built in EDOPro with it.
	{ id: "edopro:deck-ids", path: "edopro/deck-ids.json" },
	{ id: "edopro:strings:en", path: "edopro/strings.en.conf" },
	{ id: "edopro:strings:es", path: "edopro/strings.es.conf" },
];

function main() {
	const now = new Date().toISOString();
	const manifest = existsSync(MANIFEST_PATH)
		? JSON.parse(readFileSync(MANIFEST_PATH, "utf8"))
		: { schemaVersion: 1, generatedAt: now, assets: {} };

	let updated = { ...manifest, generatedAt: now };
	for (const asset of REPO_ASSETS) {
		const hashed = asset.raw ?? asset.path;
		for (const file of new Set([asset.path, hashed])) {
			// A missing file means a rename this script was not updated for — fail
			// loudly instead of silently dropping the asset from freshness checks.
			if (!existsSync(file)) throw new Error(`asset file not found: ${file} (${asset.id})`);
		}
		const commit = gitCommitInfo(hashed);
		updated = upsertAsset(updated, asset.id, {
			path: asset.path,
			sha256: sha256File(hashed),
			bytes: readFileSync(hashed).length,
			upstreamUrl: null,
			upstreamLastModified: null,
			mirroredAt: now,
			commitSha: commit.commitSha,
			commitDate: commit.commitDate,
		});
	}

	if (existsSync(MANIFEST_PATH) && contentSignature(manifest) === contentSignature(updated)) {
		console.log("repo assets unchanged — not rewriting version-manifest.json");
		return;
	}

	writeFileSync(MANIFEST_PATH, `${JSON.stringify(updated, null, 2)}\n`);
	console.log(`Updated ${REPO_ASSETS.length} repo asset entries in ${MANIFEST_PATH}`);
}

if (process.argv[1]?.endsWith("update-repo-assets-manifest.mjs")) {
	main();
}
