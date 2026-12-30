// Frontend for DL Generator - Liquid Workbench
// No API keys are used here.
// API keys stay only in Vercel Environment Variables.

const ICON_FOCUS = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="7"></circle>
  <circle cx="12" cy="12" r="2.2"></circle>
  <path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path>
</svg>`;

const ICON_EXIT_FOCUS = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"></path>
  <rect x="7" y="7" width="10" height="10" rx="2"></rect>
</svg>`;

const ICON_MOON = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"></path>
</svg>`;

const ICON_SUN = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="4"></circle>
  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path>
</svg>`;

const els = {
  header: document.getElementById("headerInput"),
  enhanceHeader: document.getElementById("enhanceHeader"),
  content: document.getElementById("contentInput"),
  modelMode: document.getElementById("modelMode"),
  outputMode: document.getElementById("outputMode"),

  generateBtn: document.getElementById("generateBtn"),
  retryBatchBtn: document.getElementById("retryBatchBtn"),
  clearBtn: document.getElementById("clearBtn"),
  copyAllBtn: document.getElementById("copyAllBtn"),
  createBtnLabel: document.getElementById("createBtnLabel"),
  retryBatchLabel: document.getElementById("retryBatchLabel"),

  status: document.getElementById("statusMsg"),
  warningBox: document.getElementById("warningBox"),

  emptyState: document.getElementById("emptyState"),
  dlList: document.getElementById("dlList"),
  resultCount: document.getElementById("resultCount"),
  historySearch: document.getElementById("historySearch"),

  presetCountButtons: Array.from(document.querySelectorAll(".preset-count")),
  customCountBtn: document.getElementById("customCountBtn"),
  customCountBox: document.getElementById("customCountBox"),
  customCountInput: document.getElementById("customCountInput"),
  customMinusBtn: document.getElementById("customMinusBtn"),
  customPlusBtn: document.getElementById("customPlusBtn"),
  customApplyBtn: document.getElementById("customApplyBtn"),
  selectedCountLabel: document.getElementById("selectedCountLabel"),

  focusBtn: document.getElementById("focusBtn"),
  focusIcon: document.getElementById("focusIcon"),

  themeToggleBtn: document.getElementById("themeToggleBtn"),
  themeIcon: document.getElementById("themeIcon"),
  themePanelToggle: document.getElementById("themePanelToggle"),
  themePanel: document.getElementById("themePanel"),
  themePresetButtons: Array.from(document.querySelectorAll("[data-theme-preset]")),

  infoBtn: document.getElementById("infoBtn"),
  infoModal: document.getElementById("infoModal"),
  infoClose: document.getElementById("infoClose"),

  hubSession: document.getElementById("hubSession"),
  hubTotal: document.getElementById("hubTotal"),
  hubTimer: document.getElementById("hubTimer"),
  hubAvg: document.getElementById("hubAvg"),
  hubLast: document.getElementById("hubLast"),
  historyList: document.getElementById("historyList"),
  historyFilterBtn: document.getElementById("historyFilterBtn"),
  historyClearBtn: document.getElementById("historyClearBtn"),

  clockTime: document.getElementById("clockTime"),
  clockTime24: document.getElementById("clockTime24"),
  clockDate: document.getElementById("clockDate"),

  timerCard: document.getElementById("timerCard"),
  timerDisplay: document.getElementById("timerDisplay"),
  timerProgressBar: document.getElementById("timerProgressBar"),
  timerHours: document.getElementById("timerHours"),
  timerMinutes: document.getElementById("timerMinutes"),
  timerSeconds: document.getElementById("timerSeconds"),
  timerStartBtn: document.getElementById("timerStartBtn"),
  timerPauseBtn: document.getElementById("timerPauseBtn"),
  timerResetBtn: document.getElementById("timerResetBtn"),
  presetButtons: Array.from(document.querySelectorAll("[data-seconds]"))
};

let inputMode = "manual";
let headerBinding=null;
const urlField=document.getElementById("websiteUrl");
let urlPreviewKey=null;
// A header is fresh after a deliberate edit. Bind it to a pasted source or
// generation attempt, then discard it when that source is replaced.
function sourceIdentity(){return JSON.stringify([inputMode,(inputMode==="url"?urlField.value:els.content.value).trim()]);}
function resetHeader(){els.header.value="";headerBinding=null;}
function bindHeaderToSource(committed=false){
  if(els.header.value.trim())headerBinding={header:els.header.value.trim(),key:sourceIdentity(),committed};
}
function handleSourceChange(replacement=false){
  const changed=headerBinding&&headerBinding.key!==sourceIdentity();
  if(changed&&headerBinding.header===els.header.value.trim()&&
     (headerBinding.committed||replacement||!(inputMode==="url"?urlField.value:els.content.value).trim()))resetHeader();
  if(replacement&&els.header.value.trim()&&(!headerBinding||changed))bindHeaderToSource(false);
  draftChanged();updateContentCharCount();updateControls();
}
function draftKey(){return JSON.stringify([inputMode,els.header.value.trim(),(inputMode==="url"?urlField.value:els.content.value).trim(),els.enhanceHeader.checked===true]);}
function retryReady(){return sourceInputReady()&&lastAttemptKey===draftKey();}
function matchesDraft(src){return src.header===els.header.value.trim()&&Boolean(src.enhanceHeader)===(els.enhanceHeader.checked===true)&&(inputMode==="url"?src.url===urlField.value.trim():!src.url&&src.content===els.content.value.trim());}
function refreshResultContext(){
  const notice=document.getElementById("resultContext");
  const retained=allDlIds.filter(id=>retainedDlIds.has(id)).length;
  const message=!batchPending&&!batchError&&retained?"Partial result · "+retained+" valid DL"+(retained===1?"":"s")+" retained from the same source (marked below).":"";
  if(notice.textContent!==message)notice.textContent=message;
  notice.hidden=!message;
}
function resetCurrentDls(){
  splitStates.clear();retainedDlIds.clear();
  allDls=[];allDlIds=[];allDlSources=[];
}
function draftChanged(){
  const key=draftKey();
  if(observedDraftKey!==null&&observedDraftKey!==key){
    const hadResults=allDls.length>0||Boolean(batchError)||Boolean(batchEmptyHint);
    resetCurrentDls();lastAttemptKey=null;batchError="";
    batchEmptyHint=hadResults?"Input changed. Generate new DLs for this source. Previous DLs are available in History.":"";
    setStatus("");showWarnings([]);renderResults();
  }
  observedDraftKey=key;
  refreshResultContext();
}
function sourceInputReady(){if(els.enhanceHeader.checked&&!els.header.value.trim())return false;return inputMode==="url" ? Boolean(urlField.value.trim()&&els.header.value.trim()) : els.content.value.trim().length>=20;}
function setInputMode(mode){
  if(isBusy||pairCopyInProgress||editingIndex!==-1)return;
  const priorMode=inputMode;
  inputMode=mode==="url"?"url":"manual";
  const linked=inputMode==="url";
  document.body.setAttribute("data-input-mode",inputMode);
  for(const [id,active] of [["manualContentMode",!linked],["linkContentMode",linked]]){
    const button=document.getElementById(id);button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));
  }
  if(priorMode!==inputMode)document.getElementById("generatorForm").scrollTop=0;
  document.getElementById("headerSummaryText").textContent=linked?"Header (required)":"Header (optional)";
  els.header.required=linked;
  document.getElementById("sourceFieldLabel").textContent=linked?"Website link":"Website content";
  document.getElementById("sourceFieldLabel").setAttribute("for",linked?"websiteUrl":"contentInput");
  document.getElementById("urlSourceField").hidden=!linked;
  els.content.hidden=linked;
  document.getElementById("contentCharCount").hidden=linked;
  const paste=document.getElementById("pasteContentBtn");
  paste.title=linked?"Replace website link from clipboard":"Replace website content from clipboard";
  paste.setAttribute("aria-label",paste.title);
  draftChanged();invalidateSourceReview();updateControls();
}
function showUrlSource(payload,source){
  if(!payload.url||!source||sourceReviewKey(payload.header,payload.content,payload.url)!==currentSourceReviewKey())return;
  urlPreviewKey=currentSourceReviewKey();
  document.getElementById("urlExtractPreview").hidden=false;
  document.getElementById("urlSourceInfo").textContent=(source.title||"Extracted page")+(source.truncated?" · excerpt":"");
  document.getElementById("urlExtractText").textContent=source.text||"";
}
let selectedCount = 3;
let isCustomCount = false;
let allDls = [];
let allDlIds = [];
let allDlSources = [];
let lastAttemptKey=null;
let observedDraftKey=null;
let batchPending=false;
let batchError="";
let batchEmptyHint="";
const retainedDlIds=new Set();
const splitStates = new Map();
let isBusy = false;
let pairCopyInProgress = false;
const CLIPBOARD_PAIR_DELAY = 450;
let editingIndex = -1;
let retryUntil = 0;
let retryReason = "";
const providerRetryUntil = new Map();
const providerRetryReason = new Map();

/* ---------------- Storage Keys ---------------- */

const THEME_KEY = "dlThemePreset";
const FOCUS_KEY = "dlFocusMode";
const HISTORY_KEY = "dlHistoryV2";
const STATS_KEY = "dlStatsV2";
const OUTPUT_MODE_KEY = "dlOutputMode";
const CASE_PROTECTION_KEY = "dlVerifiedCaseV1";
const PERSONAL_CASE_KEY = "dlPersonalCaseV1";
let caseProtectionEnabled = readStorage(CASE_PROTECTION_KEY,true) !== false;
let personalCaseTerms = cleanPersonalCases(readStorage(PERSONAL_CASE_KEY,[]));
const caseSettings = {
  enabled: document.getElementById("caseProtectionEnabled"),
  input: document.getElementById("caseSpellingInput"),
  add: document.getElementById("caseSpellingAdd"),
  list: document.getElementById("caseSpellingList"),
  status: document.getElementById("caseSettingsStatus")
};
function renderCaseSettings() {
  caseSettings.enabled.checked=caseProtectionEnabled;
  caseSettings.list.innerHTML="";
  for (const term of personalCaseTerms) {
    const entry=document.createElement("button");
    entry.type="button";entry.className="case-spelling-chip small-btn";
    entry.textContent=term+" ×";entry.setAttribute("aria-label","Remove approved spelling "+term);
    entry.addEventListener("click",()=>{
      if (isBusy||pairCopyInProgress||editingIndex!==-1) return;
      personalCaseTerms=personalCaseTerms.filter(t=>t!==term);
      writeStorage(PERSONAL_CASE_KEY,personalCaseTerms);
      renderCaseSettings();renderResults();
      caseSettings.status.textContent="Removed "+term+".";
    });
    caseSettings.list.appendChild(entry);
  }
}
caseSettings.enabled.addEventListener("change",()=>{
  if (isBusy||pairCopyInProgress||editingIndex!==-1) {caseSettings.enabled.checked=caseProtectionEnabled;return;}
  caseProtectionEnabled=caseSettings.enabled.checked;
  writeStorage(CASE_PROTECTION_KEY,caseProtectionEnabled);
  renderResults();
  caseSettings.status.textContent=caseProtectionEnabled?"Verified protection on.":"Protection off. Visual reminders remain.";
});
caseSettings.add.addEventListener("click",()=>{
  if (isBusy||pairCopyInProgress||editingIndex!==-1) return;
  const term=caseSettings.input.value.trim();
  if (!validPersonalCase(term)) {caseSettings.status.textContent="Use a single distinctive word (2–40 letters or digits), not an ambiguous common word.";return;}
  if (personalCaseTerms.length>=200&&!personalCaseTerms.some(t=>t.toLowerCase()===term.toLowerCase())) {caseSettings.status.textContent="Dictionary is full; remove an entry first.";return;}
  personalCaseTerms=[term,...personalCaseTerms.filter(t=>t.toLowerCase()!==term.toLowerCase())];
  writeStorage(PERSONAL_CASE_KEY,personalCaseTerms);
  caseSettings.input.value="";
  renderCaseSettings();renderResults();
  caseSettings.status.textContent="Approved "+term+" for future DLs.";
});
function getOutputMode() {
  try { return localStorage.getItem(OUTPUT_MODE_KEY) === "normal" ? "normal" : "smart"; }
  catch { return "smart"; }
}
let outputMode = getOutputMode();

