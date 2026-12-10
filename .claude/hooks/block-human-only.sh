#!/bin/bash
# PreToolUse hook on Bash. Exit 2 blocks the command and shows the reason to the agent.
# These are the human-only actions in AGENTS.md: the agent drafts them, the owner runs them.
#
# Rules match where a command runs, not where its words appear as text: heredoc bodies,
# quoted strings and comments are dropped first, then each command between ; & | ( ) and
# backticks is checked from its first word. Two cases hide a runnable command inside a
# string: sh -c or eval, and $( ) or backticks inside double quotes. A command with
# either falls back to matching the rules anywhere outside heredoc bodies.

COMMAND=$(jq -r '.tool_input.command // empty')
[[ -z $COMMAND ]] && exit 0

S='[[:space:]]'
GIT="([^[:space:]]*/)?git(${S}+-[Cc]${S}+[^[:space:]]+|${S}+-[^[:space:]]+)*${S}+"
WRANGLER="([^[:space:]]*/)?wrangler(${S}.*)?${S}"
END='([^A-Za-z0-9_./-]|$)'

NAMES=(
  "git force push"
  "git push that deletes a remote branch"
  "git reset --hard"
  "git clean --force"
  "git branch -D"
  "git checkout or restore of the whole tree"
  "git history rewrite"
  "wrangler deploy"
  "wrangler secret"
  "wrangler --remote"
)
RULES=(
  "${GIT}push(${S}.*)?${S}(-[A-Za-z]*f[A-Za-z]*|--force(-with-lease|-if-includes)?(=[^[:space:]]*)?|\+[^[:space:]]+)${END}"
  "${GIT}push(${S}.*)?${S}(-[A-Za-z]*d[A-Za-z]*|--delete|:[^[:space:]]+|--mirror|--prune)${END}"
  "${GIT}reset(${S}.*)?${S}--hard${END}"
  "${GIT}clean(${S}.*)?${S}(-[A-Za-z]*f|--force)"
  "${GIT}branch(${S}.*)?${S}(-[A-Za-z]*D|--delete${S}+--force)"
  "${GIT}(checkout|restore)(${S}.*)?${S}\.${END}"
  "${GIT}filter-(branch|repo)${END}"
  "${WRANGLER}deploy${END}"
  "${WRANGLER}secret${END}"
  "${WRANGLER}--remote${END}"
)

PREFIX="^(${S}+|[A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*${S}+|([{!]|sudo|env|exec|command|time|nohup|xargs|rtk|npx|bunx)(${S}+-[^[:space:]]+)*${S}+|(npm|pnpm|yarn|bun)(${S}+(exec|dlx|x))?(${S}+--)?${S}+)"
SHELL_C="(^|[;&|(\`[:space:]])((ba|z|da)?sh${S}+(-[A-Za-z]+${S}+)*-[A-Za-z]*c|eval)(${S}|\$)"

block() {
  echo "BLOCKED: '$1' is a human-only action in AGENTS.md ($2). Draft the command for the owner instead." >&2
  exit 2
}

no_heredocs=$(printf '%s\n' "$COMMAND" | awk '
  inhd { line = $0; if (strip) sub(/^\t+/, "", line); if (line == hd) inhd = 0; next }
  match($0, /<<-?[ \t]*["'\'']?[A-Za-z_][A-Za-z0-9_]*/) {
    hd = substr($0, RSTART, RLENGTH); strip = (hd ~ /^<<-/)
    sub(/^<<-?[ \t]*["'\'']?/, "", hd); inhd = 1
  }
  { print }')
no_single=$(printf '%s\n' "$no_heredocs" | sed -E "s/'[^']*'//g")
no_quotes=$(printf '%s\n' "$no_single" | sed -E "s/\"([^\"\\\\]|\\\\.)*\"//g; s/(^|[[:space:]])#.*//")

if [[ $no_quotes =~ $SHELL_C || $no_single =~ \"[^\"]*(\$\(|\`) ]]; then
  for i in "${!RULES[@]}"; do
    [[ $no_heredocs =~ ${RULES[$i]} ]] && block "$COMMAND" "${NAMES[$i]}, inside a nested command"
  done
  exit 0
fi

segments=$(printf '%s\n' "$no_quotes" | tr ';&|()`' '\n\n\n\n\n\n')

while IFS= read -r seg; do
  while [[ $seg =~ $PREFIX ]]; do
    seg=${seg:${#BASH_REMATCH[0]}}
  done
  [[ -z $seg ]] && continue
  for i in "${!RULES[@]}"; do
    anchored="^${RULES[$i]}"
    [[ $seg =~ $anchored ]] && block "$seg" "${NAMES[$i]}"
  done
done <<< "$segments"

exit 0
