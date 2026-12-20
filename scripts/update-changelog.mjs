import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const listPath = "data/_list.json";
const changelogPath = "data/_changelog.json";
const previousCommit = process.argv[2];
const currentCommit = process.argv[3];

if (!previousCommit || !currentCommit) {
  throw new Error("Usage: node scripts/update-changelog.mjs <before-commit> <after-commit>");
}

if (/^0+$/.test(previousCommit)) {
  console.log("No previous list version is available; skipping initial changelog generation.");
  process.exit(0);
}

function readListAt(commit) {
  return JSON.parse(execFileSync("git", ["show", `${commit}:${listPath}`], { encoding: "utf8" }));
}

function easternDate(commit) {
  const timestamp = execFileSync("git", ["show", "-s", "--format=%cI", commit], { encoding: "utf8" }).trim();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function findMovedLevels(previous, current) {
  const currentIndexes = new Map(current.map((level, index) => [level, index]));
  const common = previous.filter((level) => currentIndexes.has(level));
  const sequence = common.map((level) => currentIndexes.get(level));
  const tails = [];
  const tailIndexes = [];
  const predecessors = new Array(sequence.length).fill(-1);

  for (let index = 0; index < sequence.length; index++) {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (tails[middle] < sequence[index]) low = middle + 1;
      else high = middle;
    }

    tails[low] = sequence[index];
    predecessors[index] = low > 0 ? tailIndexes[low - 1] : -1;
    tailIndexes[low] = index;
  }

  const stable = new Set();
  let index = tailIndexes[tails.length - 1];
  while (index !== undefined && index >= 0) {
    stable.add(common[index]);
    index = predecessors[index];
  }

  return common.filter((level) => !stable.has(level));
}

function getChanges(previous, current, date, source) {
  const previousIndexes = new Map(previous.map((level, index) => [level, index]));
  const currentIndexes = new Map(current.map((level, index) => [level, index]));
  const changes = [];

  current.forEach((level, index) => {
    if (!previousIndexes.has(level)) {
      changes.push({ date, action: "added", level, rank: index + 1, source });
    }
  });

  previous.forEach((level, index) => {
    if (!currentIndexes.has(level)) {
      changes.push({ date, action: "removed", level, rank: index + 1, source });
    }
  });

  const moved = new Set(findMovedLevels(previous, current));
  current.forEach((level, index) => {
    if (moved.has(level)) {
      changes.push({
        date,
        action: "moved",
        level,
        from: previousIndexes.get(level) + 1,
        to: index + 1,
        source,
      });
    }
  });

  return changes;
}

const changelog = JSON.parse(readFileSync(changelogPath, "utf8"));
if (!Array.isArray(changelog)) {
  throw new Error(`${changelogPath} must contain a JSON array.`);
}

const commits = execFileSync("git", ["rev-list", "--reverse", `${previousCommit}..${currentCommit}`], {
  encoding: "utf8",
}).trim().split(/\r?\n/).filter(Boolean);

for (const commit of commits) {
  const parent = execFileSync("git", ["rev-parse", `${commit}^`], { encoding: "utf8" }).trim();
  const previous = readListAt(parent);
  const current = readListAt(commit);
  const changes = getChanges(previous, current, easternDate(commit), commit);

  if (changes.length && !changelog.some((entry) => entry.source === commit)) {
    changelog.push(...changes);
  }
}

changelog.sort((a, b) => b.date.localeCompare(a.date));
writeFileSync(changelogPath, `${JSON.stringify(changelog, null, 2)}\n`);
