#!/bin/bash
# PreToolUse hook on Bash. Exit 2 blocks the command and shows the reason to the agent.
# These are the human-only actions in AGENTS.md: the agent drafts them, the owner runs them.

COMMAND=$(jq -r '.tool_input.command // empty')

BLOCKED_PATTERNS=(
  'git +push'
  'push +(-f|--force)'
  'reset +--hard'
  'git +clean +-[a-z]*f'
  'git +branch +-D'
  'git +(checkout|restore) +\.'
  'git +filter-(branch|repo)'
  'wrangler +deploy'
  'wrangler +secret'
  'wrangler +versions +deploy'
  'wrangler .*--remote'
)

for pattern in "${BLOCKED_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -qE "$pattern"; then
    echo "BLOCKED: '$COMMAND' is a human-only action (matches '$pattern'). Draft the command for the owner instead." >&2
    exit 2
  fi
done

exit 0
