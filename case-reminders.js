// Visual suggestions only: never modify the converter, split, clipboard or saved DL.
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
function findCaseReminders(part, original = "", source = "") {
  const terms = new Map(CASE_CANONICAL.map(term => [term.toLowerCase(),term]));
  for (const sample of [source, original]) {
    const tokens = String(sample || "").match(CASE_WORD) || [];
    const capsRatio = tokens.length ? tokens.filter(t => /[A-Z]/.test(t) && !/[a-z]/.test(t)).length / tokens.length : 0;
    for (const token of tokens) {
      const key = token.toLowerCase();
      if (terms.has(key) || CASE_ORDINARY.has(key)) continue;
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
if (typeof module !== "undefined" && module.exports) module.exports = { findCaseReminders };
