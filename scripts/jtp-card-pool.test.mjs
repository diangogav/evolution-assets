// The JTP lists are whitelists, and the JTP card databases are the card pool the
// client builds decks from. A card a list allows but its database lacks cannot be
// put in a deck: importing a deck with it fails. Every allowed card must exist in
// both languages.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";

const LISTS = ["lflist/jtp.lflist.conf", "lflist/jtp-advanced-marzo-2007.lflist.conf"];
const DATABASES = ["cdb/jtp.en.cdb", "cdb/jtp.es.cdb"];

function allowedIds(path) {
	return readFileSync(path, "utf8")
		.split("\n")
		.map((line) => line.trim().match(/^(\d+)\s+(\d+)/))
		.filter((match) => match && Number(match[2]) > 0)
		.map((match) => Number(match[1]));
}

function cardIds(path) {
	const db = new DatabaseSync(path, { readOnly: true });
	try {
		const rows = db.prepare("SELECT d.id FROM datas d JOIN texts t ON t.id = d.id").all();
		return new Set(rows.map((row) => row.id));
	} finally {
		db.close();
	}
}

for (const database of DATABASES) {
	const cards = cardIds(database);
	for (const list of LISTS) {
		test(`${database} has every card ${list} allows`, () => {
			const missing = allowedIds(list).filter((id) => !cards.has(id));
			assert.deepEqual(missing, []);
		});
	}
}
