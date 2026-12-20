import { round, score } from './score.js';

/**

    Path to directory containing `_list.json` and all levels 

*/

const dir = '/data';

const levelLoadConcurrency = 8;
const levelLoadAttempts = 3;
const listCache = new Map();
const listPathsCache = new Map();

export function getSpamMethods(password) {
  if (typeof password !== "string") {
    return [];
  }

  const settingOrValue = /(?:fps|cps|cbf|no rt|actuation|mouse|free to copy)/i;
  const numericValue = /^\d+(?:\.\d+)?(?:\s*(?:hz|fps|cps))?$/i;
  const metadata = /^(?:a(?: -.*)?|n|no|not copyable|solo|uncapped)$/i;

  return password.split("/")
    .map((method) => method.trim())
    .filter((method) =>
      method &&
      !settingOrValue.test(method) &&
      !numericValue.test(method) &&
      !metadata.test(method)
    );
}

export function isExcludedLeaderboardUser(user) {
  if (typeof user !== "string") {
    return false;
  }

  const normalized = user.trim().toLowerCase();
  return normalized === "astroguy" ||
    normalized === "astro guy" ||
    normalized === "astroguys" ||
    normalized === "clawbuckle" ||
    normalized === "shayplaz" ||
    normalized === "shayplazyt" ||
    normalized === "squeeg" ||
    normalized === "squeegd";
}

function getListFileName() {
  let params = new URLSearchParams(document.location.search);
  let whichList = params.get("list");
  let listFileName = "_list";

  if (whichList != null) {
    if (whichList == "challenge") {
      listFileName = "_challenge-list";
    } else if (whichList == "nsgdc") {
      listFileName = "_nsgdc-list";
    } else if (whichList == "maybenew") {
      listFileName = "_maybenewlist";
    }
  }

  return listFileName;
}

async function getListPaths(listFileName) {
  if (!listPathsCache.has(listFileName)) {
    const pathsPromise = (async () => {
      const listResult = await fetch(`${dir}/${listFileName}.json`);
      if (!listResult.ok) {
        throw new Error(`Request failed with status ${listResult.status}.`);
      }

      const paths = await listResult.json();
      if (!Array.isArray(paths)) {
        throw new Error("List data is not an array.");
      }

      return paths;
    })();

    listPathsCache.set(listFileName, pathsPromise);
  }

  try {
    return await listPathsCache.get(listFileName);
  } catch (error) {
    listPathsCache.delete(listFileName);
    throw error;
  }
}

export async function fetchListPage(offset, limit = 500) {
  const listFileName = getListFileName();
  const paths = await getListPaths(listFileName);
  const pagePaths = paths.slice(offset, offset + limit);

  return {
    list: await loadListEntries(pagePaths, offset),
    total: paths.length,
  };
}

export async function fetchListCount() {
  const paths = await getListPaths(getListFileName());
  return paths.length;
}

export async function fetchList() {
  const listFileName = getListFileName();
  if (listCache.has(listFileName)) {
    return listCache.get(listFileName);
  }

  const listPromise = loadList(listFileName);
  listCache.set(listFileName, listPromise);

  try {
    const list = await listPromise;
    if (!list || list.some(([, error]) => error)) {
      listCache.delete(listFileName);
    }
    return list;
  } catch (error) {
    listCache.delete(listFileName);
    throw error;
  }
}

async function loadList(listFileName) {
  try {
    const paths = await getListPaths(listFileName);
    return await loadListEntries(paths, 0);
  } catch (error) {
    console.error(`Failed to load list.`, error);

    return null;
  }
}

async function loadListEntries(paths, offset) {
  const entries = new Array(paths.length);
  let nextIndex = 0;

  const workers = Array.from(
    { length: Math.min(levelLoadConcurrency, paths.length) },
    async () => {
      while (nextIndex < paths.length) {
        const index = nextIndex++;
        entries[index] = await loadListEntry(paths[index], offset + index);
      }
    },
  );

  await Promise.all(workers);
  return entries;
}

async function loadListEntry(path, rank) {
  let lastError;

  for (let attempt = 0; attempt < levelLoadAttempts; attempt++) {
    let levelResult;
    try {
      levelResult = await fetch(`${dir}/${encodeURIComponent(path)}.json`);
    } catch (error) {
      lastError = error;
      if (attempt < levelLoadAttempts - 1) {
        await waitForLevelRetry(attempt);
      }
      continue;
    }

    if (!levelResult.ok) {
      lastError = new Error(`Request failed with status ${levelResult.status}.`);
      if (
        (levelResult.status === 429 || levelResult.status >= 500) &&
        attempt < levelLoadAttempts - 1
      ) {
        await waitForLevelRetry(attempt);
        continue;
      }
      break;
    }

    let level;
    try {
      level = await levelResult.json();
    } catch (error) {
      lastError = error;
      if (attempt < levelLoadAttempts - 1) {
        await waitForLevelRetry(attempt);
        continue;
      }
      break;
    }

    if (!level || typeof level !== "object" || Array.isArray(level)) {
      lastError = new Error("Level data is not an object.");
      break;
    }

    return [
      {
        ...level,

        path,

        records: Array.isArray(level.records)
          ? level.records
              .filter((record) => record && typeof record === "object")
              .sort((a, b) => (Number(b.percent) || 0) - (Number(a.percent) || 0))
          : [],
      },

      null,
    ];
  }

  console.error(`Failed to load level #${rank + 1} ${path}.`, lastError);
  return [null, path];
}

