import { exports } from "cloudflare:workers";
import { expect, test } from "vitest";

test("an unknown path gets 404 from the Worker", async () => {
	const response = await exports.default.fetch("https://example.com/unknown");
	expect(response.status).toBe(404);
});
