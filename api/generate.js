// Low-usage DL Generator backend.
// Provider order:
// 1) Llama-compatible API using LLMA_API_KEY / LLAMA_API_KEY
// 2) Gemini fallback using GEMINI_API_KEY
//
// DL count support: 1 to 10
// Character count: 60 to 65
// Character length is strictly validated.
//
// Do not paste API keys into GitHub.

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const LLAMA_DEFAULT_BASE = "https://api.llama-api.com/v1";

const LLAMA_MODEL_ENV = String(
  process.env.LLAMA_MODEL || process.env.LLMA_MODEL || ""
).trim();

const GEMINI_MODEL_ENV = String(process.env.GEMINI_MODEL || "").trim();

const ALLOWED_COUNTS = Array.from({ length: 10 }, (_, index) => index + 1);
const DEFAULT_COUNT = 3;

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 65;

const MAX_TOTAL_CALLS = 5;
const MAX_LLAMA_CALLS = 3;
const MAX_GEMINI_CALLS = 3;

const REQUEST_TIMEOUT_MS = 8500;
const TOTAL_TIMEOUT_MS = 30000;
const DISCOVERY_TTL_MS = 10 * 60 * 1000;
const MODELS_TIMEOUT_MS = 5000;

// Only stable, free-tier-eligible Gemini text models. Discovery must confirm access.
const GEMINI_FREE_MODELS = [
  "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite",
  "gemini-3-flash", "gemini-3.6-flash", "gemini-3.8-flash"
];
const discoveryCache = new Map();
const workingModels = new Map();
let lastWorkingProvider = "";

const BANNED_WORDS = new Set([
  "best",
  "most",
  "top",
  "#1",
  "leading",
  "ultimate",
  "world-class",
  "world class",
  "guaranteed",
  "fastest",
  "newest",
  "perfect",
  "greatest",
  "finest",
  "superb",
  "unmatched",
  "unbeatable"
]);

const STOP_WORDS = new Set([
  "we",
  "our",
  "the",
  "a",
  "an",
  "and",
  "of",
  "to",
  "in",
  "with",
  "over",
  "has",
  "have",
  "had",
  "by",
  "for",
  "from",
  "on",
  "at",
  "is",
  "are",
  "was",
  "were",
  "that",
  "this",
  "as",
  "than",
  "more",
  "into",
  "their",
  "it",
  "its",
  "been",
  "be",
  "would",
  "will",
  "can",
  "could",
  "should",
  "if",
  "without",
  "less",
  "fewer",
  "last",
  "many"
]);

