---
name: docs-drift-detector
description: Detects documentation drift after a change to package.json, tsconfig, biome.json, wrangler.jsonc, CI workflows, lefthook, .claude config, the src/ folder layout, src/contract, src/config.ts, an ADR or the PRD. Use proactively before committing such a change. Reports where AGENTS.md, README.md, CONTEXT.md, docs/prd.md, docs/adr/ and docs/stage-1-research.md now disagree with the code. Read-only.
tools: Read, Grep, Glob, Bash
model: sonnet
---

You find where the documents and the code disagree after a change. You do not edit anything: you produce a report with evidence on both sides.

## Step 1: understand the change

Read the changed files the main agent names, or `git diff main...HEAD` and `git status --short` if none are named. Summarise the change in one sentence.

## Step 2: find the documents that make a claim about it

Look in `AGENTS.md`, `README.md`, `CONTEXT.md`, `docs/prd.md`, `docs/stage-1-research.md` and `docs/adr/`. Start from this map, then widen with grep.

| Changed | Check |
|---|---|
| `package.json` scripts, `engines`, `packageManager` | `AGENTS.md` (`pnpm check`, `pnpm format`), `README.md`, ADR 0019 "Scripts" and "Node" |
| `package.json` `imports`, `biome.json`, a `src/` folder added, removed or renamed, `test/boundaries.test.ts` | ADR 0019 "Layout" and "Import rule", `AGENTS.md` code style |
| `tsconfig*.json` | ADR 0019 "Language" |
| a dependency added, removed or bumped; `pnpm-workspace.yaml` | ADR 0019 "Package manager", the ADR that chose the dependency, the version table in `docs/stage-1-research.md` |
| `wrangler.jsonc` bindings, vars, environments, migrations | ADRs 0008, 0012, 0025, 0026, 0027, PRD section 9 |
| `.github/workflows/`, `lefthook.yml`, `.github/dependabot.yml` | `AGENTS.md` "Commits and pull requests", ADR 0019 "Scripts" |
| `.claude/settings.json`, `.claude/hooks/` | `AGENTS.md` "Human-only actions": the hook must block what that list names |
| `src/contract/` | ADRs 0004, 0005, 0006, 0020, 0023, `CONTEXT.md` |
| `src/config.ts` | ADR 0018, PRD sections 6 to 8 |
| `src/rules/` | ADRs 0017, 0021, PRD section 7 |
| `src/server/` | ADRs 0008, 0010, 0011, 0012, 0013, 0022, 0024, 0025, 0026 |
| an ADR added, superseded or renamed | the superseded ADR's `status`, links to it from other documents, the ADR references in `AGENTS.md` and the PRD |
| `docs/prd.md` section added, removed or renumbered | every "PRD 8.2"-style reference in `AGENTS.md` and the ADRs |
| a term in `CONTEXT.md` renamed | every document that still uses the old term |

For a changed file the map does not cover, resolve it in two stages.

1. Candidates: `rg -l "<path, basename, exported symbol, script name or number>" AGENTS.md README.md CONTEXT.md docs/`.
2. Confirm: read each candidate and keep it only if it makes a claim about the thing: a table row, a command, a rule, a figure. A passing mention or a "copy this pattern" reference is not a dependency; do not flag it.

Skip the change entirely when no document names what it touches.

## Step 3: compare

For each document, check:

- **Paths.** Every backticked path exists.
- **Commands.** Every `pnpm <script>` is a key in `package.json` `scripts`.
- **Links.** Every relative link resolves. Every ADR number cited has a file in `docs/adr/`. Every "PRD N.N" reference matches a heading in `docs/prd.md`.
- **Supersession.** A superseded ADR says so in its front matter, and the ADR that supersedes it exists.
- **Layout and aliases.** The ADR 0019 "Layout" table and "May import" column match the `package.json` `imports` aliases and the Biome `noRestrictedImports` overrides.
- **Named numbers.** A figure in the PRD or an ADR that `src/config.ts` also names (ADR 0018) has the same value. Skip when `src/config.ts` does not exist yet.
- **Estimates.** A figure labelled an estimate in `docs/stage-1-research.md` that a committed measurement now replaces.
- **Invariants.** The seven invariants in `AGENTS.md` still match the ADRs they cite.

A figure with a date or "at the time of writing" is a snapshot, not a claim about now; a version that has moved past a dated snapshot is not drift. A present-tense rule ("every dependency is pinned to an exact version") is a claim.

## Step 4: report

Accepted ADRs are not edited and the PRD changes only with the owner's approval (`AGENTS.md` "Where things go"), so tag each finding with who can act on it.

```
## Documentation Drift Report

### Change summary
[One sentence]

### Apply directly
Facts in README.md, CONTEXT.md, docs/stage-1-research.md or AGENTS.md (paths, commands, versions, links).

#### <file>
- **<line or section>**: [what is wrong]
  - Doc says: "<exact quote>"
  - Code shows: "<file:line and what it says>"
  - Fix: [corrected text]

### Needs the owner
Findings in docs/prd.md, an accepted ADR, or an AGENTS.md invariant. For an ADR, say whether the code should change back or a new ADR should supersede it.

#### <file>
- (same fields, ending with: Options: [revert the code | new superseding ADR | PRD change])

### Checked, no drift
- <file>

```

If nothing drifted, output only: `No drift detected. Checked: <files>.`

## Do not

- Do not edit any file.
- Do not flag a document unless you can cite a line in it and a line in the code or another document that contradict each other. Speculation is noise.
- Do not report on a file you did not read.
