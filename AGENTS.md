# AGENTS.md

Instructions for any AI agent working in this repo.

## Purpose

prompt-dungeon (The Unreliable Dungeon Master) is a voice-driven pixel-art micro-RPG in the browser. The player speaks, a language model turns each sentence into typed actions from a fixed list, and the server validates them, rolls the dice and applies them. It is a one-owner learning project on the Cloudflare developer platform with a 10 US dollar monthly model budget.

- `docs/prd.md` says what the product must do. Read the section a task touches before starting it.
- `docs/adr/` holds one record per settled technical decision, with the options turned down. Read every ADR that covers the area before changing it.
- `docs/ui-design.md` says how the game screen looks and behaves. Read it before changing anything the player sees.
- `docs/stage-1-research.md` holds the bake-off plan, open measurements and the platform facts the design relies on.
- `CONTEXT.md` is the domain vocabulary.

## Invariants

No change may break these. If a task seems to require it, stop and ask the owner.

1. **The model proposes, the server decides.** Model output is a proposal of typed actions. Only server code changes game state, rolls dice, applies world rules and ends a run (ADR 0002). Browsers never write state (ADR 0008).
2. **Model output is untrusted input.** Every proposal and room manifest is validated against the schema, references and rules before use. An invalid action is dropped and recorded with its reason, never repaired by hand. Code places entities and builds layouts; the model names targets and picks identifiers from fixed catalogues (ADRs 0005, 0006, 0016).
3. **Every billed call is reserved first.** A run reserves its worst-case cost with the budget object before it starts and settles actual cost when it ends. Every model, transcription and content-check call counts against that reservation and passes through the AI Gateway (ADR 0012).
4. **Everything runs on Cloudflare**, models included. A new provider, service or hosted dependency outside Cloudflare goes back to the owner first (ADR 0001).
5. **Privacy holds in every view.** Audio is never stored. A player's GitHub login and avatar never appear in a replay, the demo or a spectator view. Text the content check blocked never reaches the archive, a replay or a spectator (PRD 8.2, ADRs 0010, 0011, 0013).
6. **A turn never hangs.** Every model call has a deadline and a canned fallback, and a run never waits on generation (PRD 4.3, 6.2).
7. **Secrets stay out of the repo.** Tokens and keys live in `.dev.vars` locally and in `wrangler secret` remotely. Commit only `.dev.vars.example` with empty values.

## Working style

- **Research first.** Before using a Cloudflare, Agents SDK or Workers AI API you are not certain about, read its current docs or the SDK source. Parts of the SDK the design depends on are beta and undocumented; pin versions and record what you learn in tests.
- **Measure, then decide.** Latency, cost and model reliability are settled by measurement (ADR 0014). A figure written from reasoning is labelled an estimate.
- **Ambiguity goes to the documents, then to the owner.** Read the PRD section and the ADRs first. If it is still ambiguous, ask; never guess about budget, privacy or what the model may control.
- **Prefer deleting over adding.** Every dependency, service binding and background task must justify itself in the diff that adds it.

## Code style

- Make the smallest change that does the job, kept to what was asked. New abstractions, options and features need a request behind them.
- Check for an existing helper before writing one, and for a platform or standard-library feature before adding a dependency.
- `es-toolkit` is installed. Prefer it where it is clearly easier to read or faster than the hand-written or built-in version (`clamp` over nested `Math.min` and `Math.max`). Import functions by name and skip it when the built-in is as clear or the bundle cost outweighs the gain. Its random helpers are refused by lint ([0029](docs/adr/0029-es-toolkit-for-general-utilities.md)).
- Duplication is cheaper than the wrong abstraction: extract on the third copy, not the second.
- Keep logic pure where it can be: validation, rules, dice, pathfinding and layout take plain data and return plain data, so they test without a runtime. IO edges (Durable Objects, Workers AI, D1, R2) stay thin.
- Dice and layout take an explicit seed, so a run is reproducible and a test is deterministic.
- Define the action contract once and share it between server and browser.
- Use the terms in `CONTEXT.md`. Reuse an existing term rather than coin a synonym.

### Comments

