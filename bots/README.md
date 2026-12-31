# Bot catalog

`catalog.json` is the one list of the duel bots. Add a bot here; do not keep a second list by hand.

| Field | Meaning |
|---|---|
| `id` | The bot's fixed identifier, used in join commands (`gt,ai#AdvFenn`) and stored by events. Unique, at most 13 characters, never changed and never shown. |
| `name` | What a player sees, in English and Spanish. The English one is the in-duel player name, so it has at most 20 characters. A bot is named after its deck's archetype; a Chronicles rival is named after its boss. |
| `archetype` | The deck's kind, as a lower-case slug. Several bots can share one. |
| `deck` | The WindBot deck the bot plays (`AI_<deck>.ydk`). |
| `format` | The format the deck is legal in. |
| `difficulty` | How hard the bot is, from 1 to 3, on the scale of the AI duel screen. Left out when it was never measured. |
| `queue` | Whether the bot can fill a ranked queue of its format. |
| `listed` | Whether the bot is in the general pool of AI rivals. |
| `looks` | Named appearances. `default` is what the bot wears anywhere; an event adds its own (`advent-2026`) with the character's `name` and one cosmetic per slot (`avatar`, `playmat`, `sleeve`, `lane`, `ambience`), each an asset reference of the cosmetics bucket. |

No two bots of a format share an English name, so a name and a format identify one bot.

`scripts/bot-catalog.test.mjs` enforces these rules (`npm test`).
