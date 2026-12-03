import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
	buildNameIndex,
	collectBannedCards,
	entrySignature,
	formatMdLflist,
	listNameFor,
	resolveCards,
} from "./md-lflist.mjs";

describe("collectBannedCards", () => {
	it("keeps one entry per name and maps each status to its copies", () => {
		const cards = collectBannedCards([
			{ name: "Called by the Grave", banStatus: "Forbidden" },
			{ name: "Droll & Lock Bird", banStatus: "Limited 2" },
			{ name: "Droll & Lock Bird", banStatus: "Limited 2" },
			{ name: "Maxx \"C\"", banStatus: "Limited 1" },
			{ name: "Ash Blossom & Joyous Spring", banStatus: null },
		]);

		assert.deepEqual(cards, [
			{ name: "Called by the Grave", limit: 0 },
			{ name: "Droll & Lock Bird", limit: 2 },
			{ name: "Maxx \"C\"", limit: 1 },
		]);
	});
});

describe("buildNameIndex and resolveCards", () => {
	const index = buildNameIndex([
		{ id: 89631140, name: "Blue-Eyes White Dragon", alias: 0, aliasName: null },
		{ id: 89631141, name: "Blue-Eyes White Dragon", alias: 89631140, aliasName: "Blue-Eyes White Dragon" },
		{ id: 23434538, name: "Maxx \"C\"", alias: 0, aliasName: null },
		{ id: 32061192, name: "Maliss <P> Dormouse", alias: 0, aliasName: null },
	]);

	it("prefers the base printing over an alternate art, whatever the row order", () => {
		const reversed = buildNameIndex([
			{ id: 89631141, name: "Blue-Eyes White Dragon", alias: 89631140, aliasName: "Blue-Eyes White Dragon" },
			{ id: 89631140, name: "Blue-Eyes White Dragon", alias: 0, aliasName: null },
		]);

		assert.equal(index.get("blue-eyes white dragon"), 89631140);
		assert.equal(reversed.get("blue-eyes white dragon"), 89631140);
	});

	it("matches typographic variants and reports names it cannot resolve", () => {
		const { entries, unresolved } = resolveCards(
			[
				{ name: "Maxx “C”", limit: 1 },
				{ name: "Maliss P Dormouse", limit: 0 },
				{ name: "Unknown Card", limit: 0 },
			],
			index,
		);

		assert.deepEqual(entries, [
			{ code: 23434538, limit: 1, name: "Maxx “C”" },
			{ code: 32061192, limit: 0, name: "Maliss P Dormouse" },
		]);
		assert.deepEqual(unresolved, ["Unknown Card"]);
	});
});

describe("formatMdLflist", () => {
	it("writes the declaration and one sorted section per status", () => {
		const text = formatMdLflist(
			[
				{ code: 2, limit: 1, name: "Zeta" },
				{ code: 1, limit: 0, name: "Beta" },
				{ code: 3, limit: 1, name: "Alpha" },
			],
			"2026.12 MD",
		);

		assert.equal(
			text,
			[
				"#[2026.12 MD] generated from masterduelmeta.com",
				"!2026.12 MD",
				"#Forbidden MD",
				"1 0 --Beta",
				"#Limited MD",
				"3 1 --Alpha",
				"2 1 --Zeta",
				"",
			].join("\n"),
		);
	});
});

describe("entrySignature", () => {
	it("compares entries only, so a new header alone is no change", () => {
		const a = "!2026.11 MD\n#Forbidden MD\n01845204 0 --Instant Fusion\n";
		const b = "#[x]\n!2026.12 MD\n1845204 0 --Instant Fusion (renamed)\n";

		assert.equal(entrySignature(a), entrySignature(b));
		assert.notEqual(entrySignature(a), entrySignature("!x\n1845204 1 --Instant Fusion\n"));
	});
});

describe("listNameFor", () => {
	it("names the list after the UTC month", () => {
		assert.equal(listNameFor(new Date("2026-12-03T20:00:00Z")), "2026.12 MD");
	});
});
