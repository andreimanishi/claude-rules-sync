# claude-rules-sync

> Version your `~/.claude/rules/` across machines. A tiny CLI for Claude Code power users.

If you've built up a personal rule library in `~/.claude/rules/` — `common.md`, `testing.md`, `agents.md`, project conventions, prompt patterns — you've probably hit this problem: it only exists on one machine.

`claude-rules-sync` (alias: `crs`) turns that directory into a Git repo you can sync across every machine you use Claude Code on.

## Install

```bash
npm install -g claude-rules-sync
```

Or run without installing:

```bash
npx claude-rules-sync help
```

## Setup (once)

1. Create an empty private repo on GitHub (e.g. `you/claude-rules`).
2. Initialize sync on your primary machine:

```bash
crs init git@github.com:you/claude-rules.git
```

This seeds the remote with your current rules.

3. On any other machine:

```bash
crs init git@github.com:you/claude-rules.git
```

Same command — if the remote already has content, it pulls instead of seeding.

## Daily flow

```bash
crs status                  # what's changed locally
crs push "tighten testing"  # commit + push
crs pull                    # pull latest from other machines
crs diff                    # uncommitted changes
crs list                    # list tracked rule files
```

## Why

- Your `~/.claude/rules/` is a living prompt library. It deserves version control.
- Syncing via dotfiles repos is overkill for one folder.
- iCloud / Dropbox silently corrupt files mid-edit and don't give you history.
- This is ~200 lines of Node wrapping `git`. No deps. Auditable.

## Commands

| Command | What it does |
|---|---|
| `crs init <git-url>` | Turn `~/.claude/rules/` into a git repo tracked against `<git-url>` |
| `crs status` | Show local changes vs. remote |
| `crs push [message]` | Commit + push local changes |
| `crs pull` | Pull latest from remote (rebase + autostash) |
| `crs list` | List tracked rule files |
| `crs diff` | Show uncommitted diff |
| `crs help` | Show help |

## Requirements

- Node 18+
- `git` on your `PATH`
- A Git host you can push to (GitHub, GitLab, self-hosted — anything)

## License

MIT
