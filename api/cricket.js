// Free cricket scores proxy using ESPN public scoreboard endpoints.
// No API key required.
// Browser calls: /api/cricket
// Vercel backend calls ESPN.

const DEFAULT_LEAGUES = [
  "1000",
  "11417",
  "1001",
  "11244"
];

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/cricket";

const CACHE_TTL_MS = 20000;

let cache = {
  at: 0,
  data: null
};

function getLeagues() {
  const custom = String(process.env.CRICKET_ESPN_LEAGUES || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return custom.length ? custom : DEFAULT_LEAGUES;
}

function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return fetch(url, {
    signal: controller.signal,
    headers: {
      Accept: "application/json"
    }
  }).finally(() => {
    clearTimeout(timer);
  });
}

function cleanText(value) {
  return String(value || "")
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function cleanScore(value) {
  const score = cleanText(value);

  if (!score || score === "0") {
    return "";
  }

  return score;
}

function formatIstTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "IST";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(date);
}

function normalizeTeam(competitor) {
  const team = competitor?.team || {};

  return {
    name: cleanText(team.displayName || team.shortDisplayName || team.name || "Team"),
    short: cleanText(
      team.abbreviation ||
        team.shortDisplayName ||
        team.displayName ||
        team.name ||
        "TEAM"
    ).toUpperCase(),
    score: cleanScore(competitor?.score),
    logo: cleanText(team.logo || team.icon || ""),
    winner: Boolean(competitor?.winner)
  };
}

function normalizeEvent(event, leagueId) {
  const competition =
    Array.isArray(event?.competitions) && event.competitions.length
      ? event.competitions[0]
      : {};

  const competitors = Array.isArray(competition?.competitors)
    ? competition.competitors
    : [];

  const awayCompetitor =
    competitors.find((item) => item?.homeAway === "away") || competitors[0];

  const homeCompetitor =
    competitors.find((item) => item?.homeAway === "home") || competitors[1];

  const statusType =
    event?.status?.type ||
    competition?.status?.type ||
    {};

  const state = cleanText(statusType.state || "pre").toLowerCase();

  const completed =
    Boolean(statusType.completed) ||
    state === "post" ||
    state === "complete";

  const live =
    state === "in" ||
    cleanText(statusType.name || statusType.detail || "")
      .toLowerCase()
      .includes("live");

  const statusShort = cleanText(
    statusType.shortDetail ||
      statusType.detail ||
      statusType.description ||
      (completed ? "Complete" : live ? "Live" : "Upcoming")
  );

  const home = normalizeTeam(homeCompetitor || {});
  const away = normalizeTeam(awayCompetitor || {});

  const title =
    cleanText(event?.shortName || event?.name || "") ||
    `${away.short} vs ${home.short}`;

  return {
    id: cleanText(event?.id || `${title}-${event?.date || ""}`),
    leagueId: cleanText(leagueId),
    title,
    state: live ? "live" : completed ? "finished" : "upcoming",
    live,
    completed,
    status: statusShort,
    startTimeIST: formatIstTime(event?.date),
    venue: cleanText(
      competition?.venue?.fullName ||
        competition?.venue?.name ||
        ""
    ),
    away,
    home
  };
}

function scorePriority(match) {
  if (match.live) return 0;
  if (match.state === "upcoming") return 1;
  return 2;
}

async function fetchLeagueScoreboard(leagueId) {
  const url = `${ESPN_BASE}/${encodeURIComponent(leagueId)}/scoreboard`;

  const response = await fetchWithTimeout(url);

  if (!response.ok) {
    throw new Error(`League ${leagueId}: HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data?.events)) {
    return [];
  }

  return data.events
    .filter(Boolean)
    .map((event) => normalizeEvent(event, leagueId));
}

async function getAllScores() {
  const leagues = getLeagues();

  const results = await Promise.allSettled(
    leagues.map((leagueId) => fetchLeagueScoreboard(leagueId))
  );

  const map = new Map();
  const sources = [];

  results.forEach((result, index) => {
    if (result.status !== "fulfilled") {
      return;
    }

    sources.push(leagues[index]);

    for (const match of result.value) {
      if (!map.has(match.id)) {
        map.set(match.id, match);
      }
    }
  });

  const scores = Array.from(map.values()).sort((a, b) => {
    const priorityDiff = scorePriority(a) - scorePriority(b);

    if (priorityDiff !== 0) {
      return priorityDiff;
    }

    return String(a.startTimeIST).localeCompare(String(b.startTimeIST));
  });

  return {
    scores: scores.slice(0, 12),
    sources,
    fetchedAt: new Date().toISOString()
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=20, stale-while-revalidate=30"
  );

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Use GET for this API." });
  }

  const force = String(req.query?.refresh || "") === "1";
  const now = Date.now();

  if (!force && cache.data && now - cache.at < CACHE_TTL_MS) {
    return res.status(200).json(cache.data);
  }

  try {
    const data = await getAllScores();

    cache = {
      at: now,
      data
    };

    return res.status(200).json(data);
  } catch (error) {
    return res.status(502).json({
      error: error.message || "Could not load cricket scores.",
      scores: []
    });
  }
};
