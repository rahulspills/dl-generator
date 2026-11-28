// Frontend logic for DL Generator.
// No API key is used here.
// All generation and validation happens in /api/generate on Vercel.

const byId = (id) => document.getElementById(id);

const state = {
  currentDLs: []
};

function showMessage(message, type = "") {
  const element = byId("message");

  if (!element) {
    return;
  }

  element.className = type ? `message ${type}` : "message";
  element.textContent = message;
  element.hidden = false;
}

function hideMessage() {
  const element = byId("message");

  if (!element) {
    return;
  }

  element.hidden = true;
  element.textContent = "";
  element.className = "message";
}

function setBusy(isBusy) {
  const createButton = byId("create-button");
  const moreButton = byId("more-button");

  if (createButton) {
    createButton.disabled = isBusy;
    createButton.textContent = isBusy ? "Creating..." : "Create DLs";
  }

  if (moreButton) {
    moreButton.disabled = isBusy;
    moreButton.textContent = isBusy ? "Creating more..." : "Create More DLs";
  }
}

function getFormValues() {
  const headerInput = byId("header-input");
  const contentInput = byId("content-input");
  const countInput = byId("dl-count");

  return {
    header: headerInput ? headerInput.value.trim() : "",
    content: contentInput ? contentInput.value.trim() : "",
    count: countInput ? Number(countInput.value) : 3
  };
}

function validateInput(values) {
  if (!values.content) {
    return "Please paste your content first.";
  }

  if (values.content.length < 20) {
    return "Please provide more content to generate valid DLs.";
  }

  if (![2, 3, 5].includes(values.count)) {
    return "Please choose 2, 3, or 5 DLs.";
  }

  return "";
}

function clearResults() {
  const resultsSection = byId("results-section");
  const resultsList = byId("results-list");
  const resultsSummary = byId("results-summary");
  const moreButton = byId("more-button");

  if (resultsList) {
    resultsList.textContent = "";
  }

  if (resultsSummary) {
    resultsSummary.textContent = "";
  }

  if (resultsSection) {
    resultsSection.hidden = true;
  }

  if (moreButton) {
    moreButton.hidden = true;
  }

  state.currentDLs = [];
}

function makeResultItem(line) {
  const item = document.createElement("div");
  item.className = "result-item";

  const text = document.createElement("div");
  text.className = "result-text";
  text.textContent = line;

  const meta = document.createElement("div");
  meta.className = "result-length";
  meta.textContent = `${line.length} chars`;

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "copy-button";
  copyButton.textContent = "Copy";
  copyButton.addEventListener("click", () => copyText(line));

  item.appendChild(text);
  item.appendChild(meta);
  item.appendChild(copyButton);

  return item;
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
    }

    showMessage("Copied to clipboard.", "success");
  } catch (error) {
    showMessage("Could not copy automatically. Please select and copy manually.", "error");
  }
}

function renderResults(lines) {
  const resultsSection = byId("results-section");
  const resultsList = byId("results-list");
  const resultsSummary = byId("results-summary");
  const moreButton = byId("more-button");

  if (!resultsSection || !resultsList || !resultsSummary) {
    return;
  }

  resultsList.textContent = "";

  for (const line of lines) {
    resultsList.appendChild(makeResultItem(line));
  }

  const lengths = lines.map((line) => line.length).join(", ");
  resultsSummary.textContent = `${lines.length} valid DLs created • Character lengths: ${lengths}`;

  resultsSection.hidden = false;

  if (moreButton) {
    moreButton.hidden = false;
  }

  state.currentDLs = lines;
}

async function callGenerateAPI(payload) {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  let data = null;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error("The server did not return a valid response.");
  }

  if (!response.ok) {
    throw new Error(data?.error || "Could not generate DLs.");
  }

  return data;
}

function validateGeneratedResponse(data, expectedCount) {
  if (!data || !Array.isArray(data.dls)) {
    return "Invalid response from server.";
  }

  if (data.dls.length !== expectedCount) {
    return `Expected ${expectedCount} DLs, but received ${data.dls.length}.`;
  }

  for (const line of data.dls) {
    if (typeof line !== "string") {
      return "Invalid DL received from server.";
    }

    const startsCorrectly =
      line.startsWith("We ") || line.startsWith("Our ");

    if (!startsCorrectly) {
      return "A generated DL did not start with We or Our.";
    }

    if (line.length < 60 || line.length > 67) {
      return "A generated DL had an invalid character length.";
    }
  }

  return "";
}

async function generateDLs({ regenerate = false } = {}) {
  hideMessage();

  const values = getFormValues();
  const inputError = validateInput(values);

  if (inputError) {
    showMessage(inputError, "error");
    return;
  }

  const payload = {
    header: values.header,
    content: values.content,
    count: values.count,
    previous: regenerate ? state.currentDLs : [],
    variation: regenerate ? Date.now() : 0
  };

  setBusy(true);

  try {
    const data = await callGenerateAPI(payload);
    const responseError = validateGeneratedResponse(data, values.count);

    if (responseError) {
      showMessage(responseError, "error");
      return;
    }

    renderResults(data.dls);
    showMessage(
      regenerate ? "Fresh DLs created." : "DLs created successfully.",
      "success"
    );
  } catch (error) {
    showMessage(error.message || "Could not generate DLs.", "error");
  } finally {
    setBusy(false);
  }
}

function setupEvents() {
  const form = byId("generator-form");
  const moreButton = byId("more-button");

  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      clearResults();
      generateDLs({ regenerate: false });
    });
  }

  if (moreButton) {
    moreButton.addEventListener("click", () => {
      generateDLs({ regenerate: true });
    });
  }
}

setupEvents();
