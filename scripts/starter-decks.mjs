/**
 * The starter decks: the templates of decks/starters.json, a short pick the web client offers
 * a player who has no deck yet. Each one names a template file and carries one line of text
 * per language. The first starter of a format is the recommended one.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const STARTERS_PATH = join(ROOT, "decks", "starters.json");
const LFLIST_DIR = join(ROOT, "lflist");

export const MAX_STARTERS_PER_FORMAT = 3;
export const MAX_BLURB_LENGTH = 60;
/** The points a deck may add up to under a list that gives its cards points. */
export const POINT_CAP = 100;

const FILENAME_RE = /^\[([^\]]+)\] (.+)\.ydk$/;

/** The starters as the index lists them. */
export function readStarters(path = STARTERS_PATH) {
	return JSON.parse(readFileSync(path, "utf8")).starters;
}

/** The ban list section a template file names: the text between the brackets. */
export function formatOf(filename) {
	return FILENAME_RE.exec(filename)?.[1] ?? null;
}

/** The cover passcode and the card lists of a .ydk text. */
export function parseYdk(text) {
	const deck = { cover: null, main: [], extra: [], side: [] };
	let zone = null;
	for (const raw of text.split("\n")) {
		const line = raw.trim();
		const cover = /^#cover\s+(\d+)$/i.exec(line);
		if (cover) deck.cover = Number(cover[1]);
		else if (/^#main\b/i.test(line)) zone = "main";
		else if (/^#extra\b/i.test(line)) zone = "extra";
		else if (/^!side\b/i.test(line)) zone = "side";
		else if (zone !== null && /^\d+$/.test(line)) deck[zone].push(Number(line));
	}
	return deck;
}

/**
 * Every section of a ban list text: its name, whether it is a whitelist, the copies it allows
 * per card and, in a points list, the points of each card. A card a whitelist does not name is
 * not allowed; elsewhere it is allowed at 3.
 */
export function parseSections(text) {
	const sections = [];
	let current = null;
	for (const raw of text.split("\n")) {
		const line = raw.trim();
		if (line.startsWith("!")) {
			current = { name: line.slice(1).trim(), whitelist: false, limits: new Map(), points: new Map() };
			sections.push(current);
		} else if (current !== null && line === "$whitelist") {
			current.whitelist = true;
		} else if (current !== null) {
			const entry = /^(\d+)\s+(-?\d+)(?:\s+(\d+))?/.exec(line);
			if (!entry) continue;
			current.limits.set(Number(entry[1]), Number(entry[2]));
			if (entry[3] !== undefined) current.points.set(Number(entry[1]), Number(entry[3]));
		}
	}
	return sections;
}

/** The section called `name` among the ban lists of lflist/, or null. */
export function findSection(name, dir = LFLIST_DIR) {
	for (const file of readdirSync(dir).filter((entry) => entry.endsWith(".lflist.conf")).sort()) {
		const section = parseSections(readFileSync(join(dir, file), "utf8")).find((entry) => entry.name === name);
		if (section) return section;
	}
	return null;
}

/** What stops `deck` from being legal under `section`; empty when it is legal. */
export function deckProblems(deck, section) {
	const problems = [];
	if (deck.main.length < 40 || deck.main.length > 60) problems.push(`main deck has ${deck.main.length} cards`);
	if (deck.extra.length > 15) problems.push(`extra deck has ${deck.extra.length} cards`);
	if (deck.side.length > 15) problems.push(`side deck has ${deck.side.length} cards`);
	const copies = new Map();
	for (const code of [...deck.main, ...deck.extra, ...deck.side]) copies.set(code, (copies.get(code) ?? 0) + 1);
	for (const [code, count] of copies) {
		const limit = Math.min(3, section.limits.get(code) ?? (section.whitelist ? 0 : 3));
		if (count > limit) problems.push(`card ${code}: ${count} copies, ${limit} allowed`);
	}
	let points = 0;
	for (const [code, count] of copies) points += (section.points.get(code) ?? 0) * count;
	if (points > POINT_CAP) problems.push(`deck adds up to ${points} points, ${POINT_CAP} allowed`);
	return problems;
}
