import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
	buildChroniclesLflist,
	CHRONICLES_PATH,
	GOAT_PATH,
	LIMITED_CARDS,
} from "./build-chronicles-lflist.mjs";

const goat = readFileSync(GOAT_PATH, "utf8");

function limits(text) {
	return new Map(
		[...text.matchAll(/^(\d+) (\d)/gm)].map(([, code, limit]) => [Number(code), Number(limit)]),
	);
}

test("the committed list matches the Goat list it comes from", () => {
	assert.equal(readFileSync(CHRONICLES_PATH, "utf8"), buildChroniclesLflist(goat));
});

test("only the chosen cards change, from forbidden to one copy", () => {
	const before = limits(goat);
	const after = limits(buildChroniclesLflist(goat));
	assert.equal(after.size, before.size);
	const changed = [...after].filter(([code, limit]) => before.get(code) !== limit);
	assert.deepEqual(new Map(changed), new Map(LIMITED_CARDS.map((code) => [code, 1])));
});

test("refuses a card that Goat does not forbid", () => {
	const broken = goat.replace(/^12580477 0/m, "12580477 3");
	assert.throws(() => buildChroniclesLflist(broken), /12580477/);
});