function waitForLevelRetry(attempt) {
  return new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
}

export async function fetchPacks() {
  const packsResult = await fetch(`${dir}./pages/ListPacks.js`);

  try {
    const packs = await packsResult.json();

    return await Promise.all(
      packs.map(async (path, rank) => {
        console.error(`${dir}/packs/${path}.json`);

        const packResult = await fetch(`../data/packs/${path}.json`);

        try {
          const pack = await packResult.json();

          return [
            {
              ...pack,
            },

            null,
          ];
        } catch {
          console.error(`Failed to load pack #${rank + 1} ${path}.`);

          return [null, path];
        }
      }),
    );
  } catch {
    console.error(`Failed to load packs.`);

    return null;
  }
}

export async function fetchEditors() {
  try {
    const editorsResults = await fetch(`${dir}/_editors.json`);
    if (!editorsResults.ok) {
      throw new Error(`Request failed with status ${editorsResults.status}.`);
    }

    const editors = await editorsResults.json();
    return Array.isArray(editors) ? editors : null;
  } catch {
    return null;
  }
}

export async function fetchChangelog() {
  const result = await fetch(`${dir}/_changelog.json`);
  if (!result.ok) {
    throw new Error(`Request failed with status ${result.status}.`);
  }

  const changelog = await result.json();
  if (!Array.isArray(changelog)) {
    throw new Error("Changelog data is not an array.");
  }

  return changelog;
}

export async function fetchSwagger() {
  try {
    const swaggerResults = await fetch(`${dir}/_players.json`);

    const swagger = await swaggerResults.json();

    console.error("h1");

    console.log(swagger);

    console.log(swaggerResults);

    console.log(swagger);

    return swagger;
  } catch {
    return null;
  }
}

export async function fetchScratchIds() {
  try {
    const fetchIds = await fetch(`${dir}/_scratch-ids.json`);

    const ids = await fetchIds.json();

    console.log(fetchIds);

    console.log(ids);

    return ids;
  } catch {
    return null;
  }
}

export async function fetchWhichLeaderboard() {
  let params = new URLSearchParams(document.location.search);

  if (!params.get("type")) {
    return await fetchLeaderboard();
  }

  let whichLeaderboard = params.get("type").toLowerCase() || "h";

  if (whichLeaderboard == 'creator') {
    return await fetchCreatorLeaderboard();
  } else {
    return await fetchLeaderboard();
  }
}

export async function fetchLeaderboard(list) {
  if (list === undefined) {
    list = await fetchList();
  }

  const scoreMap = {};

  const errs = [];

  list.forEach(([level, err], rank) => {
    if (err) {
      errs.push(err);

      return;
    }

    // Verification

    if (!isExcludedLeaderboardUser(level.verifier)) {
      const verifier = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === level.verifier.toLowerCase(),
      ) || level.verifier;

      scoreMap[verifier] ??= {
        verified: [],

        completed: [],

        progressed: [],

        created: [],
      };

      const { verified } = scoreMap[verifier];

      verified.push({
        rank: rank + 1,

        level: level.name,

        score: score(rank + 1, 100, level.percentToQualify),

        link: level.verification,
      });
    }

    // Records

    const spamMethods = getSpamMethods(level.password);
    const spamMethod = spamMethods.length === 1 ? spamMethods[0] : null;

    level.records.forEach((record) => {
      if (isExcludedLeaderboardUser(record.user)) {
        return;
      }

      const user = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === record.user.toLowerCase(),
      ) || record.user;

      scoreMap[user] ??= {
        verified: [],

        completed: [],

        progressed: [],

        created: [],
      };

      const { completed, progressed } = scoreMap[user];

      if (record.percent === 100) {
        completed.push({
          rank: rank + 1,

          level: level.name,

          score: score(rank + 1, 100, level.percentToQualify),

          link: record.link,

          spamMethod,
        });

        return;
      }

      progressed.push({
        rank: rank + 1,

        level: level.name,

        percent: record.percent,

        score: score(rank + 1, record.percent, level.percentToQualify),

        link: record.link,

        spamMethod,
      });
    });

    // Creator

    const creators = Array.isArray(level.creators)
      ? level.creators
      : level.creators
        ? [level.creators]
        : [];

    for (let index = 0; index < creators.length; index++) {
      const currentCreator = creators[index];
      if (isExcludedLeaderboardUser(currentCreator)) {
        continue;
      }

      const creator = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === String(currentCreator).toLowerCase(),
      ) || currentCreator;

      scoreMap[creator] ??= {
        verified: [],

        completed: [],

        progressed: [],

        created: [],
      };

      const { created } = scoreMap[creator];

      created.push({
        rank: rank + 1,

        level: level.name,

        score: 0,

        link: level.verification,
      });
    }
  });

  // Wrap in extra Object containing the user and total score

  const res = Object.entries(scoreMap).map(([user, scores]) => {
    const { created, verified, completed, progressed } = scores;

    const total = [created, verified, completed, progressed]
      .flat()

      .reduce((prev, cur) => prev + cur.score, 0);

    const methodScores = new Map();
    [...completed, ...progressed].forEach((record) => {
      if (!record.spamMethod) {
        return;
      }

      const key = record.spamMethod.toLowerCase();
      const current = methodScores.get(key);
      methodScores.set(key, {
        method: current?.method || record.spamMethod,
        score: (current?.score || 0) + record.score,
      });
    });

    let spamMethod;
    let mostMethodScore = -Infinity;
    methodScores.forEach(({ method, score: methodScore }) => {
      if (methodScore > mostMethodScore) {
        spamMethod = method;
        mostMethodScore = methodScore;
      }
    });

    return {
      user,

      total: round(total),

      spamMethod,

      ...scores,
    };
  });

  // Sort by total score

  return [res.sort((a, b) => b.total - a.total), errs];
}