const HISTORY_LIMIT = 1000;
const HISTORY_PAGE = 50;
let historyVisible = HISTORY_PAGE;

/* ---------------- Theme Presets ---------------- */

const THEME_NAMES = ["glass","pastel","dark","ruby","ocean","midnight","graphite","emerald","aurora","system"];
const LIGHT_THEME_NAMES = ["pastel","glass"];
const DARK_THEME_NAMES = THEME_NAMES.filter(name=>!LIGHT_THEME_NAMES.includes(name)&&name!=="system");
const DEFAULT_ACCENTS = {glass:"#365667",pastel:"#16756b",dark:"#f3a7b7",ruby:"#ffc78d",ocean:"#a9e8fb",midnight:"#a9baff",graphite:"#e4e4e7",emerald:"#65dfb5",aurora:"#bfadff"};
const THEME_OPTIONS_KEY = "dlThemeStudioV1";
const systemTheme = window.matchMedia?.("(prefers-color-scheme: dark)");
const themeControls = {
  surface:document.getElementById("themeSurface"),
  accent:document.getElementById("themeAccent"),
  reset:document.getElementById("themeAccentReset"),
  motion:document.getElementById("themeMotion")
};
const savedThemeOptions = readStorage(THEME_OPTIONS_KEY,{}) || {};
let themeOptions = {
  lastDark:DARK_THEME_NAMES.includes(savedThemeOptions.lastDark)?savedThemeOptions.lastDark:"dark",
  lastLight:LIGHT_THEME_NAMES.includes(savedThemeOptions.lastLight)?savedThemeOptions.lastLight:"pastel",
  surface:savedThemeOptions.surface==="solid"?"solid":"liquid",
  accent:/^#[0-9a-f]{6}$/i.test(savedThemeOptions.accent||"")?savedThemeOptions.accent:"",
  motion:["full","gentle","performance","off"].includes(savedThemeOptions.motion)?savedThemeOptions.motion:"gentle"
};
let selectedTheme = "pastel";
let themeMotionTimer;
function getStoredTheme() {
  try {
    const saved=localStorage.getItem(THEME_KEY);
    return THEME_NAMES.includes(saved)?saved:"glass";
  } catch { return "glass"; }
}
function accentInk(hex) {
  const channels=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const luminance=channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
  return luminance>.179?"#000000":"#ffffff";
}
function applyThemeOptions() {
  const body=document.body;
  body.dataset.surface=themeOptions.surface;
  body.dataset.motion=themeOptions.motion;
  body.dataset.customAccent=String(Boolean(themeOptions.accent));
  if (themeOptions.accent) {
    body.style.setProperty?.("--custom-accent",themeOptions.accent);
    body.style.setProperty?.("--custom-ink",accentInk(themeOptions.accent));
  } else {
    body.style.removeProperty?.("--custom-accent");
    body.style.removeProperty?.("--custom-ink");
  }
  themeControls.surface.value=themeOptions.surface;
  themeControls.motion.value=themeOptions.motion;
  themeControls.accent.value=themeOptions.accent||DEFAULT_ACCENTS[body.dataset.theme]||DEFAULT_ACCENTS.pastel;
  themeControls.reset.disabled=!themeOptions.accent;
}
function saveThemeOptions() { writeStorage(THEME_OPTIONS_KEY,themeOptions); }
function applyTheme(preset, save = true) {
  selectedTheme=THEME_NAMES.includes(preset)?preset:"pastel";
  if (DARK_THEME_NAMES.includes(selectedTheme)) themeOptions.lastDark=selectedTheme;
  if (LIGHT_THEME_NAMES.includes(selectedTheme)) themeOptions.lastLight=selectedTheme;
  const theme=selectedTheme==="system"?(systemTheme?.matches?themeOptions.lastDark:themeOptions.lastLight):selectedTheme;
  const darkish=!LIGHT_THEME_NAMES.includes(theme);
  const changed=document.body.dataset.theme!==theme;
  document.body.dataset.theme=theme;
  applyThemeOptions();
  if (changed&&save) {
    clearTimeout(themeMotionTimer);
    document.body.classList.remove("theme-changing");
    // Restart the transition, including if two choices are made quickly.
    void document.body.offsetWidth;
    document.body.classList.add("theme-changing");
    themeMotionTimer=setTimeout(()=>document.body.classList.remove("theme-changing"),360);
  }
  els.themeIcon.innerHTML=darkish?ICON_SUN:ICON_MOON;
  els.themeToggleBtn.setAttribute("aria-pressed",String(darkish));
  const nextLabel=darkish?(themeOptions.lastLight==="glass"?"Switch to Glass Daylight":"Switch to Pearl Light"):"Switch to your dark theme";
  els.themeToggleBtn.setAttribute("aria-label",nextLabel);
  els.themeToggleBtn.setAttribute("title",nextLabel);
  els.themePresetButtons.forEach(button=>{
    const active=button.dataset.themePreset===selectedTheme;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
  });
  if (save) {
    try { localStorage.setItem(THEME_KEY,selectedTheme); } catch {}
    saveThemeOptions();
  }
}
function toggleQuickTheme() {
  applyTheme(LIGHT_THEME_NAMES.includes(document.body.dataset.theme)?themeOptions.lastDark:themeOptions.lastLight);
}
els.themeToggleBtn.addEventListener("click",toggleQuickTheme);
els.themePresetButtons.forEach(button=>button.addEventListener("click",()=>applyTheme(button.dataset.themePreset)));
systemTheme?.addEventListener?.("change",()=>{if(selectedTheme==="system")applyTheme("system");});
themeControls.surface.addEventListener("change",()=>{themeOptions.surface=themeControls.surface.value==="solid"?"solid":"liquid";applyThemeOptions();saveThemeOptions();});
themeControls.accent.addEventListener("input",()=>{const color=themeControls.accent.value;if(/^#[0-9a-f]{6}$/i.test(color)){themeOptions.accent=color;applyThemeOptions();saveThemeOptions();}});
themeControls.reset.addEventListener("click",()=>{themeOptions.accent="";applyThemeOptions();saveThemeOptions();});
themeControls.motion.addEventListener("change",()=>{themeOptions.motion=["full","gentle","performance","off"].includes(themeControls.motion.value)?themeControls.motion.value:"full";applyThemeOptions();saveThemeOptions();});
/* API usage — no network requests are made by the tracker. */
const usageEngine=globalThis.DLUsageTracker;
let usageLedger={},usageSaved=true;
function readApiUsage(){
  try{if(usageSaved)usageLedger=usageEngine.load(localStorage.getItem(usageEngine.KEY));}catch{usageSaved=false;}
}
function recordApiUsage(payload){
  if(!usageEngine)return;
  readApiUsage();
  if(usageEngine.add(usageLedger,payload)){
    try{localStorage.setItem(usageEngine.KEY,JSON.stringify(usageLedger));usageSaved=true;}catch{usageSaved=false;}
  }
  renderApiUsage();
}
function renderApiUsage(){
  if(!usageEngine)return;
  const grid=document.getElementById("apiUsageGrid");
  if(!grid)return;
  const date=usageEngine.day(), summaries=usageLedger[date]?.providers||{};
  const fmt=n=>Number(n).toLocaleString("en-IN");
  const total=Object.values(summaries).reduce((n,s)=>n+s.requests,0);
  document.getElementById("apiUsageSummary").textContent=fmt(total)+(total===1?" call today":" calls today");
  document.getElementById("apiUsageDay").textContent=date+" · Local day";
  grid.innerHTML="";
  const names={gemini:"Gemini",groq:"Groq",cloudflare:"Cloudflare",nvidia:"NVIDIA · Evaluation",other:"Other provider"};
  const links={gemini:"https://aistudio.google.com/rate-limit",groq:"https://console.groq.com/usage",cloudflare:"https://dash.cloudflare.com/",nvidia:"https://build.nvidia.com/"};
  const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
  for(const provider of usageEngine.providers){
    const s=summaries[provider]||usageEngine.empty();
    if(provider==="other"&&!s.requests)continue;
    const card=node("section","api-usage-card","");
    const head=node("div","api-usage-head","");
    head.appendChild(node("strong","",names[provider]));
    if(links[provider]){
      const link=node("a","","Usage ↗");link.href=links[provider];link.target="_blank";link.rel="noopener noreferrer";head.appendChild(link);
    }
    card.appendChild(head);
    const stats=node("div","api-usage-stats","");
    const field=(label,value)=>{const cell=node("div","","");cell.append(node("span","",label),node("strong","",value));stats.appendChild(cell);};
    const tokens=k=>s[k+"Known"]?fmt(s[k])+(s[k+"Known"]<s.requests?"+*":""):s.requests?"—":"0";
    field("Requests",fmt(s.requests));field("Retry / fallback",fmt(s.retries));field("Input tokens",tokens("input"));field("Output tokens",tokens("output"));field("Total tokens",tokens("total"));field("API failures",fmt(s.errors));
    card.appendChild(stats);
    if(s.quota){
      const q=s.quota;
      card.appendChild(node("p","api-usage-quota","Groq last reported: "+fmt(q.remaining)+" / "+fmt(q.limit)+" daily requests remaining · "+q.model+" · "+new Date(q.at).toLocaleTimeString()));
    }else card.appendChild(node("p","api-usage-quota","Account quota: check provider dashboard."));
    grid.appendChild(card);
  }
  document.getElementById("apiUsageNote").textContent="This browser only, since installation. Counts generation calls, not model discovery. * Partial token totals; — means unavailable. Failed calls may have consumed tokens. "+(usageSaved?"Provider quotas may differ.":"Storage unavailable: usage is temporary.");
}
if(usageEngine){
  readApiUsage();renderApiUsage();
  window.addEventListener?.("storage",event=>{if(event.key===usageEngine.KEY){readApiUsage();renderApiUsage();}});
  setInterval(()=>{readApiUsage();renderApiUsage();},60000);
}
/* Dedicated workspace windows and local preferences. */
const settingsDialog=document.getElementById("settingsDialog");
const apiUsageDialog=document.getElementById("apiUsageDialog");
const settingsPages=["Appearance","Generation","Writing","Shortcuts","Breakroom"];
const prefKey="dlWorkbenchDefaultsV1";
const rawPrefs=readStorage(prefKey,{})||{};
const defaults={
  count:Number.isInteger(rawPrefs.count)&&rawPrefs.count>=1&&rawPrefs.count<=10?rawPrefs.count:3,
  model:["auto","gemini","groq","cloudflare"].includes(rawPrefs.model)?rawPrefs.model:"auto",
  duration:rawPrefs.duration===180?180:130
};
const defaultCount=document.getElementById("defaultDlCount");
const defaultModel=document.getElementById("defaultModelMode");
const defaultOutput=document.getElementById("defaultOutputMode");
const defaultBreak=document.getElementById("defaultBreakDuration");
function showSettingsPage(key){
  for(const page of settingsPages){
    document.getElementById("settingsTab"+page).setAttribute("aria-pressed",String(page===key));
    document.getElementById("settings"+page).hidden=page!==key;
  }
}
function openSettings(page){
  defaultCount.value=String(defaults.count);defaultModel.value=defaults.model;
  defaultOutput.value=outputMode;defaultBreak.value=String(defaults.duration);
  showSettingsPage(page||"Appearance");
  if(!settingsDialog.open)settingsDialog.showModal();
}
settingsPages.forEach(page=>document.getElementById("settingsTab"+page).addEventListener("click",()=>showSettingsPage(page)));
els.themePanelToggle.addEventListener("click",()=>openSettings("Appearance"));
document.getElementById("settingsClose").addEventListener("click",()=>settingsDialog.close());
settingsDialog.addEventListener("close",()=>els.themePanelToggle.focus());
const apiUsageOpen=document.getElementById("apiUsageOpen");
apiUsageOpen.addEventListener("click",()=>{
  if(usageEngine){readApiUsage();renderApiUsage();}
  if(!apiUsageDialog.open)apiUsageDialog.showModal();
});
document.getElementById("apiUsageClose").addEventListener("click",()=>apiUsageDialog.close());
apiUsageDialog.addEventListener("close",()=>apiUsageOpen.focus());
function saveDefaults(){writeStorage(prefKey,defaults);}
function applyDefaultCount(){
  if(defaults.count<=5)activatePresetCount(defaults.count);
  else{
    els.customCountInput.value=String(defaults.count);
    activateCustomCount();
    els.customCountBox.hidden=true;
  }
}
defaultCount.addEventListener("change",()=>{
  if(isBusy||pairCopyInProgress||editingIndex!==-1)return;
  defaults.count=clampCustomCount(defaultCount.value);saveDefaults();applyDefaultCount();
});
defaultModel.addEventListener("change",()=>{
  if(isBusy||pairCopyInProgress||editingIndex!==-1)return;
  if(!["auto","gemini","groq","cloudflare"].includes(defaultModel.value))return;
  defaults.model=defaultModel.value;els.modelMode.value=defaults.model;saveDefaults();
});
defaultOutput.addEventListener("change",()=>{
  if(isBusy||pairCopyInProgress||editingIndex!==-1)return;
  outputMode=defaultOutput.value==="normal"?"normal":"smart";
  els.outputMode.value=outputMode;try{localStorage.setItem(OUTPUT_MODE_KEY,outputMode);}catch{}
  renderResults();
});
defaultBreak.addEventListener("change",()=>{
  defaults.duration=defaultBreak.value==="180"?180:130;saveDefaults();
});
document.getElementById("toolsDictionary").addEventListener("click",()=>{
  if(pairCopyInProgress)return;
  manualTools.dialog.close();openSettings("Writing");
});

/* ---------------- Info Popup ---------------- */

function openInfoModal() {
  els.infoModal.hidden = false;
  document.body.classList.add("modal-open");
}

function closeInfoModal() {
  els.infoModal.hidden = true;
  document.body.classList.remove("modal-open");
}

if (els.infoBtn && els.infoModal && els.infoClose) {
  els.infoBtn.addEventListener("click", openInfoModal);

  els.infoClose.addEventListener("click", closeInfoModal);

  els.infoModal.addEventListener("click", (event) => {
    if (event.target === els.infoModal) {
      closeInfoModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.infoModal.hidden) {
      closeInfoModal();
    }
  });
}

/* ---------------- Focus Mode ---------------- */

function getStoredFocus() {
  try {
    return localStorage.getItem(FOCUS_KEY) === "1";
  } catch (error) {
    return false;
  }
}

function applyFocusMode(active, save = true) {
  document.body.classList.toggle("focus-mode", active);

  els.focusIcon.innerHTML = active ? ICON_EXIT_FOCUS : ICON_FOCUS;
  els.focusBtn.setAttribute("aria-pressed", String(active));
  els.focusBtn.setAttribute(
    "aria-label",
    active ? "Exit Focus Mode" : "Enable Focus Mode"
  );
  els.focusBtn.setAttribute("title", active ? "Exit Focus Mode" : "Focus Mode");

  if (save) {
    try {
      localStorage.setItem(FOCUS_KEY, active ? "1" : "0");
    } catch (error) {}
  }
}

els.focusBtn.addEventListener("click", () => {
  applyFocusMode(!document.body.classList.contains("focus-mode"));
});

/* ---------------- DL Count Control ---------------- */

function clampCustomCount(value) {
  const number = parseInt(value, 10);

  if (!Number.isFinite(number)) {
    return 3;
  }

  return Math.max(1, Math.min(10, number));
}

function updateSelectedCountLabel() {
  els.selectedCountLabel.textContent = `${selectedCount} DL${
    selectedCount === 1 ? "" : "s"
  } selected`;
  if (!isBusy) els.createBtnLabel.textContent = generateButtonLabel();
  els.presetCountButtons.forEach(button=>button.setAttribute("aria-pressed",String(!isCustomCount && Number(button.dataset.count) === selectedCount)));
  els.customCountBtn.setAttribute("aria-pressed",String(isCustomCount));
}
function generateButtonLabel() {
  return `Generate ${selectedCount} DL${selectedCount === 1 ? "" : "s"}`;
}

function setDenseOutput(value) {
  els.dlList.classList.toggle("dense", value);
}

function activatePresetCount(value) {
  isCustomCount = false;

  selectedCount = value;
  els.customCountBox.hidden = true;
  els.customCountBtn.classList.remove("active");

  els.presetCountButtons.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.count) === value);
  });

  updateSelectedCountLabel();
  renderResults();
}

