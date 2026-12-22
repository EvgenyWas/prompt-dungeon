/** The identifier of the player wherever an entity is named (ADR 0004). */
export const PLAYER_ID = "player";
/** The identifier of the room's exit as the target of a move (ADR 0004). */
export const EXIT_ID = "exit";

/** The characters of a room's layout rows (ADR 0008). */
export const TILE = { wall: "#", floor: ".", exit: "X" } as const;
/** One of the `TILE` characters. */
export type Tile = (typeof TILE)[keyof typeof TILE];

/**
 * What an item does (ADR 0004): using `heal` restores the player and using `harm` damages a
 * creature. Holding the `key` clears a lock; it cannot be used, given or destroyed. A `trinket`
 * cannot be used.
 */
export const ITEM_EFFECTS = ["heal", "harm", "key", "trinket"] as const;
/** One of `ITEM_EFFECTS`. */
export type ItemEffect = (typeof ITEM_EFFECTS)[number];

/** The names an `effect` action may use. An effect is only shown; it changes no state. */
export const VISUAL_EFFECTS = ["spark", "smoke", "flash", "shake"] as const;
