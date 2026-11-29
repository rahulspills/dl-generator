// DL Generator backend with auto AI provider detection.
// You only need one Vercel Environment Variable: UNIVERSAL_API_KEY
// The backend tries common OpenAI-compatible providers and detects available models.

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 67;

const MAX_MODELS_TO_TRY = 6;
const ATTEMPTS_PER_MODEL = 2;
const REQUEST_TIMEOUT_MS = 15000;
const MODELS_TIMEOUT_MS = 7000;

const PROVIDERS = [
  {
    name: "OpenAI",
    base: "https://api.openai.com/v1",
    fallbackModels: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "gpt-3.5-turbo"]
  },
  {
    name: "OpenRouter",
    base: "https://openrouter.ai/api/v1",
    fallbackModels: [
      "openai/gpt-4o-mini",
      "deepseek/deepseek-chat",
      "meta-llama/llama-3.3-70b-instruct"
    ]
  },
  {
    name: "Groq",
    base: "https://api.groq.com/openai/v1",
    fallbackModels: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "openai/gpt-oss-120b",
      "gemma2-9b-it"
    ]
  },
  {
    name: "Cerebras",
    base: "https://api.cerebras.ai/v1",
    fallbackModels: ["llama-3.3-70b", "llama3.1-8b"]
  },
  {
    name: "Together",
    base: "https://api.together.xyz/v1",
    fallbackModels: [
      "meta-llama/Llama-3.3-70B-Instruct-Turbo",
      "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo"
    ]
  },
  {
    name: "Mistral",
    base: "https://api.mistral.ai/v1",
    fallbackModels: ["mistral-small-latest", "mistral-large-latest"]
  },
  {
    name: "DeepSeek",
    base: "https://api.deepseek.com/v1",
    fallbackModels: ["deepseek-chat", "deepseek-reasoner"]
  },
  {
    name: "Apinex",
    base: "https://api.apinex.bond/v1",
    fallbackModels: [
      "deepseek-v4-flash",
      "deepseek-v4-pro",
      "deepseek-v4.1-flash"
    ]
  },
  {
    name: "Gemini OpenAI Compatible",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    fallbackModels: [
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
      "gemini-1.5-flash",
      "gemini-1.5-pro"
    ]
  },
  {
    name: "xAI",
    base: "https://api.x.ai/v1",
    fallbackModels: ["grok-2-latest", "grok-3-mini"]
  }
];

