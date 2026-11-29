// Frontend for DL Generator.
// No API keys are used here.
// API keys stay only in Vercel Environment Variables.

const els = {
  header: document.getElementById("headerInput"),
  content: document.getElementById("contentInput"),
  generateBtn: document.getElementById("generateBtn"),
  moreBtn: document.getElementById("moreBtn"),
  clearBtn: document.getElementById("clearBtn"),
  copyAllBtn: document.getElementById("copyAllBtn"),
  status: document.getElementById("statusMsg"),
  warningBox: document.getElementById("warningBox"),
  emptyState: document.getElementById("emptyState"),
  dlList: document.getElementById("dlList"),
  resultCount: document.getElementById("resultCount"),
  countButtons: Array.from(document.querySelectorAll(".count-btn")),

  clockTime: document.getElementById("clockTime"),
  clockDate: document.getElementById("clockDate"),

  timerDisplay: document.getElementById("timerDisplay"),
  timerHours: document.getElementById("timerHours"),
  timerMinutes: document.getElementById("timerMinutes"),
  timerStartBtn: document.getElementById("timerStartBtn"),
  timerPauseBtn: document.getElementById("timerPauseBtn"),
  timerResetBtn: document.getElementById("timerResetBtn"),
  presetButtons: Array.from(document.querySelectorAll("[data-minutes]")),

  gameZone: document.getElementById("gameZone"),
  gameText: document.getElementById("gameText"),
  gameHint: document.getElementById("gameHint"),
  gameBtn: document.getElementById("gameBtn"),
  bestReaction: document.getElementById("bestReaction")
};

let selectedCount = 3;
let allDls = [];
let isBusy = false;

/* ---------------- DL Generator ---------------- */

function setStatus(message, type = "") {
  els.status.textContent = message || "";
  els.status.className = `status ${type || ""}`.trim();
}

function setBusy(value) {
  isBusy = value;

  els.generateBtn.disabled = value;
  els.moreBtn.disabled = value || allDls.length === 0;
  els.clearBtn.disabled = value;
  els.copyAllBtn.disabled = value || allDls.length === 0;

  els.generateBtn.textContent = value ? "Generating..." : "Create";
  els.moreBtn.textContent = value ? "Generating..." : "More";
}

function selectCount(value) {
  selectedCount = value;

  els.countButtons.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.count) === value);
  });

  renderResults();
}

function showWarnings(warnings) {
  if (!Array.isArray(warnings) || warnings.length === 0) {
    els.warningBox.hidden = true;
    els.warningBox.textContent = "";
    return;
  }

  els.warningBox.hidden = false;
  els.warningBox.textContent = "Note: " + warnings.join(" • ");
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }

  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);

    try {
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      resolve();
    } catch (error) {
      reject(error);
    } finally {
      textarea.remove();
    }
  });
}

function createDlRow(dl, index) {
  const row = document.createElement("div");
  row.className = "dl-row";

  const number = document.createElement("span");
  number.className = "dl-number";
  number.textContent = String(index + 1).padStart(2, "0");

  const text = document.createElement("p");
  text.className = "dl-text";
  text.textContent = dl;

  const copyBtn = document.createElement("button");
  copyBtn.className = "copy-btn";
  copyBtn.type = "button";
  copyBtn.textContent = "Copy";
  copyBtn.addEventListener("click", async () => {
    try {
      await copyText(dl);
      copyBtn.textContent = "Copied";
      setTimeout(() => {
        copyBtn.textContent = "Copy";
      }, 1000);
    } catch (error) {
      setStatus("Could not copy this DL.", "error");
    }
  });

  row.appendChild(number);
  row.appendChild(text);
  row.appendChild(copyBtn);

  return row;
}

function renderResults() {
  els.dlList.innerHTML = "";

  const visibleDls = allDls.slice(-selectedCount);

  els.emptyState.hidden = visibleDls.length > 0;

  if (allDls.length === 0) {
    els.resultCount.textContent = "0 DLs";
  } else {
    els.resultCount.textContent = `${visibleDls.length} shown / ${allDls.length} saved`;
  }

  visibleDls.forEach((dl, index) => {
    els.dlList.appendChild(createDlRow(dl, index));
  });

  els.moreBtn.disabled = isBusy || allDls.length === 0;
  els.copyAllBtn.disabled = isBusy || allDls.length === 0;
}

