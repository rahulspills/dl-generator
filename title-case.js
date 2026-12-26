// Title Case Studio: local-only text conversion, independent of DL generation.
// Match the reference's observed Latin-word, minor-word and punctuation rules.
function convertTitleCase(text, keepMinor = true) {
  return text.replace(/[A-Za-z0-9\u00C0-\u00FF][^\s-]*/g, (word, offset, input) => {
    const end = offset + word.length;
    const before = input[offset - 1];
    const after = input[end];
    const inMiddle = offset > 0 && end < input.length;
    const followsBoundary = before === "-" || /\s/.test(before || "");
    const startsHyphenatedWord = after === "-" && before !== "-";
    const followsSlash = input[offset - 2] === "/";
    if (keepMinor && /^(a|an|the)$/i.test(word) && inMiddle &&
        followsBoundary && !startsHyphenatedWord && !followsSlash) {
      return word.toLowerCase();
    }
    const tail = word.slice(1);
    // Internal ASCII capitals and dotted words receive lowercase tails.
    return word.charAt(0).toUpperCase() + (/[A-Z]|\../.test(tail) ? tail.toLowerCase() : tail);
  });
}

if (typeof module !== "undefined" && module.exports) module.exports = { convertTitleCase };

if (typeof document !== "undefined") {
  (() => {
    const get = id => document.getElementById(id);
    const dialog = get("titleCaseDialog");
    const open = get("titleCaseOpen");
    const close = get("titleCaseClose");
    const input = get("titleCaseInput");
    const minor = get("titleCaseMinor");
    const count = get("titleCaseCount");
    const convert = get("titleCaseConvert");
    const copy = get("titleCaseCopy");
    const clear = get("titleCaseClear");
    const status = get("titleCaseStatus");

    const refresh = () => {
      const n = input.value.length;
      count.textContent = n + (n === 1 ? " character" : " characters");
      copy.disabled = convert.disabled = clear.disabled = n === 0;
      status.textContent = "";
    };

    open.addEventListener("click", () => {
      dialog.showModal();
      input.focus();
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => open.focus());
    input.addEventListener("input", refresh);
    minor.addEventListener("change", () => { status.textContent = ""; });
    convert.addEventListener("click", () => {
      input.value = convertTitleCase(input.value, minor.checked);
      refresh();
      status.textContent = "Converted";
    });
    clear.addEventListener("click", () => {
      input.value = "";
      refresh();
      input.focus();
    });
    copy.addEventListener("click", async () => {
      const text = input.value;
      try {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        status.textContent = "Copied";
      } catch {
        // Select visible text so manual copying remains possible on restricted browsers.
        input.focus();
        input.select();
        try {
          if (!document.execCommand("copy")) throw new Error("Copy unavailable");
          status.textContent = "Copied";
        } catch {
          status.textContent = "Text selected. Press Ctrl+C or use your device’s Copy action.";
        }
      }
    });
    refresh();
  })();
}