function applyCustomCount(save = true) {
  const value = clampCustomCount(els.customCountInput.value);

  if (save) {
    els.customCountInput.value = String(value);
  }

  selectedCount = value;
  updateSelectedCountLabel();
  renderResults();
}

function activateCustomCount() {
  isCustomCount = true;

  els.customCountBox.hidden = false;
  els.customCountBtn.classList.add("active");

  els.presetCountButtons.forEach((button) => {
    button.classList.remove("active");
  });

  applyCustomCount(true);
}

els.presetCountButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activatePresetCount(Number(button.dataset.count));
  });
});

els.customCountBtn.addEventListener("click", activateCustomCount);

els.customApplyBtn.addEventListener("click", () => {
  if (!isCustomCount) {
    activateCustomCount();
    return;
  }

  applyCustomCount(true);
});

els.customMinusBtn.addEventListener("click", () => {
  if (!isCustomCount) {
    activateCustomCount();
  }

  els.customCountInput.value = String(clampCustomCount(selectedCount - 1));
  applyCustomCount(true);
});

els.customPlusBtn.addEventListener("click", () => {
  if (!isCustomCount) {
    activateCustomCount();
  }

  els.customCountInput.value = String(clampCustomCount(selectedCount + 1));
  applyCustomCount(true);
});

els.customCountInput.addEventListener("change", () => {
  if (!isCustomCount) {
    activateCustomCount();
  }

  applyCustomCount(true);
});

/* ---------------- Work Hub: Dashboard + History ---------------- */

let historyItems = [];
let sessionGenerated = 0;
let historyFilter = "all";

let stats = {
  date: "",
  today: 0,
  total: 0,
  timerCompletions: 0,
  lastGeneratedAt: ""
};

function getTodayKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function formatShortIST(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(date);
}

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {}
}

function loadHubData() {
  const todayKey = getTodayKey();
  const savedStats = readStorage(STATS_KEY, {});
  const savedHistory = readStorage(HISTORY_KEY, []);

  stats = {
    date: todayKey,
    today: savedStats.date === todayKey ? Number(savedStats.today) || 0 : 0,
    total: Number(savedStats.total) || 0,
    timerCompletions: Number(savedStats.timerCompletions) || 0,
    lastGeneratedAt: savedStats.lastGeneratedAt || ""
  };

  historyItems = Array.isArray(savedHistory)
    ? savedHistory
        .filter((item) => item && typeof item.text === "string")
        .slice(-HISTORY_LIMIT)
    : [];

  saveStats();
}

function saveStats() {
  writeStorage(STATS_KEY, stats);
}

function saveHistory() {
  writeStorage(HISTORY_KEY, historyItems);
}

function recordGeneratedDls(lines) {
  if (!Array.isArray(lines) || !lines.length) return;

  const now = new Date().toISOString();

  const newItems = lines.map((line) => {
    const text = String(line || "").trim();

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text,
      chars: text.length,
      createdAt: now,
      favorite: false
    };
  });

  historyItems = [...historyItems, ...newItems].slice(-HISTORY_LIMIT);

  const today = getTodayKey();
  if (stats.date !== today) { stats.date = today; stats.today = 0; }
  stats.today += lines.length;
  stats.total += lines.length;
  stats.lastGeneratedAt = now;

  sessionGenerated += lines.length;

  saveHistory();
  saveStats();
  renderDashboard();
  renderHistory();
  return newItems.map(item=>item.id);
}

function recordTimerCompletion() {
  stats.timerCompletions += 1;
  saveStats();
  renderDashboard();
}

function renderDashboard() {
  els.hubSession.textContent = String(sessionGenerated);
  els.hubTotal.textContent = String(stats.total);
  els.hubTimer.textContent = String(stats.timerCompletions);

  if (historyItems.length) {
    const totalChars = historyItems.reduce(
      (sum, item) => sum + (Number(item.chars) || 0),
      0
    );

    els.hubAvg.textContent = `${Math.round(totalChars / historyItems.length)}`;
  } else {
    els.hubAvg.textContent = "—";
  }

  els.hubLast.textContent = stats.lastGeneratedAt
    ? formatShortIST(stats.lastGeneratedAt)
    : "—";
}

function updateHistoryFilterButton() {
  els.historyFilterBtn.value = historyFilter;
}

function createHistoryRow(item) {
  const row = document.createElement("div");
  row.className = "history-item";

  if (item.favorite) {
    row.classList.add("favorite");
  }

  const meta = document.createElement("div");
  meta.className = "history-meta";

  const time = document.createElement("span");
  time.textContent = formatShortIST(item.createdAt);

  const chars = document.createElement("span");
  chars.textContent = `${item.chars || item.text.length} chars`;

  meta.appendChild(time);
  meta.appendChild(chars);

  const text = document.createElement("p");
  text.className = "history-text";
  text.textContent = item.text;
  text.title = item.text;

  const actions = document.createElement("div");
  actions.className = "history-actions";

  const favBtn = document.createElement("button");
  favBtn.className = `history-fav ${item.favorite ? "active" : ""}`;
  favBtn.type = "button";
  favBtn.textContent = item.favorite ? "★" : "☆";
  favBtn.title = item.favorite ? "Remove favorite" : "Add favorite";

  favBtn.addEventListener("click", () => {
    item.favorite = !item.favorite;
    saveHistory();
    renderHistory();
  });

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  setCopyIcon(copyBtn,"Copy saved DL");

  copyBtn.addEventListener("click", async () => {
    try {
      await copyText(item.text);
      setCopyIcon(copyBtn,"Copy saved DL",true);

      setTimeout(() => {
        setCopyIcon(copyBtn,"Copy saved DL");
      }, 800);
    } catch (error) {}
  });

  const delBtn = document.createElement("button");
  delBtn.className = "history-delete";
  delBtn.type = "button";
  delBtn.textContent = "Del";

  delBtn.addEventListener("click", () => {
    historyItems = historyItems.filter((entry) => entry.id !== item.id);
    saveHistory();
    renderHistory();
    renderDashboard();
  });

  actions.appendChild(favBtn);
  actions.appendChild(copyBtn);
  actions.appendChild(delBtn);

  row.appendChild(meta);
  row.appendChild(text);
  row.appendChild(actions);

  return row;
}