async function generateDls({ more = false } = {}) {
  if (isBusy) return;

  const header = els.header.value.trim();
  const content = els.content.value.trim();
  const previous = more ? [...allDls] : [];

  if (!content) {
    setStatus("Please enter content first.", "error");
    return;
  }

  if (content.length < 20) {
    setStatus("Please add more content before generating DLs.", "error");
    return;
  }

  setBusy(true);
  setStatus(more ? "Generating more DLs..." : "Generating...", "info");
  showWarnings([]);

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        header,
        content,
        count: selectedCount,
        previous
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Could not generate DLs.");
    }

    const dls = Array.isArray(data.dls)
      ? data.dls
          .map((line) => String(line || "").trim())
          .filter(Boolean)
      : [];

    if (!dls.length) {
      throw new Error("No DLs were returned.");
    }

    allDls = more ? [...allDls, ...dls] : dls;

    renderResults();
    showWarnings(data.warnings);
    setStatus("Done.", "success");
  } catch (error) {
    setStatus(error.message || "Something went wrong.", "error");
  } finally {
    setBusy(false);
  }
}

els.countButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectCount(Number(button.dataset.count));
  });
});

els.generateBtn.addEventListener("click", () => {
  generateDls({ more: false });
});

els.moreBtn.addEventListener("click", () => {
  generateDls({ more: true });
});

els.copyAllBtn.addEventListener("click", async () => {
  if (!allDls.length) return;

  try {
    await copyText(allDls.join("\n"));
    els.copyAllBtn.textContent = "Copied";
    setTimeout(() => {
      els.copyAllBtn.textContent = "Copy All";
    }, 1000);
  } catch (error) {
    setStatus("Could not copy all DLs.", "error");
  }
});

els.clearBtn.addEventListener("click", () => {
  allDls = [];
  els.content.value = "";
  els.header.value = "";
  showWarnings([]);
  setStatus("Cleared.", "success");
  renderResults();
});

/* ---------------- IST Clock ---------------- */

function updateClock() {
  const now = new Date();

  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  }).format(now);

  const date = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(now);

  els.clockTime.textContent = time;
  els.clockDate.textContent = `${date} IST`;
}

updateClock();
setInterval(updateClock, 1000);

/* ---------------- Timer ---------------- */

let timerRemainingMs = 0;
let timerEndAt = 0;
let timerRunning = false;
let timerInterval = null;

function padNumber(value) {
  return String(value).padStart(2, "0");
}

