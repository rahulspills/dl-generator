// Low-usage DL Generator backend.
// Provider order:
// 1) Llama-compatible API using LLMA_API_KEY / LLAMA_API_KEY
// 2) Gemini fallback using GEMINI_API_KEY
//
// DL rules implemented:
// - UI count is respected: 2, 3, or 5
// - Character count: 60 to 65
// - Every DL starts with We or Our
// - No superlatives / banned words
// - Preserve original meaning
// - Avoid unsupported claims
// - Avoid redundant wording
// - Avoid repetition and near-duplicate DLs
// - Header relevance instructed to AI
// - Avoid all DLs having the same character length
// - Final validation before display
//
// Do not paste API keys into GitHub.

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const LLAMA_DEFAULT_BASE = "https://api.llama-api.com/v1";

const LLAMA_MODEL_ENV = String(
  process.env.LLAMA_MODEL || process.env.LLMA_MODEL || ""
).trim();

const GEMINI_MODEL_ENV = String(process.env.GEMINI_MODEL || "").trim();

const ALLOWED_COUNTS = [2, 3, 5];
const DEFAULT_COUNT = 3;

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 65;

const MAX_TOTAL_CALLS = 8;
const MAX_LLAMA_CALLS = 4;
const MAX_GEMINI_CALLS = 4;

const REQUEST_TIMEOUT_MS = 12000;
const MODELS_TIMEOUT_MS = 5000;

const TEMPORARY_STATUSES = new Set([429, 500, 502, 503, 504]);

const LLAMA_FALLBACK_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.3-70b",
  "llama3.3-70b",
  "llama-3.1-8b-instant",
  "llama-3.1-8b",
  "llama3.1-8b",
  "llama3.1-70b",
  "llama-3.1-70b-versatile"
];

const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash"
];

let cachedWorking = {
  provider: "",
  model: ""
};

