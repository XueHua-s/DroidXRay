#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const REPO = "XueHua-s/DroidXRay";
const AUTHOR = "XueHua-s";
const NPM_PACKAGE = "droidxray-mcp-bridge";

const TRACKED_OUTREACH = [
  "ruanyf/weekly#15996",
  "chatmcp/mcpso#10491",
  "punkpeye/awesome-mcp-servers#24273",
  "MobinX/awesome-mcp-list#2338",
  "yzfly/Awesome-MCP-ZH#1842",
  "Heapy/awesome-kotlin#1307",
  "BehiSecc/awesome-claude-skills#2365",
  "jetpack-compose/jetpack-compose-awesome#134",
  "rohitg00/awesome-claude-code-toolkit#1303",
];

function ghApi(endpoint, ...flags) {
  const raw = execFileSync("gh", ["api", endpoint, ...flags], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(raw);
}

function tryGhApi(endpoint, ...flags) {
  try {
    return { ok: true, data: ghApi(endpoint, ...flags) };
  } catch (error) {
    const stderr =
      error && typeof error === "object" && "stderr" in error && error.stderr
        ? String(error.stderr).trim()
        : "";
    const message = stderr || (error instanceof Error ? error.message : String(error));
    return { ok: false, error: message };
  }
}

function extractState(item) {
  if (item.pull_request?.merged_at) {
    return "merged";
  }
  return item.state ?? "unknown";
}

function fetchRepoStats() {
  const repo = ghApi(`repos/${REPO}`);
  return {
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    watchers: repo.subscribers_count ?? 0,
    openIssues: repo.open_issues_count ?? 0,
  };
}

function fetchTraffic() {
  const viewsRes = tryGhApi(`repos/${REPO}/traffic/views`);
  const clonesRes = tryGhApi(`repos/${REPO}/traffic/clones`);
  const referrersRes = tryGhApi(`repos/${REPO}/traffic/popular/referrers`);
  const pathsRes = tryGhApi(`repos/${REPO}/traffic/popular/paths`);

  return {
    views14d: viewsRes.ok
      ? { count: viewsRes.data.count ?? 0, uniques: viewsRes.data.uniques ?? 0 }
      : { available: false, error: viewsRes.error },
    clones14d: clonesRes.ok
      ? { count: clonesRes.data.count ?? 0, uniques: clonesRes.data.uniques ?? 0 }
      : { available: false, error: clonesRes.error },
    popularReferrers: referrersRes.ok
      ? referrersRes.data.map((r) => ({
          referrer: r.referrer,
          count: r.count,
          uniques: r.uniques,
        }))
      : { available: false, error: referrersRes.error },
    popularPaths: pathsRes.ok
      ? pathsRes.data.map((p) => ({
          path: p.path,
          title: p.title,
          count: p.count,
          uniques: p.uniques,
        }))
      : { available: false, error: pathsRes.error },
  };
}

async function fetchNpmPeriod(period) {
  const url = `https://api.npmjs.org/downloads/point/${period}/${NPM_PACKAGE}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  assert.ok(response.ok, `npm download data (${period}) unavailable: HTTP ${response.status}`);
  const data = await response.json();
  assert.equal(data.package, NPM_PACKAGE);
  assert.ok(Number.isSafeInteger(data.downloads) && data.downloads >= 0);
  return {
    downloads: data.downloads,
    start: data.start,
    end: data.end,
  };
}

async function fetchNpmDownloads() {
  const [lastWeek, lastMonth] = await Promise.all([
    fetchNpmPeriod("last-week"),
    fetchNpmPeriod("last-month"),
  ]);
  return { package: NPM_PACKAGE, lastWeek, lastMonth };
}

function fetchGoodFirstIssues() {
  const query = `repos/${REPO}/issues?state=open&labels=good+first+issue&per_page=100`;
  const pages = ghApi(query, "--paginate", "--slurp");
  return pages
    .flat()
    .filter((issue) => !issue.pull_request)
    .map((issue) => ({
      number: issue.number,
      title: issue.title,
      url: issue.html_url,
      comments: issue.comments ?? 0,
      createdAt: issue.created_at,
      updatedAt: issue.updated_at,
    }));
}

function parseRepoFromUrl(repositoryUrl) {
  const marker = "/repos/";
  const idx = String(repositoryUrl ?? "").indexOf(marker);
  return idx >= 0 ? repositoryUrl.slice(idx + marker.length) : "";
}

function fetchExternalOutreach() {
  const trackedSet = new Set();
  const tracked = TRACKED_OUTREACH.map((ref) => {
    const [repoPath, numStr] = ref.split("#");
    const number = Number(numStr);
    trackedSet.add(`${repoPath.toLowerCase()}#${number}`);
    const res = tryGhApi(`repos/${repoPath}/issues/${number}`);
    if (!res.ok) {
      return { ref, repo: repoPath, number, state: "error", error: res.error };
    }
    const item = res.data;
    return {
      ref,
      repo: repoPath,
      number: item.number,
      kind: item.pull_request ? "pr" : "issue",
      state: extractState(item),
      title: item.title,
      url: item.html_url,
      comments: item.comments ?? 0,
      updatedAt: item.updated_at,
    };
  });

  const searchQuery = encodeURIComponent(`author:${AUTHOR} DroidXRay -repo:${REPO}`);
  const searchRes = tryGhApi(`search/issues?q=${searchQuery}&sort=updated&order=desc&per_page=100`);
  const discovered = searchRes.ok
    ? (searchRes.data.items ?? [])
        .map((item) => {
          const repoPath = parseRepoFromUrl(item.repository_url);
          const key = `${repoPath.toLowerCase()}#${item.number}`;
          if (!repoPath || trackedSet.has(key)) {
            return null;
          }
          const state = extractState(item);
          if (state !== "open" && state !== "merged") {
            return null;
          }
          return {
            ref: `${repoPath}#${item.number}`,
            repo: repoPath,
            number: item.number,
            kind: item.pull_request ? "pr" : "issue",
            state,
            title: item.title,
            url: item.html_url,
            comments: item.comments ?? 0,
            updatedAt: item.updated_at,
          };
        })
        .filter(Boolean)
    : { available: false, error: searchRes.error };

  const allItems = Array.isArray(discovered) ? [...tracked, ...discovered] : tracked;
  const counts = { open: 0, merged: 0, closed: 0, error: 0 };
  for (const entry of allItems) {
    if (entry.state in counts) {
      counts[entry.state] += 1;
    }
  }

  return {
    summary: {
      trackedTotal: tracked.length,
      discoveredExtra: Array.isArray(discovered) ? discovered.length : 0,
      ...counts,
    },
    tracked,
    discovered,
  };
}

async function main() {
  // Print aggregates locally. Private traffic details never go into a public issue or CI log.
  const repoStats = fetchRepoStats();
  const traffic = fetchTraffic();
  const npmDownloads = await fetchNpmDownloads();
  const goodFirstIssues = fetchGoodFirstIssues();
  const externalOutreach = fetchExternalOutreach();

  console.log(
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        repo: REPO,
        repoStats,
        traffic,
        npmDownloads,
        goodFirstIssues,
        externalOutreach,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(
    `Adoption review failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
