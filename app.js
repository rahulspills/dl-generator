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
  countButtons: Array.from(document.querySelectorAll(".count-btn"))
};

let selectedCount = 3;
let allDls = [];
let isBusy = false;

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

  els.generateBtn.textContent = value ? "Generating..." : "Create DLs";
  els.moreBtn.textContent = value ? "Generating..." : "Create More DLs";
}

function selectCount(value) {
  selectedCount = value;

  els.countButtons.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.count) === value);
  });
}

function showWarnings(warnings) {
  if (!Array.isArray(warnings) || warnings.length === 0) {
    els.warningBox.hidden = true;
    els.warningBox.textContent = "";
    return;
  }

  els.warningBox.hidden = false;
  els.warningBox.textContent =
    "Note: Some DLs may be outside the preferred range, but they are shown. " +
    warnings.join(" • ");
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
      }, 1200);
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
  els.emptyState.hidden = allDls.length > 0;
  els.resultCount.textContent = `${allDls.length} DL${allDls.length === 1 ? "" : "s"}`;

  allDls.forEach((dl, index) => {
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
  setStatus(more ? "Creating more DLs..." : "Creating DLs...", "info");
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
    }, 1200);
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

renderResults();
selectCount(3);
