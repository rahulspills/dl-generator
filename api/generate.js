// DL Generator backend using Groq AI.
// API key is read only from Vercel Environment Variables: GROQ_API_KEY
// The model is auto-detected from the models available to your Groq key.

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS_URL = "https://api.groq.com/openai/v1/models";

const MIN_DL_LENGTH = 60;
const MAX_DL_LENGTH = 67;
const MAX_ATTEMPTS = 5;

const ENV_MODEL = String(process.env.GROQ_MODEL || "").trim();

const PREFERRED_MODELS = [
  ENV_MODEL,
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "gemma2-9b-it",
  "mixtral-8x7b-32768"
].filter(Boolean);

let cachedModelId = "";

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

function parseGeneratedText(raw) {
  const text = String(raw || "")
    .replace(/```[a-z]*/gi, "")
    .replace(/```/g, "")
    .trim();

  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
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
    if (typeof line !== "string" || !line.trim()) {
      return "A generated line was empty.";
    }

    if (!/^(We|Our)\s/.test(line)) {
      return "A generated line did not start with We or Our.";
    }

    if (line.length < MIN_DL_LENGTH || line.length > MAX_DL_LENGTH) {
      return `A generated line had ${line.length} characters. Each DL must be ${MIN_DL_LENGTH} to ${MAX_DL_LENGTH} characters.`;
    }

    if (/^\s*(?:[-*•]|\d+[.)])\s/.test(line)) {
      return "A generated line contained numbering or a bullet.";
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
  return !/whisper|tts|playai|guard|embed|moderation/i.test(modelId);
}

async function getAvailableGroqModels(apiKey) {
  const response = await fetch(GROQ_MODELS_URL, {
    headers: {
      Authorization: `Bearer ${apiKey}`
    }
  });

  if (!response.ok) {
    let detail = "";

    try {
      const errorData = await response.json();
      detail = errorData?.error?.message || JSON.stringify(errorData);
    } catch (error) {
      detail = await response.text().catch(() => "");
    }

    if (response.status === 401 || response.status === 403) {
      throw Object.assign(
        new Error("Groq API key is invalid or not allowed."),
        { status: response.status }
      );
    }

    if (response.status === 429) {
      throw Object.assign(
        new Error("Groq rate limit reached. Please wait a minute and try again."),
        { status: 429 }
      );
    }

    throw Object.assign(
      new Error(`Groq models API error (${response.status}). ${detail}`),
      { status: response.status }
    );
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Groq models API returned an invalid response.");
  }

  const ids = Array.isArray(data?.data)
    ? data.data
        .map((item) => (typeof item === "string" ? item : item?.id))
        .filter(Boolean)
        .map((id) => String(id).trim())
    : [];

  return [...new Set(ids)].filter(Boolean);
}

async function resolveGroqModel(apiKey) {
  if (cachedModelId) {
    return cachedModelId;
  }

  const models = (await getAvailableGroqModels(apiKey)).filter(isTextModel);

  if (!models.length) {
    throw new Error("Groq returned no available text models for this API key.");
  }

  const lowerModels = models.map((model) => ({
    original: model,
    lower: model.toLowerCase()
  }));

  for (const preferred of PREFERRED_MODELS) {
    const wanted = preferred.toLowerCase();
    const found = lowerModels.find((model) => model.lower === wanted);

    if (found) {
      cachedModelId = found.original;
      return cachedModelId;
    }
  }

  const preferredFallback = lowerModels.find((model) =>
    /llama|gpt-oss|gemma|mistral|mixtral/i.test(model.lower)
  );

  cachedModelId = preferredFallback ? preferredFallback.original : models[0];

  return cachedModelId;
}

async function callGroq({ apiKey, header, content, count, previous, feedback, attempt }) {
  const model = await resolveGroqModel(apiKey);
  const temperature = Math.min(0.8, 0.45 + attempt * 0.06);

  const response = await fetch(GROQ_API_URL, {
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
          content: buildUserPrompt({
            header,
            content,
            count,
            previous,
            feedback
          })
        }
      ],
      temperature,
      top_p: 0.9,
      max_tokens: 800
    })
  });

  if (!response.ok) {
    let detail = "";

    try {
      const errorData = await response.json();
      detail = errorData?.error?.message || JSON.stringify(errorData);
    } catch (error) {
      detail = await response.text().catch(() => "");
    }

    if (response.status === 401 || response.status === 403) {
      throw Object.assign(
        new Error("Groq API key is invalid or not allowed."),
        { status: response.status }
      );
    }

    if (response.status === 429) {
      throw Object.assign(
        new Error("Groq rate limit reached. Please wait a minute and try again."),
        { status: 429 }
      );
    }

    throw Object.assign(
      new Error(`Groq API error (${response.status}) for model ${model}. ${detail}`),
      { status: response.status }
    );
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("Groq returned an invalid response.");
  }

  const rawText = data?.choices?.[0]?.message?.content;

  if (typeof rawText !== "string") {
    throw new Error("Groq did not return text.");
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

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error:
          "GROQ_API_KEY is missing. Add it in Vercel Environment Variables and redeploy."
      });
    }

    const previous = Array.isArray(body.previous)
      ? body.previous
          .filter((line) => typeof line === "string")
          .map(cleanText)
          .filter(Boolean)
      : [];

    let lastError = "Could not generate valid DLs.";
    let feedback = "";

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      try {
        const rawText = await callGroq({
          apiKey,
          header,
          content,
          count,
          previous,
          feedback,
          attempt
        });

        const lines = parseGeneratedText(rawText);
        const validationError = validateSet(lines, count, previous);

        if (!validationError) {
          return res.status(200).json({ dls: lines });
        }

        lastError = validationError;
        feedback = validationError;
      } catch (error) {
        const status = error.status || 500;
        const message = error.message || "Groq request failed.";

        if (status === 401 || status === 403 || status === 429) {
          return res.status(status).json({ error: message });
        }

        lastError = message;
        feedback = message;
      }
    }

    return res.status(422).json({ error: lastError });
  } catch (error) {
    return res.status(500).json({
      error: error.message || "Something went wrong on the server."
    });
  }
};
