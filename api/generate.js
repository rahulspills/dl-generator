// DL Generator backend using Apinex OpenAI-compatible API.
// API key is read only from Vercel Environment Variables.
// Supported variables:
// APINEX_API_KEY
// APINEX_BASE_URL
// APINEX_MODEL optional

const DEFAULT_BASE_URL = "https://api.apinex.bond/v1";

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 67;

const MAX_MODELS_TO_TRY = 6;
const ATTEMPTS_PER_MODEL = 2;
const REQUEST_TIMEOUT_MS = 12000;
const MODELS_TIMEOUT_MS = 8000;

const ENV_MODEL = String(process.env.APINEX_MODEL || "").trim();

const FALLBACK_MODELS = [
  "gpt-4o-mini",
  "gpt-4o",
  "gpt-4.1-mini",
  "gpt-4.1",
  "gpt-3.5-turbo",
  "deepseek-chat",
  "qwen-plus",
  "qwen-turbo",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant"
];

let cachedModels = [];
let cachedWorkingModel = "";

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

function getApiKey() {
  return String(process.env.APINEX_API_KEY || "").trim();
}

function getBaseUrl() {
  let base = String(process.env.APINEX_BASE_URL || DEFAULT_BASE_URL).trim();

  if (!base) {
    base = DEFAULT_BASE_URL;
  }

  base = base.replace(/\/+$/, "");

  if (!/^https?:\/\//i.test(base)) {
    base = `https://${base}`;
  }

  base = base.replace(/\/chat\/completions$/i, "");
  base = base.replace(/\/models$/i, "");

  return base;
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

  if (cachedWorkingModel && cachedWorkingModel.toLowerCase() === id) {
    return 1000;
  }

  if (ENV_MODEL && ENV_MODEL.toLowerCase() === id) {
    return 900;
  }

  if (id.includes("gpt-4o-mini")) {
    return 180;
  }

  if (id.includes("gpt-4.1-mini")) {
    return 175;
  }

  if (id.includes("gpt-4o")) {
    return 170;
  }

  if (id.includes("gpt-4.1")) {
    return 165;
  }

  if (id.includes("gpt-3.5")) {
    return 150;
  }

  if (id.includes("deepseek")) {
    return 140;
  }

  if (id.includes("qwen")) {
    return 130;
  }

  if (id.includes("llama")) {
    return 120;
  }

  if (id.includes("mistral") || id.includes("mixtral")) {
    return 110;
  }

  if (id.includes("gemma")) {
    return 100;
  }

  return 50;
}

function sortModels(models) {
  return [...models].sort((a, b) => {
    const diff = modelScore(b) - modelScore(a);
    return diff || a.localeCompare(b);
  });
}

async function getAvailableModels(apiKey, baseUrl) {
  const response = await fetchWithTimeout(
    `${baseUrl}/models`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    },
    MODELS_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await readErrorDetail(response);

    if (response.status === 401 || response.status === 403) {
      throw Object.assign(
        new Error("Apinex API key is invalid or not allowed."),
        { status: response.status }
      );
    }

    if (response.status === 429) {
      throw Object.assign(
        new Error("Apinex rate limit reached. Please wait and try again."),
        { status: 429 }
      );
    }

    return [];
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    return [];
  }

  const ids = Array.isArray(data?.data)
    ? data.data
        .map((item) => (typeof item === "string" ? item : item?.id))
        .filter(Boolean)
        .map((id) => String(id).trim())
    : [];

  return [...new Set(ids)].filter(Boolean).filter(isTextModel);
}

async function resolveModels(apiKey, baseUrl) {
  const candidates = [];

  addUnique(candidates, ENV_MODEL);

  for (const model of cachedModels) {
    addUnique(candidates, model);
  }

  let discovered = [];

  try {
    discovered = await getAvailableModels(apiKey, baseUrl);
    cachedModels = discovered;

    for (const model of discovered) {
      addUnique(candidates, model);
    }
  } catch (error) {
    throw error;
  }

  if (!discovered.length) {
    for (const model of FALLBACK_MODELS) {
      addUnique(candidates, model);
    }
  }

  return sortModels(candidates).slice(0, MAX_MODELS_TO_TRY);
}

async function callChat({ apiKey, baseUrl, model, prompt, attempt }) {
  const temperature = Math.min(0.85, 0.35 + attempt * 0.08);

  const response = await fetchWithTimeout(
    `${baseUrl}/chat/completions`,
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

    if (response.status === 401 || response.status === 403) {
      throw Object.assign(
        new Error("Apinex API key is invalid or not allowed."),
        { status: response.status }
      );
    }

    if (response.status === 429) {
      throw Object.assign(
        new Error("Apinex rate limit reached. Please wait and try again."),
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
      new Error(`Apinex API error (${response.status}) for model ${model}. ${detail}`),
      { status: response.status }
    );
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Apinex returned an invalid response.");
  }

  const rawText = data?.choices?.[0]?.message?.content;

  if (typeof rawText !== "string") {
    throw new Error("Apinex did not return text.");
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

    const apiKey = getApiKey();

    if (!apiKey) {
      return res.status(500).json({
        error:
          "APINEX_API_KEY is missing. Add it in Vercel Environment Variables and redeploy."
      });
    }

    const baseUrl = getBaseUrl();

    const previous = Array.isArray(body.previous)
      ? body.previous
          .filter((line) => typeof line === "string")
          .map(cleanText)
          .filter(Boolean)
      : [];

    let models;

    try {
      models = await resolveModels(apiKey, baseUrl);
    } catch (error) {
      const status = error.status || 500;
      return res.status(status).json({
        error: error.message || "Could not read Apinex models."
      });
    }

    if (!models.length) {
      return res.status(422).json({
        error: "No usable AI model was found for this Apinex key."
      });
    }

    let lastError = "Could not generate valid DLs.";
    const tried = [];

    for (const model of models) {
      tried.push(model);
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
            apiKey,
            baseUrl,
            model,
            prompt,
            attempt
          });

          const lines = parseGeneratedText(rawText);
          const validationError = validateSet(lines, count, previous);

          if (!validationError) {
            cachedWorkingModel = model;
            return res.status(200).json({ dls: lines });
          }

          lastError = `${model}: ${validationError}`;
          feedback = validationError;
        } catch (error) {
          const status = error.status || 500;
          const message = error.message || "Apinex request failed.";

          if (status === 401 || status === 403 || status === 429) {
            return res.status(status).json({ error: message });
          }

          if (error.name === "AbortError") {
            lastError = `${model}: request timed out.`;
            break;
          }

          if (error.modelUnavailable) {
            lastError = `${model}: model unavailable.`;
            break;
          }

          lastError = `${model}: ${message}`;
          break;
        }
      }
    }

    return res.status(422).json({
      error: `${lastError} Tried models: ${tried.join(", ")}`
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
