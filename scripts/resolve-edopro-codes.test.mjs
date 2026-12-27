import assert from "node:assert/strict";
import { test } from "node:test";

import { formatGenesysLflist } from "./format-genesys-lflist.mjs";
import { parsePreviousCodes } from "./resolve-card-code.mjs";
import { addEdoproCodes, normalizeName } from "./resolve-edopro-codes.mjs";

const EDOPRO = new Map([
	[101402094, "Angelechy Opposition"],
	[22984000, "Mercurium the Living Quicksilver"],
	[28904860, "Angelechy Bastion"],
	[64049762, "Blitzclique – Breakaway"],
]);

test("adds the prerelease id EDOPro has for a card listed by its official id", () => {
	const { cards, added } = addEdoproCodes([{ name: "Angelechy Opposition", points: 11, code: 86457955 }], EDOPRO);
	assert.deepEqual(added, [{ name: "Angelechy Opposition", points: 11, code: 101402094, edoproOf: 86457955 }]);
	assert.equal(cards.length, 2);
});

test("adds the official id EDOPro has for a card listed by its prerelease id", () => {
	const { added } = addEdoproCodes([{ name: "Mercurium the Living Quicksilver", points: 10, code: 101303084 }], EDOPRO);
	assert.deepEqual(added.map((card) => card.code), [22984000]);
});

test("adds nothing for a card EDOPro knows by the listed id, or a card without points", () => {
	const { added } = addEdoproCodes(
		[
			{ name: "Angelechy Bastion", points: 11, code: 28904860 },
			{ name: "Angelechy Opposition", points: 0, code: 86457955 },
		],
		EDOPRO,
	);
	assert.deepEqual(added, []);
});

test("matches names across dashes and never repeats a listed id", () => {
	assert.equal(normalizeName("Blitzclique - Breakaway"), normalizeName("Blitzclique – Breakaway"));
	const { added } = addEdoproCodes(
		[
			{ name: "Blitzclique - Breakaway", points: 7, code: 1 },
			{ name: "Blitzclique - Breakaway", points: 7, code: 64049762 },
		],
		EDOPRO,
	);
	assert.deepEqual(added, []);
});

test("writes the EDOPro id with the listed id it stands for, and keeps it out of the previous codes", () => {
	const { cards } = addEdoproCodes([{ name: "Angelechy Opposition", points: 11, code: 86457955 }], EDOPRO);
	const text = formatGenesysLflist(cards);
	assert.match(text, /^86457955 3 11 --Angelechy Opposition$/m);
	assert.match(text, /^101402094 3 11 --Angelechy Opposition \| edopro 86457955$/m);
	assert.equal(parsePreviousCodes(text).get("Angelechy Opposition"), 86457955);
});