function renderHistory() {
  els.historyList.innerHTML = "";

  const query = els.historySearch.value.trim().toLowerCase();
  const visibleItems = [...historyItems].reverse().filter(item =>
    (historyFilter !== "favorites" || item.favorite) &&
    (!query || item.text.toLowerCase().includes(query)));

  if (!visibleItems.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = query ? "No matching DLs." : historyFilter === "favorites"
      ? "No favorite DLs yet." : "Generated DLs will appear here.";

    els.historyList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();

  visibleItems.slice(0,historyVisible).forEach((item) => {
    fragment.appendChild(createHistoryRow(item));
  });
  if (visibleItems.length > historyVisible) {
    const load = document.createElement("button");
    load.type = "button";
    load.className = "small-btn history-load";
    load.textContent = "Show older (" + (visibleItems.length - historyVisible) + ")";
    load.addEventListener("click", () => {
      const scroll = els.historyList.scrollTop;
      historyVisible += HISTORY_PAGE;
      renderHistory();
      els.historyList.scrollTop = scroll;
    });
    fragment.appendChild(load);
  }

  els.historyList.appendChild(fragment);
}

const historyDialog = document.getElementById("historyDialog");
const historyOpen = document.getElementById("historyOpen");
historyOpen.addEventListener("click", () => {
  renderHistory();
  historyDialog.showModal();
  els.historySearch.focus();
});
document.getElementById("historyClose").addEventListener("click", () => historyDialog.close());
historyDialog.addEventListener("close", () => historyOpen.focus());

els.historyFilterBtn.addEventListener("change", () => {
  historyFilter = els.historyFilterBtn.value === "favorites" ? "favorites" : "all";
  historyVisible = HISTORY_PAGE;
  updateHistoryFilterButton();
  renderHistory();
});

els.historySearch.addEventListener("input", () => { historyVisible = HISTORY_PAGE; renderHistory(); });

els.historyClearBtn.addEventListener("click", () => {
  const ok = window.confirm("Clear all saved DL history?");

  if (!ok) return;

  historyItems = [];
  saveHistory();
  renderHistory();
  renderDashboard();
});

/* ---------------- DL Generator ---------------- */

function setStatus(message, type = "") {
  els.status.textContent = message || "";
  els.status.className = `status ${type || ""}`.trim();
}

function setBusy(value) {
  isBusy = value;
  document.body.classList.toggle("generation-active",value);
  els.generateBtn.setAttribute("aria-busy",String(value));
  els.dlList.setAttribute("aria-busy",String(value));
  updateControls();
  els.createBtnLabel.textContent = value ? "Generating..." : generateButtonLabel();
  els.retryBatchLabel.textContent = value ? "Please wait" : "Retry generation";
}
function updateControls() {
  const locked = isBusy || pairCopyInProgress || editingIndex !== -1;
  els.generateBtn.disabled = locked;
  els.enhanceHeader.disabled = locked;
  els.header.readOnly = els.content.readOnly = locked;
  refreshResultContext();
  els.header.required=inputMode==="url"||els.enhanceHeader.checked===true;
  document.getElementById("headerSummaryText").textContent=els.header.required?"Header (required)":"Header (optional)";
  document.getElementById("pasteContentBtn").disabled = locked;
  els.modelMode.disabled = locked;
  els.outputMode.disabled = locked;
  caseSettings.enabled.disabled=caseSettings.input.disabled=caseSettings.add.disabled=locked;
  defaultCount.disabled=defaultModel.disabled=defaultOutput.disabled=locked;
  els.retryBatchBtn.disabled = locked || !retryReady();
  els.retryBatchBtn.title=retryReady()?"Retry generation (Alt+R)":"Generate once for this input to enable retry";
  for(const id of ["manualContentMode","linkContentMode","websiteUrl"]) document.getElementById(id).disabled=locked;
  els.clearBtn.disabled = locked;
  document.getElementById("clearHeaderBtn").disabled=locked||!els.header.value;
  els.copyAllBtn.disabled = locked || batchPending || Boolean(batchError) || !allDls.length;
  [...els.presetCountButtons,els.customCountBtn,els.customCountInput,els.customMinusBtn,
    els.customPlusBtn,els.customApplyBtn].forEach(button=>button.disabled = locked);
  els.dlList.querySelectorAll("[data-dl-mutate]").forEach(button=>button.disabled = locked);
  if (!isBusy) els.retryBatchLabel.textContent = "Retry generation";
  for (const id of ["manualSplitInput","manualSplitClear","toolsCaseTab","toolsSplitTab","sendToSplitter","titleCaseClose","toolsDictionary"])
    document.getElementById(id).disabled = pairCopyInProgress;
  document.getElementById("manualSplitResult").querySelectorAll("[data-dl-mutate]").forEach(button=>button.disabled=pairCopyInProgress);
}
const SOURCE_REVIEW_ICONS={
  medical:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v8a5 5 0 0 0 10 0V3M4 3h4m6 0h4M11 16v2a4 4 0 0 0 8 0v-3"/><circle cx="19" cy="12" r="3"/></svg>',
  treatment:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/><path d="M12 10v8m-4-4h8"/></svg>',
  sexual:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 8 4v6c0 5-3 8-8 10-5-2-8-5-8-10V6Z"/><path d="M12 8v5m0 4h.01"/></svg>',
  hunting:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></svg>'
};
const SOURCE_REVIEW_LABELS={medical:"Medical condition",treatment:"Specific medical treatment",sexual:"Sexual-related content",hunting:"Hunting-related content"};
let sourceReviewState=null;
function sourceReviewKey(header,content,url){return JSON.stringify([String(header??"").trim(),url?"url":"manual",String(url||content||"").trim()]);}
function currentSourceReviewKey(){return sourceReviewKey(els.header.value,els.content.value,inputMode==="url"?urlField.value:"");}
function renderSourceReview(){
  const review=document.getElementById("sourceReview");
  review.innerHTML="";
  const content=inputMode==="url"?urlField.value.trim():els.content.value.trim();
  review.hidden=!content;
  if(!content)return;
  const state=sourceReviewState?.key===currentSourceReviewKey()?sourceReviewState:null;
  if(!state || state.categories===null){
    const status=document.createElement("span");
    status.className="source-review-status";
    status.textContent=state?.pending?"AI review pending…":state?"AI review unavailable":"AI review on Generate";
    review.appendChild(status); return;
  }
  if(!state.categories.length){
    const status=document.createElement("span");
    status.className="source-review-status";
    status.textContent="AI review: no categories detected";
    review.appendChild(status);return;
  }
  for(const category of state.categories){
    const badge=document.createElement("span");
    badge.className="source-review-flag flag-"+category;
    badge.title="AI flagged source content: "+SOURCE_REVIEW_LABELS[category];
    badge.innerHTML=SOURCE_REVIEW_ICONS[category];
    const label=document.createElement("span");
    label.textContent=SOURCE_REVIEW_LABELS[category];
    badge.appendChild(label);
    review.appendChild(badge);
  }
}
function invalidateSourceReview(){
  if(urlPreviewKey!==currentSourceReviewKey()){
    urlPreviewKey=null;
    document.getElementById("urlExtractPreview").hidden=true;
    document.getElementById("urlExtractPreview").open=false;
  }
  if(sourceReviewState?.key!==currentSourceReviewKey())sourceReviewState=null;
  renderSourceReview();
}
function applySourceReview(payload,value,pending=false){
  const key=sourceReviewKey(payload.header,payload.content,payload.url);
  if(key!==currentSourceReviewKey())return;
  const categories=normalizeSourceReview(value);
  // Missing data on retries never erases an already-reviewed unchanged source.
  if(categories===null&&sourceReviewState?.key===key&&sourceReviewState.categories!==null)return;
  sourceReviewState={key,categories,pending};
  renderSourceReview();
}
function dlFormatError(line, index = -1) {
  if (typeof line !== "string" || line.length < 60 || line.length > 65)
    return "Use 60–65 characters.";
  if (!/^(We|Our) /.test(line)) return "Start with We or Our.";
  if (line !== line.trim() || /[\n\r\t"`]|\s{2,}/.test(line)) return "Use one plain line without extra spaces or quotes.";
  if (outputMode === "smart" && !smartSplitOptions(convertTitleCase(line),line,true).length)
    return "Use a natural split with 20–35 characters per box; keep compounds together.";
  const writingError = writingRuleError(line);
  if (writingError) return writingError;
  if (index !== -1 && allDlSources[index]) {
    const listingError = sourceAccuracyError(line,allDlSources[index].content) || listingRuleError(line,allDlSources[index].content);
    if (listingError) return listingError;
  }
  const tokens = line.toLowerCase().match(/[a-z0-9+#-]+/g) || [];
  if (tokens.some(w=>["best","most","top","#1","leading","ultimate","world-class","guaranteed","fastest","newest","perfect","greatest","finest","superb","unmatched","unbeatable"].includes(w)) || /world class/i.test(line))
    return "Avoid superlatives and promotional claims.";
  const norm = text => (text.toLowerCase().match(/[a-z0-9+#-]+/g)||[]).join(" ");
  if (index !== -1 && allDls.some((old,i)=>i!==index && norm(old)===norm(line))) return "This DL already exists.";
  return "";
}
function selectedModelMode() {
  const mode = els.modelMode.value;
  return ["auto","gemini","groq","cloudflare","nvidia"].includes(mode) ? mode : "auto";
}
function providerLabel(provider) {
  return String(provider || "").split(" + ").map(p=>p==="gemini"?"Gemini":p==="llama"?"Groq":p==="cloudflare"?"Cloudflare":p==="nvidia"?"NVIDIA (evaluation)":p==="local"?"Local catalog repair":"").filter(Boolean).join(" + ");
}
function canGenerate() {
  if (isBusy || pairCopyInProgress || editingIndex !== -1) return false;
  const providerUntil = providerRetryUntil.get(selectedModelMode()) || 0;
  const until = Math.max(retryUntil,providerUntil);
  if (Date.now() < until) {
    const wait = Math.ceil((until-Date.now())/1000);
    setStatus(until === providerUntil && providerUntil > retryUntil
      ? (providerRetryReason.get(selectedModelMode())==="provider_throttle" ? `Website request protection: wait ${wait} seconds or choose another model.` : `Free API limit reached. Please try again in ${wait} seconds or choose another model.`)
      : `Please wait ${wait} seconds before trying again.`,"error");
    return false;
  }
  return true;
}
async function requestDls(payload) {
  const mode=selectedModelMode();
  if(mode==="nvidia"){
    if(payload.url) throw new Error("NVIDIA evaluation uses Manual Content with non-confidential samples only.");
    if(!window.confirm("NVIDIA free API — internal testing and evaluation only. Confirm this is non-confidential sample text and the output will not be used for production work. One request; no paid fallback.")) throw new Error("NVIDIA evaluation cancelled. No request sent.");
  }
  applySourceReview(payload,null,true);
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),payload.url?46000:36000);
  try {
    const response = await fetch("/api/generate", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...payload,mode,smartSplit:outputMode === "smart",...(mode==="nvidia"?{nvidiaEvaluation:true}:{})}), signal:controller.signal
    });
    const data = await response.json().catch(()=>({}));
    recordApiUsage(data.apiUsage);
    applySourceReview(payload,data.sourceReview);
    showUrlSource(payload,data.urlSource);
    if (!response.ok) {
      if (response.status === 429) {
        retryReason = data.code || "";
        const raw = Number(response.headers.get("Retry-After") || data.retryAfter || 60);
        const until = Date.now() + (Number.isFinite(raw) && raw>0 ? raw : 60)*1000;
        if (["provider_quota","provider_throttle"].includes(retryReason)) { providerRetryUntil.set(selectedModelMode(),until); providerRetryReason.set(selectedModelMode(),retryReason); }
        else retryUntil = until;
      }
      throw new Error(data.error || (response.status===429 ? "Request limit reached. Try again later." : "Could not generate DLs. Please try again."));
    }
    const dls = [...new Set(Array.isArray(data.dls) ? data.dls.filter(line=>!dlFormatError(line)) : [])].slice(0,payload.count);
    if (!dls.length) throw new Error("No valid 60–65 character DLs were returned.");
    return {...data,dls,partial:Boolean(data.partial || dls.length<payload.count)};
  } catch(error) {
    applySourceReview(payload,null);
    if (controller.signal.aborted) throw new Error("Generation timed out. Your existing DLs are unchanged. Try again.");
    throw error;
  } finally { clearTimeout(timer); }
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

function copyText(text, pairWrite = false) {
  if (pairCopyInProgress && !pairWrite) return Promise.reject(new Error("Clipboard pair copy in progress"));
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }

  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    (historyDialog.open ? historyDialog : document.getElementById("titleCaseDialog").open ? document.getElementById("titleCaseDialog") : document.body).appendChild(textarea);

    try {
      textarea.focus();
      textarea.select();
      if (!document.execCommand("copy")) throw new Error("Clipboard copy unavailable");
      resolve();
    } catch (error) {
      reject(error);
    } finally {
      textarea.remove();
    }
  });
}

function renderLoadingSkeleton() {
  els.emptyState.hidden = true;
  els.dlList.innerHTML = "";
  els.resultCount.textContent = "Generating...";
  setCopyIcon(els.copyAllBtn,"Copy all original DLs");
  els.copyAllBtn.disabled=true;

  setDenseOutput(selectedCount >= 6);

  const amount = Math.max(1, selectedCount);
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < amount; i += 1) {
    const row = document.createElement("div");
    row.className = "dl-row skeleton";

    row.innerHTML = `
      <span class="skeleton-number"></span>
      <div class="dl-body">
        <p class="skeleton-line skeleton-main"></p>
        <div class="dl-meta">
          <span class="skeleton-line skeleton-small"></span>
        </div>
      </div>
      <span class="skeleton-line skeleton-copy"></span>
    `;

    fragment.appendChild(row);
  }

  els.dlList.appendChild(fragment);
}

