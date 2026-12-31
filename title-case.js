// Title Case Studio: local-only text conversion, independent of DL generation.
// Preserve the reference minor-word and punctuation rules, except that every hyphenated component is title-cased.
function convertTitleCase(text, keepMinor = true) {
  const hyphen = /[-\u2010\u2011]/;
  return text.replace(/[A-Za-z0-9\u00C0-\u00FF][^\s\u2010\u2011-]*/g, (word, offset, input) => {
    const end = offset + word.length;
    const before = input[offset - 1];
    const after = input[end];
    const inMiddle = offset > 0 && end < input.length;
    const followsBoundary = /\s/.test(before || "");
    const hyphenated = hyphen.test(before || "") || hyphen.test(after || "");
    const followsSlash = input[offset - 2] === "/";
    if (keepMinor && /^(a|an|the)$/i.test(word) && inMiddle &&
        followsBoundary && !hyphenated && !followsSlash) {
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
    const smart = get("titleCaseSmart");
    const protectedNote = get("titleCaseProtected");
    const reviewNote = get("titleCaseReview");
    const count = get("titleCaseCount");
    const convert = get("titleCaseConvert");
    const copy = get("titleCaseCopy");
    const clear = get("titleCaseClear");
    const status = get("titleCaseStatus");

    let originalInput = null;
    let previousConversion = null;
    const clearNotes = () => {
      protectedNote.textContent = reviewNote.textContent = "";
      protectedNote.hidden = reviewNote.hidden = true;
    };
    const refresh = () => {
      const n = input.value.length;
      count.textContent = n + (n === 1 ? " character" : " characters");
      copy.disabled = convert.disabled = clear.disabled = n === 0;
      status.textContent = "";
    };

    open.addEventListener("click", () => {
      dialog.showModal();
      input.focus({preventScroll:true});
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => open.focus());
    input.addEventListener("input", () => {
      originalInput = previousConversion = null;
      clearNotes(); refresh();
    });
    minor.addEventListener("change", () => { status.textContent = ""; });
    smart.addEventListener("change", () => { status.textContent = "Convert again to apply this option."; });
    convert.addEventListener("click", () => {
      // Reuse the unconverted input when switching modes, unless the user edited it.
      if (originalInput===null || input.value!==previousConversion) originalInput=input.value;
      let converted=convertTitleCase(originalInput,minor.checked);
      clearNotes();
      if (smart.checked) {
        // This standalone option is independent of the main workbench toggle.
        const personal=typeof personalCaseTerms!=="undefined" ? personalCaseTerms : [];
        const result=protectVerifiedCase(converted,originalInput,"",personal);
        converted=result.text;
        const applied=[...new Set(result.changes.map(c=>c.expected))];
        const uncertain=[...new Set(findCaseReminders(converted,originalInput,"",personal).map(c=>c.expected))];
        if (applied.length) { protectedNote.textContent="Protected: "+applied.join(" · ");protectedNote.hidden=false; }
        if (uncertain.length) { reviewNote.textContent="Review: "+uncertain.join(" · ");reviewNote.hidden=false; }
      }
      input.value=previousConversion=converted;
      refresh();
      status.textContent = smart.checked ? "Smart Title Case converted" : "Converted";
    });
    clear.addEventListener("click", () => {
      input.value = "";
      originalInput = previousConversion = null;
      clearNotes(); refresh();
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
