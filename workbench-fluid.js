/* Workbench 4: presentation only; no generation, clipboard or provider changes. */
(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const body = document.body;
  const toggle = byId("hubToggle"), width = byId("generatorWidth");
  const dialog = byId("commandDialog"), opener = byId("commandOpen"), query = byId("commandQuery");
  const items = Array.from(byId("commandItems").querySelectorAll("button[data-command]"));
  const key = "dlFluidWorkspaceV1";
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch {}
  let collapsed = stored.collapsed === true;
  let size = ["compact","standard","wide"].includes(stored.size) ? stored.size : "standard";
  function apply(save = true) {
    body.classList.toggle("fluid-hub-hidden", collapsed);
    body.dataset.fluidWidth = size;
    toggle.setAttribute("aria-pressed", String(collapsed));
    toggle.title = collapsed ? "Show side panel" : "Hide side panel";
    toggle.setAttribute("aria-label", toggle.title);
    width.value = size;
    if (save) { try { localStorage.setItem(key, JSON.stringify({collapsed,size})); } catch {} }
  }
  toggle.addEventListener("click", () => { collapsed = !collapsed; apply(); });
  width.addEventListener("change", () => {
    if (["compact","standard","wide"].includes(width.value)) { size=width.value; apply(); }
  });
  apply(false);
  let previousFocus;
  function filter() {
    const term = query.value.trim().toLowerCase();
    for (const item of items) item.hidden = !item.textContent.toLowerCase().includes(term);
    const visible = items.filter(item => !item.hidden && !item.disabled);
    byId("commandEmpty").hidden = visible.length > 0;
    return visible;
  }
  function open() {
    if (dialog.open || document.querySelector("dialog[open]") || !byId("infoModal")?.hidden) return;
    previousFocus = document.activeElement;
    query.value = ""; filter(); dialog.showModal(); query.focus({preventScroll:true});
  }
  function run(item) {
    const target = byId(item.dataset.command);
    if (!target || target.disabled) return;
    dialog.close(); target.click();
  }
  opener.addEventListener("click", open);
  byId("commandClose").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target===dialog) {
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) dialog.close();
  } });
  dialog.addEventListener("close", () => { if (!document.querySelector("dialog[open]") && previousFocus?.isConnected && document.activeElement === body) previousFocus.focus({preventScroll:true}); });
  query.addEventListener("input", filter);
  for (const item of items) item.addEventListener("click", () => run(item));
  dialog.addEventListener("keydown", event => {
    const visible=filter();
    if (event.key==="Enter" && event.target===query && visible.length) { event.preventDefault(); run(visible[0]); }
    if (event.key==="ArrowDown" || event.key==="ArrowUp") {
      if (!visible.length) return;
      event.preventDefault(); const i=visible.indexOf(document.activeElement);
      const next=event.key==="ArrowDown" ? (i+1)%visible.length : i<0 ? visible.length-1 : (i-1+visible.length)%visible.length;
      visible[next].focus({preventScroll:true});
    }
  });
  document.addEventListener("keydown", event => {
    if (event.repeat || event.isComposing || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase()!=="k") return;
    if (dialog.open) { event.preventDefault(); dialog.close(); }
    else if (!document.querySelector("dialog[open]") && byId("infoModal")?.hidden) { event.preventDefault(); open(); }
  });
})();