// Per-DL state survives mode changes and re-rendering, but is reset on edits and regeneration.
function splitStateFor(id, text) {
  let state = splitStates.get(id);
  if (!state || state.text !== text) {
    state = { text, choice: 0, copied: new Set(), previewOpen: false };
    splitStates.set(id, state);
  }
  return state;
}

const COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
const FILES_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v12"/><path d="M10 6h6l5 5v9a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><path d="M16 6v5h5"/></svg>';
const EDIT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 3 5 5L9 20l-6 1 1-6Z"/><path d="m13 6 5 5"/></svg>';
const RETRY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M20 12a8 8 0 0 0-14-5M4 12a8 8 0 0 0 14 5"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
function setCopyIcon(button, label, copied = false) {
  button.classList.add("copy-icon");
  button.setAttribute("aria-label", label);
  button.title = copied ? "Copied ✓" : label;
  button.innerHTML = copied ? CHECK_ICON : COPY_ICON;
  button.classList.toggle("split-copied", copied);
}
function splitCopyButton(value, key, state, ariaLabel, both = false, report = setStatus) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dl-action split-copy";
  let feedbackTimer;
  function update() {
    clearTimeout(feedbackTimer);
    const copied = state.copied.has(key);
    setCopyIcon(button,ariaLabel,copied);
    if (both) {
      button.classList.add("copy-both");
      if (!copied) button.innerHTML = FILES_ICON;
      const label = document.createElement("span");
      label.textContent = button.disabled && !copied && pairCopyInProgress ? "Copying…" : copied ? "Copied Both" : "Copy Both";
      button.appendChild(label);
      const expires = state.pairFeedbackUntil?.get(key);
      if (copied && expires) {
        feedbackTimer = setTimeout(()=>{
          if (state.pairFeedbackUntil.get(key) === expires) {
            state.copied.delete(key);
          }
          update();
        },Math.max(0,expires-Date.now()));
      }
    }
  }
  button.addEventListener("click", async () => {
    if (pairCopyInProgress) return;
    if (both) {
      // ChromeOS can coalesce rapid clipboard writes. Give its history time
      // to record Box 2 before copying Box 1, making Box 1 the latest item.
      pairCopyInProgress = true;
      button.disabled = true;
      button.setAttribute("aria-busy","true");
      state.copied.delete(key);
      update();
      updateControls();
      report("Copying both boxes separately…","info");
      let box2Copied = false;
      try {
        await copyText(value[1],true);
        box2Copied = true;
        await new Promise(resolve=>setTimeout(resolve,CLIPBOARD_PAIR_DELAY));
        await copyText(value[0],true);
        state.copied.add(key);
        (state.pairFeedbackUntil ||= new Map()).set(key,Date.now()+1800);
        update();
        window.DLPanel?.copied();
        report("Both boxes copied separately. Box 1 is latest; open clipboard history for Box 2.","success");
      } catch {
        report(box2Copied
          ? "Box 2 copied. Could not copy Box 1 automatically; use its copy icon."
          : "Could not copy both boxes. Please use the individual copy icons.","error");
      } finally {
        pairCopyInProgress = false;
        button.disabled = false;
        button.setAttribute("aria-busy","false");
        update();updateControls();
      }
      return;
    }
    try {
      await copyText(value);
      state.copied.add(key);
      update();
      report(ariaLabel.replace(/^Copy /, "") + " copied.", "success");
    } catch { report("Could not copy this text. Please try again.", "error"); }
  });
  update();
  return button;
}

// Tools: manual, lossless splitting of finished text without any AI calls or casing changes.
const manualTools = {
  dialog:document.getElementById("titleCaseDialog"),
  caseTab:document.getElementById("toolsCaseTab"), splitTab:document.getElementById("toolsSplitTab"),
  casePanel:document.getElementById("toolsCasePanel"), splitPanel:document.getElementById("toolsSplitPanel"),
  input:document.getElementById("manualSplitInput"), count:document.getElementById("manualSplitCount"),
  result:document.getElementById("manualSplitResult"), status:document.getElementById("manualSplitStatus")
};
let manualChoice=0;
let manualCopyState={copied:new Set()};
function manualReport(message,type="") {
  manualTools.status.textContent=message;
  manualTools.status.dataset.status=type;
}
function openTool(which, focusInput = true) {
  if (pairCopyInProgress) return;
  const split=which==="split";
  const panel=split?manualTools.splitPanel:manualTools.casePanel;
  const changed=panel.hidden;
  manualTools.casePanel.hidden=split;manualTools.splitPanel.hidden=!split;
  manualTools.caseTab.setAttribute("aria-pressed",String(!split));
  manualTools.splitTab.setAttribute("aria-pressed",String(split));
  if (changed) panel.scrollTop=0;
  // Tab switches keep the tab focused; opening/transferring may focus the editor.
  // Avoid browser scroll jumps or a mobile keyboard opening on every switch.
  if (focusInput) (split?manualTools.input:document.getElementById("titleCaseInput")).focus({preventScroll:true});
}
function renderManualSplit() {
  const text=manualTools.input.value;
  manualTools.count.textContent=text.length+" characters";
  manualTools.result.innerHTML="";
  const options=manualSplitOptions(text);
  if (!options.length) {
    manualReport(!text.length ? "45–70 characters · 20–35 per box." :
      text.length<45||text.length>70 ? "Use 45–70 characters. No text will be truncated." :
      "No valid whole-word split. Use one line with single spaces and adjust the wording.","info");
    return;
  }
  if (manualChoice>=options.length) manualChoice=0;
  const split=options[manualChoice];
  const boxes=document.createElement("div");boxes.className="split-boxes manual-split-boxes with-pair-copy";
  [split.first,split.second].forEach((part,i)=>{
    const box=document.createElement("div");box.className="split-box";
    const label=document.createElement("div");label.className="split-box-label";label.textContent="Box "+(i+1);
    const count=document.createElement("span");count.className="dl-count ok";count.textContent=part.length+"/35";
    label.append(count,splitCopyButton(part,"manual"+i,manualCopyState,"Copy manual box "+(i+1),false,manualReport));
    const value=document.createElement("p");value.className="split-value";value.textContent=part;
    box.append(label,value);boxes.appendChild(box);
  });
  const actions=document.createElement("div");actions.className="manual-split-actions";
  if (options.length>1) {
    const next=document.createElement("button");next.type="button";next.className="small-btn";next.dataset.dlMutate="";
    next.textContent="Adjust split ("+(manualChoice+1)+"/"+options.length+")";
    next.addEventListener("click",()=>{if(pairCopyInProgress)return;manualChoice=(manualChoice+1)%options.length;manualCopyState={copied:new Set()};renderManualSplit();});
    actions.appendChild(next);
  }
  boxes.appendChild(splitCopyButton([split.first,split.second],"manualBoth",manualCopyState,"Copy both manual split boxes",true,manualReport));
  manualTools.result.appendChild(boxes);
  if (options.length>1) manualTools.result.appendChild(actions);
  manualReport("Valid split · exact original spelling preserved.","success");
}
function resetManualSplit() {manualChoice=0;manualCopyState={copied:new Set()};renderManualSplit();}
manualTools.caseTab.addEventListener("click",()=>openTool("case",false));
manualTools.splitTab.addEventListener("click",()=>openTool("split",false));
document.getElementById("titleCaseOpen").addEventListener("click",()=>openTool("case"));
document.getElementById("sendToSplitter").addEventListener("click",()=>{
  if(pairCopyInProgress)return;
  manualTools.input.value=document.getElementById("titleCaseInput").value;resetManualSplit();openTool("split");
});
manualTools.input.addEventListener("input",resetManualSplit);
document.getElementById("manualSplitClear").addEventListener("click",()=>{
  if(pairCopyInProgress)return;manualTools.input.value="";resetManualSplit();manualTools.input.focus();
});
manualTools.dialog.addEventListener("cancel",event=>{if(pairCopyInProgress)event.preventDefault();});
resetManualSplit();

