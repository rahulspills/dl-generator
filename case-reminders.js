// Local-only casing protection; never modifies the original DL or the Title Case converter.
const CASE_CANONICAL = [
  "AI","API","APIs","GPT","LLM","LLMs","NLP","AGI","HTML","CSS","SQL","JSON","XML","HTTP","HTTPS","URL","URLs",
  "UI","UX","GPU","GPUs","CPU","CPUs","RAM","USB","HDMI","PDF","PDFs","FAQ","FAQs","SEO","CRM","ERP","VPN","DNS","OTP",
  "NASA","ISRO","USA","UK","UAE","BMW","IBM","DJI","AMD","NVIDIA","OLED","LCD","4K","8K","5G","4G","3D","2D",
  "iPhone","iPhones","iPad","iPads","iPod","iOS","iMac","macOS","watchOS","iPadOS","AirPods","MacBook","eBay","YouTube",
  "GitHub","GitLab","OpenAI","ChatGPT","WhatsApp","LinkedIn","PayPal","FedEx","McDonald","McDonalds","TikTok","OnePlus",
  "BlackBerry","PlayStation","Xbox","JavaScript","TypeScript","SaaS","PaaS","IaaS","B2B","B2C","WiFi","Groq"
];
const CASE_ORDINARY = new Set("a an the and or for of to in on at by from as with is are was were be been being we our you your it its this that these those not no all can do does did will may must us am i who what how why when where new more get got use used about".split(" "));
const CASE_WORD = /[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*/gu;
// The auto list is deliberately much smaller than the reminder dictionary.
// Even these terms need exact spelling evidence and no conflicting source variants.
const CASE_VERIFIED = [
  "AI","API","APIs","GPT","LLM","LLMs","HTML","CSS","SQL","JSON","XML","HTTP","HTTPS","URL","URLs",
  "NASA","ISRO","NVIDIA","5G","4G","3D","2D","4K","8K",
  "iPhone","iPhones","iPad","iPads","iPod","iOS","iMac","macOS","watchOS","iPadOS","AirPods","MacBook",
  "eBay","YouTube","GitHub","GitLab","OpenAI","ChatGPT","WhatsApp","LinkedIn","PayPal","FedEx","TikTok",
  "OnePlus","BlackBerry","PlayStation","Xbox","JavaScript","TypeScript","SaaS","PaaS","IaaS","B2B","B2C","Groq"
];
const CASE_AMBIGUOUS = new Set([...CASE_ORDINARY, "it","who","us","ram","led","pin","may","can","am","as","do","or","at","in","on","no","up","id"]);
function validPersonalCase(term) {
  return typeof term === "string" && /^[A-Za-z0-9]{2,40}$/.test(term) && /[A-Za-z]/.test(term) &&
    !CASE_AMBIGUOUS.has(term.toLowerCase());
}
function cleanPersonalCases(terms) {
  if (!Array.isArray(terms)) return [];
  const result = new Map();
  for (const term of terms.slice(0,200)) if (validPersonalCase(term)) result.set(term.toLowerCase(),term);
  return [...result.values()];
}
function termVariants(sample) {
  const result = new Map();
  for (const token of String(sample || "").match(CASE_WORD) || []) {
    const key = token.toLowerCase();
    if (!result.has(key)) result.set(key,new Set());
    result.get(key).add(token);
  }
  return result;
}
function protectVerifiedCase(title, original = "", source = "", personal = [], enabled = true) {
  if (!enabled) return {text:title, changes:[]};
  const orig = termVariants(original), src = termVariants(source);
  const trusted = new Map(cleanPersonalCases(personal).map(t=>[t.toLowerCase(),t]));
  const verified = new Map(CASE_VERIFIED.map(t=>[t.toLowerCase(),t]));
  const changes = [];
  const text = title.replace(CASE_WORD,(actual,start)=>{
    const key=actual.toLowerCase();
    let expected=trusted.get(key);
    if (!expected) {
      const canonical=verified.get(key);
      if (!canonical) return actual;
      const originalVariants=orig.get(key),sourceVariants=src.get(key);
      // Exact evidence from the generated original or website text. Conflicting
      // spellings in the source or repeated original tokens are review-only.
      if (!(originalVariants?.has(canonical)||sourceVariants?.has(canonical)) ||
          (sourceVariants && (sourceVariants.size!==1 || !sourceVariants.has(canonical))) ||
          (originalVariants && originalVariants.size!==1)) return actual;
      expected=canonical;
    }
    if (expected===actual || expected.length!==actual.length || expected.toLowerCase()!==key) return actual;
    changes.push({start,end:start+actual.length,actual,expected});
    return expected;
  });
  return {text,changes};
}
function findCaseReminders(part, original = "", source = "", personal = []) {
  const terms = new Map(CASE_CANONICAL.map(term => [term.toLowerCase(),term]));
  for (const term of cleanPersonalCases(personal)) terms.set(term.toLowerCase(),term);
  for (const sample of [source, original]) {
    const tokens = String(sample || "").match(CASE_WORD) || [];
    const capsRatio = tokens.length ? tokens.filter(t => /[A-Z]/.test(t) && !/[a-z]/.test(t)).length / tokens.length : 0;
    for (const token of tokens) {
      const key = token.toLowerCase();
      if (terms.has(key)) continue;
      if (CASE_ORDINARY.has(key) && !(/^(WHO|US|IT)$/.test(token) && capsRatio<0.8)) continue;
      const mixed = /[a-z]/.test(token) && /[A-Z]/.test(token.slice(1));
      const acronym = /^[A-Z0-9.]+$/.test(token) && token.replace(/[^A-Z]/g,"").length >= 2 && token.length <= 12;
      if (mixed || (acronym && capsRatio < 0.8)) terms.set(key, token);
    }
  }
  return [...String(part).matchAll(CASE_WORD)].flatMap(match => {
    const expected = terms.get(match[0].toLowerCase());
    return expected && expected !== match[0] ? [{start:match.index,end:match.index+match[0].length,actual:match[0],expected}] : [];
  });
}
if (typeof module !== "undefined" && module.exports) module.exports = { findCaseReminders, protectVerifiedCase, validPersonalCase, cleanPersonalCases };
