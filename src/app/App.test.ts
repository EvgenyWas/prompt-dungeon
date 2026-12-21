import { expect, test } from "vitest";

import { App } from "./App.tsx";

test("App renders the game title", () => {
	expect(App()).toMatchObject({
		type: "h1",
		props: { children: "The Unreliable Dungeon Master" },
	});
});
