import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { App } from "./App.tsx";

afterEach(cleanup);

test("App renders the game title", () => {
	render(<App />);
	expect(
		screen.getByRole("heading", { name: "The Unreliable Dungeon Master" }),
	).toBeTruthy();
});