function renderSplitStages(body, text, meta, dl, index, absoluteIndex) {
  const legacyTitle = convertTitleCase(dl);
  const origin = allDlSources[absoluteIndex];
  const source = origin ? origin.header+" "+origin.content : "";
  const protection = protectVerifiedCase(legacyTitle, dl, source, personalCaseTerms, caseProtectionEnabled);
  const title = protection.text;
  const state = splitStateFor(allDlIds[absoluteIndex], dl);
  if (state.finalTitle!==title) { state.copied.clear();state.finalTitle=title; }
  const options = smartSplitOptions(title, dl, true);
  if (state.choice >= options.length) state.choice = 0;
  const split = options[state.choice];
  const titleValid = title.length >= 60 && title.length <= 65;
  const caption = document.createElement("div");
  caption.className = "split-stage-head split-original-head";
  caption.textContent = "Before conversion";
  caption.appendChild(meta);
  const preview = document.createElement("div");
  preview.className = "conversion-preview";
  preview.id = "conversionPreview-"+index;
  preview.hidden = !state.previewOpen;
  const titleHead = document.createElement("div");
  titleHead.className = "split-stage-head split-converted-head";
  titleHead.textContent = "Title Case · Before split";
  const titleText = document.createElement("p");
  titleText.className = "dl-text split-title";
  titleText.textContent = title;
  const titleCount = document.createElement("span");
  titleCount.className = "dl-count " + (titleValid ? "ok" : "warn");
  titleCount.textContent = title.length + " chars";
  const titleMeta = document.createElement("div");
  titleMeta.className = "dl-meta split-title-meta";
  titleMeta.appendChild(titleCount);
  titleHead.appendChild(titleMeta);
  preview.append(titleHead,titleText);
  body.append(caption,text);
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "dl-action conversion-toggle";
  toggle.dataset.dlMutate = "";
  toggle.setAttribute("aria-controls",preview.id);
  function updatePreview() {
    preview.hidden = !state.previewOpen;
    toggle.textContent = state.previewOpen ? "Hide Title Case" : "View Title Case";
    toggle.setAttribute("aria-expanded",String(state.previewOpen));
  }
  toggle.addEventListener("click",()=>{state.previewOpen=!state.previewOpen;updatePreview();});
  updatePreview();
  // One visible count while collapsed; keep converted counts in the preview.
  if (split) meta.children[0].title = dl.length + " original characters; " + title.length + " characters before splitting; " + (split.first.length + split.second.length) + " characters across both boxes, excluding the separating space.";
  if (!split) {
    const warning = document.createElement("p");
    warning.className = "split-warning";
    warning.textContent = titleValid
      ? "No whole-word split fits 20–35 characters per box without breaking a protected phrase. Edit or Retry this DL."
      : "Title Case changed the length outside 60–65 characters. Edit or Retry this DL.";
    body.append(warning,preview);
    return {toggle,adjust:null};
  }
  const boxes = document.createElement("div");
  boxes.className = "split-boxes with-pair-copy";
  const copyError=document.createElement("p");copyError.className="card-copy-error";copyError.hidden=true;copyError.setAttribute("role","status");
  const cardReport=(message,type)=>{copyError.hidden=type!=="error";copyError.textContent=type==="error"?message:"";setStatus(message,type);};
  [split.first, split.second].forEach((part, i) => {
    const box = document.createElement("div");
    box.className = "split-box";
    const label = document.createElement("div");
    label.className = "split-box-label";
    label.textContent = "Box " + (i+1);
    const count = document.createElement("span");
    count.className = "dl-count ok";
    count.textContent = part.length + "/35";
    label.appendChild(count);
    const value = document.createElement("p");
    value.className = "split-value";
    const reminders = findCaseReminders(part, dl, source, personalCaseTerms);
    if (!reminders.length) value.textContent = part;
    else {
      let offset = 0;
      for (const reminder of reminders) {
        value.appendChild(document.createTextNode(part.slice(offset,reminder.start)));
        const mark = document.createElement("span");
        mark.className = "case-reminder-mark";
        mark.textContent = reminder.actual;
        mark.title = "Review spelling: "+reminder.expected;
        value.appendChild(mark);
        offset = reminder.end;
      }
      value.appendChild(document.createTextNode(part.slice(offset)));
    }
    const copy = splitCopyButton(part,"box"+i+":"+split.boundary,state,"Copy box "+(i+1)+" of DL "+(index+1),false,cardReport);
    label.appendChild(copy);
    box.append(label,value);
    if (reminders.length) {
      const hint = document.createElement("div");
      hint.className = "case-reminder-hints";
      hint.textContent = "Review: "+[...new Set(reminders.map(r=>r.expected))].join(" · ");
      box.appendChild(hint);
    }
    const offset = i===0?0:split.boundary+1;
    const changed = [...new Set(protection.changes.filter(c=>c.start>=offset&&c.end<=offset+part.length).map(c=>c.expected))];
    if (changed.length) {
      const applied=document.createElement("div");
      applied.className="case-protected-hints";
      applied.textContent="Protected: "+changed.join(" · ");
      box.appendChild(applied);
    }
    boxes.appendChild(box);
  });
  const rail = document.createElement("div");
  rail.className = "split-action-rail";
  rail.appendChild(splitCopyButton([split.first,split.second],"box-both:"+split.boundary,state,"Copy both split boxes of DL "+(index+1),true,cardReport));
  boxes.appendChild(rail);
  body.append(boxes,copyError,preview);
  if (options.length > 1) {
    const adjust = document.createElement("button");
    adjust.type = "button";
    adjust.className = "dl-action split-adjust";
    adjust.dataset.dlMutate = "";
    adjust.textContent = "Adjust split ("+(state.choice+1)+"/"+options.length+")";
    adjust.title = "Cycle through valid whole-word split points";
    adjust.addEventListener("click", () => {
      if (isBusy || editingIndex !== -1) return;
      state.choice = (state.choice + 1) % options.length;
      for (const key of state.copied) if (key.startsWith("box")) state.copied.delete(key);
      const scroll = els.dlList.scrollTop;
      renderResults();
      els.dlList.scrollTop = scroll;
      setStatus("Split adjusted. Both boxes remain valid.", "success");
    });
    return {toggle,adjust,rail};
  }
  return {toggle,adjust:null,rail};
}

// Suggest valid splits from source vocabulary, independently of user selections.
function validWorkSplit(text,index) {
  const origin = allDlSources[index];
  const title = protectVerifiedCase(convertTitleCase(text),text,origin ? origin.header+" "+origin.content : "",personalCaseTerms,caseProtectionEnabled).text;
  return smartSplitOptions(title,text,true).length > 0;
}
// Local suggestion, not an AI fact checker: prefer valid split and source vocabulary.
function suggestedIndex(start,end) {
  const stop = new Set("we our a an the of for to with in on at by and or from is are be as this that it its".split(" "));
  const words = text => (String(text).toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>!stop.has(w));
  let best=-1, bestScore=-Infinity;
  for(let i=start;i<end;i++) {
    const dl = allDls[i];
    if (!validWorkSplit(dl,i)) continue;
    const src = new Set(words(allDlSources[i]?.content || ""));
    const tokens = [...new Set(words(dl))];
    const overlap = tokens.filter(w=>src.has(w)).length;
    const score = overlap + overlap/Math.max(1,tokens.length);
    if (score>bestScore) {best=i;bestScore=score;}
  }
  return best;
}
function createDlRow(dl, index, absoluteIndex, suggested = false) {
  const row = document.createElement("div");
  row.className = "dl-row result-in" + (outputMode === "smart" ? " smart-split-row" : "");

  const number = document.createElement("span");
  number.className = "dl-number";
  number.textContent = String(index + 1).padStart(2, "0");

  const body = document.createElement("div");
  body.className = "dl-body";

  const text = document.createElement("p");
  text.className = "dl-text";
  text.textContent = dl;

  const meta = document.createElement("div");
  meta.className = "dl-meta";

  const charCount = document.createElement("span");
  const outsidePreferred = dl.length < 60 || dl.length > 65;

  charCount.className = `dl-count ${outsidePreferred ? "warn" : "ok"}`;
  charCount.textContent = `${dl.length} chars`;
  charCount.title = "Required range: 60 to 65 characters";

  meta.appendChild(charCount);
  let splitControls = null;
  if (outputMode === "smart") splitControls = renderSplitStages(body,text,meta,dl,index,absoluteIndex);
  else body.append(text,meta);

  const copyBtn = document.createElement("button");
  copyBtn.className = "copy-btn";
  copyBtn.type = "button";
  const copyLabel = "Copy original DL "+(index+1);
  setCopyIcon(copyBtn,copyLabel);

  copyBtn.addEventListener("click", async () => {
    try {
      await copyText(dl);
      setCopyIcon(copyBtn,copyLabel,true);

      setTimeout(() => {
        setCopyIcon(copyBtn,copyLabel);
      }, 1000);
    } catch (error) {
      setStatus("Could not copy this DL.", "error");
    }
  });

  if (retainedDlIds.has(allDlIds[absoluteIndex])) {
    const retained=document.createElement("span");retained.className="dl-count dl-retained";retained.textContent="Retained · same source";retained.title="This valid DL was kept from an earlier attempt for this exact source.";meta.appendChild(retained);
  }
  if (suggested) {
    const hint = document.createElement("span");
    hint.className = "dl-count dl-suggested";
    hint.textContent = "Suggested";
    hint.title = "Local suggestion: valid split and source-word overlap. Check meaning yourself.";
    meta.appendChild(hint);
  }
  row.appendChild(number);
  row.appendChild(body);
  const actions = document.createElement("div");
  actions.className = "dl-actions";
  const edit = document.createElement("button");
  edit.type = "button"; edit.className = "dl-action edit-action"; edit.dataset.dlMutate = "";
  edit.textContent = "Edit"; edit.setAttribute("aria-label",`Edit DL ${index+1}`);
  edit.addEventListener("click",()=>editDl(absoluteIndex,body,text,charCount,row));
  const regen = document.createElement("button");
  regen.type = "button"; regen.className = "dl-action retry-action"; regen.dataset.dlMutate = "";
  regen.textContent = "Retry"; regen.title = "Regenerate only this DL";
  regen.setAttribute("aria-label",`Regenerate DL ${index+1}`);
  regen.addEventListener("click",()=>regenerateDl(absoluteIndex,regen));
  if (splitControls) {
    actions.appendChild(splitControls.toggle);
    if (splitControls.adjust) actions.appendChild(splitControls.adjust);
  }
  if (splitControls?.rail) {
    edit.innerHTML = EDIT_ICON;
    edit.title = "Edit this DL";
    regen.innerHTML = RETRY_ICON;
    regen.classList.add("icon-retry");
    splitControls.rail.append(edit,regen);
  } else {
    actions.append(edit,regen);
  }
  const reviewBtn=document.createElement("button");
  reviewBtn.type="button";reviewBtn.className="dl-action copilot-review";reviewBtn.textContent="Review";
  reviewBtn.setAttribute("aria-label","Review DL "+(index+1)+" with Copilot");reviewBtn.dataset.dlMutate="";
  reviewBtn.addEventListener("click",()=>window.DLCopilot?.open(allDlIds[absoluteIndex]));
  actions.appendChild(reviewBtn);
  if (outputMode === "normal") actions.appendChild(copyBtn);
  row.appendChild(actions);

  return row;
}

