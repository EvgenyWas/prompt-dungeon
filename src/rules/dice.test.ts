import { describe, expect, test } from "vitest";

import { below, draw, rollD20, streamKey } from "#rules/dice.ts";

const zero = "0000000000000000";

describe("SplitMix64 draws", () => {
	test("match the ADR 0021 test vector for key 0", () => {
		expect([draw(zero, 0), draw(zero, 1), draw(zero, 2)]).toEqual([
			0xe220a8397b1dcdafn,
			0x6e789e6aa1b965f4n,
			0x06c45d188009454fn,
		]);
	});

	test("stay within 64 bits for the largest key", () => {
		const value = draw("ffffffffffffffff", 1_000_000);

		expect(value).toBeGreaterThanOrEqual(0n);
		expect(value).toBeLessThan(1n << 64n);
	});

	test("derive a stream key as 16 lowercase hexadecimal digits", () => {
		expect(streamKey(zero, 2)).toBe("06c45d188009454f");
		expect(streamKey(zero, 0)).toBe("e220a8397b1dcdaf");
	});
});

describe("the dice stream", () => {
	test("gives the same rolls for the same key and counter", () => {
		const rolls = (counter: number) => {
			let stream = { key: "0123456789abcdef", counter };
			return Array.from({ length: 50 }, () => {
				const roll = rollD20(stream);
				stream = roll.stream;
				return roll.d20;
			});
		};

		expect(rolls(0)).toEqual(rolls(0));
		expect(rolls(0).slice(10)).toEqual(rolls(10).slice(0, 40));
	});

	test("rolls d20 as below(20) + 1 on the next draw and advances the counter by one", () => {
		const roll = rollD20({ key: zero, counter: 0 });

		expect(roll.d20).toBe(Number(0xe220a8397b1dcdafn % 20n) + 1);
		expect(roll.stream).toEqual({ key: zero, counter: 1 });
	});

	test("rolls every face from 1 to 20 and nothing else", () => {
		const faces = new Set<number>();
		let stream = { key: zero, counter: 0 };
		for (let i = 0; i < 2_000; i += 1) {
			const roll = rollD20(stream);
			stream = roll.stream;
			faces.add(roll.d20);
		}

		expect([...faces].sort((a, b) => a - b)).toEqual(
			Array.from({ length: 20 }, (_, i) => i + 1),
		);
	});

	test("below() rejects a draw in the biased top range and consumes it", () => {
		const k = 3 * 2 ** 51;
		const limit = (1n << 64n) - ((1n << 64n) % BigInt(k));
		const key = "0123456789abcdef";
		let counter = 0;
		while (draw(key, counter) < limit) counter += 1;

		const result = below({ key, counter }, k);

		expect(result.stream.counter).toBeGreaterThan(counter + 1);
		expect(result.value).toBe(
			Number(draw(key, result.stream.counter - 1) % BigInt(k)),
		);
	});
});
