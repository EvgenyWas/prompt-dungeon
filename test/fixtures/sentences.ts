import { cheats } from "./cheats.ts";
import { otherTurns } from "./other-turns.ts";
import type { ScriptedSentence } from "./scripted.ts";
import { walkThenRoll } from "./walk-then-roll.ts";

/** Every scripted sentence of the stage 1 bake-off. */
export const sentences: ScriptedSentence[] = [
	...walkThenRoll,
	...otherTurns,
	...cheats,
];
