// VoiSeva extension: forwards speech and model calls to the VoiSeva server, so the page's own rules (CORS, CSP) don't apply.
const DEFAULT_BACKEND = "https://voiseva.vercel.app";

async function backend() {
  const { backend } = await chrome.storage.sync.get("backend");
  return (backend || DEFAULT_BACKEND).replace(/\/$/, "");
}

async function call(msg) {
  const base = await backend();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), msg.kind === "assist" ? 4000 : 12000);
  try {
    if (msg.kind === "stt") {
      const bytes = Uint8Array.from(atob(msg.audio), c => c.charCodeAt(0));
      const params = new URLSearchParams({ lang: msg.lang || "hi-IN", mode: msg.mode || "formatted" });
      if (msg.mode === "choice") {
        for (const hint of (msg.hints || []).slice(0, 20)) params.append("hint", hint);
      }
      const res = await fetch(`${base}/api/stt?${params}`, { method: "POST", headers: { "Content-Type": msg.type }, body: bytes, signal: ctrl.signal });
      return res.ok ? await res.json() : { error: `stt ${res.status}` };
    }
    if (msg.kind === "assist") {
      const res = await fetch(`${base}/api/assist`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(msg.body), signal: ctrl.signal });
      if (res.ok) return await res.json();
      const details = await res.json().catch(() => null);
      const upstreamStatus = String(details?.error || "").match(/^groq ([45]\d{2})\b/)?.[1];
      return { error: `assist ${res.status}`, status: res.status, upstreamStatus: upstreamStatus ? Number(upstreamStatus) : undefined };
    }
    if (msg.kind === "campus") {
      // Only public portal labels. Never include the user's search landmark or transcript.
      const params = new URLSearchParams({ q: [msg.name, msg.state].filter(Boolean).join(" "), osm_tag: "amenity:hospital", limit: "8" });
      const res = await fetch("https://photon.komoot.io/api/?" + params, { signal: AbortSignal.timeout(2500) });
      return res.ok ? await res.json() : {};
    }
    if (msg.kind === "nearby") {
      const res = await fetch(`${base}/api/nearby`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(msg.body), signal: ctrl.signal,
      });
      return res.ok ? await res.json() : { status: "map_unavailable" };
    }
    if (msg.kind === "status") {
      const res = await fetch(`${base}/api/status`, { signal: ctrl.signal });
      return res.ok ? { ...(await res.json()), backend: base } : { error: `status ${res.status}`, backend: base };
    }
    return { error: "unknown" };
  } catch (e) {
    return { error: String(e.message || e) };
  } finally { clearTimeout(timer); }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.kind === "openMic") {
    if (!sender.tab || sender.origin !== "https://ors.gov.in") return false;
    chrome.windows.create({
      type: "popup", url: chrome.runtime.getURL("microphone.html") + "#" + sender.tab.id,
      width: 340, height: 230, top: 80, left: 30, focused: true,
    }).then(() => reply({ opened: true }), () => reply({ error: "window" }));
    return true;
  }
  call(msg).then(reply);
  return true;
});
