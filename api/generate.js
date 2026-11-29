// Low-usage DL Generator backend.
// Provider order:
// 1) Llama-compatible API using LLMA_API_KEY / LLAMA_API_KEY
// 2) Gemini fallback using GEMINI_API_KEY
//
// Character length is now non-blocking.
// DLs will still be visible even if length is outside the preferred range.
//
// Do not paste API keys into GitHub.

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const LLAMA_DEFAULT_BASE = "https://api.llama-api.com/v1";

const LLAMA_MODEL_ENV = String(
  process.env.LLAMA_MODEL || process.env.LLMA_MODEL || ""
).trim();

const GEMINI_MODEL_ENV = String(process.env.GEMINI_MODEL || "").trim();

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 67;

const MAX_TOTAL_CALLS = 4;
const MAX_LLAMA_CALLS = 2;
const MAX_GEMINI_CALLS = 2;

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
  "perfect"
]);

function cleanText(value) {
  return String(value || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function getLlamaKey() {
  return String(process.env.LLMA_API_KEY || process.env.LLAMA_API_KEY || "").trim();
}

function getGeminiKey() {
  return String(process.env.GEMINI_API_KEY || "").trim();
}

function parseCount(value) {
  const match = String(value || "").match(/\d+/);
  const count = Number(match ? match[0] : value);
  return [2, 3, 5].includes(count) ? count : NaN;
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
    LLAMA_DEFAULT_BASE,
    "https://api.llama-api.com"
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

function validateSet(lines, expectedCount, previousLines) {
  if (!Array.isArray(lines)) {
    return "AI returned an invalid response.";
  }

  if (lines.length !== expectedCount) {
    return `AI returned ${lines.length} line(s). Expected ${expectedCount}.`;
  }

  const seen = new Set();

  const previousNorms = new Set(
    previousLines
      .filter((line) => typeof line === "string")
      .map(normalizedLine)
  );

  for (const line of lines) {
    if (!line) {
      return "A generated line was empty.";
    }

    if (!/^(We|Our)\s/.test(line)) {
      return "A generated line did not start with We or Our.";
    }

    /*
      Character length is now NON-BLOCKING.
      DLs will be shown even if length is outside the preferred range.
    */

    if (/["`]|^\s*>/.test(line)) {
      return "A generated line contained quotes or markdown.";
    }

    if (/[\n\r]/.test(line)) {
      return "A generated line contained a line break.";
    }

    if (/\s{2,}/.test(line)) {
      return "A generated line contained extra spaces.";
    }

    if (hasBannedWord(line)) {
      return "A generated line used a banned word.";
    }

    const norm = normalizedLine(line);

    if (seen.has(norm)) {
      return "A generated line was duplicated.";
    }

    if (previousNorms.has(norm)) {
      return "A generated line repeated a previous DL.";
    }

    seen.add(norm);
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

Strict rules:
- Output only ${count} lines.
- One DL per line.
- Every line must start with exactly "We" or "Our".
- Preferred length is ${MIN_DL_LENGTH} to ${MAX_DL_LENGTH} characters including spaces and punctuation.
- Try to count characters carefully, but natural wording is more important than exact length.
- Every line must be natural, clear, and unique.
- If a header is provided, every DL must relate to that header.
- Use only information from the content and header.
- Do not invent facts, benefits, claims, numbers, certificates, or promises.
- Do not use these words: best, most, top, #1, leading, ultimate, world-class, guaranteed, fastest, newest, perfect.

Return only the ${count} lines.
No intro.
No title.
No labels.
No numbering.
No bullets.
No quotes.
No markdown.
No explanation.`;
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
              "You are a precise DL writer. Follow all formatting rules exactly. Natural wording is more important than exact character length. Do not add facts that are not in the supplied content."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.35,
        top_p: 0.9,
        max_tokens: 700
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
                "You are a precise DL writer. Follow all formatting rules exactly. Natural wording is more important than exact character length. Do not add facts that are not in the supplied content."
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
          temperature: 0.35,
          topP: 0.9,
          maxOutputTokens: 700,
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
      return res
        .status(400)
        .json({ error: "Please provide more content to generate valid DLs." });
    }

    if (![2, 3, 5].includes(count)) {
      return res.status(400).json({ error: "Please choose 2, 3, or 5 DLs." });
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
            const validationError = validateSet(lines, count, previous);

            if (!validationError) {
              cachedWorking = {
                provider: "llama",
                model
              };

              const warnings = lines
                .filter(
                  (line) =>
                    line.length < MIN_DL_LENGTH || line.length > MAX_DL_LENGTH
                )
                .map(
                  (line) =>
                    `${line.length} characters: ${line}`
                );

              return res.status(200).json({
                dls: lines,
                ...(warnings.length ? { warnings } : {})
              });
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
          const validationError = validateSet(lines, count, previous);

          if (!validationError) {
            cachedWorking = {
              provider: "gemini",
              model
            };

            const warnings = lines
              .filter(
                (line) =>
                  line.length < MIN_DL_LENGTH || line.length > MAX_DL_LENGTH
              )
              .map(
                (line) =>
                  `${line.length} characters: ${line}`
              );

            return res.status(200).json({
              dls: lines,
              ...(warnings.length ? { warnings } : {})
            });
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
      lastDetail += " Gemini fallback was skipped because GEMINI_API_KEY is missing.";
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
