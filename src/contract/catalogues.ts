/** The identifier of the player wherever an entity is named (ADR 0004). */
export const PLAYER_ID = "player";
/** The identifier of the room's exit as the target of a move (ADR 0004). */
export const EXIT_ID = "exit";

/** The characters of a room's layout rows (ADR 0008). */
export const TILE = { wall: "#", floor: ".", exit: "X" } as const;
/**
 * One layout row. The brand stops a hand-written string from being used as a row, so code builds
 * rows with `tileRow`.
 */
export type TileRow = string & { readonly __brand: "TileRow" };
/** The row holding these tiles, in order from the west. */
export const tileRow = (tiles: (typeof TILE)[keyof typeof TILE][]) =>
	tiles.join("") as TileRow;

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

/** The sprites a creature in a room manifest may name (ADR 0016). Catalogues only grow. */
export const CREATURE_SPRITES = [
	"goblin",
	"skeleton",
	"rat",
	"bat",
	"spider",
	"slime",
	"orc",
	"ghost",
	"wizard",
] as const;

/** The sprites an item in a room manifest may name; no identifier is also a creature sprite. */
export const ITEM_SPRITES = [
	"potion",
	"dagger",
	"key",
	"scroll",
	"bread",
	"torch",
	"gem",
	"bone",
	"mushroom",
] as const;

/** The hazards a room manifest may name. */
export const HAZARDS = ["spikes", "fire", "acid"] as const;
