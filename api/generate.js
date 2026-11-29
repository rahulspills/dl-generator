// Low-usage DL Generator backend using Google Gemini API.
// Required Vercel Environment Variable: GEMINI_API_KEY

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const PRIMARY_MODEL = "models/gemini-2.5-flash-lite";
const FALLBACK_MODEL = "models/gemini-2.5-flash";

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 67;

const MAX_TOTAL_CALLS = 3;
const REQUEST_TIMEOUT_MS = 12000;
const RETRY_BASE_MS = 500;

const TEMPORARY_STATUSES = new Set([429, 500, 502, 503, 504]);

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
  return String(process.env.GEMINI_API_KEY || "").trim();
}

function parseCount(value) {
  const match = String(value || "").match(/\d+/);
  const count = Number(match ? match[0] : value);
  return [2, 3, 5].includes(count) ? count : NaN;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
- Every line must be between ${MIN_DL_LENGTH} and ${MAX_DL_LENGTH} characters including spaces and punctuation.
- Count characters carefully.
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

function normalizeModelName(value) {
  let model = String(value || "").trim();

  if (!model) {
    return "";
  }

  model = model.replace(/^models\//, "");

  return `models/${model}`;
}

function buildModelPlan() {
  const plan = [];

  function add(model) {
    const normalized = normalizeModelName(model);

    if (!normalized) {
      return;
    }

    if (!plan.includes(normalized)) {
      plan.push(normalized);
    }
  }

  add(cachedWorkingModel);
  add(PRIMARY_MODEL);
  add(FALLBACK_MODEL);

  return plan;
}

function extractText(data) {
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

async function callGemini({ apiKey, model, prompt, attempt }) {
  const temperature = Math.min(0.8, 0.3 + attempt * 0.08);

  const url = `${GEMINI_BASE}/${normalizeModelName(model)}:generateContent?key=${encodeURIComponent(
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
                "You are a precise DL writer. Follow all formatting and character-count rules exactly. Do not add facts that are not in the supplied content."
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
          temperature,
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
      throw Object.assign(
        new Error(`Gemini API key is not valid. ${detail}`),
        { status, invalidKey: true }
      );
    }

    if (status === 401 || status === 403) {
      throw Object.assign(
        new Error(`Gemini API key is invalid or not allowed. ${detail}`),
        { status, invalidKey: true }
      );
    }

    if (status === 402) {
      throw Object.assign(
        new Error(`Gemini billing/payment issue. ${detail}`),
        { status }
      );
    }

    if (status === 404 || status === 400) {
      throw Object.assign(
        new Error(`Gemini model is unavailable. ${detail}`),
        { status, modelUnavailable: true }
      );
    }

    if (isTemporaryStatus(status)) {
      throw Object.assign(
        new Error(`Gemini temporary error (${status}). ${detail}`),
        { status, temporary: true }
      );
    }

    throw Object.assign(
      new Error(`Gemini API error (${status}). ${detail}`),
      { status }
    );
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Gemini returned an invalid response.");
  }

  const rawText = extractText(data);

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

    const apiKey = getApiKey();

    if (!apiKey) {
      return res.status(500).json({
        error:
          "GEMINI_API_KEY is missing. Add it in Vercel Environment Variables and redeploy."
      });
    }

    const previous = Array.isArray(body.previous)
      ? body.previous
          .filter((line) => typeof line === "string")
          .map(cleanText)
          .filter(Boolean)
      : [];

    const models = buildModelPlan();

    let lastDetail = "Could not generate valid DLs.";
    let callCount = 0;
    let sawTemporary = false;

    for (const model of models) {
      let feedback = "";

      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (callCount >= MAX_TOTAL_CALLS) {
          break;
        }

        callCount += 1;

        try {
          const prompt = buildUserPrompt({
            header,
            content,
            count,
            previous,
            feedback
          });

          const rawText = await callGemini({
            apiKey,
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

          lastDetail = `${model}: ${validationError}`;
          feedback = validationError;
        } catch (error) {
          const status = error.status || 500;
          const message = error.message || "Gemini request failed.";

          lastDetail = `${model}: ${message}`;

          if (error.invalidKey || status === 401 || status === 403 || status === 402) {
            return res.status(status).json({ error: message });
          }

          const temporary =
            error.temporary === true ||
            isTemporaryStatus(status) ||
            error.name === "AbortError";

          if (temporary) {
            sawTemporary = true;

            if (callCount < MAX_TOTAL_CALLS && attempt < 1) {
              await sleep(RETRY_BASE_MS * (attempt + 1));
              continue;
            }

            break;
          }

          if (error.modelUnavailable) {
            break;
          }

          break;
        }
      }

      if (callCount >= MAX_TOTAL_CALLS) {
        break;
      }
    }

    if (sawTemporary) {
      return res.status(503).json({
        error: `${lastDetail} Gemini is temporarily overloaded. Please try again in a minute.`
      });
    }

    return res.status(422).json({
      error: `${lastDetail}`
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