function editDl(index, body, text, charCount, row) {
  if (isBusy || editingIndex !== -1) return;
  editingIndex = index;
  updateControls();
  const editor = document.createElement("textarea");
  editor.className = "dl-editor";
  editor.value = allDls[index];
  editor.setAttribute("aria-label","Edit DL text");
  const message = document.createElement("span");
  message.className = "dl-edit-message";
  message.setAttribute("aria-live","polite");
  const controls = document.createElement("div");
  controls.className = "dl-edit-controls";
  const save = document.createElement("button");
  save.type="button"; save.className="dl-action"; save.textContent="Save";
  const cancel = document.createElement("button");
  cancel.type="button"; cancel.className="dl-action"; cancel.textContent="Cancel";
  controls.append(save,cancel);
  text.hidden = true;
  if (row.classList.contains("smart-split-row")) body.appendChild(editor);
  else body.insertBefore(editor,text);
  body.append(message,controls);
  row.classList.add("editing");
  function check() {
    const error = dlFormatError(editor.value,index);
    charCount.textContent = `${editor.value.length} chars`;
    charCount.className = "dl-count " + (editor.value.length>=60 && editor.value.length<=65 ? "ok" : "warn");
    message.textContent = `${editor.value.length} characters · ${error || "Ready to save."}`;
    save.disabled = Boolean(error);
  }
  function finish() { editingIndex=-1; renderResults(); }
  editor.addEventListener("input",check);
  editor.addEventListener("keydown",e=>{if(e.key==="Escape") {e.preventDefault();finish();}});
  cancel.addEventListener("click",finish);
  save.addEventListener("click",()=>{
    if (dlFormatError(editor.value,index)) return;
    const updated = editor.value;
    splitStates.delete(allDlIds[index]);
    allDls[index] = updated;
    const item = historyItems.find(entry=>entry.id===allDlIds[index]);
    if (item) { item.text=updated; item.chars=updated.length; saveHistory(); renderHistory(); renderDashboard(); }
    finish();
    setStatus("DL updated.","success");
  });
  check(); editor.focus();
}
async function regenerateDl(index, button) {
  if (!canGenerate()) return;
  const source = allDlSources[index];
  if (!source) return;
  const original = allDls[index];
  setBusy(true);
  if (button.classList?.contains("icon-retry")) {
    button.classList.add("retry-working");
    button.setAttribute("aria-busy","true");
  } else button.textContent="Working…";
  setStatus("Regenerating one DL…","info");
  showWarnings([]);
  try {
    const previous = [...new Set([...allDls.slice(-499),original])];
    const data = await requestDls({...source,count:1,previous,replace:original});
    const replacement = data.dls[0];
    if (replacement===original || dlFormatError(replacement,index)) throw new Error("No distinct replacement was returned. Your original DL was kept.");
    splitStates.delete(allDlIds[index]);
    allDls[index]=replacement;
    if(data.urlSource?.text)allDlSources[index]={...source,content:data.urlSource.text};
    allDlIds[index]=recordGeneratedDls([replacement])[0];
    showWarnings(data.warnings);
    setStatus(providerLabel(data.provider) ? `DL regenerated · ${providerLabel(data.provider)}.` : "DL regenerated.","success");
  } catch(error) {
    setStatus(error.message || "Could not regenerate. Your original DL was kept.","error");
  } finally { renderResults(false,index); setBusy(false); }
}

function renderResults(animate = false, animatedIndex = -1) {
  if(batchPending){renderLoadingSkeleton();updateControls();return;}
  els.dlList.innerHTML = "";
  els.emptyState.dataset.resultState=batchError?"error":"idle";
  els.emptyState.textContent=batchError?"No new DLs generated.\n"+batchError+"\nPrevious successful DLs are available in History.":batchEmptyHint||"Generated DLs will appear here.";
  const visibleDls = allDls.slice(-10);
  const offset = allDls.length-visibleDls.length;
  setDenseOutput(outputMode === "normal" && visibleDls.length >= 6);
  els.emptyState.hidden = visibleDls.length > 0;
  els.resultCount.textContent = visibleDls.length === allDls.length
    ? `${allDls.length} DL${allDls.length === 1 ? "" : "s"}`
    : `${visibleDls.length} shown / ${allDls.length} saved`;
  const suggested = visibleDls.length>1?suggestedIndex(offset,allDls.length):-1;
  visibleDls.forEach((dl,index)=>{
    const row=createDlRow(dl,index,offset+index,suggested===offset+index);
    if (animate || animatedIndex===offset+index) {row.classList.add("motion-enter");row.style.animationDelay=(animate?Math.min(index*45,180):0)+"ms";}
    els.dlList.appendChild(row);
  });
  updateControls();
}

function failBatch(message){
  batchPending=false;batchError=message;batchEmptyHint="";resetCurrentDls();
  renderResults();setStatus(message,"error");
}
async function generateDls({ retry = false } = {}) {
  if(isBusy||pairCopyInProgress||editingIndex!==-1)return;
  if (retry&&!retryReady()) return;
  if (!canGenerate()){failBatch(els.status.textContent||"Generation temporarily unavailable.");return;}
  const header = els.header.value.trim();
  const enhanceHeader=els.enhanceHeader.checked===true;
  if(enhanceHeader&&!header){failBatch("Enter a header to use Enhance Header.");els.header.focus();return;}
  const url=inputMode==="url"?urlField.value.trim():"";
  const content = inputMode==="url"?"":els.content.value.trim();
  const sameSource = allDlSources.length>0 && allDlSources.every(src=>src.header===header&&Boolean(src.enhanceHeader)===enhanceHeader&&(inputMode==="url"?src.url===url:!src.url&&src.content===content));
  const previous = retry && sameSource ? allDls.slice(-500) : [];
  const count = selectedCount;
  const existingValid = retry && sameSource ? allDls.filter((dl,i)=>!dlFormatError(dl,i)).length : 0;
  const fillMissing = existingValid>0 && existingValid<count;
  const requestedCount=fillMissing?count-existingValid:count;
  if(inputMode==="url"){
    if(!header){failBatch("Enter a header for Website Link mode.");els.header.focus();return;}
    try {const parsed=new URL(url);if(!["https:","http:"].includes(parsed.protocol)||url.length>2048)throw Error();}
    catch {failBatch("Enter a complete public website link (https:// or http://).");urlField.focus();return;}
  }
  if (inputMode==="manual" && (!content || content.length < 20)) {
    failBatch("Please add at least 20 characters of content before generating DLs.");
    return;
  }
  if (content.length>16000 || header.length>500) {
    failBatch("Please shorten your content or header."); return;
  }
  bindHeaderToSource(true);
  lastAttemptKey=observedDraftKey=draftKey();
  batchPending=true;batchError="";batchEmptyHint="";
  setBusy(true);
  renderLoadingSkeleton();
  setStatus(url ? "Reading website and generating DLs…" : retry ? "Retrying generation..." : "Generating...", "info");
  showWarnings([]);
  try {
    const data = await requestDls({header,content,enhanceHeader,count:requestedCount,previous,...(url?{url}:{})});
    const dls = data.dls.filter(line=>!previous.includes(line));
    if (!dls.length) throw new Error("No new valid DLs were returned.");
    const ids = recordGeneratedDls(dls);
    const sources = dls.map(()=>({header,enhanceHeader,content:data.urlSource?.text||content,...(url?{url}:{})}));
    // Keep valid old candidates when a same-source retry returns only some replacements.
    const retain = retry && sameSource ? allDls.map((dl,i)=>i).filter(i=>!dlFormatError(allDls[i])).slice(0,Math.max(0,count-dls.length)) : [];
    const keep = retain.length;
    const retainedDls = retain.map(i=>allDls[i]), retainedIds = retain.map(i=>allDlIds[i]), retainedSources = retain.map(i=>allDlSources[i]);
    splitStates.clear();retainedDlIds.clear();retainedIds.forEach(id=>retainedDlIds.add(id));
    batchPending=false;
    allDls = [...dls,...retainedDls];
    allDlIds = [...ids,...retainedIds];
    allDlSources = [...sources,...retainedSources];
    renderResults(true);
    window.DLPanel?.generated();
    showWarnings(data.warnings);
    const partial = data.partial || dls.length+keep<count;
    const provider = providerLabel(data.provider);
    setStatus(partial ? `Generated ${dls.length} valid DL${dls.length===1?"":"s"}${keep ? " · Kept "+keep+" previous DLs" : " (partial result)"}${provider ? " · "+provider : ""}.` : provider ? `Done · ${provider}.` : "Done.",partial?"info":"success");
  } catch(error) {
    failBatch(error.message || "Something went wrong.");
  } finally { setBusy(false); }
}

els.copyAllBtn.title = "Copy all original DLs";
els.outputMode.value = outputMode;
els.outputMode.addEventListener("change", () => {
  if (isBusy || editingIndex !== -1) return;
  outputMode = els.outputMode.value === "normal" ? "normal" : "smart";
  try { localStorage.setItem(OUTPUT_MODE_KEY, outputMode); } catch {}
  renderResults();
});
els.modelMode.value = defaults.model;
els.generateBtn.addEventListener("click", () => {
  generateDls();
});

els.retryBatchBtn.addEventListener("click", () => generateDls({ retry: true }));

els.copyAllBtn.addEventListener("click", async () => {
  if (isBusy||batchPending||batchError||!allDls.length) return;

  try {
    await copyText(allDls.join("\n"));
    setCopyIcon(els.copyAllBtn,"Copy all original DLs",true);

    setTimeout(() => {
      setCopyIcon(els.copyAllBtn,"Copy all original DLs");
    }, 1000);
  } catch (error) {
    setStatus("Could not copy all DLs.", "error");
  }
});

function clearCurrentContent() {
  if (isBusy || pairCopyInProgress || editingIndex !== -1) return;
  resetCurrentDls();batchError="";batchEmptyHint="";
  lastAttemptKey=null;
  els.content.value = "";
  resetHeader();
  urlField.value="";
  draftChanged();batchEmptyHint="";updateContentCharCount();
  showWarnings([]);
  setStatus("Cleared.", "success");
  renderResults();
  (inputMode==="url"?urlField:els.content).focus();
}
els.clearBtn.addEventListener("click",clearCurrentContent);
function updateContentCharCount() {
  document.getElementById("contentCharCount").textContent = els.content.value.length.toLocaleString("en-IN") + " characters";
  els.retryBatchBtn.disabled=isBusy||pairCopyInProgress||editingIndex!==-1||!retryReady();
  invalidateSourceReview();
}
for(const field of [els.content,urlField]){
  let wholeFieldSelected=false;
  field.addEventListener("beforeinput",()=>{
    wholeFieldSelected=field.value.length>0&&field.selectionStart===0&&field.selectionEnd===field.value.length;
  });
  field.addEventListener("input",event=>{
    const replacement=wholeFieldSelected||["insertFromPaste","insertReplacementText"].includes(event.inputType);
    wholeFieldSelected=false;handleSourceChange(replacement);
  });
}
els.enhanceHeader.addEventListener("change",()=>{draftChanged();updateControls();});
els.header.addEventListener("input",()=>{headerBinding=null;draftChanged();invalidateSourceReview();updateControls();});
document.getElementById("clearHeaderBtn").addEventListener("click",()=>{
  if(isBusy||pairCopyInProgress||editingIndex!==-1)return;
  resetHeader();draftChanged();invalidateSourceReview();updateControls();els.header.focus({preventScroll:true});
});
document.getElementById("manualContentMode").addEventListener("click",()=>setInputMode("manual"));
document.getElementById("linkContentMode").addEventListener("click",()=>setInputMode("url"));
function isStandaloneWebsiteLink(value){
  const v=String(value||"").trim();
  if(!/^https?:\/\/[^\s]+$/i.test(v)||v.length>2048)return false;
  try{const u=new URL(v);return Boolean(u.hostname.includes(".")&&!u.username&&!u.password);}catch{return false;}
}
function smartPasteSource(pasted){
  if(isBusy||editingIndex!==-1||pairCopyInProgress||!String(pasted||"").trim())return false;
  const linked=isStandaloneWebsiteLink(pasted);
  setInputMode(linked?"url":"manual");
  const field=linked?urlField:els.content;
  field.value=linked?pasted.trim():pasted;
  field.focus();
  if(!linked&&typeof field.setSelectionRange==="function")field.setSelectionRange(pasted.length,pasted.length);
  handleSourceChange(true);
  setStatus(linked?"Website link pasted · Enter your header if needed.":"Website content replaced from clipboard.","success");
  return true;
}
for(const field of [els.content,urlField])field.addEventListener("paste",event=>{
  const pasted=event.clipboardData?.getData("text/plain");
  if(!pasted?.trim()||isBusy||editingIndex!==-1||pairCopyInProgress)return;
  // Never change text selection behavior for regular text pasted into manual mode.
  if(isStandaloneWebsiteLink(pasted)||inputMode==="url"){event.preventDefault();smartPasteSource(pasted);}
});
document.getElementById("pasteContentBtn").addEventListener("click",async()=>{
  const modeAtPaste=inputMode;
  const field=inputMode==="url"?urlField:els.content;
  if(isBusy||editingIndex!==-1||pairCopyInProgress)return;
  field.focus();
  try{
    const pasted=await navigator.clipboard.readText();
    if(isBusy||editingIndex!==-1||pairCopyInProgress||modeAtPaste!==inputMode)return;
    if(!smartPasteSource(pasted))setStatus("Clipboard is empty.","info");
  }catch{
    setStatus("Clipboard access unavailable. Select all in the content box (Ctrl+A), then use Ctrl+V.","info");
  }
});
draftChanged();updateContentCharCount();
async function handleWorkbenchShortcut(event) {
  if (event.repeat || event.isComposing || isBusy || pairCopyInProgress || editingIndex !== -1 ||
      document.getElementById("commandDialog")?.open || document.getElementById("copilotDialog")?.open || document.getElementById("titleCaseDialog")?.open || historyDialog.open || settingsDialog.open || apiUsageDialog.open || document.getElementById("breakroomDialog")?.open || event.target?.closest?.("#breakroomRoot") || !els.infoModal.hidden) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey && !event.altKey && !event.metaKey && key==="enter") {
    event.preventDefault(); return generateDls();
  }
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!["n","r"].includes(key)) return;
  event.preventDefault();
  if (key==="n") return clearCurrentContent();
  if (key==="r" && retryReady()) return generateDls({retry:true});
}
document.addEventListener("keydown",handleWorkbenchShortcut);

