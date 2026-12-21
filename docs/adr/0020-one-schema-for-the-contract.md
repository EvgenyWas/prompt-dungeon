---
status: accepted
date: 2026-12-21
---

# One Valibot schema is the contract; the model's JSON Schema is generated from it

The proposal, the room manifest and the wire messages are each defined once, as Valibot schemas in the shared contract module ([0019](0019-toolchain-language-and-repo-layout.md)). Their TypeScript types are inferred from those schemas. The JSON Schema sent to the model in `response_format` is generated from the same schemas with `@valibot/to-json-schema`. The server validates model output with the Valibot schema itself, never with the generated JSON Schema.

## Rules

- **Shape only.** The proposal schema holds what [0005](0005-schema-strict-on-shape-loose-on-values.md) calls shape: the top-level forms of [0004](0004-proposal-shape-setup-then-check.md), every enum (`type`, `direction`, `disposition`, `difficulty`) as a picklist, integer fields as integers, every required field, and strict objects, so unknown keys fail. It has no minimum, maximum, length limit or list of valid identifiers. Bounds and references live in rule code ([0017](0017-turn-resolution-order.md)). The catalogues' identifier lists, with separate creature and item sprite catalogues ([0016](0016-code-generates-layout-model-generates-content.md)), and the item-effect kinds are plain data in the contract module, kept out of the schema so the browser and the manifest prompt can read them; what each identifier does lives in rule code ([0019](0019-toolchain-language-and-repo-layout.md)). The manifest schema takes the same stance: its bounds are validation rules of [0016](0016-code-generates-layout-model-generates-content.md).
- **Generated JSON Schema.** `toJsonSchema` runs with the target `draft-07`, no `definitions` option and no `lazy` schema, so the output holds no `$ref` and no `$defs`. Strict objects become `additionalProperties: false`. A unit test asserts that the generated schema has no `$ref` or `$defs` and matches a committed snapshot, so a schema change is visible in review.
- **Request form.** The proposal call and the manifest call send `response_format` of type `json_schema`, in the form the chosen model's raw input schema documents. Workers AI documents two. The JSON mode page puts the schema itself in `json_schema`: `{ type: "json_schema", json_schema: <generated schema> }`. Gemma 4 26B, the default model ([0014](0014-models-chosen-by-bake-off.md)), documents a wrapper with a required `name` and an optional `strict` flag, so its calls send `{ type: "json_schema", json_schema: { name, schema: <generated schema>, strict: true } }` ([stage-1-research.md](../stage-1-research.md)). Stage 1 measurement 2 sends each candidate its documented form. Cloudflare says only that the schema must be valid JSON Schema, and does not guarantee the output follows it, `strict` included, so validation on the server is the only guarantee.
- **Validation and the retry.** Model output is parsed with `safeParse` on the Valibot schema. A failure is a shape failure ([0017](0017-turn-resolution-order.md) step 1), and its flattened issues are the error fed back on the retry.
- **Catalogues only grow.** Archived replays hold catalogue identifiers, so an identifier is never removed or renamed once a replay may hold it ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- **One version.** The contract module carries a schema version. It is in the synced state ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) and in every replay, and it changes when any schema changes shape. The actor stores the version a run was initialised under, and the replay carries that one ([0011](0011-event-log-in-the-actor-replays-in-r2.md)). A deploy that changes the schema version is made only when no run row is `created` or `ended`, which the owner checks on the admin run list before deploying, a human-only action (`AGENTS.md`).

## Choosing the library

Three TypeScript-first libraries can produce JSON Schema. They were compared on three criteria, in this order:

1. **The output is accepted by Workers AI `response_format`.** The documentation states no keyword limits, so all three pass on paper. A real call with each candidate model is part of stage 1 measurement 2 ([stage-1-research.md](../stage-1-research.md)), run by the owner.
2. **No `$ref`.** A precaution: Cloudflare states no limit on `$ref`, but a fully inlined schema is the least a model server can misread. All three can emit a fully inlined schema for a contract with no recursion. Valibot and Zod inline by default; TypeBox writes references only when asked.
3. **Small bundle.** The browser imports the contract module. Valibot is built for tree-shaking and bills itself as "the 1 kB schema library", though it does not say whether that figure is gzipped; a size check on the built contract module confirms the choice at implementation time. Its converter is a separate package that only the server imports. Zod 4 is several times larger, and Zod Mini closes most of the gap with a separate, functional API. TypeBox publishes no size figure smaller than Valibot's, and its validator compiles checks with generated code where the runtime allows it; Workers do not, so there it runs on its fallback path.

Valibot wins on the third criterion after a tie on the first two.

## Considered options

- **Zod 4 with its built-in `z.toJSONSchema`.** The runner-up: one package instead of two, and well documented. Turned down on bundle size only. If Valibot's converter fails the stage 1 probe where Zod's output passes, Zod replaces it; the contract does not change.
- **TypeBox (`typebox` 1.x), whose schemas are JSON Schema already.** Turned down: no conversion step is needed, but it targets JSON Schema 2020-12, a newer draft than the widely supported draft-07, and it does not beat Valibot on size.
- **A hand-written JSON Schema plus hand-written TypeScript types.** Turned down: two definitions of one contract drift, and a missed field becomes a silent shape hole.
- **Constraining the schema harder so the model cannot cheat.** Ruled out by [0005](0005-schema-strict-on-shape-loose-on-values.md).

## Consequences

- Adding an action or a message is one change in the contract module; the types, the prompt schema and the validator follow.
- If a candidate model rejects a keyword of the generated schema, the converter's override hook drops that keyword from the JSON Schema only. Validation on the server is unchanged.
- The versions current when this was written are recorded in [stage-1-research.md](../stage-1-research.md).
