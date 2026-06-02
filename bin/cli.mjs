#!/usr/bin/env node
// claude-rules-sync — version your ~/.claude/rules/ across machines.

import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const HOME = homedir();
const RULES_DIR = join(HOME, ".claude", "rules");
const STATE_DIR = join(HOME, ".claude", "rules-sync");

const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

function log(msg) { console.log(msg); }
function ok(msg) { log(`${GREEN}✓${RESET} ${msg}`); }
function info(msg) { log(`${CYAN}ℹ${RESET} ${msg}`); }
function warn(msg) { log(`${YELLOW}⚠${RESET} ${msg}`); }
function err(msg) { log(`${RED}✗${RESET} ${msg}`); }

function run(cmd, opts = {}) {
  return execSync(cmd, { stdio: "pipe", encoding: "utf8", ...opts }).trim();
}

function runQuiet(cmd, opts = {}) {
  try {
    return execSync(cmd, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", ...opts }).trim();
  } catch {
    return null;
  }
}

function isGitRepo(dir) {
  return existsSync(join(dir, ".git"));
}

function ensureRulesDir() {
  if (!existsSync(RULES_DIR)) {
    mkdirSync(RULES_DIR, { recursive: true });
    info(`Created ${RULES_DIR}`);
  }
}

function help() {
  log(`${BOLD}claude-rules-sync${RESET} — version your ~/.claude/rules/ across machines

${BOLD}USAGE${RESET}
  crs <command>

${BOLD}COMMANDS${RESET}
  ${GREEN}init <git-url>${RESET}     Turn ~/.claude/rules/ into a git repo tracked against <git-url>
  ${GREEN}status${RESET}             Show local changes vs. remote
  ${GREEN}push [message]${RESET}     Commit + push local rule changes
  ${GREEN}pull${RESET}               Pull latest rules from remote
  ${GREEN}list${RESET}               List tracked rule files with sizes
  ${GREEN}diff${RESET}               Show uncommitted diff
  ${GREEN}help${RESET}               Show this help

${BOLD}EXAMPLES${RESET}
  ${DIM}# Set up: create a private GitHub repo first, then:${RESET}
  crs init git@github.com:you/claude-rules.git

  ${DIM}# Daily flow${RESET}
  crs status
  crs push "tighten testing rules"
  crs pull
`);
}

function cmdInit(gitUrl) {
  if (!gitUrl) {
    err("Missing git URL. Usage: crs init <git-url>");
    process.exit(1);
  }
  ensureRulesDir();

  if (isGitRepo(RULES_DIR)) {
    warn(`${RULES_DIR} is already a git repo.`);
    const remote = runQuiet(`git -C "${RULES_DIR}" remote get-url origin`);
    if (remote) info(`Current origin: ${remote}`);
    info(`To change remote: git -C ${RULES_DIR} remote set-url origin <url>`);
    return;
  }

  run(`git -C "${RULES_DIR}" init -b main`);
  run(`git -C "${RULES_DIR}" remote add origin "${gitUrl}"`);

  // Pull if remote has content, else seed with current rules
  const ls = runQuiet(`git -C "${RULES_DIR}" ls-remote "${gitUrl}" main`);
  if (ls && ls.length > 0) {
    info("Remote has existing content. Pulling...");
    try {
      run(`git -C "${RULES_DIR}" pull --rebase origin main`, { stdio: "inherit" });
    } catch {
      warn("Pull failed. You may need to resolve conflicts manually.");
    }
  } else {
    info("Seeding remote with current rules...");
    const files = readdirSync(RULES_DIR).filter((f) => !f.startsWith("."));
    if (files.length === 0) {
      warn("~/.claude/rules/ is empty. Add some .md files and run `crs push`.");
    } else {
      run(`git -C "${RULES_DIR}" add -A`);
      run(`git -C "${RULES_DIR}" commit -m "initial rules"`);
      try {
        run(`git -C "${RULES_DIR}" push -u origin main`, { stdio: "inherit" });
      } catch {
        warn("Initial push failed. Check that the remote exists and you have access.");
      }
    }
  }
  ok(`Initialized. ${RULES_DIR} is now tracked.`);
}

function ensureInitialized() {
  if (!isGitRepo(RULES_DIR)) {
    err(`${RULES_DIR} is not a git repo.`);
    info("Run: crs init <git-url>");
    process.exit(1);
  }
}

function cmdStatus() {
  ensureInitialized();
  const remote = runQuiet(`git -C "${RULES_DIR}" remote get-url origin`) || "(none)";
  info(`Remote: ${remote}`);
  const out = run(`git -C "${RULES_DIR}" status -sb`);
  log(out || "(clean)");
}

function cmdPush(message) {
  ensureInitialized();
  const dirty = runQuiet(`git -C "${RULES_DIR}" status --porcelain`);
  if (!dirty) {
    info("Nothing to commit.");
    // still try push in case local commits exist
    try {
      run(`git -C "${RULES_DIR}" push origin main`, { stdio: "inherit" });
      ok("Pushed any pending local commits.");
    } catch {
      warn("Nothing to push.");
    }
    return;
  }
  run(`git -C "${RULES_DIR}" add -A`);
  const msg = message || `sync rules ${new Date().toISOString().slice(0, 19).replace("T", " ")}`;
  run(`git -C "${RULES_DIR}" commit -m "${msg.replace(/"/g, '\\"')}"`);
  ok(`Committed: ${msg}`);
  try {
    run(`git -C "${RULES_DIR}" push -u origin main`, { stdio: "inherit" });
    ok("Pushed to origin/main.");
  } catch {
    err("Push failed. Check your remote and credentials.");
    process.exit(1);
  }
}

function cmdPull() {
  ensureInitialized();
  try {
    run(`git -C "${RULES_DIR}" pull --rebase --autostash origin main`, { stdio: "inherit" });
    ok("Up to date.");
  } catch {
    err("Pull failed. Resolve conflicts in ~/.claude/rules/ and re-run.");
    process.exit(1);
  }
}

function cmdList() {
  ensureRulesDir();
  const files = readdirSync(RULES_DIR)
    .filter((f) => !f.startsWith(".") && statSync(join(RULES_DIR, f)).isFile());
  if (files.length === 0) {
    warn("No rule files in ~/.claude/rules/");
    return;
  }
  log(`${BOLD}Rules in ${RULES_DIR}${RESET}`);
  for (const f of files) {
    const size = statSync(join(RULES_DIR, f)).size;
    log(`  ${f} ${DIM}(${size} bytes)${RESET}`);
  }
}

function cmdDiff() {
  ensureInitialized();
  const out = run(`git -C "${RULES_DIR}" diff HEAD`);
  log(out || "(no diff)");
}

const [, , cmd, ...rest] = process.argv;

switch (cmd) {
  case "init": cmdInit(rest[0]); break;
  case "status": cmdStatus(); break;
  case "push": cmdPush(rest.join(" ").trim() || undefined); break;
  case "pull": cmdPull(); break;
  case "list": cmdList(); break;
  case "diff": cmdDiff(); break;
  case "help":
  case "--help":
  case "-h":
  case undefined:
    help(); break;
  default:
    err(`Unknown command: ${cmd}`);
    help();
    process.exit(1);
}
