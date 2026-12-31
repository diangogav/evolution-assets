import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const CATALOG = join(dirname(fileURLToPath(import.meta.url)), "..", "bots", "catalog.json");
const { version, bots } = JSON.parse(readFileSync(CATALOG, "utf8"));

const FORMATS = new Set(["tcg", "jtp", "edison", "genesys", "goat", "chronicles"]);
const FIELDS = ["archetype", "deck", "format", "id", "listed", "looks", "name", "queue"];

/** The folder of the cosmetics bucket each slot of a look takes its asset from. */
const SLOT_FOLDERS = { avatar: "avatars", playmat: "playmats", sleeve: "sleeves", lane: "lanes", ambience: "ambience" };

/** The duel server caps a bot's id so `<format>,ai#<id>` fits the join string. */
const MAX_ID_LENGTH = 13;
/** A player name travels in a 20-unit field of the duel protocol. */
const MAX_NAME_LENGTH = 20;

test("the catalog is version 1 and lists bots", () => {
	assert.equal(version, 1);
	assert.ok(bots.length > 0);
});

test("every bot has exactly the catalog fields, and difficulty only when it is known", () => {
	for (const bot of bots) {
		const { difficulty, ...rest } = bot;
		assert.deepEqual(Object.keys(rest).sort(), FIELDS, bot.id);
		if (difficulty !== undefined) {
			assert.ok([1, 2, 3].includes(difficulty), `${bot.id}: difficulty ${difficulty}`);
		}
	}
});

test("ids are unique and fit the join string", () => {
	const ids = bots.map((bot) => bot.id);
	assert.equal(new Set(ids).size, ids.length);
	for (const id of ids) {
		assert.match(id, /^[A-Za-z][A-Za-z ]*[A-Za-z]$/, id);
		assert.ok(id.length <= MAX_ID_LENGTH, `${id} is longer than ${MAX_ID_LENGTH}`);
	}
});

test("names have both languages and the English one fits the player name field", () => {
	for (const bot of bots) {
		assert.deepEqual(Object.keys(bot.name).sort(), ["en", "es"], bot.id);
		assert.ok(bot.name.en.trim() && bot.name.es.trim(), bot.id);
		assert.ok(bot.name.en.length <= MAX_NAME_LENGTH, `${bot.id}: "${bot.name.en}" is longer than ${MAX_NAME_LENGTH}`);
	}
});

test("no two bots of a format share an English name", () => {
	const seen = new Map();
	for (const bot of bots) {
		const key = `${bot.format}/${bot.name.en}`;
		assert.ok(!seen.has(key), `${bot.id} and ${seen.get(key)} are both "${bot.name.en}" in ${bot.format}`);
		seen.set(key, bot.id);
	}
});

test("archetypes are lower-case slugs", () => {
	for (const bot of bots) {
		assert.match(bot.archetype, /^[a-z]+(-[a-z]+)*$/, bot.id);
	}
});

test("formats and flags come from the known sets", () => {
	for (const bot of bots) {
		assert.ok(FORMATS.has(bot.format), `${bot.id}: format ${bot.format}`);
		assert.equal(typeof bot.queue, "boolean", bot.id);
		assert.equal(typeof bot.listed, "boolean", bot.id);
		assert.match(bot.deck, /^[A-Za-z0-9]+$/, bot.id);
	}
});

test("a queue bot plays a format that has a ranked queue", () => {
	for (const bot of bots.filter((entry) => entry.queue)) {
		assert.notEqual(bot.format, "chronicles", bot.id);
	}
});

test("every bot has a default look, and looks are named in lower case", () => {
	for (const bot of bots) {
		assert.ok(Object.hasOwn(bot.looks, "default"), bot.id);
		for (const look of Object.keys(bot.looks)) {
			assert.match(look, /^[a-z]+(-[a-z0-9]+)*$/, `${bot.id}: look ${look}`);
		}
	}
});

test("a look holds only a name and cosmetics of the right folder", () => {
	for (const bot of bots) {
		for (const [key, look] of Object.entries(bot.looks)) {
			for (const [slot, value] of Object.entries(look)) {
				if (slot === "name") continue;
				const folder = SLOT_FOLDERS[slot];
				assert.ok(folder, `${bot.id}/${key}: unknown slot ${slot}`);
				assert.match(value, new RegExp(`^${folder}/[a-z0-9-]+/$`), `${bot.id}/${key}/${slot}`);
			}
		}
	}
});

test("a look's name has both languages and fits the player name field", () => {
	for (const bot of bots) {
		for (const [key, look] of Object.entries(bot.looks)) {
			if (!look.name) continue;
			assert.deepEqual(Object.keys(look.name).sort(), ["en", "es"], `${bot.id}/${key}`);
			assert.ok(look.name.en.length <= MAX_NAME_LENGTH, `${bot.id}/${key}: "${look.name.en}"`);
		}
	}
});