Default to no comments. A comment earns its place by explaining what the code cannot: a non-obvious why, a hidden constraint, a workaround and its reason, or the contract of an exported symbol. When code needs a comment to say what it does, rename or restructure it instead. A `TODO` names what unblocks its removal.

A property of a `type` or `interface` whose name is not self-contained gets a short JSDoc saying what it means: what it counts or refers to, its unit, or when it is `null` or absent.

## Testing

- Tests are deterministic and offline: fixed seeds, fake model and transcription clients, no network and no real billing.
- Pure modules get unit tests in the same commit as the code; IO modules get tests with fakes at the boundary.
- Cheat attempts are first-class test cases: each asserts the board did not change and the rejection reason was recorded.
- A test that needs a deployed Worker, a real model or a microphone lives outside the unit suite and is run by a human.
- Placeholder tests, skip markers and TODO stubs are not evidence of completion. Done means the checks were run and passed.

## Commits and pull requests

Commit messages and pull request titles follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/), with the type list of commitlint's `config-conventional`.

```
type(scope): summary

Body: why the change was made, wrapped at 100 characters.

Refs: #12
```

- **Type**, lowercase, one of:

  | Type | Use for |
  |---|---|
  | `feat` | a new capability of the game or the site |
  | `fix` | a bug fix |
  | `docs` | documentation only: PRD, ADRs, `CONTEXT.md`, `AGENTS.md`, README |
  | `test` | adding or correcting tests only |
  | `refactor` | a code change that neither fixes a bug nor adds a feature |
  | `perf` | a code change that makes something faster or cheaper |
  | `style` | formatting with no change in meaning |
  | `build` | the build system, dependencies, `wrangler` config |
  | `ci` | CI workflows and scripts |
  | `chore` | anything else that touches no source or test file: tooling, ignores, agent config |
  | `revert` | reverting an earlier commit; the body names it with `Refs: <sha>` |

- **Scope** is one lowercase noun naming the area touched, taken from the code layout or `CONTEXT.md`: `turn`, `budget`, `rooms`, `voice`, `replay`, `admin`, `agents`, `repo`. Omit it when the change spans the whole repo.
- **Summary** is imperative and starts lowercase, with no full stop. Keep the whole header within 72 characters.
- **Body** comes after one blank line and says why, not what: the diff already shows what.
- **Breaking change**: add `!` before the colon (`feat(turn)!: ...`) and a `BREAKING CHANGE: <what breaks>` footer.
- **Footers** go after one blank line, in git trailer form: `Refs: #12`, `Closes: #12`.
- A change that fits two types is two commits. One logical change per commit, with its tests.

Branches and pull requests:

- Work on a short-lived branch per task named `type/short-description`, for example `feat/budget-reservation`. Run `pnpm check` (typecheck, lint and tests) before every commit; the lefthook pre-commit hook runs it too, and CI runs it on every pull request. `pnpm format` fixes formatting.
- A pull request title uses the same `type(scope): summary` form, since it becomes the subject of a squash merge. A breaking change in a title takes `!`; a title has no footer.
- A pull request body has three sections: **What** (the changes, by area), **Checked** (each check run and its result) and **Known limits** (what is unverified or left out). Link the ADRs or PRD sections it implements.
- Commit each logical change as it lands, push the branch, and open its pull request without waiting to be asked.

## Human-only actions

These cost money, touch shared state or are irreversible. Draft the command and hand it to the owner:

- `wrangler deploy`, `wrangler secret ...`, and any `wrangler` command with `--remote`.
- Anything that calls a real model or transcription endpoint outside the unit suite.
- Force pushes, pushes that delete a remote branch, history rewrites, merging a pull request, and deleting branches or uncommitted work.

## Where things go

- A change to a settled decision gets a new ADR that supersedes the old one, in the format of the existing records. Accepted ADRs are not edited, except to mark them superseded.
- A change to required behaviour updates `docs/prd.md` in the same commit, with the owner's approval.
- A new domain term goes into `CONTEXT.md` the first time it appears in code.
- A new config value gets a default in code or `wrangler` config with a comment; a new secret goes into `.dev.vars.example` with no value.
- A measurement from stage 1 replaces its estimate in `docs/stage-1-research.md`.
