// DL Generator backend.
// No AI API key is used.
// All lines are built from the user's own content/header and then validated.

const BANNED_TOKENS = new Set([
  "best",
  "most",
  "top",
  "#1",
  "leading",
  "ultimate",
  "world-class",
  "guaranteed",
  "fastest",
  "newest",
  "perfect"
]);

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "with",
  "is",
  "are",
  "was",
  "were",
  "will",
  "be",
  "been",
  "we",
  "our",
  "you",
  "your",
  "this",
  "that",
  "these",
  "those",
  "it",
  "its",
  "from",
  "by",
  "as"
]);

const REMOVABLE_WORDS = new Set([
  "a",
  "an",
  "the",
  "to",
  "for",
  "with",
  "and",
  "will",
  "is",
  "of",
  "by",
  "from",
  "in",
  "on",
  "at"
]);

const BAD_ENDINGS = new Set([
  "a",
  "an",
  "the",
  "to",
  "for",
  "with",
  "and",
  "of",
  "is",
  "will",
  "by",
  "from",
  "in",
  "on",
  "at"
]);

function cleanText(value) {
  return String(value || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function tokenize(value) {
  const cleaned = cleanText(value).toLowerCase();
  return cleaned.match(/[a-z0-9+#-]+/g) || [];
}

function hasBannedWord(text) {
  const tokens = tokenize(text);
  const lower = cleanText(text).toLowerCase();

  if (tokens.some((token) => BANNED_TOKENS.has(token))) {
    return true;
  }

  if (lower.includes("world class")) {
    return true;
  }

  return false;
}

function hashString(value) {
  let hash = 2166136261;

  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function sortBySeed(items, seed) {
  return [...items]
    .map((item) => ({
      item,
      score: hashString(`${item}::${seed}`)
    }))
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.item);
}

function splitSentences(source) {
  return cleanText(source)
    .replace(/([.!?])\s+/g, "$1\n")
    .split("\n")
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function stripLeadingWords(sentence) {
  let words = tokenize(sentence);

  while (words.length > 0) {
    const first = words[0];

    if (first === "we" || first === "our" || STOPWORDS.has(first)) {
      words = words.slice(1);
      continue;
    }

    break;
  }

  return words.join(" ");
}

function buildCores(source, seed) {
  const cores = [];
  const seen = new Set();

  function addCore(core) {
    const cleaned = cleanText(core);

    if (!cleaned || hasBannedWord(cleaned) || seen.has(cleaned)) {
      return;
    }

    seen.add(cleaned);
    cores.push(cleaned);
  }

  const sentences = splitSentences(source);

  for (const sentence of sentences) {
    addCore(stripLeadingWords(sentence));
  }

  const tokens = tokenize(source);

  for (let size = 2; size <= 10; size += 1) {
    for (let i = 0; i + size <= tokens.length; i += 1) {
      const group = tokens.slice(i, i + size);

      if (group.some((word) => BANNED_TOKENS.has(word))) {
        continue;
      }

      if (STOPWORDS.has(group[0]) || STOPWORDS.has(group[group.length - 1])) {
        continue;
      }

      addCore(group.join(" "));
    }
  }

  return sortBySeed(cores, seed);
}

function buildTails(source, seed) {
  const tails = [];
  const seen = new Set();
  const tokens = tokenize(source);

  for (let size = 2; size <= 6; size += 1) {
    for (let i = 0; i + size <= tokens.length; i += 1) {
      const group = tokens.slice(i, i + size);

      if (group.some((word) => BANNED_TOKENS.has(word))) {
        continue;
      }

      if (["a", "an", "the", "and", "is", "will"].includes(group[0])) {
        continue;
      }

      if (BAD_ENDINGS.has(group[group.length - 1])) {
        continue;
      }

      const tail = group.join(" ");

      if (!seen.has(tail)) {
        seen.add(tail);
        tails.push(tail);
      }
    }
  }

  return sortBySeed(tails, seed);
}

function makeLine(words) {
  return `${words.join(" ")}.`;
}

function endsBadly(line) {
  const words = tokenize(line);
  const last = words[words.length - 1];
  return BAD_ENDINGS.has(last);
}

function fitLineLength(rawLine) {
  let line = cleanText(rawLine).replace(/\s+([.,!?])/g, "$1");

  if (hasBannedWord(line)) {
    return "";
  }

  let words = line.replace(/\.$/, "").split(" ");

  if (words.length < 3) {
    return "";
  }

  if (!/^(We|Our)\s/.test(line)) {
    return "";
  }

  line = makeLine(words);

  if (line.length > 67) {
    for (let i = words.length - 1; i >= 2; i -= 1) {
      if (!REMOVABLE_WORDS.has(words[i])) {
        continue;
      }

      const trialWords = [...words.slice(0, i), ...words.slice(i + 1)];
      const trialLine = makeLine(trialWords);

      if (
        trialLine.length >= 60 &&
        trialLine.length <= 67 &&
        !endsBadly(trialLine)
      ) {
        return trialLine;
      }
    }

    for (let end = words.length - 1; end >= 2; end -= 1) {
      const trialWords = words.slice(0, end);
      const trialLine = makeLine(trialWords);

      if (trialLine.length <= 67) {
        if (trialLine.length >= 60 && !endsBadly(trialLine)) {
          return trialLine;
        }

        break;
      }
    }

    return "";
  }

  if (line.length < 60) {
    return "";
  }

  if (endsBadly(line)) {
    return "";
  }

  return line;
}

function validateLine(line, sourceTokenSet) {
  if (typeof line !== "string") {
    return false;
  }

  if (!/^(We|Our)\s/.test(line)) {
    return false;
  }

  if (line.length < 60 || line.length > 67) {
    return false;
  }

  if (!line.endsWith(".")) {
    return false;
  }

  if (/[\n\r*>`"#]/.test(line)) {
    return false;
  }

  if (hasBannedWord(line)) {
    return false;
  }

  const tokens = tokenize(line);

  for (let i = 1; i < tokens.length; i += 1) {
    if (!sourceTokenSet.has(tokens[i])) {
      return false;
    }
  }

  return true;
}

function normalizedLine(line) {
  return tokenize(line).join(" ");
}

function isTooSimilar(line, previousLines) {
  const lineTokens = tokenize(line).slice(1);
  const lineSet = new Set(lineTokens);

  for (const previous of previousLines) {
    const previousSet = new Set(tokenize(previous).slice(1));

    if (previousSet.size === 0 || lineSet.size === 0) {
      continue;
    }

    let overlap = 0;

    for (const token of lineSet) {
      if (previousSet.has(token)) {
        overlap += 1;
      }
    }

    const lineScore = overlap / lineSet.size;
    const previousScore = overlap / previousSet.size;

    if (lineScore > 0.8 && previousScore > 0.8) {
      return true;
    }
  }

  return false;
}

function generateCandidateLines(input, attempt) {
  const seed = (Number(input.variation) || 0) + attempt * 997;
  const source = cleanText(`${input.header ? `${input.header}. ` : ""}${input.content}`);
  const sourceTokenSet = new Set(tokenize(source));

  const cores = buildCores(source, seed);
  const tails = buildTails(source, seed).slice(0, 80);

  const prefixes =
    attempt % 2 === 0
      ? ["We", "Our"]
      : ["Our", "We"];

  const previousLines = Array.isArray(input.previous)
    ? input.previous.filter((line) => typeof line === "string" && line.trim())
    : [];

  const candidates = [];
  const seen = new Set();

  function addCandidate(rawLine) {
    const line = fitLineLength(rawLine);

    if (!line || !validateLine(line, sourceTokenSet)) {
      return;
    }

    const norm = normalizedLine(line);

    if (seen.has(norm)) {
      return;
    }

    seen.add(norm);
    candidates.push(line);
  }

  for (const prefix of prefixes) {
    for (const core of cores) {
      addCandidate(`${prefix} ${core}.`);

      for (const tail of tails) {
        if (core.includes(tail)) {
          continue;
        }

        addCandidate(`${prefix} ${core} ${tail}.`);
      }
    }
  }

  const previousNorms = new Set(previousLines.map(normalizedLine));
  const finalLines = [];
  const finalNorms = new Set();

  for (const line of candidates) {
    const norm = normalizedLine(line);

    if (previousNorms.has(norm) || finalNorms.has(norm)) {
      continue;
    }

    if (attempt < 3 && isTooSimilar(line, previousLines)) {
      continue;
    }

    finalNorms.add(norm);
    finalLines.push(line);

    if (finalLines.length >= Math.max(input.count * 8, 20)) {
      break;
    }
  }

  return finalLines;
}

function validateFinalSet(lines, expectedCount, sourceTokenSet) {
  if (!Array.isArray(lines)) {
    return "Invalid response format.";
  }

  if (lines.length !== expectedCount) {
    return `Expected ${expectedCount} DLs, but received ${lines.length}.`;
  }

  const seen = new Set();

  for (const line of lines) {
    if (!validateLine(line, sourceTokenSet)) {
      return "A generated DL failed validation.";
    }

    const norm = normalizedLine(line);

    if (seen.has(norm)) {
      return "Duplicate DL found.";
    }

    seen.add(norm);
  }

  return "";
}

function readRequestBody(req) {
  if (typeof req.body === "string") {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch (error) {
      return Promise.reject(new Error("Invalid JSON body."));
    }
  }

  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }

  return new Promise((resolve, reject) => {
    let data = "";
    let tooLarge = false;
    const maxSize = 1000000;

    req.on("data", (chunk) => {
      if (tooLarge) {
        return;
      }

      data += chunk;

      if (data.length > maxSize) {
        tooLarge = true;
        reject(new Error("Request body is too large."));
      }
    });

    req.on("end", () => {
      if (tooLarge) {
        return;
      }

      if (!data) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(data));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });

    req.on("error", () => {
      reject(new Error("Could not read request body."));
    });
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST for this API." });
  }

  try {
    const body = await readRequestBody(req);

    const header = cleanText(body.header || "");
    const content = cleanText(body.content || "");
    const count = Number(body.count);

    if (!content) {
      return res.status(400).json({ error: "Please provide content." });
    }

    if (content.length < 20) {
      return res
        .status(400)
        .json({ error: "Please provide more content to generate valid DLs." });
    }

    if (![2, 3, 5].includes(count)) {
      return res
        .status(400)
        .json({ error: "Please choose 2, 3, or 5 DLs." });
    }

    const previous = Array.isArray(body.previous)
      ? body.previous.filter((line) => typeof line === "string")
      : [];

    const variation = Number(body.variation) || 0;
    const sourceTokenSet = new Set(tokenize(`${header}. ${content}`));

    let lastError = "Could not generate valid DLs.";

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidates = generateCandidateLines(
        {
          header,
          content,
          count,
          previous,
          variation
        },
        attempt
      );

      if (candidates.length < count) {
        lastError = `Could only create ${candidates.length} valid DL(s). Please provide more content.`;
        continue;
      }

      const dls = candidates.slice(0, count);
      const validationError = validateFinalSet(
        dls,
        count,
        sourceTokenSet
      );

      if (validationError) {
        lastError = validationError;
        continue;
      }

      return res.status(200).json({ dls });
    }

    return res.status(422).json({ error: lastError });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