export async function fetchCreatorLeaderboard() {
  const list = await fetchList();

  const scoreMap = {};

  const errs = [];

  list.forEach(([level, err], rank) => {
    if (err) {
      errs.push(err);

      return;
    }

    // Verification

    if (!isExcludedLeaderboardUser(level.verifier)) {
      const verifier = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === level.verifier.toLowerCase(),
      ) || level.verifier;

      scoreMap[verifier] ??= {
        verified: [],

        completed: [],

        progressed: [],

        created: [],
      };

      const { verified } = scoreMap[verifier];

      verified.push({
        rank: rank + 1,

        level: level.name,

        score: 0,

        link: level.verification,
      });
    }

    // Records

    level.records.forEach((record) => {
      if (isExcludedLeaderboardUser(record.user)) {
        return;
      }

      const user = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === record.user.toLowerCase(),
      ) || record.user;

      scoreMap[user] ??= {
        verified: [],

        completed: [],

        progressed: [],

        created: [],
      };

      const { completed, progressed } = scoreMap[user];

      if (record.percent === 100) {
        completed.push({
          rank: rank + 1,

          level: level.name,

          score: 0,

          link: record.link,
        });

        return;
      }

      progressed.push({
        rank: rank + 1,

        level: level.name,

        percent: record.percent,

        score: 0,

        link: record.link,
      });
    });

    // Creator

    const creators = Array.isArray(level.creators)
      ? level.creators
      : level.creators
        ? [level.creators]
        : [];

    for (let index = 0; index < creators.length; index++) {
      const currentCreator = creators[index];
      if (isExcludedLeaderboardUser(currentCreator)) {
        continue;
      }

      const creator = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === String(currentCreator).toLowerCase(),
      ) || currentCreator;

      scoreMap[creator] ??= {
        verified: [],

        completed: [],

        progressed: [],

        created: [],
      };

      const { created } = scoreMap[creator];

      created.push({
        rank: rank + 1,

        level: level.name,

        score: 1,

        link: level.verification,
      });
    }
  });

  // Wrap in extra Object containing the user and total score

  const res = Object.entries(scoreMap).map(([user, scores]) => {
    const { created, verified, completed, progressed } = scores;

    const total = [created, verified, completed, progressed]
      .flat()

      .reduce((prev, cur) => prev + cur.score, 0);

    return {
      user,

      total: round(total),

      ...scores,
    };
  });

  // Sort by total score

  return [res.sort((a, b) => b.total - a.total), errs];
}

export async function fetchScratchPFPs() {
  const list = await fetchList();

  const scoreMap = {};

  const errs = [];

  list.forEach(([level, err], rank) => {
    if (err) {
      errs.push(err);

      return;
    }

    const creators = Array.isArray(level.creators)
      ? level.creators
      : level.creators
        ? [level.creators]
        : [];

    for (let index = 0; index < creators.length; index++) {
      const currentCreator = creators[index];

      const creator = Object.keys(scoreMap).find(
        (u) => u.toLowerCase() === String(currentCreator).toLowerCase(),
      ) || currentCreator;

      scoreMap[creator] ??= {
        verified: [],

        completed: [],

        progressed: [],
      };

      const { verified } = scoreMap[creator];

      verified.push({
        rank: rank + 1,

        level: level.name,

        score: 1,

        link: level.verification,
      });
    }
  });

  // Wrap in extra Object containing the user and total score

  const res = Object.entries(scoreMap).map(([user, scores]) => {
    const { verified, completed, progressed } = scores;

    const total = [verified, completed, progressed]
      .flat()

      .reduce((prev, cur) => prev + cur.score, 0);

    return {
      user,

      total: round(total),

      ...scores,
    };
  });

  // Sort by total score

  return [res.sort((a, b) => b.total - a.total), errs];
}
