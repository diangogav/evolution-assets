// EDOPro reads the Genesys list by card id, and its card databases (Project
// Ignis BabelCDB + DeltaBagooska) do not always use the id the list resolves:
// a card that shipped in a prerelease keeps its temporary id there until Ignis
// moves it to the official one, and the other way round. A listed id EDOPro
// does not know leaves the card without points in EDOPro, so the list also
// carries the id EDOPro uses for that card, with the same points.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Rush and skill cards are other games; unofficial and Goat entries are copies
// of other cards that share their names.
const SKIPPED_DATABASES = ["rush", "skills", "unofficial", "goat"];

/** Same card name, whatever the dashes, quotes and spacing. */
export function normalizeName(name) {
	return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Reads the card names of every EDOPro database in the given directories.
 * Throws when a directory is missing or a database cannot be read — the caller
 * decides the fallback.
 *
 * @param {string[]} dirs
 * @returns {Map<number, string>} card id → name
 */
export function readEdoproNames(dirs) {
	const names = new Map();

	for (const dir of dirs) {
		if (!existsSync(dir)) {
			throw new Error(`EDOPro database directory not found: ${dir}`);
		}

		const databases = readdirSync(dir).filter(
			(file) => file.endsWith(".cdb") && !SKIPPED_DATABASES.some((skip) => file.toLowerCase().includes(skip)),
		);

		for (const database of databases) {
			const output = execFileSync("sqlite3", ["-separator", "\t", join(dir, database), "SELECT id, name FROM texts;"], {
				encoding: "utf8",
				maxBuffer: 256 * 1024 * 1024,
			});

			for (const line of output.split("\n")) {
				const tab = line.indexOf("\t");

				if (tab > 0) {
					names.set(Number(line.slice(0, tab)), line.slice(tab + 1));
				}
			}
		}
	}

	return names;
}

/**
 * Adds, for each pointed card whose id EDOPro does not know, the ids EDOPro
 * has for a card of the same name, with the same points. Each added card
 * carries `edoproOf`: the listed id it stands for. Pure.
 *
 * @param {Array<{ name: string, points: number, code: number }>} cards
 * @param {Map<number, string>} edoproNames card id → name, from `readEdoproNames`
 * @returns {{ cards: Array<object>, added: Array<{ name: string, code: number, edoproOf: number, points: number }> }}
 */
export function addEdoproCodes(cards, edoproNames) {
	const listed = new Set(cards.map((card) => card.code));
	const idsByName = new Map();

	for (const [id, name] of edoproNames) {
		const key = normalizeName(name);
		const ids = idsByName.get(key) ?? [];
		ids.push(id);
		idsByName.set(key, ids);
	}

	const added = [];

	for (const card of cards) {
		if (card.points <= 0 || edoproNames.has(card.code)) {
			continue;
		}

		for (const id of idsByName.get(normalizeName(card.name)) ?? []) {
			if (listed.has(id)) {
				continue;
			}

			listed.add(id);
			added.push({ name: card.name, points: card.points, code: id, edoproOf: card.code });
		}
	}

	return { cards: [...cards, ...added], added };
}
