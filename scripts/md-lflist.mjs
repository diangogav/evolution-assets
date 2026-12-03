// Pure helpers for the Master Duel ban list. The list comes from the
// masterduelmeta.com card API by card name; the repo's card database turns
// each name into the passcode the duel server checks decks against.

/** masterduelmeta `banStatus` → copies allowed. */
export const BAN_STATUS_LIMITS = Object.freeze({
	Forbidden: 0,
	"Limited 1": 1,
	"Limited 2": 2,
});

const SECTIONS = [
	[0, "#Forbidden MD"],
	[1, "#Limited MD"],
	[2, "#Semi-Limited MD"],
];

/**
 * Card names in a ban list, once each. The API lists an alternate-art printing
 * as a second row with the same name; the first status seen wins.
 *
 * @param {Array<{ name: string, banStatus: string }>} rows
 * @returns {Array<{ name: string, limit: number }>}
 */
export function collectBannedCards(rows) {
	const byName = new Map();

	for (const row of rows) {
		const limit = BAN_STATUS_LIMITS[row.banStatus];

		if (limit === undefined || typeof row.name !== "string" || byName.has(row.name)) {
			continue;
		}

		byName.set(row.name, limit);
	}

	return [...byName].map(([name, limit]) => ({ name, limit }));
}

/**
 * Lower-case, straight quotes, plain hyphens and no angle brackets, so the
 * variants of a name meet: masterduelmeta writes "Maliss P Dormouse" for the
 * database's "Maliss <P> Dormouse".
 */
export function nameKey(name) {
	return name
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[\u201C\u201D]/g, '"')
		.replace(/[\u2010-\u2015]/g, "-")
		.replace(/[<>]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Name → passcode from card database rows. A row aliased to a card of the same
 * name is alternate art and never wins over the base printing.
 *
 * @param {Array<{ id: number, name: string, alias: number, aliasName: string | null }>} rows
 * @returns {Map<string, number>}
 */
export function buildNameIndex(rows) {
	const index = new Map();
	const isAltArt = (row) => row.alias !== 0 && row.aliasName === row.name;

	for (const row of rows) {
		const key = nameKey(row.name);
		const current = index.get(key);

		if (current === undefined || (current.altArt && !isAltArt(row))) {
			index.set(key, { id: row.id, altArt: isAltArt(row) });
		}
	}

	return new Map([...index].map(([key, value]) => [key, value.id]));
}

/**
 * @param {Array<{ name: string, limit: number }>} cards
 * @param {Map<string, number>} index
 * @returns {{ entries: Array<{ code: number, limit: number, name: string }>, unresolved: string[] }}
 */
export function resolveCards(cards, index) {
	const entries = [];
	const unresolved = [];

	for (const card of cards) {
		const code = index.get(nameKey(card.name));

		if (code === undefined) {
			unresolved.push(card.name);
		} else {
			entries.push({ code, limit: card.limit, name: card.name });
		}
	}

	return { entries, unresolved };
}

/** The entries of a list as comparable `code limit` lines, ignoring headers and names. */
export function entrySignature(text) {
	return text
		.split("\n")
		.map((line) => line.match(/^(\d+)\s+(\d+)/))
		.filter((match) => match !== null)
		.map((match) => `${Number(match[1])} ${match[2]}`)
		.sort()
		.join("\n");
}

/**
 * Renders the list as a YGOPro lflist.conf: the `!<name>` declaration, then
 * one section per status, each sorted by name.
 *
 * @param {Array<{ code: number, limit: number, name: string }>} entries
 * @param {string} listName e.g. "2026.12 MD"
 */
export function formatMdLflist(entries, listName) {
	const lines = [`#[${listName}] generated from masterduelmeta.com`, `!${listName}`];

	for (const [limit, heading] of SECTIONS) {
		const section = entries
			.filter((entry) => entry.limit === limit)
			.sort((a, b) => a.name.localeCompare(b.name, "en"));

		if (section.length === 0) {
			continue;
		}

		lines.push(heading, ...section.map((entry) => `${entry.code} ${entry.limit} --${entry.name}`));
	}

	return `${lines.join("\n")}\n`;
}

/** "2026.12 MD" for a date in December 2026 (UTC). */
export function listNameFor(date) {
	const month = String(date.getUTCMonth() + 1).padStart(2, "0");

	return `${date.getUTCFullYear()}.${month} MD`;
}