function formatTimer(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${padNumber(hours)}:${padNumber(minutes)}:${padNumber(seconds)}`;
}

function clampTimerInputs() {
  let hours = parseInt(els.timerHours.value, 10);
  let minutes = parseInt(els.timerMinutes.value, 10);

  if (!Number.isFinite(hours)) hours = 0;
  if (!Number.isFinite(minutes)) minutes = 0;

  hours = Math.max(0, Math.min(12, hours));
  minutes = Math.max(0, Math.min(59, minutes));

  if (hours === 12) {
    minutes = 0;
  }

  els.timerHours.value = hours;
  els.timerMinutes.value = minutes;

  return (hours * 60 + minutes) * 60 * 1000;
}

function renderTimerButtons() {
  els.timerStartBtn.disabled = timerRunning;
  els.timerPauseBtn.disabled = !timerRunning;

  els.timerHours.disabled = timerRunning;
  els.timerMinutes.disabled = timerRunning;

  els.presetButtons.forEach((button) => {
    button.disabled = timerRunning;
  });
}

function renderTimer() {
  els.timerDisplay.textContent = formatTimer(timerRemainingMs);
  renderTimerButtons();
}

function resetTimerPreview() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerRunning = false;
  timerEndAt = 0;
  timerRemainingMs = clampTimerInputs();
  els.timerDisplay.classList.remove("done");
  renderTimer();
}

function finishTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerRunning = false;
  timerRemainingMs = 0;
  timerEndAt = 0;
  els.timerDisplay.textContent = "00:00:00";
  els.timerDisplay.classList.add("done");
  renderTimerButtons();
}

function updateTimerTick() {
  timerRemainingMs = Math.max(0, timerEndAt - Date.now());
  els.timerDisplay.textContent = formatTimer(timerRemainingMs);

  if (timerRemainingMs <= 0) {
    finishTimer();
  }
}

function startTimer() {
  if (timerRunning) return;

  if (timerRemainingMs <= 0) {
    timerRemainingMs = clampTimerInputs();

    if (timerRemainingMs <= 0) {
      els.timerMinutes.value = 1;
      timerRemainingMs = 60 * 1000;
    }
  }

  timerEndAt = Date.now() + timerRemainingMs;
  timerRunning = true;

  els.timerDisplay.classList.remove("done");
  clearInterval(timerInterval);
  timerInterval = setInterval(updateTimerTick, 250);

  updateTimerTick();
  renderTimerButtons();
}

function pauseTimer() {
  if (!timerRunning) return;

  timerRemainingMs = Math.max(0, timerEndAt - Date.now());
  timerRunning = false;
  timerEndAt = 0;

  clearInterval(timerInterval);
  timerInterval = null;

  renderTimer();
}

els.timerStartBtn.addEventListener("click", startTimer);
els.timerPauseBtn.addEventListener("click", pauseTimer);
els.timerResetBtn.addEventListener("click", resetTimerPreview);

els.timerHours.addEventListener("input", () => {
  if (!timerRunning) resetTimerPreview();
});

els.timerMinutes.addEventListener("input", () => {
  if (!timerRunning) resetTimerPreview();
});

els.presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const minutes = Number(button.dataset.minutes || 0);
    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;

    els.timerHours.value = hours;
    els.timerMinutes.value = restMinutes;

    if (!timerRunning) resetTimerPreview();
  });
});

resetTimerPreview();

/* ---------------- Mini Game ---------------- */

let gameState = "idle";
let gameTimeout = null;
let gameStartedAt = 0;
let bestReaction = null;

try {
  const savedBest = Number(localStorage.getItem("dlGameBest"));
  if (Number.isFinite(savedBest) && savedBest > 0) {
    bestReaction = savedBest;
    els.bestReaction.textContent = `${savedBest} ms`;
  }
} catch (error) {
  bestReaction = null;
}

function setGameUi(state, text, hint) {
  gameState = state;
  els.gameZone.className = `game-zone ${state}`;
  els.gameText.textContent = text;
  els.gameHint.textContent = hint;
}

function startGame() {
  clearTimeout(gameTimeout);

  els.gameBtn.disabled = true;
  setGameUi("waiting", "Wait...", "Do not tap yet.");

  const delay = 800 + Math.random() * 2200;

  gameTimeout = setTimeout(() => {
    gameStartedAt = Date.now();
    els.gameBtn.disabled = false;
    setGameUi("ready", "TAP!", "Tap the box now.");
  }, delay);
}

function handleGameTap() {
  if (gameState === "waiting") {
    clearTimeout(gameTimeout);
    els.gameBtn.disabled = false;
    setGameUi("idle", "Too early", "Press Play to try again.");
    return;
  }

  if (gameState === "ready") {
    const reaction = Date.now() - gameStartedAt;

    if (bestReaction === null || reaction < bestReaction) {
      bestReaction = reaction;
      els.bestReaction.textContent = `${reaction} ms`;

      try {
        localStorage.setItem("dlGameBest", String(reaction));
      } catch (error) {}
    }

    els.gameBtn.disabled = false;
    setGameUi("done", `${reaction} ms`, "Tap to play again.");
    return;
  }

  startGame();
}

els.gameBtn.addEventListener("click", startGame);
els.gameZone.addEventListener("click", handleGameTap);

els.gameZone.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    handleGameTap();
  }
});

/* ---------------- Initial Render ---------------- */

renderResults();
selectCount(3);
