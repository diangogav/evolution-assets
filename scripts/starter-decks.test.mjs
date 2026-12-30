import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { listTemplates } from "./build-deck-index.mjs";
import {
	deckProblems,
	findSection,
	formatOf,
	MAX_BLURB_LENGTH,
	MAX_STARTERS_PER_FORMAT,
	parseSections,
	parseYdk,
	readStarters,
} from "./starter-decks.mjs";

const DECKS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "decks");
const starters = readStarters();

function deckOf(file) {
	return parseYdk(readFileSync(join(DECKS_DIR, file), "utf8"));
}

test("every starter is a template of decks/, listed once", () => {
	const templates = new Set(listTemplates());
	const files = starters.map((starter) => starter.file);
	assert.deepEqual(files.filter((file) => !templates.has(file)), []);
	assert.equal(new Set(files).size, files.length);
});

test(`no format has more than ${MAX_STARTERS_PER_FORMAT} starters`, () => {
	const counts = new Map();
	for (const { file } of starters) counts.set(formatOf(file), (counts.get(formatOf(file)) ?? 0) + 1);
	assert.deepEqual([...counts].filter(([, count]) => count > MAX_STARTERS_PER_FORMAT), []);
});

test(`every starter has a blurb per language of at most ${MAX_BLURB_LENGTH} characters`, () => {
	for (const { file, blurb } of starters) {
		for (const language of ["en", "es"]) {
			const text = blurb?.[language];
			assert.equal(typeof text, "string", `${file}: no ${language} blurb`);
			assert.ok(text.trim() !== "" && text.length <= MAX_BLURB_LENGTH, `${file}: ${language} blurb has ${text.length} characters`);
		}
	}
});

test("every starter names its cover card", () => {
	assert.deepEqual(starters.map((starter) => starter.file).filter((file) => deckOf(file).cover === null), []);
});

test("every starter is legal under the ban list section its file names", () => {
	for (const { file } of starters) {
		const section = findSection(formatOf(file));
		assert.ok(section, `${file}: no ban list has the section "${formatOf(file)}"`);
		assert.deepEqual(deckProblems(deckOf(file), section), [], file);
	}
});

test("a .ydk text gives its cover and its three card lists", () => {
	const deck = parseYdk("#created by someone\n#cover 46986414\n#main\n46986414\n46986414\n#extra\n1546123\n!side\n5318639\n");
	assert.deepEqual(deck, { cover: 46986414, main: [46986414, 46986414], extra: [1546123], side: [5318639] });
});

test("a whitelist refuses a card it does not name, another list allows it at 3", () => {
	const [open, closed] = parseSections("!Open\n1 0 -- forbidden\n2 1\n!Closed\n$whitelist\n2 1\n3 3\n");
	const deck = { main: [...Array(37).fill(3), 2, 2, 9], extra: [1], side: [] };
	assert.deepEqual(deckProblems(deck, open), ["card 3: 37 copies, 3 allowed", "card 2: 2 copies, 1 allowed", "card 1: 1 copies, 0 allowed"]);
	assert.deepEqual(deckProblems(deck, closed), [
		"card 3: 37 copies, 3 allowed",
		"card 2: 2 copies, 1 allowed",
		"card 9: 1 copies, 0 allowed",
		"card 1: 1 copies, 0 allowed",
	]);
});

test("a deck outside the size limits is reported", () => {
	const section = parseSections("!Any\n")[0];
	const deck = { main: [1, 2, 3], extra: Array.from({ length: 16 }, (_, i) => 100 + i), side: [] };
	assert.deepEqual(deckProblems(deck, section), ["main deck has 3 cards", "extra deck has 16 cards"]);
});

test("a deck over the point cap of a points list is reported", () => {
	const section = parseSections("!Points\n1 3 60 --costly\n2 3 20\n3 3 0\n")[0];
	const filler = Array.from({ length: 37 }, (_, i) => 100 + i);
	assert.deepEqual(deckProblems({ main: [1, 2, 2, ...filler], extra: [], side: [] }, section), []);
	assert.deepEqual(deckProblems({ main: [1, 2, 2, ...filler], extra: [], side: [2] }, section), ["deck adds up to 120 points, 100 allowed"]);
});
