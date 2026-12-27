// Local lossless split; generation and manual Tools have intentionally separate ranges.
function splitWithinRange(text, lower, upper) {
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
    const score = (connectors.test(next) ? 12 : 0) +
      (/[,:;.!?]$/.test(first) ? 10 : 0) -
      (weakEnding.test(last) ? 24 : 0) - Math.abs(first.length - second.length) * 0.5;
    options.push({ first, second, boundary: i, score });
  }
  return options.sort((a, b) => b.score - a.score || b.first.length - a.first.length)
    .map(({first, second, boundary}) => ({first, second, boundary}));
}

function smartSplitOptions(text) { return splitWithinRange(text,60,65); }
function manualSplitOptions(text) { return splitWithinRange(text,45,70); }

if (typeof module !== "undefined" && module.exports) module.exports = { smartSplitOptions, manualSplitOptions };