let discoveryCache = new Map();
let cachedWorking = {
  keyName: "",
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

function getApiKeys() {
  const universal = String(
    process.env.UNIVERSAL_API_KEY || process.env.AI_API_KEY || ""
  ).trim();

  if (universal) {
    return [{ name: "UNIVERSAL_API_KEY", value: universal }];
  }

  const names = [
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "OPENROUTER_API_KEY",
    "GROQ_API_KEY",
    "CEREBRAS_API_KEY",
    "TOGETHER_API_KEY",
    "MISTRAL_API_KEY",
    "DEEPSEEK_API_KEY",
    "APINEX_API_KEY",
    "XAI_API_KEY"
  ];

  const keys = [];
  const seen = new Set();

  for (const name of names) {
    const value = String(process.env[name] || "").trim();

    if (!value || seen.has(value)) {
      continue;
    }

    seen.add(value);
    keys.push({ name, value });
  }

  return keys;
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

function getOptionalBaseUrl() {
  return normalizeBaseUrl(
    process.env.UNIVERSAL_BASE_URL || process.env.AI_BASE_URL || ""
  );
}

function getOptionalModel() {
  return cleanText(process.env.UNIVERSAL_MODEL || process.env.AI_MODEL || "");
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
    .replace(/^["'`]+|["'`]+$/g, "")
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

    if (line.length < MIN_DL_LENGTH || line.length > MAX_DL_LENGTH) {
      return `A generated line had ${line.length} characters. Each DL must be ${MIN_DL_LENGTH} to ${MAX_DL_LENGTH} characters.`;
    }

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
    ? `\nValidator feedback from the previous try: ${feedback}\nFix this in the next try.\n`
    : "";

  return `${headerBlock}
Content: ${content}

Number of DLs needed: ${count}

Previously shown DLs to avoid repeating:
${previousBlock}
${feedbackBlock}

Write exactly ${count} DLs now.

Strict output rules:
Output only ${count} lines.
One DL per line.
No title.
No labels.
No numbering.
No bullets.
No quotation marks.
No markdown.
No empty lines.
No explanation.

Strict DL rules:
Each DL must start with exactly "We" or "Our".
Each DL must be between ${MIN_DL_LENGTH} and ${MAX_DL_LENGTH} characters including spaces and punctuation.
Count characters carefully.
Each DL must be descriptive, clear, and unique.
If a header is provided, every DL must be related to that header.
Use only information present in the content and header.
Do not invent facts, benefits, claims, numbers, qualities, certificates, or promises.
Do not use these words: best, most, top, #1, leading, ultimate, world-class, guaranteed, fastest, newest, perfect.`;
}

function isTextModel(modelId) {
  return !/whisper|tts|playai|guard|embed|moderation|image|vision|audio|realtime/i.test(
    modelId
  );
}

function addUnique(list, value) {
  const text = cleanText(value);

  if (!text) {
    return;
  }

  if (!list.some((item) => item.toLowerCase() === text.toLowerCase())) {
    list.push(text);
  }
}

function modelScore(modelId) {
  const id = String(modelId || "").toLowerCase();

  if (
    cachedWorking.model &&
    cachedWorking.model.toLowerCase() === id
  ) {
    return 1000;
  }

  if (id.includes("gpt-4o-mini")) {
    return 190;
  }

  if (id.includes("gemini-2.0-flash")) {
    return 185;
  }

  if (id.includes("gpt-4.1-mini")) {
    return 180;
  }

  if (id.includes("deepseek-v4-flash")) {
    return 175;
  }

  if (id.includes("llama-3.1-8b")) {
    return 170;
  }

  if (id.includes("gpt-4o")) {
    return 165;
  }

  if (id.includes("gpt-4.1")) {
    return 160;
  }

  if (id.includes("deepseek")) {
    return 150;
  }

  if (id.includes("qwen")) {
    return 145;
  }

  if (id.includes("llama")) {
    return 140;
  }

  if (id.includes("gemma")) {
    return 130;
  }

  if (id.includes("mistral") || id.includes("mixtral")) {
    return 120;
  }

  if (id.startsWith("free/") || id.includes(":free")) {
    return 10;
  }

  return 50;
}

function sortModels(models) {
  return [...models].sort((a, b) => {
    const diff = modelScore(b) - modelScore(a);
    return diff || a.localeCompare(b);
  });
}

async function checkProvider(provider, apiKey) {
  try {
    const response = await fetchWithTimeout(
      `${provider.base}/models`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`
        }
      },
      MODELS_TIMEOUT_MS
    );

    if (!response.ok) {
      const detail = await readErrorDetail(response);

      return {
        provider,
        ok: false,
        status: response.status,
        detail
      };
    }

    let data;

    try {
      data = await response.json();
    } catch (error) {
      return {
        provider,
        ok: false,
        status: 0,
        detail: "Invalid models response."
      };
    }

    const ids = Array.isArray(data?.data)
      ? data.data
          .map((item) => (typeof item === "string" ? item : item?.id))
          .filter(Boolean)
          .map((id) => String(id).trim())
      : [];

    const models = [...new Set(ids)].filter(Boolean).filter(isTextModel);

    return {
      provider,
      ok: true,
      status: 200,
      models
    };
  } catch (error) {
    return {
      provider,
      ok: false,
      status: 0,
      detail: error.name === "AbortError" ? "Timed out." : error.message
    };
  }
}

function buildModelList(provider, discoveredModels, optionalModel) {
  const list = [];

  addUnique(list, optionalModel);

  for (const model of discoveredModels || []) {
    addUnique(list, model);
  }

  for (const model of provider.fallbackModels || []) {
    addUnique(list, model);
  }

  return sortModels(list).slice(0, MAX_MODELS_TO_TRY);
}

async function discoverOpportunities(keyObj) {
  const optionalBase = getOptionalBaseUrl();
  const optionalModel = getOptionalModel();

  const cacheKey = `${keyObj.value}::${optionalBase}::${optionalModel}`;

  if (discoveryCache.has(cacheKey)) {
    return discoveryCache.get(cacheKey);
  }

  let providers = PROVIDERS;

  if (optionalBase) {
    providers = [
      {
        name: "Custom",
        base: optionalBase,
        fallbackModels: []
      }
    ];
  }

  const results = await Promise.all(
    providers.map((provider) => checkProvider(provider, keyObj.value))
  );

  const opportunities = [];
  const notes = [];

  for (const result of results) {
    if (result.ok) {
      const models = buildModelList(
        result.provider,
        result.models,
        optionalModel
      );

      if (models.length) {
        opportunities.push({
          provider: result.provider,
          models
        });
      }

      continue;
    }

    notes.push(`${result.provider.name}: ${result.status || "error"} ${result.detail || ""}`.trim());
  }

  if (!opportunities.length && optionalBase && optionalModel) {
    opportunities.push({
      provider: {
        name: "Custom",
        base: optionalBase,
        fallbackModels: []
      },
      models: [optionalModel]
    });
  }

  const result = { opportunities, notes };

  discoveryCache.set(cacheKey, result);

  return result;
}

async function callChat({ provider, apiKey, model, prompt, attempt }) {
  const temperature = Math.min(0.85, 0.35 + attempt * 0.08);

  const response = await fetchWithTimeout(
    `${provider.base}/chat/completions`,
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
              "You are a precise DL writer. You follow character-count and formatting rules exactly. You never add facts that are not in the supplied content."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature,
        top_p: 0.9,
        max_tokens: 1000
      })
    },
    REQUEST_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await readErrorDetail(response);

    if (response.status === 402) {
      throw Object.assign(
        new Error(`Payment or top-up required. ${detail}`),
        { status: 402 }
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw Object.assign(
        new Error("API key is invalid or not allowed."),
        { status: response.status }
      );
    }

    if (response.status === 429) {
      throw Object.assign(
        new Error("Rate limit reached. Please wait and try again."),
        { status: 429 }
      );
    }

    if (response.status === 404) {
      throw Object.assign(
        new Error(`Model ${model} is not available.`),
        { status: 404, modelUnavailable: true }
      );
    }

    throw Object.assign(
      new Error(`${provider.name} API error (${response.status}) for model ${model}. ${detail}`),
      { status: response.status }
    );
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("AI provider returned an invalid response.");
  }

  const rawText = data?.choices?.[0]?.message?.content;

  if (typeof rawText !== "string") {
    throw new Error("AI provider did not return text.");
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

    const keys = getApiKeys();

    if (!keys.length) {
      return res.status(500).json({
        error:
          "No API key found. Add UNIVERSAL_API_KEY in Vercel Environment Variables and redeploy."
      });
    }

    const previous = Array.isArray(body.previous)
      ? body.previous
          .filter((line) => typeof line === "string")
          .map(cleanText)
          .filter(Boolean)
      : [];

    let lastError = "Could not generate valid DLs.";
    let sawRateLimit = false;
    let sawInvalidKey = false;
    const tried = [];

    for (const keyObj of keys) {
      const discovery = await discoverOpportunities(keyObj);

      if (!discovery.opportunities.length) {
        const paymentNote = discovery.notes.find((note) => note.includes("402"));

        if (paymentNote) {
          return res.status(402).json({ error: paymentNote });
        }

        if (discovery.notes.some((note) => note.includes("401") || note.includes("403"))) {
          sawInvalidKey = true;
        }

        lastError = `${keyObj.name}: no working AI provider detected. ${discovery.notes.slice(0, 3).join(" | ")}`;
        continue;
      }

      for (const opportunity of discovery.opportunities) {
        const provider = opportunity.provider;

        for (const model of opportunity.models) {
          const label = `${provider.name} / ${model}`;

          if (!tried.includes(label)) {
            tried.push(label);
          }

          let feedback = "";

          for (let attempt = 0; attempt < ATTEMPTS_PER_MODEL; attempt += 1) {
            try {
              const prompt = buildUserPrompt({
                header,
                content,
                count,
                previous,
                feedback
              });

              const rawText = await callChat({
                provider,
                apiKey: keyObj.value,
                model,
                prompt,
                attempt
              });

              const lines = parseGeneratedText(rawText);
              const validationError = validateSet(lines, count, previous);

              if (!validationError) {
                cachedWorking = {
                  keyName: keyObj.name,
                  provider: provider.name,
                  model
                };

                return res.status(200).json({ dls: lines });
              }

              lastError = `${label}: ${validationError}`;
              feedback = validationError;
            } catch (error) {
              const status = error.status || 500;
              const message = error.message || "AI request failed.";

              if (status === 402) {
                return res.status(402).json({ error: `${label}: ${message}` });
              }

              if (status === 401 || status === 403) {
                sawInvalidKey = true;
                break;
              }

              if (status === 429) {
                sawRateLimit = true;
                break;
              }

              if (error.name === "AbortError") {
                lastError = `${label}: request timed out.`;
                break;
              }

              if (error.modelUnavailable || status === 404 || status === 400) {
                lastError = `${label}: ${message}`;
                break;
              }

              lastError = `${label}: ${message}`;
              break;
            }
          }
        }
      }
    }

    if (sawRateLimit) {
      return res.status(429).json({
        error: `Rate limit reached. ${lastError} Tried: ${tried.slice(0, 12).join(", ")}`
      });
    }

    if (sawInvalidKey && !tried.length) {
      return res.status(401).json({ error: lastError });
    }

    return res.status(422).json({
      error: `${lastError} Tried: ${tried.slice(0, 12).join(", ") || "none"}`
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
