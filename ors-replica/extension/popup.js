const DEFAULT_BACKEND = "https://voiseva.vercel.app";
const show = () => chrome.runtime.sendMessage({ kind: "status" }, s => {
  document.getElementById("status").textContent = !s || s.error ? `Server not reachable (${s?.backend || ""})` : !s.intent ? "Limited mode · Update the server for intent and nearby search." : `Connected · speech: ${s.stt || "Chrome"} · model: ${s.llm ? "on" : "off"}`;
});
chrome.storage.sync.get("backend", ({ backend }) => {
  const v = backend || DEFAULT_BACKEND;
  for (const r of document.querySelectorAll("input[name=backend]")) {
    r.checked = r.value === v;
    r.onchange = () => chrome.storage.sync.set({ backend: r.value }, show);
  }
  show();
});
