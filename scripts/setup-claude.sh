#!/usr/bin/env bash
# Register Readywater MCP with Claude Code and Codex.

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_INDEX="$PROJECT_DIR/dist/index.js"
DIST_COMBINED="$PROJECT_DIR/dist/combined.js"
CLAUDE_MCP_FILE="${CLAUDE_MCP_FILE:-$HOME/.claude/mcp.json}"
CODEX_CONFIG_FILE="${CODEX_CONFIG_FILE:-$HOME/.codex/config.toml}"
CLAUDE_COMMANDS_DIR="${CLAUDE_COMMANDS_DIR:-$HOME/.claude/commands}"
CODEX_SKILLS_DIR="${CODEX_SKILLS_DIR:-$HOME/.codex/skills}"
CLAUDE_RW_COMMAND="$PROJECT_DIR/commands/rw.md"
CODEX_RW_SKILL="$PROJECT_DIR/skills/rw/SKILL.md"

echo "Readywater MCP setup"
echo "Project: $PROJECT_DIR"

if [ ! -d "$PROJECT_DIR/node_modules" ]; then
  echo "Installing dependencies..."
  npm --prefix "$PROJECT_DIR" install
fi

if [ ! -f "$DIST_COMBINED" ]; then
  echo "Building dist..."
  npm --prefix "$PROJECT_DIR" run build
fi

mkdir -p "$(dirname "$CLAUDE_MCP_FILE")" "$(dirname "$CODEX_CONFIG_FILE")" "$CLAUDE_COMMANDS_DIR" "$CODEX_SKILLS_DIR/rw"

if [ -f "$CLAUDE_MCP_FILE" ]; then
  cp "$CLAUDE_MCP_FILE" "$CLAUDE_MCP_FILE.backup.$(date +%Y%m%d-%H%M%S)"
fi

if [ -f "$CODEX_CONFIG_FILE" ]; then
  cp "$CODEX_CONFIG_FILE" "$CODEX_CONFIG_FILE.backup.$(date +%Y%m%d-%H%M%S)"
fi

node - "$CLAUDE_MCP_FILE" "$CODEX_CONFIG_FILE" "$DIST_COMBINED" <<'NODE'
const fs = require('node:fs');
const claudePath = process.argv[2];
const codexPath = process.argv[3];
const serverPath = process.argv[4];

let claude = {};
if (fs.existsSync(claudePath)) {
  claude = JSON.parse(fs.readFileSync(claudePath, 'utf8'));
}

claude.mcpServers ??= {};
claude.mcpServers.readywater = {
  command: 'node',
  args: [serverPath],
  description: '티처몰 + 아이스크림몰 통합 교사용 쇼핑 MCP',
};

fs.writeFileSync(claudePath, `${JSON.stringify(claude, null, 2)}\n`);

const block = `[mcp_servers.readywater]
command = "node"
args = ["${serverPath.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]
startup_timeout_sec = 30.0
tool_timeout_sec = 120.0
`;

let codex = fs.existsSync(codexPath) ? fs.readFileSync(codexPath, 'utf8') : '';
codex = codex.replace(/(?:^|\n)\[mcp_servers\.readywater\]\n[\s\S]*?(?=\n\[|\s*$)/m, '\n').trimEnd();
codex = codex
  .replace(new RegExp(`\\n\\s*args = \\["${serverPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\]\\n\\s*startup_timeout_sec = 30\\.0\\n\\s*tool_timeout_sec = 120\\.0`, 'g'), '')
fs.writeFileSync(codexPath, `${codex}\n\n${block}`);
NODE

if [ -f "$CLAUDE_RW_COMMAND" ]; then
  cp "$CLAUDE_RW_COMMAND" "$CLAUDE_COMMANDS_DIR/rw.md"
fi

if [ -f "$CODEX_RW_SKILL" ]; then
  cp "$CODEX_RW_SKILL" "$CODEX_SKILLS_DIR/rw/SKILL.md"
fi

echo "Registered Claude Code MCP: $CLAUDE_MCP_FILE"
echo "Registered Codex MCP: $CODEX_CONFIG_FILE"
echo "Registered Readywater MCP server path: $DIST_COMBINED"
echo "Installed Claude slash command: $CLAUDE_COMMANDS_DIR/rw.md"
echo "Installed Codex skill: $CODEX_SKILLS_DIR/rw/SKILL.md"
echo "Restart Claude Code and Codex to load the server."
