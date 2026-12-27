// Local lossless split; generation and manual Tools have intentionally separate ranges.
// Explicit common compounds and acronym-led phrases, not arbitrary adjacent source words.
// A manual split can still offer a lossless alternative when a compound must cross boxes.
function phraseBoundary(first, second, original = "") {
  const last = first.split(" ").at(-1).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const next = second.split(" ")[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (/[,:;.!?]$/.test(first)) return false;
  const pair = (last + " " + next).toLowerCase();
  if (/(?:^|\s)(?:ai|api|gpt|llm|cpu|gpu|nasa|isro|html|css|sql|5g|4g|4k|8k)\s+(?:training|support|tools?|models?|systems?|services?|technology|development|research|applications?|therapy|networks?|video|code|integration|solutions?|assistants?|education|powered|generated|security|platforms?|features?)$/i.test(pair)) return true;
  if (/^(?:insulin therapy|sexual health|wildlife hunting|cloud compute|cloud computing|machine learning|deep learning|artificial intelligence|natural language|language models?|resource guides?|technical assistance|community education|local businesses|dragon fruit|custard apple|team members|staff members|mobile phones?|health care|mental health|blood pressure|physical therapy|third party|customer support|customer service|data science|software development|web development|business owners|practical workshops|digital skills)$/.test(pair)) return true;
  // Preserve multiword proper names as written in the original (not title-case output).
  const words = original.split(/\s+/);
  return words.some((word,i)=>i>0 && word===last && words[i+1]===next &&
      /^[A-Z][a-z]/.test(last) && /^[A-Z][a-z]/.test(next) &&
      !/^(We|Our|The|A|An|And|Or|For|To|With|In|On|Of|By|From)$/i.test(last));
}
function splitWithinRange(text, lower, upper, original = "", strict = false) {
  if (typeof text !== "string" || text.length < lower || text.length > upper ||
      text !== text.trim() || /[\r\n\t]|\s{2,}/.test(text)) return [];
  const connectors = /^(for|with|to|through|across|in|on|at|by|from|and|or|while|using|via|of|within|without|during)$/i;
  const weakEnding = /^(a|an|the|our|your|their|its|this|that|these|those|of|for|to|with|and|or|in|on|at|by|from|as)$/i;
  const options = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== " ") continue;
    const first = text.slice(0, i);
    const second = text.slice(i + 1);
    if ([first, second].some(part => part.length < 20 || part.length > 35)) continue;
    if (first.length + second.length > 70) continue;
    // Prefer natural phrase boundaries; balance is secondary to avoiding dangling function words.
    const last = first.split(" ").at(-1);
    const next = second.split(" ")[0];
    const cutsPhrase = phraseBoundary(first, second, original);
    if (strict && cutsPhrase) continue;
    const score = (cutsPhrase ? -100 : 0) + (connectors.test(next) ? 12 : 0) +
      (/[,:;.!?]$/.test(first) ? 10 : 0) -
      (weakEnding.test(last) ? 24 : 0) - Math.abs(first.length - second.length) * 0.5;
    options.push({ first, second, boundary: i, score });
  }
  return options.sort((a, b) => b.score - a.score || b.first.length - a.first.length)
    .map(({first, second, boundary}) => ({first, second, boundary}));
}

function smartSplitOptions(text, original = "", strict = false) { return splitWithinRange(text,60,65,original,strict); }
function manualSplitOptions(text) { return splitWithinRange(text,45,70); }

if (typeof module !== "undefined" && module.exports) module.exports = { smartSplitOptions, manualSplitOptions };
