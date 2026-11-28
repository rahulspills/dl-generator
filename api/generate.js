// DL Generator backend.
// No AI API key is used.
// Generates clean, rule-safe DLs from the user's own content/header.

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
  "are",
  "will",
  "by",
  "from",
  "in",
  "on",
  "at",
  "as"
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

function lowerText(value) {
  return cleanText(value).toLowerCase();
}

function hasBannedWord(text) {
  const tokens = tokenize(text);
  const lower = lowerText(text);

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

function findMarker(text, marker) {
  const haystack = lowerText(text);
  const needle = lowerText(marker);

  if (!needle) {
    return -1;
  }

  let from = 0;

  while (from <= haystack.length) {
    const index = haystack.indexOf(needle, from);

    if (index === -1) {
      return -1;
    }

    const before = index === 0 ? "" : haystack[index - 1];
    const afterIndex = index + needle.length;
    const after = afterIndex >= haystack.length ? "" : haystack[afterIndex];

    const cleanBefore = !/\w/.test(before);
    const cleanAfter = !/\w/.test(after);

    if (cleanBefore && cleanAfter) {
      return index;
    }

    from = index + 1;
  }

  return -1;
}

function cutAtSentenceEnd(value) {
  const match = String(value || "").match(/^[\s\S]*?[.!?](?=\s|$)/);
  const cut = match ? match[0] : String(value || "");
  return cleanText(cut.replace(/[.!?]+$/, ""));
}

function extractAfterMarker(sentence, marker) {
  const index = findMarker(sentence, marker);

  if (index === -1) {
    return "";
  }

  let rest = String(sentence).slice(index + String(marker).length);

  rest = rest.replace(/^\s*[:\-–—]?\s*/, "");

  return cutAtSentenceEnd(rest);
}

function extractBeforeMarker(sentence, marker) {
  const index = findMarker(sentence, marker);

  if (index === -1) {
    return "";
  }

  return cleanText(String(sentence).slice(0, index).replace(/[.!?]+$/, ""));
}

function splitSentences(source) {
  return cleanText(source)
    .replace(/([.!?])\s+(?=[A-Z0-9])/g, "$1\n")
    .split("\n")
    .map((sentence) => cleanText(sentence))
    .filter(Boolean);
}

function parseList(phrase) {
  let value = cleanText(phrase).replace(/[.!?]+$/, "");

  value = value.replace(/,\s*and\s+/gi, ", ");
  value = value.replace(/\s+and\s+/gi, ", ");

  const seen = new Set();
  const parts = [];

  for (const raw of value.split(",")) {
    const part = cleanText(raw).replace(/^and\s+/i, "");

    if (!part) {
      continue;
    }

    const key = lowerText(part);

    if (!seen.has(key)) {
      seen.add(key);
      parts.push(part);
    }
  }

  return parts;
}

function joinNatural(items) {
  const clean = items.map(cleanText).filter(Boolean);

  if (clean.length === 0) {
    return "";
  }

  if (clean.length === 1) {
    return clean[0];
  }

  if (clean.length === 2) {
    return `${clean[0]} and ${clean[1]}`;
  }

  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

function makeSubsets(items, maxSize = 4) {
  const subsets = [];

  for (let mask = 1; mask < 1 << items.length; mask += 1) {
    const picked = items.filter((_, index) => mask & (1 << index));

    if (picked.length > maxSize) {
      continue;
    }

    const joined = joinNatural(picked);

    if (joined) {
      subsets.push(joined);
    }
  }

  return subsets;
}

function lowerFirst(value) {
  const text = cleanText(value);

  if (!text) {
    return "";
  }

  return text.charAt(0).toLowerCase() + text.slice(1);
}

function ensureArticle(phrase) {
  const text = cleanText(phrase).replace(/^and\s+/i, "");

  if (!text) {
    return "";
  }

  if (/^(a|an|the|this|these|those|our|your)\b/i.test(text)) {
    return text;
  }

  return `a ${text}`;
}

function stripArticle(phrase) {
  const text = cleanText(phrase).replace(/^and\s+/i, "");
  return cleanText(text.replace(/^(a|an)\s+/i, ""));
}

function focusVerb(phrase) {
  const words = tokenize(stripArticle(phrase));
  const last = words[words.length - 1] || "";

  if (last.length > 3 && last.endsWith("s") && !last.endsWith("ss")) {
    return "focus";
  }

  return "focuses";
}

function combineWithArticles(items) {
  if (!items.length) {
    return "";
  }

  const first = ensureArticle(items[0]);

  if (items.length === 1) {
    return first;
  }

  const rest = items.slice(1).map(stripArticle);

  if (rest.length === 1) {
    return `${first} and ${rest[0]}`;
  }

  return `${first}, ${rest.slice(0, -1).join(", ")}, and ${rest[rest.length - 1]}`;
}

function adjectivePrefixes(noArticlePhrase) {
  const words = tokenize(noArticlePhrase).filter((word) => !STOPWORDS.has(word));

  if (words.length < 2 || words.length > 4) {
    return [];
  }

  const prefixes = [];

  for (let end = 1; end < words.length; end += 1) {
    const prefix = words.slice(0, end).join(" ");

    if (prefix.length >= 3 && prefix.length <= 30) {
      prefixes.push(prefix);
    }
  }

  return prefixes;
}

function descriptorVariants(descriptorPhrase) {
  const result = {
    withArticle: [],
    noArticle: [],
    adjectives: []
  };

  const seenWith = new Set();
  const seenNo = new Set();
  const seenAdj = new Set();

  function addWith(value) {
    const text = cleanText(value);

    if (!text || hasBannedWord(text) || seenWith.has(lowerText(text))) {
      return;
    }

    seenWith.add(lowerText(text));
    result.withArticle.push(text);
  }

  function addNo(value) {
    const text = cleanText(value);

    if (!text || hasBannedWord(text) || seenNo.has(lowerText(text))) {
      return;
    }

    seenNo.add(lowerText(text));
    result.noArticle.push(text);
  }

  function addAdj(value) {
    const text = cleanText(value);

    if (!text || hasBannedWord(text) || seenAdj.has(lowerText(text))) {
      return;
    }

    seenAdj.add(lowerText(text));
    result.adjectives.push(text);
  }

  addWith(descriptorPhrase);
  addNo(stripArticle(descriptorPhrase));

  const items = parseList(descriptorPhrase);

  for (const item of items) {
    addWith(ensureArticle(item));
    addNo(stripArticle(item));

    for (const prefix of adjectivePrefixes(stripArticle(item))) {
      addAdj(prefix);
    }
  }

  for (const subset of makeSubsets(items, 3)) {
    const subsetItems = parseList(subset);

    addWith(combineWithArticles(subsetItems));
    addNo(joinNatural(subsetItems.map(stripArticle)));

    for (const prefix of adjectivePrefixes(joinNatural(subsetItems.map(stripArticle)))) {
      addAdj(prefix);
    }
  }

  for (const prefix of adjectivePrefixes(stripArticle(descriptorPhrase))) {
    addAdj(prefix);
  }

  return result;
}

function makeTopicStrings(topicItems) {
  const seen = new Set();
  const topics = [];

  function add(value) {
    const text = cleanText(value);

    if (!text || hasBannedWord(text) || seen.has(lowerText(text))) {
      return;
    }

    seen.add(lowerText(text));
    topics.push(text);
  }

  add(joinNatural(topicItems));

  for (const subset of makeSubsets(topicItems, 4)) {
    add(subset);
  }

  return topics;
}

function subjectVariants(subjectPhrase) {
  const seen = new Set();
  const variants = [];

  function add(value) {
    const text = cleanText(value);

    if (!text || hasBannedWord(text) || seen.has(lowerText(text))) {
      return;
    }

    seen.add(lowerText(text));
    variants.push(text);
  }

  const withoutOur = cleanText(subjectPhrase).replace(/^Our\s+/i, "");
  const words = tokenize(withoutOur);

  if (!words.length) {
    return variants;
  }

  const head = words[words.length - 1];
  const adjectives = words
    .slice(0, -1)
    .filter((word) => !STOPWORDS.has(word));

  add(`Our ${words.join(" ")}`);
  add(`Our ${head}`);

  for (const adjective of adjectives) {
    add(`Our ${adjective} ${head}`);
  }

  for (let i = 0; i < adjectives.length; i += 1) {
    for (let j = i + 1; j < adjectives.length; j += 1) {
      add(`Our ${adjectives[i]} ${adjectives[j]} ${head}`);
    }
  }

  for (let i = 0; i < adjectives.length; i += 1) {
    for (let j = i + 1; j < adjectives.length; j += 1) {
      for (let k = j + 1; k < adjectives.length; k += 1) {
        add(`Our ${adjectives[i]} ${adjectives[j]} ${adjectives[k]} ${head}`);
      }
    }
  }

  return variants;
}

function subjectGiveVerb(subjectPhrase) {
  const words = tokenize(subjectPhrase);
  const last = words[words.length - 1] || "";

  if (last.length > 3 && last.endsWith("s") && !last.endsWith("ss")) {
    return "give";
  }

  return "gives";
}

function meaningfulTokens(value) {
  return tokenize(value).filter((word) => !STOPWORDS.has(word) && word.length > 2);
}

function shouldUseHeader(header, content) {
  const headerTokens = meaningfulTokens(header);
  const contentTokens = new Set(meaningfulTokens(content));

  if (!headerTokens.length) {
    return false;
  }

  const overlap = headerTokens.filter((word) => contentTokens.has(word)).length / headerTokens.length;

  if (overlap >= 0.6) {
    return true;
  }

  if (lowerText(content).includes(lowerText(header))) {
    return true;
  }

  const hasUnknownShortWord = headerTokens.some(
    (word) => word.length <= 3 && !contentTokens.has(word)
  );

  if (hasUnknownShortWord) {
    return false;
  }

  return headerTokens.length <= 4 && headerTokens.every((word) => word.length >= 4);
}

function buildContext(header, content) {
  const useHeader = shouldUseHeader(header, content);
  const source = useHeader ? cleanText(`${header}. ${content}`) : cleanText(content);
  const sentences = splitSentences(source);

  const context = {
    source,
    sentences,
    topics: [],
    topicSet: new Set(),
    descriptors: [],
    descriptorSet: new Set(),
    withPhrases: [],
    withSet: new Set(),
    foundedPhrases: [],
    foundedSet: new Set(),
    subjectActions: [],
    subjectActionSet: new Set()
  };

  function addTopicItems(items) {
    for (const item of items) {
      const text = cleanText(item);

      if (!text || hasBannedWord(text) || context.topicSet.has(lowerText(text))) {
        continue;
      }

      context.topicSet.add(lowerText(text));
      context.topics.push(text);
    }
  }

  function addDescriptor(value) {
    const text = cleanText(value).replace(/[.!?]+$/, "");

    if (
      !text ||
      hasBannedWord(text) ||
      /^(the|these|those)\b/i.test(text) ||
      context.descriptorSet.has(lowerText(text))
    ) {
      return;
    }

    context.descriptorSet.add(lowerText(text));
    context.descriptors.push(text);
  }

  function addWithPhrase(value) {
    const text = cleanText(value);

    if (
      !text ||
      hasBannedWord(text) ||
      tokenize(text).length > 6 ||
      context.withSet.has(lowerText(text))
    ) {
      return;
    }

    const phrase = `with ${lowerFirst(text)}`;

    if (context.withSet.has(lowerText(phrase))) {
      return;
    }

    context.withSet.add(lowerText(phrase));
    context.withPhrases.push(phrase);
  }

  function addFoundedPhrase(value) {
    const text = cleanText(value);

    if (!text || context.foundedSet.has(lowerText(text))) {
      return;
    }

    context.foundedSet.add(lowerText(text));
    context.foundedPhrases.push(lowerFirst(text));
  }

  function addSubjectAction(subject, infinitive) {
    const cleanSubject = cleanText(subject);
    const cleanInfinitive = cleanText(infinitive);

    if (
      !cleanSubject ||
      !cleanInfinitive ||
      tokenize(cleanSubject).length > 12 ||
      tokenize(cleanInfinitive).length > 12 ||
      hasBannedWord(cleanSubject) ||
      hasBannedWord(cleanInfinitive)
    ) {
      return;
    }

    const key = `${lowerText(cleanSubject)}::${lowerText(cleanInfinitive)}`;

    if (context.subjectActionSet.has(key)) {
      return;
    }

    context.subjectActionSet.add(key);
    context.subjectActions.push({
      subject: cleanSubject,
      infinitive: cleanInfinitive
    });
  }

  for (const sentence of sentences) {
    const focusMarkers = [
      "focused on",
      "focus on",
      "focuses on",
      "about",
      "including",
      "specializing in"
    ];

    let topicPhrase = "";

    for (const marker of focusMarkers) {
      const after = extractAfterMarker(sentence, marker);

      if (after && tokenize(after).length <= 12) {
        topicPhrase = after;
        break;
      }
    }

    if (topicPhrase) {
      addTopicItems(parseList(topicPhrase));
    }

    const isIndex = findMarker(sentence, "is");
    const areIndex = findMarker(sentence, "are");
    let descriptorMarker = "";

    if (isIndex !== -1 && areIndex !== -1) {
      descriptorMarker = isIndex < areIndex ? "is" : "are";
    } else if (isIndex !== -1) {
      descriptorMarker = "is";
    } else if (areIndex !== -1) {
      descriptorMarker = "are";
    }

    if (descriptorMarker) {
      let descriptor = extractAfterMarker(sentence, descriptorMarker);

      for (const marker of focusMarkers) {
        const index = findMarker(descriptor, marker);

        if (index !== -1) {
          descriptor = cleanText(descriptor.slice(0, index));
          break;
        }
      }

      if (descriptor && tokenize(descriptor).length <= 12) {
        addDescriptor(descriptor);
      }
    }

    const withAfter = extractAfterMarker(sentence, "with");

    if (withAfter) {
      addWithPhrase(withAfter);
    }

    const foundedMatch = String(sentence).match(/\bfounded\s+in\s+\d{4}\b/i);

    if (foundedMatch) {
      addFoundedPhrase(foundedMatch[0]);
    }

    let willGiveIndex = findMarker(sentence, "will give");
    let giveMarker = willGiveIndex !== -1 ? "will give" : "";

    if (!giveMarker) {
      const giveIndex = findMarker(sentence, "give");
      const givesIndex = findMarker(sentence, "gives");

      if (giveIndex !== -1 || givesIndex !== -1) {
        giveMarker = giveIndex !== -1 && (givesIndex === -1 || giveIndex < givesIndex)
          ? "give"
          : "gives";
      }
    }

    if (giveMarker) {
      const afterGive = extractAfterMarker(sentence, giveMarker);
      let infinitive = "";

      const meansIndex = findMarker(afterGive, "the means to");

      if (meansIndex !== -1) {
        infinitive = extractAfterMarker(afterGive, "the means to");
      } else {
        infinitive = cleanText(afterGive.replace(/^you\s+/i, ""));
      }

      const subject = extractBeforeMarker(sentence, giveMarker);

      if (subject && infinitive) {
        addSubjectAction(subject, infinitive);
      }
    }
  }

  if (useHeader) {
    const headerCore = cleanText(String(header).split(/\bwith\b/i)[0]);

    if (headerCore && tokenize(headerCore).length <= 8) {
      addTopicItems(parseList(headerCore));
    }
  }

  context.withPhrases = sortBySeed(context.withPhrases, 17).slice(0, 6);

  return context;
}

function cleanOutputLine(rawLine) {
  let line = cleanText(rawLine)
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/,{2,}/g, ",")
    .replace(/[,.!?]+$/, "");

  line = cleanText(line);

  if (!line) {
    return "";
  }

  return `${line}.`;
}

function hasAdjacentRepeat(tokens) {
  for (let i = 1; i < tokens.length; i += 1) {
    if (tokens[i] === tokens[i - 1]) {
      return true;
    }
  }

  return false;
}

function grammaticalStart(line) {
  return (
    /^We (are|focus on|give)\b/.test(line) ||
    /^Our focus is\b/.test(line) ||
    /^Our .+ focus is\b/.test(line) ||
    /^Our .+ (focus|focuses) on\b/.test(line) ||
    /^Our .+ (give|gives) the means\b/.test(line)
  );
}

function validateQualityLine(line) {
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

  if (/\s{2,}/.test(line)) {
    return false;
  }

  if (hasBannedWord(line)) {
    return false;
  }

  if (!grammaticalStart(line)) {
    return false;
  }

  const tokens = tokenize(line);

  if (tokens.length < 8) {
    return false;
  }

  if (hasAdjacentRepeat(tokens)) {
    return false;
  }

  const last = tokens[tokens.length - 1];

  if (BAD_ENDINGS.has(last)) {
    return false;
  }

  if (/\ba the\b/i.test(line)) {
    return false;
  }

  return true;
}

function normalizedLine(line) {
  return tokenize(line).join(" ");
}

function isTooSimilar(line, previousLines) {
  const lineTokens = tokenize(line).slice(1);
  const lineSet = new Set(lineTokens);

  if (!lineSet.size) {
    return false;
  }

  for (const previous of previousLines) {
    const previousSet = new Set(tokenize(previous).slice(1));

    if (!previousSet.size) {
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

    if (lineScore > 0.82 && previousScore > 0.82) {
      return true;
    }
  }

  return false;
}

function buildCandidateLines(context) {
  const candidates = [];
  const seen = new Set();

  function addCandidate(rawLine) {
    const line = cleanOutputLine(rawLine);

    if (!line || !validateQualityLine(line)) {
      return;
    }

    const key = normalizedLine(line);

    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    candidates.push(line);
  }

  const topicStrings = makeTopicStrings(context.topics);

  const descriptorData = {
    withArticle: [],
    noArticle: [],
    adjectives: []
  };

  const descriptorSeen = {
    withArticle: new Set(),
    noArticle: new Set(),
    adjectives: new Set()
  };

  function addDescriptorData(value, type) {
    const text = cleanText(value);

    if (
      !text ||
      hasBannedWord(text) ||
      descriptorSeen[type].has(lowerText(text))
    ) {
      return;
    }

    descriptorSeen[type].add(lowerText(text));
    descriptorData[type].push(text);
  }

  for (const descriptor of context.descriptors) {
    const variants = descriptorVariants(descriptor);

    for (const item of variants.withArticle) {
      addDescriptorData(item, "withArticle");
    }

    for (const item of variants.noArticle) {
      addDescriptorData(item, "noArticle");
    }

    for (const item of variants.adjectives) {
      addDescriptorData(item, "adjectives");
    }
  }

  const withPhrases = context.withPhrases;
  const foundedPhrases = context.foundedPhrases;

  for (const topic of topicStrings) {
    addCandidate(`We focus on ${topic}.`);
    addCandidate(`Our focus is ${topic}.`);

    for (const adjective of descriptorData.adjectives) {
      addCandidate(`Our ${adjective} focus is ${topic}.`);
    }

    for (const withPhrase of withPhrases) {
      addCandidate(`We focus on ${topic} ${withPhrase}.`);
      addCandidate(`Our focus is ${topic} ${withPhrase}.`);
    }
  }

  for (const descriptor of descriptorData.withArticle) {
    for (const topic of topicStrings) {
      addCandidate(`We are ${descriptor} focused on ${topic}.`);

      for (const founded of foundedPhrases) {
        addCandidate(`We are ${descriptor} ${founded} and focused on ${topic}.`);
      }

      for (const withPhrase of withPhrases) {
        addCandidate(`We are ${descriptor} focused on ${topic} ${withPhrase}.`);
      }
    }
  }

  for (const descriptor of descriptorData.noArticle) {
    const verb = focusVerb(descriptor);

    for (const topic of topicStrings) {
      addCandidate(`Our ${descriptor} ${verb} on ${topic}.`);

      for (const founded of foundedPhrases) {
        addCandidate(`Our ${descriptor} ${founded} and focused on ${topic}.`);
      }

      for (const withPhrase of withPhrases) {
        addCandidate(`Our ${descriptor} ${verb} on ${topic} ${withPhrase}.`);
      }
    }

    for (const adjective of adjectivePrefixes(descriptor)) {
      for (const topic of topicStrings) {
        addCandidate(`Our ${adjective} focus is ${topic}.`);
      }
    }
  }

  for (const action of context.subjectActions) {
    const subjects = subjectVariants(action.subject);
    const infinitive = lowerFirst(action.infinitive);

    for (const subject of subjects) {
      const verb = subjectGiveVerb(subject);

      addCandidate(`${subject} ${verb} the means to ${infinitive}.`);

      for (const withPhrase of withPhrases) {
        addCandidate(`${subject} ${verb} the means to ${infinitive} ${withPhrase}.`);
        addCandidate(`We give the means to ${infinitive} ${withPhrase}.`);
      }
    }
  }

  return candidates;
}

function pickLines(candidates, count, previousLines, variation, attempt) {
  const previousNorms = new Set(previousLines.map(normalizedLine));
  const chosen = [];
  const chosenNorms = new Set();

  const ordered = sortBySeed(candidates, variation + attempt * 9973);

  for (const line of ordered) {
    const norm = normalizedLine(line);

    if (previousNorms.has(norm) || chosenNorms.has(norm)) {
      continue;
    }

    if (attempt < 3 && isTooSimilar(line, previousLines)) {
      continue;
    }

    chosenNorms.add(norm);
    chosen.push(line);

    if (chosen.length === count) {
      break;
    }
  }

  return chosen;
}

function validateFinalSet(lines, expectedCount, previousLines) {
  if (!Array.isArray(lines)) {
    return "Invalid response format.";
  }

  if (lines.length !== expectedCount) {
    return `Expected ${expectedCount} DLs, but received ${lines.length}.`;
  }

  const seen = new Set();
  const previousNorms = new Set(previousLines.map(normalizedLine));

  for (const line of lines) {
    if (!validateQualityLine(line)) {
      return "A generated DL failed validation.";
    }

    const norm = normalizedLine(line);

    if (seen.has(norm)) {
      return "Duplicate DL found.";
    }

    if (previousNorms.has(norm)) {
      return "A previous DL was repeated.";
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
        .json({ error: "Please provide more content to generate clean DLs." });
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
    const context = buildContext(header, content);
    const candidates = buildCandidateLines(context);

    let lastError = "Could not generate clean DLs.";

    if (candidates.length < count) {
      return res.status(422).json({
        error:
          "Could not create enough clean DLs from this content. Please provide more detailed content."
      });
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const chosen = pickLines(candidates, count, previous, variation, attempt);

      if (chosen.length < count) {
        lastError =
          "Could not create enough fresh clean DLs. Please provide more content or refresh with fewer DLs.";
        continue;
      }

      const validationError = validateFinalSet(chosen, count, previous);

      if (validationError) {
        lastError = validationError;
        continue;
      }

      return res.status(200).json({ dls: chosen });
    }

    return res.status(422).json({ error: lastError });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