const BANNED_WORDS = new Set([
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

function parseCount(value) {
  const match = String(value || "").match(/\d+/);
  const count = Number(match ? match[0] : value);

  return ALLOWED_COUNTS.includes(count) ? count : DEFAULT_COUNT;
}

function isTemporaryStatus(status) {
  return TEMPORARY_STATUSES.has(Number(status));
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

function llamaModelScore(modelId) {
  const id = modelKey(modelId);
  const working = cachedWorking.provider === "llama" ? cachedWorking.model : "";

  if (working && modelKey(working) === id) {
    return 1000;
  }

  if (LLAMA_MODEL_ENV && modelKey(LLAMA_MODEL_ENV) === id) {
    return 950;
  }

  if (id.includes("3.3") && id.includes("70b")) {
    return 900;
  }

  if (id.includes("3.3")) {
    return 880;
  }

  if (id.includes("3.1") && id.includes("8b")) {
    return 870;
  }

  if (id.includes("8b")) {
    return 860;
  }

  if (id.includes("70b")) {
    return 850;
  }

  if (id.includes("llama")) {
    return 800;
  }

  if (id.includes("deepseek") || id.includes("qwen") || id.includes("mistral")) {
    return 500;
  }

  return 100;
}

function sortLlamaModels(models) {
  return [...models].sort((a, b) => {
    const diff = llamaModelScore(b) - llamaModelScore(a);
    return diff || modelKey(a).localeCompare(modelKey(b));
  });
}

function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return fetch(url, {
    ...options,
    signal: controller.signal
  }).finally(() => {
    clearTimeout(timer);
  });
}

async function readErrorDetail(response) {
  try {
    const data = await response.json();
    return data?.error?.message || JSON.stringify(data);
  } catch (error) {
    return response.text().catch(() => "");
  }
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
      if (norm === existing) {
        return "Two generated DLs were duplicates.";
      }

      if (similarityScore(line, existing) > 0.72) {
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

  return `${headerBlock}
Content: ${content}

Task:
Write exactly ${count} DLs.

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
- Avoid repeating similar sentence structures across all ${count} DLs.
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

10. Generate Exactly ${count} Distinct DLs
- Always generate exactly ${count} DLs.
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
- Output only ${count} lines.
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

Return only the ${count} lines.`;
}

async function getLlamaModels(apiKey, base) {
  const response = await fetchWithTimeout(
    `${base}/models`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    },
    MODELS_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw Object.assign(new Error(detail || `HTTP ${response.status}`), {
      status: response.status
    });
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Invalid Llama models response.");
  }

  const ids = Array.isArray(data?.data)
    ? data.data
        .map((item) => (typeof item === "string" ? item : item?.id))
        .filter(Boolean)
        .map((id) => String(id).trim())
    : [];

  return [...new Set(ids)].filter(Boolean).filter(isTextModel);
}

async function discoverLlama(apiKey) {
  const bases = getLlamaBaseCandidates(apiKey);
  const notes = [];

  for (const base of bases) {
    try {
      const models = await getLlamaModels(apiKey, base);

      if (models.length) {
        return {
          base,
          models,
          notes
        };
      }

      notes.push(`${base}: no text models found.`);
    } catch (error) {
      notes.push(`${base}: ${error.message || "model discovery failed"}`);
    }
  }

  const fallback = [];
  addUnique(fallback, LLAMA_MODEL_ENV);

  for (const model of LLAMA_FALLBACK_MODELS) {
    addUnique(fallback, model);
  }

  return {
    base: bases[0],
    models: fallback,
    notes
  };
}

function buildLlamaModelPlan(discoveredModels) {
  const plan = [];

  addUnique(plan, LLAMA_MODEL_ENV);

  if (cachedWorking.provider === "llama") {
    addUnique(plan, cachedWorking.model);
  }

  for (const model of discoveredModels || []) {
    addUnique(plan, model);
  }

  for (const model of LLAMA_FALLBACK_MODELS) {
    addUnique(plan, model);
  }

  return sortLlamaModels(plan).slice(0, MAX_LLAMA_CALLS);
}

function extractOpenAIText(data) {
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content === "string" && content.trim()) {
    return content.trim();
  }

  return "";
}

async function callLlama({ apiKey, base, model, prompt }) {
  const response = await fetchWithTimeout(
    `${base}/chat/completions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a precise DL writer. Generate the exact requested number of distinct, grammatically correct DLs from the supplied content. Preserve the original meaning and never add unsupported claims. Treat counterfactual wording like 'without action, results would have been worse' carefully. Use 'helped prevent', 'helped maintain', 'helped protect', or 'helped avoid'. Do not exaggerate. Avoid superlatives, redundancy, repetition, awkward wording, and identical character lengths. Every DL must start with We or Our and be between 60 and 65 characters."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.3,
        top_p: 0.85,
        max_tokens: 800
      })
    },
    REQUEST_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    const status = response.status;

    if (
      status === 400 &&
      /api key|api_key|key not valid|invalid.*key|incorrect api key/i.test(detail)
    ) {
      throw Object.assign(new Error(`Llama API key is not valid. ${detail}`), {
        status,
        invalidKey: true
      });
    }

    if (status === 401 || status === 403) {
      throw Object.assign(
        new Error(`Llama API key is invalid or not allowed. ${detail}`),
        { status, invalidKey: true }
      );
    }

    if (status === 402) {
      throw Object.assign(new Error(`Llama billing/payment issue. ${detail}`), {
        status
      });
    }

    if (status === 429 || isTemporaryStatus(status)) {
      throw Object.assign(
        new Error(`Llama temporary error (${status}). ${detail}`),
        { status, temporary: true }
      );
    }

    if (status === 404 || status === 400) {
      throw Object.assign(new Error(`Llama model is unavailable. ${detail}`), {
        status,
        modelUnavailable: true
      });
    }

    throw Object.assign(new Error(`Llama API error (${status}). ${detail}`), {
      status
    });
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Llama returned an invalid response.");
  }

  const rawText = extractOpenAIText(data);

  if (!rawText) {
    throw new Error("Llama did not return text.");
  }

  return rawText;
}

function normalizeGeminiModel(value) {
  let model = String(value || "").trim();

  if (!model) {
    return "";
  }

  model = model.replace(/^models\//, "");

  return `models/${model}`;
}

function buildGeminiModelPlan() {
  const plan = [];

  addUnique(plan, GEMINI_MODEL_ENV);

  if (cachedWorking.provider === "gemini") {
    addUnique(plan, cachedWorking.model);
  }

  for (const model of GEMINI_MODELS) {
    addUnique(plan, model);
  }

  return plan.slice(0, MAX_GEMINI_CALLS);
}

function extractGeminiText(data) {
  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];

  for (const candidate of candidates) {
    const parts = Array.isArray(candidate?.content?.parts)
      ? candidate.content.parts
      : [];

    const text = parts
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n")
      .trim();

    if (text) {
      return text;
    }
  }

  return "";
}

async function callGemini({ apiKey, model, prompt }) {
  const url = `${GEMINI_BASE}/${normalizeGeminiModel(model)}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text:
                "You are a precise DL writer. Generate the exact requested number of distinct, grammatically correct DLs from the supplied content. Preserve the original meaning and never add unsupported claims. Treat counterfactual wording like 'without action, results would have been worse' carefully. Use 'helped prevent', 'helped maintain', 'helped protect', or 'helped avoid'. Do not exaggerate. Avoid superlatives, redundancy, repetition, awkward wording, and identical character lengths. Every DL must start with We or Our and be between 60 and 65 characters."
            }
          ]
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: prompt
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.3,
          topP: 0.85,
          maxOutputTokens: 800,
          candidateCount: 1
        }
      })
    },
    REQUEST_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    const status = response.status;

    if (
      status === 400 &&
      /api key|api_key|key not valid|invalid.*key/i.test(detail)
    ) {
      throw Object.assign(new Error(`Gemini API key is not valid. ${detail}`), {
        status,
        invalidKey: true
      });
    }

    if (status === 401 || status === 403) {
      throw Object.assign(
        new Error(`Gemini API key is invalid or not allowed. ${detail}`),
        { status, invalidKey: true }
      );
    }

    if (status === 402) {
      throw Object.assign(new Error(`Gemini billing/payment issue. ${detail}`), {
        status
      });
    }

    if (status === 429 || isTemporaryStatus(status)) {
      throw Object.assign(
        new Error(`Gemini temporary error (${status}). ${detail}`),
        { status, temporary: true }
      );
    }

    if (status === 404 || status === 400) {
      throw Object.assign(new Error(`Gemini model is unavailable. ${detail}`), {
        status,
        modelUnavailable: true
      });
    }

    throw Object.assign(new Error(`Gemini API error (${status}). ${detail}`), {
      status
    });
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Gemini returned an invalid response.");
  }

  const rawText = extractGeminiText(data);

  if (!rawText) {
    throw new Error("Gemini did not return text.");
  }

  return rawText;
}