/* ---------------- IST Clock ---------------- */

const clock12Formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
});
const clock24Formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});
const clockDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", year: "numeric"
});
function updateClock(now = new Date()) {
  els.clockTime.textContent = clock12Formatter.format(now);
  const time24 = clock24Formatter.format(now);
  els.clockTime24.textContent = time24;
  els.clockTime24.setAttribute("datetime", time24);
  els.clockDate.textContent = `${clockDateFormatter.format(now)} IST`;
  const today = getTodayKey();
  if (stats.date && stats.date !== today) { stats.date = today; stats.today = 0; saveStats(); renderDashboard(); }

}

updateClock();
setInterval(updateClock, 1000);

/* ---------------- Timer ---------------- */

let timerRemainingMs = 0;
let timerTotalMs = 0;
let timerEndAt = 0;
let timerRunning = false;
let timerInterval = null;
let completionToken = 0;
let completionTimeout = null;
let audioCtx = null;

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
  let seconds = parseInt(els.timerSeconds.value, 10);

  if (!Number.isFinite(hours)) hours = 0;
  if (!Number.isFinite(minutes)) minutes = 0;
  if (!Number.isFinite(seconds)) seconds = 0;

  hours = Math.max(0, Math.min(24, hours));
  minutes = Math.max(0, Math.min(59, minutes));
  seconds = Math.max(0, Math.min(59, seconds));

  if (hours === 24) {
    minutes = 0;
    seconds = 0;
  }

  els.timerHours.value = hours;
  els.timerMinutes.value = minutes;
  els.timerSeconds.value = seconds;

  return ((hours * 3600) + (minutes * 60) + seconds) * 1000;
}

function renderTimerButtons() {
  els.timerStartBtn.disabled = timerRunning;
  document.getElementById("breakStart130").disabled = timerRunning;
  document.getElementById("breakStart180").disabled = timerRunning;
  els.timerPauseBtn.disabled = !timerRunning;

  els.timerHours.disabled = timerRunning;
  els.timerMinutes.disabled = timerRunning;
  els.timerSeconds.disabled = timerRunning;

  els.presetButtons.forEach((button) => {
    button.disabled = timerRunning;
  });
}

function renderTimerProgress() {
  if (!timerTotalMs) {
    els.timerProgressBar.style.width = "0%";
    return;
  }

  const elapsed = Math.max(0, timerTotalMs - timerRemainingMs);
  const percent = Math.min(100, Math.max(0, (elapsed / timerTotalMs) * 100));

  els.timerProgressBar.style.width = `${percent}%`;
}

function renderTimer() {
  els.timerDisplay.textContent = formatTimer(timerRemainingMs);
  renderTimerProgress();
  renderTimerButtons();
}

function ensureAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;

    if (!AudioCtx) return;

    if (!audioCtx || audioCtx.closed) {
      audioCtx = new AudioCtx();
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  } catch (error) {
    audioCtx = null;
  }
}

function resetTimerPreview() {
  completionToken += 1;
  clearTimeout(completionTimeout);

  clearInterval(timerInterval);
  timerInterval = null;
  timerRunning = false;
  timerEndAt = 0;

  els.timerCard.classList.remove("completed");
  els.timerDisplay.classList.remove("complete");

  timerTotalMs = clampTimerInputs();
  timerRemainingMs = timerTotalMs;

  renderTimer();
  window.DLBreakroom?.onTimerReset?.();
}

function playCompletionSound() {
  try {
    ensureAudioContext();

    if (!audioCtx) return;

    const now = audioCtx.currentTime;

    const notes = [
      { freq: 523.25, start: 0, duration: 0.18 },
      { freq: 659.25, start: 0.18, duration: 0.18 },
      { freq: 783.99, start: 0.36, duration: 0.22 },
      { freq: 1046.5, start: 0.6, duration: 0.32 }
    ];

    notes.forEach((note) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + note.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.duration
      );

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.04);
    });
  } catch (error) {}

  if (navigator.vibrate) {
    navigator.vibrate([120, 60, 120, 60, 240]);
  }
}

function finishTimer() {
  clearInterval(timerInterval);
  timerInterval = null;

  timerRunning = false;
  timerRemainingMs = 0;
  timerEndAt = 0;

  const token = ++completionToken;

  els.timerDisplay.textContent = "COMPLETE!";
  els.timerDisplay.classList.add("complete");
  els.timerCard.classList.add("completed");
  els.timerProgressBar.style.width = "100%";

  renderTimerButtons();
  if (!window.DLBreakroom?.isMuted?.()) playCompletionSound();
  recordTimerCompletion();
  window.DLBreakroom?.onTimerEnd?.();

  completionTimeout = setTimeout(() => {
    if (token === completionToken && !timerRunning) {
      els.timerCard.classList.remove("completed");
      els.timerDisplay.classList.remove("complete");
      els.timerDisplay.textContent = "00:00:00";
    }
  }, 3200);
}

function updateTimerTick() {
  timerRemainingMs = Math.max(0, timerEndAt - Date.now());
  els.timerDisplay.textContent = formatTimer(timerRemainingMs);
  renderTimerProgress();

  if (timerRemainingMs <= 0) {
    finishTimer();
  }
}

function startTimer() {
  if (timerRunning) return;

  ensureAudioContext();

  completionToken += 1;
  clearTimeout(completionTimeout);

  els.timerCard.classList.remove("completed");
  els.timerDisplay.classList.remove("complete");

  if (timerRemainingMs <= 0) {
    timerTotalMs = clampTimerInputs();

    if (timerTotalMs <= 0) {
      els.timerSeconds.value = 10;
      timerTotalMs = 10 * 1000;
    }

    timerRemainingMs = timerTotalMs;
  } else {
    timerTotalMs = timerRemainingMs;
  }

  timerEndAt = Date.now() + timerRemainingMs;
  timerRunning = true;
  window.DLBreakroom?.onTimerStart?.();

  clearInterval(timerInterval);
  timerInterval = setInterval(updateTimerTick, 120);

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

function startBreakPreset(seconds) {
  if (timerRunning) return;
  els.timerHours.value = 0;
  els.timerMinutes.value = Math.floor(seconds / 60);
  els.timerSeconds.value = seconds % 60;
  resetTimerPreview();
  startTimer();
}
document.getElementById("breakStart130").addEventListener("click",()=>startBreakPreset(130));
document.getElementById("breakStart180").addEventListener("click",()=>startBreakPreset(180));

els.timerStartBtn.addEventListener("click", startTimer);
els.timerPauseBtn.addEventListener("click", pauseTimer);
els.timerResetBtn.addEventListener("click", resetTimerPreview);

[els.timerHours, els.timerMinutes, els.timerSeconds].forEach((input) => {
  input.addEventListener("input", () => {
    if (!timerRunning) resetTimerPreview();
  });
});

els.presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const totalSeconds = Number(button.dataset.seconds || 0);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    els.timerHours.value = hours;
    els.timerMinutes.value = minutes;
    els.timerSeconds.value = seconds;

    if (!timerRunning) resetTimerPreview();
  });
});

/* ---------------- Initial Render ---------------- */

applyTheme(getStoredTheme(), false);
applyFocusMode(getStoredFocus(), false);

loadHubData();
renderDashboard();
renderHistory();
updateHistoryFilterButton();

if(defaults.duration===180){els.timerHours.value=0;els.timerMinutes.value=3;els.timerSeconds.value=0;}
resetTimerPreview();
if(defaults.count!==3)applyDefaultCount();
updateSelectedCountLabel();
renderCaseSettings();
renderResults();




// Narrow integration surface for the independent Copilot panel. No automatic generation.
window.DLCopilotBridge={
  ids:()=>batchPending||batchError?[]:allDlIds.slice(0,10),
  snapshot(id){
    const i=batchPending||batchError?-1:allDlIds.indexOf(id),origin=i>=0?allDlSources[i]:null;
    return {id:i>=0?id:null,target:i>=0?allDls[i]:"",header:origin?.header??els.header.value,content:origin?.content??(inputMode==="manual"?els.content.value:""),lines:batchPending||batchError?[]:allDls.slice(0,10),smartSplit:outputMode==="smart"};
  },
  check(text,context){
    const i=context.id==null?-1:allDlIds.indexOf(context.id);
    return dlFormatError(text,i) || sourceAccuracyError(text,context.content) || listingRuleError(text,context.content) || "";
  },
  apply(context,text){
    const i=allDlIds.indexOf(context.id);
    if(context.id==null||i<0||allDls[i]!==context.target)return "The original DL changed. Open its Review button again.";
    if(isBusy||editingIndex!==-1||pairCopyInProgress)return "Finish the current workbench action first.";
    const error=dlFormatError(text,i);if(error)return error;
    splitStates.delete(allDlIds[i]);allDls[i]=text;
    const item=historyItems.find(entry=>entry.id===allDlIds[i]);
    if(item){item.text=text;item.chars=text.length;saveHistory();renderHistory();renderDashboard();}
    renderResults();setStatus("Copilot improvement applied.","success");return "";
  },
  recordUsage:recordApiUsage,
  copy:copyText
};