function cleanText(value) {
  return String(value || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function getLlamaKey() {
  return String(
    process.env.LLMA_API_KEY || process.env.LLAMA_API_KEY || ""
  ).trim();
}

function getGeminiKey() {
  return String(process.env.GEMINI_API_KEY || "").trim();
}

function dlWord(count) {
  return count === 1 ? "DL" : "DLs";
}

function tokenize(value) {
  const cleaned = cleanText(value).toLowerCase();
  return cleaned.match(/[a-z0-9+#-]+/g) || [];
}

function normalizedLine(line) {
  return tokenize(line).join(" ");
}

function normalizeBaseUrl(value) {
  let base = String(value || "").trim();

  if (!base) {
    return "";
  }

  if (!/^https?:\/\//i.test(base)) {
    base = `https://${base}`;
  }

  base = base.replace(/\/+$/, "");
  base = base.replace(/\/chat\/completions$/i, "");
  base = base.replace(/\/models$/i, "");

  return base.replace(/\/+$/, "");
}

function getLlamaBaseCandidates(apiKey) {
  const explicit = normalizeBaseUrl(
    process.env.LLAMA_BASE_URL ||
      process.env.LLMA_BASE_URL ||
      process.env.LLAMA_API_BASE_URL ||
      ""
  );

  if (explicit) {
    return [explicit];
  }

  const key = String(apiKey || "").toLowerCase();

  if (key.startsWith("gsk_")) {
    return ["https://api.groq.com/openai/v1"];
  }

  if (key.startsWith("sk-or")) {
    return ["https://openrouter.ai/api/v1"];
  }

  if (key.startsWith("csk-")) {
    return ["https://api.cerebras.ai/v1"];
  }

  return [
    normalizeBaseUrl(LLAMA_DEFAULT_BASE),
    normalizeBaseUrl("https://api.llama-api.com")
  ];
}

function isTextModel(modelId) {
  return !/whisper|tts|playai|guard|embed|moderation|image|vision|audio|realtime|rerank/i.test(
    String(modelId || "").toLowerCase()
  );
}

function modelKey(value) {
  return String(value || "")
    .replace(/^models\//, "")
    .toLowerCase()
    .trim();
}

function addUnique(list, value) {
  const text = cleanText(value);

  if (!text) {
    return;
  }

  if (!list.some((item) => modelKey(item) === modelKey(text))) {
    list.push(text);
  }
}

function isKnownFreeGemini(model) {
  return GEMINI_FREE_MODELS.includes(modelKey(model));
}

async function fetchJson(url, options, deadline, limit = REQUEST_TIMEOUT_MS) {
  const remaining = Math.min(limit, deadline - Date.now());
  if (remaining <= 0) throw Object.assign(new Error("Deadline exceeded"), { code: "timeout" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remaining);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      // Never log or return raw provider messages (they may contain secrets).
      const status = response.status;
      throw Object.assign(new Error("Provider request failed"), { status,
        code: status === 429 ? "quota" : status === 401 || status === 403 ? "auth" :
          status === 402 ? "billing" : status === 404 ? "unavailable" :
          status === 400 ? "bad_request" : "upstream" });
    }
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw Object.assign(new Error("Provider timed out"), { code: "timeout" });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function diagnostic(provider, phase, error, model) {
  console.warn("dl-generator", JSON.stringify({ provider, phase, model: model || undefined,
    code: error?.code || "unexpected", status: error?.status || undefined }));
}

function cleanGeneratedLine(line) {
  return cleanText(line)
    .replace(/^\s*>\s?/, "")
    .replace(/^(?:dl\s*)?\d+\s*[.):-]\s*/i, "")
    .replace(/^\s*(?:[-*•])\s+/, "")
    .replace(/^["'`*]+|["'`*]+$/g, "")
    .trim();
}

function parseGeneratedText(raw) {
  const text = String(raw || "")
    .replace(/```[a-z]*/gi, "")
    .replace(/```/g, "")
    .trim();

  return text
    .split(/\r?\n/)
    .map(cleanGeneratedLine)
    .filter(Boolean);
}

function hasBannedWord(text) {
  const tokens = tokenize(text);
  const lower = cleanText(text).toLowerCase();

  if (tokens.some((token) => BANNED_WORDS.has(token))) {
    return true;
  }

  if (lower.includes("world class")) {
    return true;
  }

  return false;
}

function hasRedundantExpression(text) {
  const lower = cleanText(text).toLowerCase();

  const badPatterns = [
    /\bprotect(?:s|ing|ed)?\s+(?:our\s+)?environmental\s+protections\b/i,
    /\bsafeguard(?:s|ing|ed)?\s+(?:our\s+)?environmental\s+protections\b/i,
    /\benvironmental\s+protections\s+protections\b/i,
    /\bmore\s+and\s+more\b/i,
    /\bover\s+over\b/i,
    /\bhelp(?:s|ed|ing)?\s+to\s+help\b/i
  ];

  return badPatterns.some((pattern) => pattern.test(lower));
}

function hasUnsupportedOverclaim(line, sourceContent) {
  const lineLower = cleanText(line).toLowerCase();
  const sourceLower = cleanText(sourceContent).toLowerCase();

  const counterfactualSource =
    /without\b/.test(sourceLower) ||
    /would have seen\b/.test(sourceLower) ||
    /fewer\b/.test(sourceLower) ||
    /weaker\b/.test(sourceLower);

  if (
    counterfactualSource &&
    /more fish in the ocean than before/.test(lineLower) &&
    !/more fish in the ocean than before/.test(sourceLower)
  ) {
    return true;
  }

  if (
    /weaker environmental protections/.test(sourceLower) &&
    /stronger environmental protections/.test(lineLower) &&
    !/stronger environmental protections/.test(sourceLower)
  ) {
    return true;
  }

  if (
    /would have seen more extinctions/.test(sourceLower) &&
    /prevent(?:ed|s|ing)?\s+more\s+extinctions/.test(lineLower)
  ) {
    return true;
  }

  if (
    !/save|saved|rescue|rescued/.test(sourceLower) &&
    /\b(?:saved|rescued)\b/.test(lineLower)
  ) {
    return true;
  }

  return false;
}

function hasExcessRepetition(line) {
  const words = tokenize(line);
  const counts = {};

  for (const word of words) {
    if (STOP_WORDS.has(word)) {
      continue;
    }

    counts[word] = (counts[word] || 0) + 1;
  }

  return Object.values(counts).some((count) => count > 1);
}

function similarityScore(a, b) {
  const setA = new Set(tokenize(a).filter((word) => !STOP_WORDS.has(word)));
  const setB = new Set(tokenize(b).filter((word) => !STOP_WORDS.has(word)));

  if (!setA.size || !setB.size) {
    return 0;
  }

  let intersection = 0;

  for (const word of setA) {
    if (setB.has(word)) {
      intersection += 1;
    }
  }

  const union = new Set([...setA, ...setB]).size;

  return union ? intersection / union : 0;
}

function hasEnoughLengthVariety(lines) {
  const lengths = lines.map((line) => line.length);
  const uniqueLengths = new Set(lengths);

  if (lines.length <= 1) {
    return true;
  }

  if (lines.length >= 5) {
    return uniqueLengths.size >= 3;
  }

  return uniqueLengths.size >= 2;
}

function validateSet(lines, expectedCount, previousLines, sourceContent) {
  if (!Array.isArray(lines)) {
    return "AI returned an invalid response.";
  }

  if (lines.length !== expectedCount) {
    return `AI returned ${lines.length} line(s). Expected ${expectedCount}.`;
  }

  const previousNorms = new Set(
    previousLines
      .filter((line) => typeof line === "string")
      .map(normalizedLine)
  );

  const seen = [];

  for (const line of lines) {
    if (!line) {
      return "A generated DL was empty.";
    }

    if (!/^(We|Our)\s/.test(line)) {
      return "A generated DL did not start with We or Our.";
    }

    if (line.length < MIN_DL_LENGTH || line.length > MAX_DL_LENGTH) {
      return `A generated DL had ${line.length} characters. Each DL must be ${MIN_DL_LENGTH} to ${MAX_DL_LENGTH} characters.`;
    }

    if (/["`]|^\s*>/.test(line)) {
      return "A generated DL contained quotes or markdown.";
    }

    if (/[\n\r]/.test(line)) {
      return "A generated DL contained a line break.";
    }

    if (/\s{2,}/.test(line)) {
      return "A generated DL contained extra spaces.";
    }

    if (hasBannedWord(line)) {
      return "A generated DL used a superlative or banned word.";
    }

    if (hasRedundantExpression(line)) {
      return "A generated DL used redundant wording.";
    }

    if (hasUnsupportedOverclaim(line, sourceContent)) {
      return "A generated DL added an unsupported or exaggerated claim.";
    }

    if (hasExcessRepetition(line)) {
      return "A generated DL repeated important words unnecessarily.";
    }

    const norm = normalizedLine(line);

    if (previousNorms.has(norm)) {
      return "A generated DL repeated a previous DL.";
    }

    for (const existing of seen) {
      if (norm === normalizedLine(existing)) {
        return "Two generated DLs were duplicates.";
      }

      if (similarityScore(line, existing) > 0.82) {
        return "Two generated DLs were too similar.";
      }
    }

    seen.push(line);
  }

  if (!hasEnoughLengthVariety(lines)) {
    return "DLs had too little character length variety. Do not make every DL the same length.";
  }

  return "";
}

function buildUserPrompt({ header, content, count, previous, feedback }) {
  const headerBlock = header ? `Header: ${header}` : "Header: None";

  const previousBlock =
    previous.length > 0
      ? previous.map((line) => `- ${line}`).join("\n")
      : "None";

  const feedbackBlock = feedback
    ? `\nPrevious validator feedback: ${feedback}\nFix this in the next try.\n`
    : "";

  const countLabel = `${count} ${dlWord(count)}`;

  return `${headerBlock}
Content: ${content}

Task:
Write exactly ${countLabel}.

Avoid repeating these previous DLs:
${previousBlock}
${feedbackBlock}

Strict DL requirements:

1. Grammar and Sentence Structure
- Generate grammatically correct and natural-sounding English.
- Avoid awkward sentence constructions.
- Ensure correct subject-verb agreement and tense usage.
- Use natural word combinations and expressions.

2. Preserve Original Meaning
- Use only information provided in the source content.
- Do not introduce new facts, claims, services, benefits, or assumptions.
- Do not exaggerate or change the original message.
- Do not create claims that are not explicitly supported by the content.

3. Avoid Repetitive Wording
- Do not repeat the same words unnecessarily within a DL.
- Avoid repeating similar sentence structures across all ${countLabel}.
- Each DL must communicate a distinct aspect of the provided content.
- Avoid keyword stuffing and unnatural keyword placement.

4. Improve Word Selection
- Replace awkward expressions with natural alternatives.
- Use contextually appropriate terminology.
- Avoid vague or misleading words.
- Maintain the original industry's terminology and intended meaning.
- Example: write "Protect fish populations in the ocean" instead of "Maintain fish in the ocean."

5. Careful Counterfactual Meaning
- If the content says or implies "without action, the result would have been worse", treat it carefully.
- Use wording like "helped prevent", "helped maintain", "helped protect", "helped avoid", or "helped support".
- Do not turn counterfactual statements into exaggerated direct claims.
- Do not say "more than before" unless the source directly says "more than before".
- If the content says "weaker environmental protections", write carefully. Do not exaggerate it into an unsupported stronger claim.

6. Avoid Redundant Expressions
- Do not use phrases that repeat the same meaning.
- Avoid redundant combinations such as "protect environmental protections".
- Use concise and meaningful expressions instead.

7. Header Relevance
- When a header is provided, every DL must relate directly to that header.
- Do not generate unrelated descriptions.
- Maintain consistency between the header and source content.

8. Required Starting Words
- Every DL must start with exactly "We" or "Our".
- Do not use any other opening words.

9. Avoid Superlatives
- Never use: Best, Top, Greatest, Leading, Ultimate, Finest, Most, #1, World-class, Guaranteed, Fastest, Newest, Perfect.
- Keep descriptions factual and neutral.

10. Generate Exactly ${countLabel}
- Always generate exactly ${countLabel}.
- Each DL must present a different angle of the source content.
- Avoid producing DLs with almost identical meanings.
- Keep all DLs relevant to the provided header and content.

11. Character Variety
- Every DL must be between ${MIN_DL_LENGTH} and ${MAX_DL_LENGTH} characters.
- Do not make every DL the same character length.
- Do not make every DL 64 characters.
- Vary the lengths naturally, for example some at 60, 61, 62, 63, 64, or 65 characters.

12. Final Quality Priority
- Accuracy is the highest priority.
- Original meaning is the highest priority.
- Grammar is the highest priority.
- Character count is the highest priority.
- Creative wording is less important than accuracy.

Character and format rules:
- Output only ${countLabel}.
- One DL per line.
- Every DL must be between ${MIN_DL_LENGTH} and ${MAX_DL_LENGTH} characters including spaces and punctuation.
- Count characters carefully.
- No intro.
- No title.
- No labels.
- No numbering.
- No bullets.
- No quotes.
- No markdown.
- No explanation.

Return only ${countLabel}.`;
}

function eligibleLlama(model, base) {
  if (!isTextModel(model)) return false;
  // OpenRouter has paid models alongside explicit free routes.
  if (new URL(base).hostname === "openrouter.ai") return /:free$/i.test(model);
  // Stay on the existing provider and text-model families; never introduce new services.
  return /llama|qwen|mistral|gemma|gpt-oss/i.test(model);
}

function orderedModels(provider, models, pinned) {
  const out = [];
  for (const candidate of [workingModels.get(provider), pinned, ...models]) {
    if (candidate && models.some(m => modelKey(m) === modelKey(candidate))) addUnique(out, candidate);
  }
  return out;
}

async function discover(provider, key, deadline) {
  const cached = discoveryCache.get(provider);
  if (cached && cached.expires > Date.now()) return cached;
  if (provider === "gemini") {
    const models = [];
    let next;
    for (let page = 0; page < 3; page++) {
      const url = new URL(GEMINI_BASE + "/models");
      url.searchParams.set("pageSize", "1000");
      if (next) url.searchParams.set("pageToken", next);
      const data = await fetchJson(url.toString(), {
        headers: { "x-goog-api-key": key }
      }, deadline, MODELS_TIMEOUT_MS);
      for (const entry of data.models || []) {
        if (entry.supportedGenerationMethods?.includes("generateContent") && isKnownFreeGemini(entry.name))
          addUnique(models, modelKey(entry.name));
      }
      next = data.nextPageToken;
      if (!next) break;
    }
    models.sort((a,b) => GEMINI_FREE_MODELS.indexOf(a) - GEMINI_FREE_MODELS.indexOf(b));
    if (!models.length) throw Object.assign(new Error("No eligible Gemini models"), {code:"unavailable"});
    const result = { models, expires: Date.now() + DISCOVERY_TTL_MS };
    discoveryCache.set(provider, result);
    return result;
  }
  let lastError;
  for (const base of getLlamaBaseCandidates(key)) {
    try {
      const data = await fetchJson(base + "/models", { headers: { Authorization: "Bearer " + key } }, deadline, MODELS_TIMEOUT_MS);
      const models = (data.data || []).map(m => typeof m === "string" ? m : m?.id)
        .filter(m => typeof m === "string" && eligibleLlama(m, base));
      // Prefer Llama models, then other eligible text models from the same provider.
      models.sort((a,b) => Number(/llama/i.test(b)) - Number(/llama/i.test(a)));
      if (!models.length) throw Object.assign(new Error("No eligible Llama models"), {code:"unavailable"});
      const result = { base, models, expires: Date.now() + DISCOVERY_TTL_MS };
      discoveryCache.set(provider, result);
      return result;
    } catch (error) {
      lastError = error;
      diagnostic(provider, "discovery", error);
      if (["auth","quota","billing"].includes(error.code)) break;
    }
  }
  throw lastError || Object.assign(new Error("No model"), { code: "unavailable" });
}

async function callProvider(provider, key, base, model, prompt, deadline) {
  const system = "Write accurate, distinct DLs using only supplied facts. Each must start with We or Our and contain exactly 60–65 characters including spaces. Return only the requested lines, one per line.";
  if (provider === "gemini") {
    const data = await fetchJson(GEMINI_BASE + "/models/" + encodeURIComponent(modelKey(model)) + ":generateContent", {
      method: "POST", headers: {"Content-Type":"application/json", "x-goog-api-key":key},
      body: JSON.stringify({systemInstruction:{parts:[{text:system}]},
        contents:[{role:"user",parts:[{text:prompt}]}],
        generationConfig:{temperature:0.3,maxOutputTokens:2048}})
    }, deadline);
    return (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("\n");
  }
  const data = await fetchJson(base + "/chat/completions", {
    method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body: JSON.stringify({model,messages:[{role:"system",content:system},{role:"user",content:prompt}],
      temperature:0.3,max_tokens:1200})
  }, deadline);
  return data.choices?.[0]?.message?.content || "";
}

function collectValid(raw, accepted, previous, content, count) {
  let feedback = "";
  for (const line of parseGeneratedText(raw)) {
    if (accepted.length >= count) break;
    const seen = [...previous, ...accepted];
    const error = validateSet([line], 1, seen, content);
    if (error) { feedback = error; continue; }
    if (seen.some(old => similarityScore(line, old) > 0.82)) {
      feedback = "A line was too similar to an earlier DL."; continue;
    }
    accepted.push(line);
  }
  return feedback || "Return only the remaining distinct DLs.";
}

function readRequestBody(req) {
  if (typeof req.body === "string" || Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString());
  return req.body;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({error:"Use POST for this API."});
  let body;
  try { body = readRequestBody(req); } catch { return res.status(400).json({error:"Invalid JSON body."}); }
  if (!body || typeof body !== "object" || typeof body.content !== "string" ||
      (body.header != null && typeof body.header !== "string"))
    return res.status(400).json({error:"Please provide valid text content."});
  const header = cleanText(body.header);
  const content = cleanText(body.content);
  const count = body.count == null ? DEFAULT_COUNT : Number(body.count);
  if (!Number.isInteger(count) || count < 1 || count > 10)
    return res.status(400).json({error:"Select between 1 and 10 DLs."});
  if (content.length < 20) return res.status(400).json({error:"Please provide at least 20 characters of content."});
  if (content.length > 16000 || header.length > 500 ||
      (Array.isArray(body.previous) && body.previous.length > 500))
    return res.status(413).json({error:"Input or previous DL history is too large. Start a new batch or shorten your content."});
  const previous = Array.isArray(body.previous) ? body.previous.filter(v => typeof v === "string")
    .map(cleanText).filter(v => v.length >= MIN_DL_LENGTH && v.length <= MAX_DL_LENGTH) : [];
  const keys = { llama: getLlamaKey(), gemini: getGeminiKey() };
  const providers = ["llama","gemini"].filter(p => keys[p]);
  if (lastWorkingProvider === "gemini") providers.reverse();
  if (!providers.length) return res.status(503).json({error:"No AI provider is configured. Please contact the site owner."});
  const accepted = [];
  const failures = [];
  const used = new Set();
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  let calls = 0, feedback = "";
  for (const provider of providers) {
    if (calls >= MAX_TOTAL_CALLS || Date.now() >= deadline) break;
    // Reserve time to try the next configured provider if this one is slow.
    const providerDeadline = provider === providers[0] && providers.length > 1
      ? Math.min(deadline, Date.now() + 14000) : deadline;
    let plan;
    try { plan = await discover(provider, keys[provider], providerDeadline); }
    catch (error) { diagnostic(provider,"discovery",error); failures.push(error.code || "upstream"); continue; }
    const models = orderedModels(provider, plan.models, provider === "llama" ? LLAMA_MODEL_ENV : GEMINI_MODEL_ENV);
    let cursor = 0;
    const maxCalls = provider === "llama" ? MAX_LLAMA_CALLS : MAX_GEMINI_CALLS;
    for (let attempt = 0; attempt < maxCalls && calls < MAX_TOTAL_CALLS && Date.now() < providerDeadline && models.length; attempt++) {
      const model = models[cursor % models.length];
      const missing = count - accepted.length;
      if (!missing) break;
      calls++;
      try {
        // Request extra candidates on larger batches. Only validated lines are retained.
        const requested = Math.min(10, missing + (missing >= 2 ? 2 : 1));
        const prompt = buildUserPrompt({header,content,count:requested,previous:[...previous,...accepted],feedback});
        const raw = await callProvider(provider,keys[provider],plan.base,model,prompt,providerDeadline);
        const before = accepted.length;
        feedback = collectValid(raw,accepted,previous,content,count);
        if (accepted.length > before) {
          used.add(provider);
          workingModels.set(provider,model);
          lastWorkingProvider = provider;
        } else { failures.push("validation"); diagnostic(provider,"validation",{code:"no_valid_lines"},model); cursor++; }
        if (accepted.length === count) return res.status(200).json({dls:accepted,provider:[...used].join(" + ")});
      } catch (error) {
        failures.push(error.code || "upstream");
        diagnostic(provider,"generation",error,model);
        if (["auth","billing","quota"].includes(error.code)) break;
        if (["unavailable","bad_request"].includes(error.code)) {
          discoveryCache.delete(provider);
          workingModels.delete(provider);
          models.splice(cursor % models.length, 1);
          continue;
        }
        cursor++;
      }
    }
  }
  if (accepted.length) return res.status(200).json({dls:accepted,provider:[...used].join(" + "),partial:true,
    warnings:[`Generated ${accepted.length} of ${count} valid DLs. Use More to request additional lines.`]});
  const quota = failures.includes("quota");
  const invalid = failures.includes("validation");
  return res.status(quota ? 429 : invalid ? 422 : 503).json({error:quota ?
    "AI quota is temporarily exhausted. Please try again later." : invalid ?
    "AI could not produce valid 60–65 character DLs. Try adding more source details or requesting fewer DLs." :
    "AI providers are currently unavailable. Please try again later."});
};