function sendSuccess(res, lines, providerLabel) {
  return res.status(200).json({
    dls: lines,
    provider: providerLabel
  });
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
    const count = parseCount(body.count);

    if (!content) {
      return res.status(400).json({ error: "Please provide content." });
    }

    if (content.length < 20) {
      return res.status(400).json({
        error: "Please provide more content to generate valid DLs."
      });
    }

    const llamaKey = getLlamaKey();
    const geminiKey = getGeminiKey();

    if (!llamaKey && !geminiKey) {
      return res.status(500).json({
        error:
          "No API key found. Add LLMA_API_KEY and/or GEMINI_API_KEY in Vercel Environment Variables and redeploy."
      });
    }

    const previous = Array.isArray(body.previous)
      ? body.previous
          .filter((line) => typeof line === "string")
          .map(cleanText)
          .filter(Boolean)
      : [];

    let totalCalls = 0;
    let lastDetail = "Could not generate valid DLs.";
    let sawTemporary = false;
    let sawInvalidKey = false;
    let finalStatus = 422;

    const tried = [];

    // 1) Try Llama first.
    if (llamaKey) {
      let llamaCalls = 0;
      let llamaFeedback = "";

      try {
        const discovery = await discoverLlama(llamaKey);
        const models = buildLlamaModelPlan(discovery.models);

        for (const model of models) {
          if (llamaCalls >= MAX_LLAMA_CALLS || totalCalls >= MAX_TOTAL_CALLS) {
            break;
          }

          llamaCalls += 1;
          totalCalls += 1;

          const label = `Llama / ${model}`;
          tried.push(label);

          try {
            const prompt = buildUserPrompt({
              header,
              content,
              count,
              previous,
              feedback: llamaFeedback
            });

            const rawText = await callLlama({
              apiKey: llamaKey,
              base: discovery.base,
              model,
              prompt
            });

            const lines = parseGeneratedText(rawText);
            const validationError = validateSet(
              lines,
              count,
              previous,
              content
            );

            if (!validationError) {
              cachedWorking = {
                provider: "llama",
                model
              };

              return sendSuccess(res, lines, label);
            }

            lastDetail = `${label}: ${validationError}`;
            llamaFeedback = validationError;
          } catch (error) {
            const status = error.status || 500;
            const message = error.message || "Llama request failed.";

            lastDetail = `${label}: ${message}`;

            if (error.invalidKey || status === 401 || status === 403) {
              sawInvalidKey = true;
              break;
            }

            if (status === 402) {
              finalStatus = 402;
              break;
            }

            if (error.temporary || isTemporaryStatus(status)) {
              sawTemporary = true;
              continue;
            }

            if (error.modelUnavailable) {
              continue;
            }

            break;
          }
        }
      } catch (error) {
        lastDetail = `Llama setup failed: ${error.message || "unknown error"}`;
      }
    }

    // 2) Try Gemini fallback.
    if (geminiKey) {
      let geminiCalls = 0;
      let geminiFeedback = "";

      const models = buildGeminiModelPlan();

      for (const model of models) {
        if (geminiCalls >= MAX_GEMINI_CALLS || totalCalls >= MAX_TOTAL_CALLS) {
          break;
        }

        geminiCalls += 1;
        totalCalls += 1;

        const label = `Gemini / ${normalizeGeminiModel(model)}`;
        tried.push(label);

        try {
          const prompt = buildUserPrompt({
            header,
            content,
            count,
            previous,
            feedback: geminiFeedback
          });

          const rawText = await callGemini({
            apiKey: geminiKey,
            model,
            prompt
          });

          const lines = parseGeneratedText(rawText);
          const validationError = validateSet(
            lines,
            count,
            previous,
            content
          );

          if (!validationError) {
            cachedWorking = {
              provider: "gemini",
              model
            };

            return sendSuccess(res, lines, label);
          }

          lastDetail = `${label}: ${validationError}`;
          geminiFeedback = validationError;
        } catch (error) {
          const status = error.status || 500;
          const message = error.message || "Gemini request failed.";

          lastDetail = `${label}: ${message}`;

          if (error.invalidKey || status === 401 || status === 403) {
            sawInvalidKey = true;
            return res.status(status).json({ error: message });
          }

          if (status === 402) {
            return res.status(402).json({ error: message });
          }

          if (error.temporary || isTemporaryStatus(status)) {
            sawTemporary = true;
            continue;
          }

          if (error.modelUnavailable) {
            continue;
          }

          break;
        }
      }
    } else {
      lastDetail +=
        " Gemini fallback was skipped because GEMINI_API_KEY is missing.";
    }

    if (sawTemporary) {
      finalStatus = 503;
    } else if (sawInvalidKey && !tried.length) {
      finalStatus = 401;
    }

    return res.status(finalStatus).json({
      error: `${lastDetail} Tried: ${tried.join(", ") || "none"}`
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
