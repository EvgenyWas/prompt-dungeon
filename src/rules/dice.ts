const GAMMA = 0x9e3779b97f4a7c15n;
const TWO_POW_64 = 1n << 64n;

/** A stream of draws: a 16-digit lowercase hexadecimal key and the index of its next unused draw. */
export type DiceStream = { key: string; counter: number };

const u64 = (value: bigint) => BigInt.asUintN(64, value);

const mix64 = (value: bigint) => {
	let z = u64(value);
	z = u64((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
	z = u64((z ^ (z >> 27n)) * 0x94d049bb133111ebn);
	return z ^ (z >> 31n);
};

const toSeed = (value: bigint) => u64(value).toString(16).padStart(16, "0");

/** Draw `n` of the stream keyed by `key`, the `n`-th output of a SplitMix64 started at `key`. */
export const draw = (key: string, n: number) =>
	mix64(BigInt(`0x${key}`) + u64(BigInt(n + 1) * GAMMA));

/** The key of the stream taken from draw `n` of the stream keyed by `key` (room seeds, the dice key). */
export const streamKey = (key: string, n: number) => toSeed(draw(key, n));

/** A uniform integer in `0..k-1`, rejecting draws that would bias the modulo. */
export const below = (stream: DiceStream, k: number) => {
	const bound = BigInt(k);
	const limit = TWO_POW_64 - (TWO_POW_64 % bound);
	let counter = stream.counter;
	for (;;) {
		const x = draw(stream.key, counter);
		counter += 1;
		if (x < limit) {
			return { value: Number(x % bound), stream: { key: stream.key, counter } };
		}
	}
};

export const rollD20 = (stream: DiceStream) => {
	const { value, stream: next } = below(stream, 20);
	return { d20: value + 1, stream: next };
};
