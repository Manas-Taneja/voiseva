// VoiSeva on the ORS appointment portal: asks one question at a time in Hindi and clicks or fills the page for you.
// Works on ors.gov.in and on the local demo replica. The page decides what is asked; the server only maps replies to what is on screen.
// Mobile numbers, OTPs and captchas are read on this device and never sent to the language model.
(() => {
  if (window.__voiseva) return;
  window.__voiseva = true;
  const REAL_SITE = location.hostname === "ors.gov.in";
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => String(s || "").replace(/\b(chevron_right|medication|local_hospital|directions_walk|calendar_today|article|delete_outline|arrow_back|autorenew)\b/g, "").replace(/[💊›]/g, "").replace(/\s+/g, " ").trim();

  // ---------- Panel ----------
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483647";
  const root = host.attachShadow({ mode: "open" });
  const icon = (body,size=20) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const microphone = icon('<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/>',26);
  const wave = `<span class="wave" aria-hidden="true">${[3,6,11,6,16,26,12,20,8,16,33,43,26,13,23,10].map((h,i)=>`<i style="--bar:${i};height:${h}px;opacity:${.25+i/22}"></i>`).join("")}</span>`;
  root.innerHTML = `<style>
    :host { all: initial }
    * { box-sizing:border-box }
    [hidden],.hidden,.mini .body,.mini #mode,.mini small { display:none!important }
    .card { --ink:#302223; --accent:#ff702e; --cream:#f6ede3; --muted:#715f59;
      width:min(348px,calc(100vw - 40px)); color:var(--ink); background:#fffcf8;
      font:14px/1.45 system-ui,-apple-system,sans-serif; border-radius:22px;
      box-shadow:0 16px 48px #39231624,0 3px 10px #39231612,0 0 0 1px #38231418;
      overflow:hidden; overflow-wrap:anywhere }
    button,input { font:inherit; color:inherit }
    button { border:0; cursor:pointer; background:none; padding:0; display:inline-flex; align-items:center; justify-content:center; gap:8px }
    button:disabled { cursor:default; opacity:.55 }
    button:focus-visible,a:focus-visible { outline:3px solid #aa420f; outline-offset:2px }
    .head { display:flex; align-items:center; gap:8px; padding:12px 14px 10px 17px }
    .head img { width:103px; height:auto; margin-left:-4px }
    .head small,#mode { font-size:11px; color:var(--muted) }
    .min { margin-left:auto; width:32px; height:32px; border-radius:50%; flex:none; color:#65504b }
    .min:hover { background:#ebdfd5 }
    .mini { width:auto; border-radius:28px }
    .mini .head { padding:6px 8px 6px 16px; cursor:pointer }
    .mini .head img { width:86px }
    .mini .min path:last-child { opacity:1 }
    .min path:last-child { opacity:0 }
    .body { max-height:calc(100dvh - 100px); overflow:auto; overscroll-behavior:contain }
    #intro { text-align:center; padding:6px 18px 14px; background:radial-gradient(ellipse 152px 89px at 50% 42%,#ffe5d2,transparent) }
    h2 { font-size:21px; font-weight:670; letter-spacing:-.65px; line-height:1.25; margin:4px 0 5px }
    .subtitle { color:var(--muted); font-size:13.5px }
    #start { display:flex; flex-direction:column; gap:11px; width:100%; border-radius:16px; margin:19px 0 3px; font-size:16px; font-weight:670; letter-spacing:-.25px }
    .signal { width:100%; display:flex; align-items:center; justify-content:center; gap:17px; padding:7px 0 }
    .wave { display:flex; gap:3px; align-items:center; flex:1; max-width:93px; overflow:hidden }
    .wave:last-child { transform:scaleX(-1) }
    .wave i { background:#f77437; flex:1; border-radius:8px }
    .disc,.mic { width:66px; height:66px; border-radius:50%; background:var(--accent); color:#2e1c18; display:grid; place-items:center; box-shadow:0 0 0 7px #ff702e20,0 4px 12px #dc5a1738; transition:transform .18s }
    #start:hover .disc { transform:scale(1.075) }
    #start-typed { font-weight:550; font-size:13px; color:#604c46; padding:8px 14px; border-radius:12px }
    #start-typed:hover { background:var(--cream) }
    .assurance { display:flex; align-items:center; justify-content:center; gap:6px; border-top:1px solid #ede3da; margin-top:10px; padding-top:12px; font-size:12px; color:var(--muted) }
    #talk { padding:5px 18px 0 }
    .q { font-size:17px; line-height:1.4; font-weight:610; letter-spacing:-.3px }
    .heard,.small,.status { color:var(--muted); font-size:12px; margin:8px 0 }
    .heard:empty,.status:empty,.memory:not(:has(button:not([hidden]),span:not(:empty))) {display:none}
    #visit-context { padding:9px 11px; border-radius:10px; background:var(--cream); font-size:13px; color:#594239 }
    .memory button,a { color:#933a11; font-size:inherit; text-decoration:underline; text-underline-offset:3px }
    .nearby { padding:0; list-style:none; counter-reset:choices; margin:10px 0 }
    .nearby li { counter-increment:choices; padding:0; display:flex; align-items:center; position:relative; border-bottom:1px solid #ede3da; font-size:13px }
    .nearby li:before { content:counter(choices); position:absolute; left:4px; top:50%; transform:translateY(-50%); pointer-events:none; display:grid; place-items:center; width:22px; height:22px; border-radius:50%; color:#963a0b; background:#ffe6d6; font-size:12px; font-weight:650 }
    .nearby button { font-size:13px; font-weight:550; text-align:left; flex:1; padding:10px 4px 10px 34px; min-height:44px; justify-content:space-between; border-radius:9px }
    .nearby button:disabled { opacity:1 }
    .nearby button:enabled:hover { background:var(--cream) }
    .nearby button span { font-size:12px; font-weight:450; color:var(--muted); flex:none; max-width:40%; text-align:right }
    .nearby a { width:27px; text-align:center; text-decoration:none; font-size:17px }
    .composer { background:#fffcf8; padding:6px 0 16px; position:sticky; bottom:0 }
    .entry { display:flex; align-items:center; gap:6px; border:1px solid #d9cbc0; border-radius:16px; padding:5px; background:white }
    .entry:focus-within { border-color:#db642a; box-shadow:0 0 0 3px #ff702e1c }
    input { width:0; flex:1; min-width:0; padding:0 6px; height:36px; border:0; background:transparent; outline:none }
    .mic,#send { width:36px; height:36px; border-radius:11px; box-shadow:none; flex:none }
    .mic svg { width:19px }
    .mic.on { background:#ffe3d3; color:#9e3707 }
    .mic.on svg { display:none }
    .mic.on:before { content:""; width:12px; height:12px; background:currentColor; border-radius:3px }
    #send { background:var(--ink); color:white }
    #send:disabled { background:var(--cream); color:#755f57; opacity:1 }
    #refresh-ors { background:var(--accent); border-radius:12px; padding:12px; margin-bottom:16px; width:100% }
    @keyframes appear { from {opacity:0; transform:translateY(6px)} to {opacity:1; transform:translateY(0)} }
    @keyframes sound { 0%,100% {transform:scaleY(1)} 40% {transform:scaleY(.36)} 68% {transform:scaleY(.82)} }
    @keyframes listening { from {transform:scale(.95); opacity:.85} to {transform:scale(1.38); opacity:0} }
    @media(prefers-reduced-motion:no-preference) {
      .card {animation:appear 260ms ease-out}
      .wave i {animation:sound 1.35s ease-in-out calc(var(--bar) * 55ms) 2}
      #start:hover .wave i,#start:focus-visible .wave i {animation-iteration-count:infinite}
      .body,#talk,.heard:not(:empty),.nearby li {animation:appear 180ms ease-out backwards}
      .nearby li:nth-child(2) {animation-delay:45ms}
      .nearby li:nth-child(3) {animation-delay:90ms}
      .mic.on {position:relative}
      .mic.on::after {content:"";position:absolute;inset:0;border:2px solid var(--accent);border-radius:inherit;pointer-events:none;animation:listening 1.25s ease-out infinite}
      .entry,#send,.mic,.min,.nearby button {transition:background-color .16s, transform .16s, box-shadow .16s}
      button:enabled:active {transform:scale(.97)}
      #start:active .disc {transform:scale(.94)}
      #send:enabled:hover svg {transform:translateY(-2px)}
      #send svg,.min svg {transition:transform .16s}
      .mini .min svg {transform:rotate(90deg)}
    }
    @media(prefers-reduced-motion:reduce){.disc{transition:none}}
  </style>
  <div class="card" role="region" aria-label="voiseva">
    <div class="head"><img src="${chrome.runtime.getURL("icons/wordmark.png")}" width="103" height="29" alt="voiseva">${REAL_SITE ? "" : `<small>v${chrome.runtime.getManifest().version}</small>`}<span id="mode"></span><button id="min" class="min" title="Minimise" aria-label="Minimise" aria-expanded="true">${icon('<path d="M5 12h14"/><path d="M12 5v14"/>')}</button></div>
    <div class="body">
      <div id="intro">
        <h2>OPD appointment book karein</h2>
        <div class="subtitle">Apni takleef aur shehar batayein.</div>
        <button id="start"><span class="signal">${wave}<span class="disc">${microphone}</span>${wave}</span>Bolna shuru karein</button>
        <button id="start-typed">${icon('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8"/>',17)}Likhkar shuru karein</button>
        <div class="assurance">${icon('<path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z"/><path d="m8 12 3 3 5-6"/>',15)}OTP private rakhein. Bolne ke bajaye type karein.</div>
      </div>
      <div id="talk" class="hidden">
        <div class="q" id="q" aria-live="polite"></div>
        <div class="heard" id="heard"></div>
        <a class="small" id="campus" hidden target="_blank" rel="noopener noreferrer"></a>
        <p class="small" id="visit-context" aria-live="polite" hidden></p>
        <div class="small" id="edit-hint" hidden>Say “go back” or “change name to…” to correct an answer.</div>
        <ol id="comparison" class="nearby" hidden></ol>
        <section id="nearby" hidden>
          <ol id="nearby-options" class="nearby"></ol>
          <p class="small">Straight-line distance from <a id="nearby-station-source" target="_blank" rel="noopener noreferrer">landmark</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>.</p>
        </section>
        <a class="small" id="hospital-map" hidden target="_blank" rel="noopener noreferrer">Compare hospitals on a map</a>
        <div class="memory small">
          <button type="button" id="save-memory" hidden></button>
          <button type="button" id="forget-memory" hidden>Forget saved preferences</button>
          <span id="memory-status" role="status"></span>
        </div>
        <div class="composer">
          <div id="status" class="status" role="status"></div>
          <div class="entry">
            <button class="mic" id="mic" aria-label="Microphone">${microphone}</button>
            <input id="typed" aria-label="Type your reply" placeholder="Apna jawaab likhein…" autocomplete="off">
            <button id="send" aria-label="Send reply" title="Send reply" disabled>${icon('<path d="M12 20V4m-7 7 7-7 7 7"/>')}</button>
          </div>
        </div>
        <button type="button" id="refresh-ors" hidden>Refresh ORS page</button>
      </div>
    </div>
  </div>`;
  const mount = !REAL_SITE && document.getElementById("assistant-mount");
  if (mount) { host.style.cssText = "display:block"; mount.appendChild(host); }
  else document.documentElement.appendChild(host);
  const $ = id => root.getElementById(id);
  const card = root.querySelector(".card");
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const question = $("q");
  let lastQuestion = "";
  new MutationObserver(() => {
    const next = question.textContent;
    if (motion.matches && next && next !== lastQuestion && question.animate) {
      question.animate([{opacity:.35, transform:"translateY(4px)"}, {opacity:1, transform:"translateY(0)"}],
        {duration:180, easing:"ease-out"});
    }
    lastQuestion = next;
  }).observe(question, {childList:true});
  $("min").onclick = () => {
    const mini = card.classList.toggle("mini");
    $("min").title = mini ? "Expand voiseva" : "Minimise";
    $("min").setAttribute("aria-label", $("min").title);
    $("min").setAttribute("aria-expanded", String(!mini));
    if (!mini && typedMode && typedResolve) $("typed").focus({preventScroll:true});
  };
  root.querySelector(".head").onclick = event => {
    if (card.classList.contains("mini") && !event.target.closest("button")) $("min").click();
  };
  let choosingHospital = false;
  const updateSend = () => {
    $("send").disabled = !typedResolve || !$("typed").value.trim() || $("typed").disabled;
    for (const row of root.querySelectorAll(".nearby button")) row.disabled = !choosingHospital || !typedResolve || S.stopped;
  };
  const setStatus = t => { $("status").textContent = t; updateSend(); };

  // ---------- Backend ----------
  const reloaded = new Error("Extension context invalidated");
  const wasReloaded = error => /extension context invalidated|extension was unloaded/i.test(error?.message || "");

  function liveRuntime() {
    try {
      const runtime = typeof chrome === "undefined" ? null : chrome.runtime;
      if (!runtime?.id) return null;
      runtime.getManifest?.();
      return runtime;
    } catch {
      return null;
    }
  }

  function api(message) {
    const runtime = liveRuntime();
    if (!runtime) return Promise.reject(reloaded);
    return new Promise((resolve, reject) => {
      const deadline = Date.now() + 15000;
      const watcher = setInterval(() => {
        if (!liveRuntime()) finish(reloaded);
        else if (Date.now() >= deadline) finish(null, { error: "no reply" });
      }, 500);
      function finish(error, reply) {
        clearInterval(watcher);
        if (error) reject(error);
        else resolve(reply);
      }
      try {
        runtime.sendMessage(message, reply => {
          try {
            const error = runtime.lastError;
            if (!liveRuntime() || wasReloaded(error)) finish(reloaded);
            else finish(null, reply || { error: error?.message || "no reply" });
          } catch (error) {
            finish(error);
          }
        });
      } catch (error) {
        finish(error);
      }
    });
  }
  const todayLabel = () => new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const hospitalLog = (event, data = {}) => console.info("[VoiSeva][hospital]", event, data);

  let modelRetryAt = 0;
  async function understandOnline(body) {
    const hospitalStep = ["hospital", "landmark"].includes(body.stage) || body.question === "Which hospital?";
    if (Date.now() < modelRetryAt) {
      if (hospitalStep) hospitalLog("model-skipped", { reason: "offline cooldown", task: body.task });
      return {};
    }
    const r = await api({ kind: "assist", body: { ...body, today: todayLabel() } });
    if (r.error) {
      if (hospitalStep || r.status) hospitalLog("model-error", { task: body.task, httpStatus: r.status, upstreamStatus: r.upstreamStatus });
      modelRetryAt = Date.now() + 60000;
      $("mode").textContent = " · Offline help active";
    } else if (modelRetryAt) {
      modelRetryAt = 0;
      $("mode").textContent = " · Connection restored";
    } else if (hospitalStep) hospitalLog("model-response", { task: body.task, changes: Object.keys(r.intent?.changes || {}), hasChoice: Boolean(r.choice) });
    return r;
  }

  // ---------- Speaking ----------
  let voice = null;
  const pickVoice = () => { const vs = speechSynthesis.getVoices(); voice = vs.find(v => v.lang === "hi-IN" && /google/i.test(v.name)) || vs.find(v => v.lang === "hi-IN") || null; };
  pickVoice(); speechSynthesis.onvoiceschanged = pickVoice;
  function speak(text) {
    if (typedMode) return Promise.resolve();
    return new Promise(resolve => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "hi-IN"; if (voice) u.voice = voice; u.rate = 1;
      const done = () => { clearTimeout(t); resolve(); };
      const t = setTimeout(done, 1500 + text.length * 110);
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
    });
  }

  // ---------- Listening ----------
  let typedResolve = null, typedMode = false;
  $("typed").addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    // The next question can move focus into the portal form during this key event.
    e.preventDefault();
    e.stopPropagation();
    if (!e.isComposing) submitReply();
  });
  $("typed").addEventListener("input", updateSend);
  $("send").onclick = submitReply;
  function submitReply() {
    if (!liveRuntime()) return stopForReload();
    if (!typedResolve || !$("typed").value.trim()) return;
    const v = $("typed").value.trim();
    $("typed").value = "";
    const resolve = typedResolve;
    typedResolve = null;
    resolve(v);
    updateSend();
  }
  const resumeVoice = Symbol("resume voice");
  let retryVoice = null;
  function waitForText(message = "Type your reply and press Enter.", allowVoice = true) {
    setStatus(message);
    $("typed").focus({ preventScroll: true });
    return new Promise(resolve => {
      const panel = REAL_SITE ? document.body : document.querySelector("#panel");
      const screen = REAL_SITE && SCREENS.find(item => item.id === lastKey.split("|")[0]);
      const watcher = panel && new MutationObserver(() => {
        if (!screen || !screen.detect()) finish(null);
      });
      function finish(value) {
        watcher?.disconnect();
        if (retryVoice && value !== resumeVoice) voicePort?.postMessage("idle");
        retryVoice = null;
        typedResolve = null;
        setStatus("");
        resolve(value);
      }
      watcher?.observe(panel, { childList: true, subtree: REAL_SITE });
      if (allowVoice) {
        retryVoice = () => finish(resumeVoice);
        voicePort?.postMessage("retry");
      }
      typedResolve = finish;
      updateSend();
    });
  }
  let stream = null, manualStop = null;
  // Mic while listening: stop now. Mic while idle (an answer was not understood): ask this screen again.
  $("mic").onclick = () => {
    if (S.stopped || $("mic").hidden) return;
    if (manualStop) return manualStop();
    if (retryVoice) return retryVoice();
    if (!S.busy) { typedMode = false; lastKey = ""; tick(); }
  };

  async function record() {
    stream ||= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const type = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
    const rec = new MediaRecorder(stream, { mimeType: type });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.start(200);
    $("mic").setAttribute("aria-label","Stop recording");
    $("mic").classList.add("on"); setStatus("Sun raha hoon…");
    let spoke = false, lastLoud = Date.now(); const t0 = Date.now();
    await new Promise(resolve => {
      manualStop = resolve;
      typedResolve = v => { typedText = v; resolve(); };
      updateSend();
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        const rms = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length);
        if (rms > 0.009) { spoke = true; lastLoud = Date.now(); }
        const now = Date.now();
        if ((spoke && now - lastLoud > 1300) || (!spoke && now - t0 > 8000) || now - t0 > 15000) return resolve();
        if (manualStop) requestAnimationFrame(loop);
      };
      loop();
    });
    manualStop = null;
    typedResolve = null;
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    ctx.close();
    $("mic").setAttribute("aria-label","Microphone");
    $("mic").classList.remove("on");
    return { blob: new Blob(chunks, { type: type.split(";")[0] }), spoke };
  }

  // Only collect public choice labels. Never use the prompt, transcript, form
  // values, visit summary, or free-text search input to prime recognition.
  function speechContext() {
    const screen = lastKey.split("|")[0];
    if (!["hospital", "stateHospitals", "center", "department", "clinic", "calendar", "type"].includes(screen)) {
      return { mode: "formatted" };
    }
    if (screen === "calendar" || screen === "type") return { mode: "conversation" };
    const labels = optionEls().map(o => o.label);
    const nearby = screen === "stateHospitals" && !$("nearby").hidden
      ? [...$("nearby-options").querySelectorAll("li")].map(li => li.dataset.label) : [];
    const aliases = screen === "stateHospitals"
      ? labels.flatMap(label => hospitalAliases[replyKey(label)]?.slice(0, 1) || []) : [];
    // Long unrelated lists diluted recognition in the Delhi speech replay.
    aliases.sort((a, b) => a.length - b.length);
    const proposed = screen === "stateHospitals" && !$("comparison").hidden
      ? [...$("comparison").children].map(el => el.dataset.label) : [];
    const hints = [...new Set([...proposed, ...nearby, ...aliases, ...labels])]
      .filter(name => name.length <= 60 && !/\p{N}/u.test(name)).slice(0, 4);
    return { mode: "choice", hints };
  }

  let voicePort, pendingAudio;
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== "voice-reply" || port.sender?.id !== chrome.runtime.id ||
        !port.sender.url?.startsWith(chrome.runtime.getURL("microphone.html") + "#") ||
        voicePort || !pendingAudio) { port.disconnect(); return; }
    voicePort = port;
    port.onDisconnect.addListener(() => {
      if (voicePort !== port) return;
      voicePort = null;
      typedMode = true;
      $("mode").textContent = " · Typing";
      pendingAudio?.({error:"closed"});
    });
    port.onMessage.addListener(msg => {
      if (port !== voicePort) return;
      if (msg.retry) { retryVoice?.(); return; }
      if (!pendingAudio) return;
      if (msg.listening) {
        $("mic").classList.add("on");
        $("mic").setAttribute("aria-label","Stop recording");
        setStatus("Sun raha hoon…");
        manualStop = () => port.postMessage("stop");
        typedResolve = v => { typedText = v; manualStop(); };
        updateSend();
      } else pendingAudio?.(msg);
    });
    port.postMessage("record");
  });
  async function extensionRecording() {
    setStatus("Allow the microphone in the voiseva window, or type here.");
    const audio = await new Promise(resolve => {
      const timer = setTimeout(() => {
        voicePort?.postMessage("close");
        pendingAudio?.({error:"timeout"});
      },45000);
      pendingAudio = value => {
        clearTimeout(timer);
        pendingAudio = manualStop = typedResolve = null;
        resolve(value);
      };
      typedResolve = v => {
        typedText = v;
        voicePort?.postMessage("close");
        pendingAudio({spoke:false});
      };
      updateSend();
      if (voicePort) voicePort.postMessage("record");
      else api({kind:"openMic"}).then(res => {
        if (!res.opened) pendingAudio?.({error:"window"});
      }).catch(() => pendingAudio?.({error:true}));
    });
    $("mic").classList.remove("on");
    $("mic").setAttribute("aria-label","Microphone");
    if (audio.error) {
      const port = voicePort;
      voicePort = null;
      port?.disconnect();
      throw new DOMException(String(audio.error),"NotAllowedError");
    }
    return audio;
  }

  let typedText = null;
  async function listen(active = () => true) {
    let reason = "";
    while (!S.stopped && active()) {
      if (typedMode) {
        const answer = await waitForText(reason || "Type your reply and press Enter. Tap the mic to speak.");
        if (answer !== resumeVoice) return answer;
        typedMode = false;
        $("mode").textContent = " · Voice";
      }
      try {
        const answer = await voiceReply();
        if (answer !== "") return answer;
        reason = "I didn’t hear a clear reply. Tap the mic to retry or type here.";
      } catch (error) {
        if (wasReloaded(error) || !liveRuntime()) throw error;
        const why = {
          silent: "No mic signal. Check your input device and mute switch.",
          closed: "Voice window closed.",
          window: "Couldn’t open the voice window.",
          timeout: "Microphone timed out.",
          NotAllowedError: "Allow microphone access for voiseva in Chrome and system settings.",
          NotFoundError: "No microphone detected.",
          NotReadableError: "Microphone is busy.",
          speech: "Speech service unavailable."
        };
        reason = (why[error.message] || why[error.name] || "Microphone unavailable.") + " Tap the mic to retry or type here.";
        stream?.getTracks().forEach(track => track.stop());
        stream = null;
      }
      manualStop = null;
      $("mic").classList.remove("on");
      $("mic").setAttribute("aria-label","Retry microphone");
      typedMode = true;
      $("mode").textContent = " · Typing";
    }
    return null;
  }

  async function voiceReply() {
    typedText = null;
    const recorded = REAL_SITE ? await extensionRecording() : await record();
    const { blob, spoke } = recorded;
    if (typedText) { setStatus(""); return typedText; }
    if (recorded.silent) throw new Error("silent");
    if (!spoke) { setStatus(""); return ""; }
    setStatus("Samajh raha hoon…");
    const b64 = recorded.audio || await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
    const res = await api({ kind: "stt", audio: b64, type: recorded.type || blob.type, lang: "hi-IN", ...speechContext() });
    setStatus("");
    if (res.error) throw new Error("speech");
    return res.transcript || "";
  }

  // Ask a question until there is an answer. `understand` turns a transcript into a result or null.
  async function ask(cap, say, understand, { active = () => true, privateInput = false, hospitalList = false, tries = 3, retrySpeech = "माफ़ कीजिए, समझ नहीं आया। " + say, retryPrompt = "Maaf kijiye, samajh nahi aaya. " + cap } = {}) {
    for (let i = 0; i < tries && !S.stopped; i++) {
      const prompt = i === 0 ? cap : retryPrompt;
      $("q").textContent = prompt; $("heard").textContent = "";
      await speak(i === 0 ? say : retrySpeech);
      if (S.stopped || !active()) return null;
      choosingHospital = hospitalList;
      let heard;
      try { heard = await (privateInput ? waitForText("Type your reply and press Enter.", false) : listen(active)); }
      finally { choosingHospital = false; updateSend(); }
      if (heard === null || !active()) return null;
      $("heard").textContent = heard && !privateInput ? `“${heard}”` : "";
      if (!heard) continue;
      const out = await understand(heard);
      if (S.stopped) return null;
      if (out?.nav === "reprompt") {
        cap = say = retryPrompt = retrySpeech = out.prompt;
        i--;
        continue;
      }
      if (out && out.nav === "repeat") { i--; continue; }
      if (out) return { ...out, heard };
    }
    return null;
  }
  const replyKey = value => norm(value).toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const mentions = (reply, label) => ` ${replyKey(reply)} `.includes(` ${replyKey(label)} `);
  const localAliases = {
    Male: ["पुरुष", "आदमी"], Female: ["महिला", "औरत"],
    Father: ["पिता", "पिताजी"], Mother: ["माँ", "मां"], Husband: ["पति"], Guardian: ["अभिभावक"],
    Delhi: ["दिल्ली", "dilli"], Bihar: ["बिहार", "Patna", "पटना"],
    Karnataka: ["कर्नाटक", "Bengaluru", "Bangalore", "बेंगलुरु"],
    "Uttar Pradesh": ["उत्तर प्रदेश", "Lucknow", "लखनऊ"],
  };
  const hospitalAliases = {
    "vmmc and safdarjung hospital": ["Safdarjung", "Safdarjung Hospital", "VMMC", "सफदरजंग", "सफ़दरजंग", "सफदरजंग अस्पताल"],
    "safdarjung hospital ssb block": ["Safdarjung SSB", "Safdarjung SSB Block", "SSB Block", "एसएसबी ब्लॉक"],
  };
  function hospitalMatches(options, reply) {
    const key = replyKey(reply)
      .replace(/^(?:please )?(?:i (?:want|need) to go to|book (?:at|in)|go to|i (?:want|prefer)) /u, "")
      .replace(/ please$/u, "");
    if (!key) return [];
    const exact = options.filter(label => replyKey(label) === key);
    if (exact.length) return exact;
    const aliases = options.filter(label => (hospitalAliases[replyKey(label)] || []).some(alias => replyKey(alias) === key));
    if (aliases.length) return aliases;
    const words = key.split(" ").filter(word => !["the", "and", "hospital", "medical", "centre", "center", "अस्पताल"].includes(word));
    if (!words.length || words.every(word => word.length < 3)) return [];
    return options.filter(label => words.every(word => mentions(label, word)));
  }
  const choose = (question, options, extra = {}) => async reply => {
    const key = replyKey(reply);
    const exact = options.find(o => [o, ...(localAliases[o] || [])].some(alias => replyKey(alias) === key));
    if (exact) return { choice: exact };
    if (question === "Which date?" && /^(?:next available|earliest|पहली खाली तारीख|सबसे पहली)$/u.test(key)) return { choice: options[0] };
    const mentioned = options.filter(o => mentions(reply, o));
    if (mentioned.length === 1) return { choice: mentioned[0] };
    const r = await understandOnline({ task: "choose", question, options, reply, ...extra });
    return r.choice || r.nav === "back" || r.nav === "restart" ? r : null;
  };
  function proximityRequest(reply) {
    const english = reply.match(/(?:^|\s)(?:close(?:st)? to|near(?:est to)?|around|next to|by)\s+(.+)/i);
    const hindi = reply.match(/(.+?)\s+(?:के पास|के नज़दीक|के नजदीक|ke paas|ke karib)(?:\s|$)/iu);
    const landmark = (english?.[1] || hindi?.[1] || "").trim().replace(/[.!?।]+$/u, "");
    if (!landmark) return null;
    const general = replyKey(landmark).replace(/^(?:the|a|main) /, "");
    const station = /^(?:the )?(?:railway station|rail station|train station|station|रेलवे स्टेशन|रेल स्टेशन|स्टेशन)$/u.test(general);
    return { landmark, station };
  }

  function showHospitalMap(landmark) {
    const map = $("hospital-map");
    const query = ["government hospitals near", landmark, S.state].filter(Boolean).join(" ");
    map.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
    map.hidden = false;
    hospitalLog("map-fallback", { area: S.state || visit.area, landmarkType: visit.proximity?.landmark_type, rankedCount: 0 });
  }

  const nearbyQuestion = reply => /(?:^| )(?:closest|nearest|nearby|सबसे पास|नज़दीकी|नजदीकी)(?: |$)/u.test(replyKey(reply))
    && /(?:^| )(?:which|what|where|show|compare|options|कौन|कौनसा|बताओ|बताइए)(?: |$)/u.test(replyKey(reply));

  // Interpret short spoken numbers only while a numbered list is active.
  const decision = globalThis.VoiSevaDecision;
  const rules = globalThis.orsRules;
  const listedOption = decision.resolve;

  function nearbySelection(reply, options) {
    const selected = /^(?:closest|nearest) one$/u.test(replyKey(reply)) ? options[0] : listedOption(reply, options);
    return selected?.choice;
  }

  function optionButton(label, detail) {
    const button = document.createElement("button");
    button.type = "button";
    button.disabled = true;
    button.textContent = label;
    const meta = document.createElement("span");
    meta.textContent = detail;
    button.append(meta);
    button.onclick = () => {
      if (!button.isConnected || !choosingHospital || !typedResolve || !button.offsetWidth) return;
      const index = [...button.closest("ol").children].indexOf(button.parentElement);
      if (index < 0) return;
      $("typed").value = String(index + 1);
      submitReply();
    };
    return button;
  }
  function showNearbyOptions(station, options) {
    $("nearby").hidden = !options.length;
    if (!options.length) return;
    $("hospital-map").hidden = true;
    $("nearby-station-source").href = station.source;
    $("nearby-options").replaceChildren(...options.map(option => {
      const item = document.createElement("li");
      const name = document.createElement("a");
      name.href = option.source;
      name.target = "_blank";
      name.rel = "noopener noreferrer";
      item.dataset.label = option.name;
      name.textContent = "↗";
      name.title = "Map source for " + option.name;
      name.setAttribute("aria-label", name.title);
      item.append(optionButton(option.name, option.km.toFixed(1) + " km"), name);
      return item;
    }));
  }

  const text = field => async reply => {
    if (typedMode) return { value: reply.trim() };
    const r = await understandOnline({ task: "text", field, reply });
    return r.value || r.nav === "back" ? r : null;
  };
  const localYes = /^(?:हाँ|हां|हा|जी|जी हाँ|हाँ जी|ha+n?|yes|ok|okay|theek hai|ठीक है|सही है|sahi hai)$/iu;
  const localNo = /^(?:नहीं|नही|ना|no|nahi|nahin)$/iu;
  const yesno = question => async reply => {
    const key = replyKey(reply);
    if (localYes.test(key)) return { yes: true };
    if (localNo.test(key)) return { yes: false };
    const r = await understandOnline({ task: "yesno", question, reply });
    return typeof r.yes === "boolean" || r.nav ? r : null;
  };
  // Digits stay on this device: Hindi and English number words to digits.
  const WORDS = { "शून्य": 0, "zero": 0, "जीरो": 0, "ज़ीरो": 0, "एक": 1, "one": 1, "दो": 2, "two": 2, "तीन": 3, "three": 3, "चार": 4, "four": 4, "पांच": 5, "पाँच": 5, "five": 5, "छह": 6, "छः": 6, "छे": 6, "six": 6, "सात": 7, "seven": 7, "आठ": 8, "eight": 8, "नौ": 9, "nine": 9 };
  const toDigits = s => {
    const toks = String(s).toLowerCase().replace(/[०-९]/g, c => c.charCodeAt(0) - 0x966).replace(/[+(),.।\-]/g, " ").split(/\s+/);
    let out = "", rep = 1;
    for (const t of toks) {
      if (/^(डबल|double)$/.test(t)) { rep = 2; continue; }
      if (/^(ट्रिपल|triple)$/.test(t)) { rep = 3; continue; }
      const d = /^\d+$/.test(t) ? t : WORDS[t] !== undefined ? String(WORDS[t]) : "";
      if (d) { out += d.length === 1 ? d.repeat(rep) : d; rep = 1; }
    }
    return out;
  };
  const mobileNumber = async reply => {
    const value = toDigits(reply).replace(/^(?:91|0)(?=\d{10}$)/, "");
    return /^[6-9]\d{9}$/.test(value) ? { value } : null;
  };
  const digits = n => async reply => { const d = toDigits(reply); return d.length === n ? { value: d } : null; };

  // ---------- Page helpers ----------
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  const pageEls = sel => [...document.querySelectorAll(sel)].filter(el => !host.contains(el) && visible(el));
  const hasText = t => pageEls("label, h1, h2, h3, h4, h5, p, span, div, button").some(el => el.children.length < 3 && norm(el.innerText) === t);
  // Option label: the first line with real text (icons sit on their own line on both sites).
  const optionEls = () => pageEls(".list-li, mat-list-item, .mat-list-item, #survey-answers > li").map(el => ({ el, label: el.innerText.split("\n").map(norm).find(Boolean) || "" })).filter(o => o.label);
  const clickEl = async el => {
    if (S.stopped || !liveRuntime()) return stopForReload();
    if (!el?.isConnected) return;
    el.click();
    await sleep(700);
  };
  const clickText = async t => { const o = optionEls().find(o => o.label === t) || pageEls("button, [role=tab], .mat-tab-label, a").map(el => ({ el, label: norm(el.innerText) })).find(o => o.label === t); if (o) await clickEl(o.el); return !!o; };
  const button = t => pageEls("button").find(b => norm(b.innerText).toLowerCase().includes(t.toLowerCase()));
  function setValue(el, v) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    for (const ev of ["input", "change", "blur"]) el.dispatchEvent(new Event(ev, { bubbles: true }));
  }
  const field = (...hints) => pageEls("input, textarea, select").find(el => {
    const lab = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText : "";
    const hay = [lab, el.placeholder, el.name, el.getAttribute("aria-label")].join(" ").toLowerCase();
    return hints.some(h => hay.includes(h.toLowerCase()));
  });
  const fill = async (el, v) => {
    if (S.stopped || !liveRuntime()) return stopForReload();
    if (!el?.isConnected) return;
    setValue(el, v);
    await sleep(300);
  };

  // ---------- Conversation state ----------
  const S = { complaint: "", destinationReply: "", state: "", hospital: "", handled: new Set(), busy: false, stopped: false };
  const visitFields = ["goal", "patient_relationship", "reason_reported", "area", "hospital", "department", "proximity", "date_preference", "time_preference", "travel_mode", "prioritize"];
  let visit = {};
  let intentAvailable = false;
  const memoryKey = REAL_SITE ? "voiseva_preferences_ors" : "voiseva_preferences_demo";
  let savedPreferences = {};
  let offeredPreferences = {};

  function updateMemoryControls() {
    const labels = [
      offeredPreferences.usual_area && offeredPreferences.usual_area !== savedPreferences.usual_area && offeredPreferences.usual_area,
      offeredPreferences.usual_travel_mode === "train" && savedPreferences.usual_travel_mode !== "train" && "train access",
    ].filter(Boolean);
    const save = $("save-memory");
    save.hidden = !labels.length;
    save.textContent = labels.length ? "Remember " + labels.join(" and ") : "";
    $("forget-memory").hidden = !Object.keys(savedPreferences).length;
  }

  $("save-memory").onclick = async () => {
    const preferences = { ...savedPreferences, ...offeredPreferences };
    try {
      await chrome.storage.local.set({ [memoryKey]: preferences });
      savedPreferences = preferences;
      offeredPreferences = {};
      $("memory-status").textContent = "Preferences saved on this browser.";
      updateMemoryControls();
    } catch {
      $("memory-status").textContent = "Preferences could not be saved.";
    }
  };
  $("forget-memory").onclick = async () => {
    try {
      await chrome.storage.local.remove(memoryKey);
      savedPreferences = {};
      offeredPreferences = {};
      $("memory-status").textContent = "Saved preferences removed.";
      updateMemoryControls();
    } catch {
      $("memory-status").textContent = "Preferences could not be removed.";
    }
  };

  function updateVisit(changes) {
    for (const key of visitFields) {
      if (!Object.hasOwn(changes, key)) continue;
      const value = changes[key];
      if (value === null) delete visit[key];
      else if (key === "prioritize") visit.prioritize = [...new Set([...value, ...(visit.prioritize || [])])];
      else visit[key] = value;
    }
    if (!visit.hospital || visit.hospital !== $("campus").dataset.name) $("campus").hidden = true;
    const parts = [visit.hospital ? S.state : visit.area, visit.hospital, visit.proximity && `Search near ${visit.proximity.landmark_name || "the railway station"}`,
      visit.prioritize?.[0] === "earliest_available" && "Earliest available", visit.date_preference?.value, visit.time_preference?.value];
    const summary = parts.filter(Boolean).join(" · ");
    const status = $("visit-context");
    status.hidden = !summary;
    status.textContent = summary ? "This visit: " + summary : "";
    if (!visit.proximity) {
      $("hospital-map").hidden = true;
      $("nearby").hidden = true;
    }
  }

  function localVisitChanges(reply) {
    const changes = {};
    const key = replyKey(reply);
    const near = proximityRequest(reply);
    const earliest = /(?:^| )(?:earliest(?: available)?(?: slot| appointment| date)?|first available|as soon as possible|jaldi se jaldi|सबसे जल्दी|पहली खाली तारीख)(?: |$)/u.test(key);
    const driving = /(?:^| )(?:driving|by car|car se|gaadi se|गाड़ी से|कार से)(?: |$)/u.test(key)
      && !/(?:^| )(?:not driving|won t drive|no car|not going by car|गाड़ी से नहीं|कार से नहीं)(?: |$)/u.test(key);
    const asksToDropStation = key === "anywhere" || /(?:distance|location|doori|दूरी) (?:doesn t matter|does not matter|isn t important|doesnt matter|की परवाह नहीं)|(?:ignore|forget) (?:the )?(?:distance|location)/u.test(key) || /(?:^| )(?:ignore (?:the )?station|forget (?:the )?station|doesn t need to be near|station doesn t matter|स्टेशन की परवाह नहीं)(?: |$)/u.test(key);
    if (near) changes.proximity = {
      landmark_type: near.station || /(?:railway|train|रेलवे) station|रेलवे स्टेशन/iu.test(near.landmark) ? "railway_station" : "other",
      landmark_name: near.station ? null : near.landmark,
      strength: "preferred",
    };
    if (driving) changes.travel_mode = "car";
    if (earliest) changes.prioritize = ["earliest_available"];
    if (asksToDropStation || driving && earliest) changes.proximity = null;
    return changes;
  }

  async function extractVisit(reply, stage, question, options) {
    const panel = document.querySelector("#panel");
    const screen = panel?.firstElementChild;
    const url = location.href;
    const local = localVisitChanges(reply);
    const result = intentAvailable
      ? await understandOnline({ task: "intent", stage, question, options, visit, reply })
      : null;
    if (location.href !== url || panel?.firstElementChild !== screen) return null;
    const intent = result?.intent;
    const changes = { ...intent?.changes, ...local };
    // Model candidates are proposals until the user accepts them.
    const { hospital, ...facts } = changes;
    updateVisit(facts);
    const usualArea = intent?.memory_proposals?.usual_area;
    const knownArea = usualArea && ["intake", "area"].includes(stage) && destinationFor(usualArea);
    if (knownArea?.tab === "STATE") offeredPreferences.usual_area = knownArea.label;
    if (intent?.memory_proposals?.usual_travel_mode === "train"
      || /(?:usually|normally|tend to|always) (?:take (?:the )?train|go by train|travel by train)/u.test(replyKey(reply))) {
      offeredPreferences.usual_travel_mode = "train";
    }
    updateMemoryControls();
    return { changes, request: intent?.request, unresolved: intent?.unresolved || [] };
  }

  function destinationFor(reply) {
    const tabs = document.querySelector("[data-destinations]");
    const activeTab = pageEls("[role=tab], .mat-tab-label").find(el => el.classList.contains("active")
      || el.classList.contains("mat-tab-label-active") || el.getAttribute("aria-selected") === "true");
    const current = norm(activeTab?.innerText) || "STATE";
    const choices = tabs ? JSON.parse(tabs.dataset.destinations) : { [current]: optionEls().map(o => o.label) };
    const aiimsName = /(?:^| )(?:aiims|aims|एम्स|ऐम्स|asli aiims)(?: |$)/u.test(replyKey(reply));
    const states = (choices.STATE || []).filter(label => [label, ...(localAliases[label] || [])].some(alias => mentions(reply, alias)));
    const hospitals = Object.entries(choices).filter(([tab]) => tab !== "STATE").flatMap(([tab, options]) =>
      options.filter(label => mentions(reply, label)).map(label => ({ tab, label })));
    if (hospitals.length === 1) return hospitals[0];
    if (aiimsName && choices.AIIMS && states.length === 1) {
      const matches = choices.AIIMS.filter(label => mentions(label, states[0]));
      if (matches.length === 1) return { tab: "AIIMS", label: matches[0] };
    }
    if (states.length === 1) return { tab: "STATE", label: states[0] };
    if (!tabs && aiimsName && current !== "AIIMS") return { tab: "AIIMS" };
    return null;
  }
  async function locateHospital(name, mapped) {
    S.hospital = name;
    updateVisit({ hospital: name });
    const link = $("campus");
    const state = S.state;
    const data = await api({ kind: "campus", name, state });
    if (S.stopped || S.hospital !== name) return;
    const campus = rules.campus(data?.features, name, state);
    const pin = campus?.pin || mapped?.coordinates?.join(",");
    const source = /^https:\/\/www\.openstreetmap\.org\/(way|node|relation)\/\d+$/.test(mapped?.source) && mapped.source;
    link.dataset.name = name;
    link.href = (!pin && source) || "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(pin || [name, state, "India"].filter(Boolean).join(", "));
    const distance = Number.isFinite(mapped?.km) ? " · " + mapped.km.toFixed(1) + " km straight-line" : "";
    link.textContent = (campus?.address ? campus.address + " · " : "") + (pin || source ? "View campus on map" : "Search hospital on Maps") + distance + " ↗";
    link.hidden = false;
    $("q").textContent = [name, campus?.address].filter(Boolean).join(" · ");
    await speak(name + "। " + (campus?.address || "अस्पताल का पूरा पता नहीं मिला। मैप का लिंक नीचे है।"));
  }
  const hospitalName = () => norm(document.querySelector(".hosp, .panel .hosp")?.innerText || [...document.querySelectorAll("span")].find(s => getComputedStyle(s).color === "rgb(0, 128, 0)")?.innerText || S.hospital);
  const pretty = d => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "long" });

  const patientTerms = {
    name: ["patient name", "patient's name", "patient ka naam", "mareez ka naam", "मरीज का नाम", "मरीज़ का नाम", "name", "naam", "नाम"],
    gender: ["gender", "जेंडर", "लिंग"],
    age: ["age", "umar", "umr", "उम्र", "उमर"],
    relation: ["relation", "relationship", "rishta", "रिश्ता"],
    relativeName: ["relative name", "father's name", "mother's name", "husband's name", "guardian name", "pita ka naam", "पिता का नाम"],
    address: ["address", "pata", "पता"],
    state: ["state", "rajya", "राज्य"],
    district: ["district", "zila", "ज़िला", "जिला"],
  };

  // Use current form controls as the visit draft. An edit never erases unrelated answers.
  async function patientForm() {
    const anchor = field("patient name");
    const states = field("state");
    const genders = pageEls("input[type=radio]").filter(el => ["Male","Female","Transgender"].includes(el.value));
    const relations = { Father: ["Pita","पिता"], Mother: ["Maa","माँ"], Husband: ["Pati","पति"], Guardian: ["Abhibhavak","अभिभावक"] };
    const steps = {
      name: [anchor, "Mareez ka poora naam?", "मरीज़ का पूरा नाम?", text("patient's full name")],
      gender: [null, "Mareez purush hain ya mahila?", "मरीज़ पुरुष हैं या महिला?", choose("Gender", genders.map(el => el.value))],
      age: [field("age"), "Umar kitni hai?", "उम्र कितनी है?", async reply => {
        const d = toDigits(reply) || (!typedMode && (await text("age in years, digits only")(reply))?.value);
        return /^\d{1,3}$/.test(d) && +d > 0 && +d <= 120 ? { value: String(+d) } : null;
      }],
      relation: [field("relation"), "Pita, maa, pati ya guardian?", "पिता, माँ, पति या अभिभावक?", choose("Relation", Object.keys(relations))],
      relativeName: [field("father/husband","relativename","relative"), "", "", text("relative's name")],
      address: [field("address"), "Ghar ka pata boliye.", "घर का पता बोलिए।", text("home address")],
      district: [field("district"), "Zila kaunsa hai?", "ज़िला कौनसा है?", text("district name")],
    };
    if (states) {
      const options = [...states.options].map(o => o.text).filter(t => t && !/select/i.test(t));
      steps.state = [states, "Kaunsa rajya?", "कौनसा राज्य?", choose("State", options)];
    }
    const order = Object.keys(patientTerms).filter(k => steps[k]);
    const read = k => k === "gender" ? genders.find(el => el.checked)?.value : steps[k][0]?.value?.trim();
    const draft = () => Object.fromEntries(order.filter(read).map(k => [k,patientTerms[k]]));
    let edit = S.patientEdit;
    S.patientEdit = null;
    let echo = "";
    while (anchor?.isConnected && !S.stopped) {
      const next = order.find(k => !read(k));
      if (!next && !edit) {
        await clickEl(button("submit"));
        return;
      }
      const key = edit?.field || next;
      const [control, prompt, spoken, parse] = steps[key];
      const previous = order[order.indexOf(key)-1];
      const relative = relations[read("relation")] || ["Relative","रिश्तेदार"];
      const caption = key === "relativeName" ? relative[0] + " ka naam?" : prompt;
      $("edit-hint").hidden = !previous && !edit;
      const speech = key === "relativeName" ? relative[1] + " का नाम?" : spoken;
      const parseValue = async reply => {
        const result = await parse(reply);
        const value = result?.value || result?.choice;
        if (!value || result.nav) return null;
        if (["name","relativeName"].includes(key) && (!/\p{L}/u.test(value) || /\p{N}/u.test(value) || value.length > 80)) return null;
        return { value };
      };
      let answer = edit?.value && await parseValue(edit.value);
      if (!answer) {
        answer = await ask(echo + caption, echo + speech, reply => {
          const change = decision.correction(reply, draft(), previous);
          if (change) return { change };
          if (localNo.test(replyKey(reply)) && previous) return { change: { field: previous } };
          return parseValue(reply);
        }, { tries: typedMode ? Infinity : 3 });
      }
      if (!answer || !anchor.isConnected || S.stopped) return;
      echo = "";
      if (answer.change) { edit = answer.change; continue; }
      const old = read(key);
      if (key === "gender") {
        const radio = genders.find(el => el.value === answer.value);
        if (radio) await clickEl(radio);
      } else {
        if (!control?.isConnected) return;
        await fill(control, answer.value);
      }
      if (!read(key)) { edit = { field: key }; continue; }
      const child = { state: "district", relation: "relativeName" }[key];
      if (child && old && old !== read(key) && read(child)) await fill(steps[child][0], "");
      if (edit || key === "name") echo = read(key) + ". ";
      edit = null;
    }
  }

  function reviewEdit(reply) {
    if (REAL_SITE || !document.querySelector('[data-action="back"]')) return null;
    const change = decision.correction(reply, patientTerms, "district");
    return change ? { change } : null;
  }
  async function chooseCorrection() {
    const result = await ask("Which patient detail should I change? You can give the new value too.",
      "कौन सी जानकारी बदलनी है? नई जानकारी भी बता सकते हैं।", reviewEdit, { tries: typedMode ? Infinity : 3 });
    if (result?.change) await returnToPatient(result.change);
  }
  async function returnToPatient(change) {
    S.patientEdit = change;
    await clickEl(document.querySelector('[data-action="back"]'));
  }

  // Each screen: detect() says whether it is showing; run() talks and acts.
  const reviewDate = el => el?.innerText.match(/confirm appointment on\s*(\d{4}-\d{2}-\d{2})/i)?.[1];
  const dateReview = () => REAL_SITE && pageEls('[role="dialog"]').find(reviewDate);
  const SCREENS = [
    { id: "dateReview", detect: dateReview,
      async run() {
        const modal = dateReview();
        const iso = reviewDate(modal);
        if (!iso) return;
        const active = () => dateReview() === modal && reviewDate(modal) === iso;
        const watcher = new MutationObserver(() => {
          if (!active()) { watcher.disconnect(); manualStop?.(); }
        });
        watcher.observe(document.body, { childList: true, subtree: true });
        try {
          const prompt = `Review ${pretty(iso)}. Say or type “cancel” for other dates. Only you can press Confirm on ORS.`;
          const result = await ask(prompt, `${pretty(iso)}। दूसरी तारीख़ के लिए कैंसल बोलें। कन्फर्म खुद पोर्टल पर दबाएँ।`,
            async reply => rules.dismissReview(replyKey(reply)) ? { dismiss: true } : { nav: "repeat" },
            { active, tries: Infinity });
          if (result?.dismiss && active()) {
            const cancel = [...modal.querySelectorAll("button")].find(b => visible(b) && replyKey(b.innerText) === "cancel");
            if (cancel) await clickEl(cancel);
            else $("q").textContent = "Press Cancel on ORS to return to the calendar.";
          }
        } finally { watcher.disconnect(); }
      } },
    { id: "dialog", detect: () => { const ok = pageEls("button").find(b => norm(b.innerText) === "OK"); return ok && ok.closest("[role=dialog], .dialog, .swal2-popup, .mat-dialog-container"); },
      async run() {
        const ok = pageEls("button").find(b => norm(b.innerText) === "OK");
        const box = ok.closest("[role=dialog], .dialog, .swal2-popup, .mat-dialog-container");
        const msg = norm(box.innerText.replace(/\bOK\b/, "").replace(/^i\s/, ""));
        $("q").textContent = msg; await speak("अस्पताल का संदेश: " + msg);
        await clickEl(ok);
      } },
    { id: "hospital", detect: () => hasText("STATE") && hasText("AIIMS"),
      async run() {
        const opening = await ask("What happened? You can include a city or hospital.",
          "क्या तकलीफ़ है? अगर अस्पताल या शहर पता है, तो उसका नाम भी बताइए।", async reply => ({ reply }));
        if (!opening) return;
        visit = {};
        updateVisit({});
        $("comparison").hidden = true;
        S.destinationReply = "";
        S.excluded = new Set();
        S.originalComplaint = opening.reply;
        S.state = "";
        S.hospital = "";
        const initial = await extractVisit(opening.reply, "intake", "What happened and where should we look?");
        if (!initial) return;
        S.complaint = visit.reason_reported || opening.reply;
        S.compare = decision.intent(opening.reply, initial.request?.type, visit.prioritize?.[0]);
        if (!["earliest", "recommend", "nearest"].includes(S.compare)) S.compare = null;
        let destination = destinationFor(opening.reply);
        if (destination) {
          S.destinationReply = opening.reply;
        } else {
          const savedArea = savedPreferences.usual_area && destinationFor(savedPreferences.usual_area);
          const suggestedArea = !savedArea && visit.area && destinationFor(visit.area);
          const defaultArea = savedArea || suggestedArea;
          const openPrompt = "Got it. Which city or hospital should I look in? For example, Delhi.";
          const openHindi = "समझ गया। किस शहर या अस्पताल में दिखाना है? जैसे दिल्ली।";
          const placePrompt = savedArea
            ? `Use ${savedArea.label} again, or should I look somewhere else?`
            : suggestedArea ? `Should I look in ${suggestedArea.label}, or somewhere else?`
              : openPrompt;
          const chooseArea = async reply => {
            const direct = destinationFor(reply);
            if (direct) {
              const extra = localVisitChanges(reply);
              updateVisit(extra);
              if (extra.prioritize?.[0] === "earliest_available") S.compare = "earliest";
              return direct;
            }
            const turn = await extractVisit(reply, "area", "Which city or hospital should I look in?");
            const suggestion = turn && destinationFor(turn.changes.area);
            if (!suggestion?.label) return null;
            const confirmed = await ask(`Should I look in ${suggestion.label}?`, `क्या ${suggestion.label} में देखें?`,
              async answer => localYes.test(replyKey(answer)) ? { yes: true } : localNo.test(replyKey(answer)) ? { yes: false } : null);
            return confirmed?.yes ? suggestion : null;
          };
          let location = await ask(placePrompt, defaultArea ? `${defaultArea.label} में देखें, या किसी और जगह?` : openHindi, reply => {
            if (defaultArea && localYes.test(replyKey(reply))) return defaultArea;
            if (defaultArea && localNo.test(replyKey(reply))) return { declined: true };
            return chooseArea(reply);
          });
          if (location?.declined) location = await ask(openPrompt, openHindi, chooseArea);
          if (!location) return;
          destination = location;
          S.destinationReply = location.heard;
        }
        const tab = pageEls("[role=tab], .mat-tab-label").find(el => norm(el.innerText) === destination.tab);
        if (tab && !(tab.classList.contains("active") || tab.classList.contains("mat-tab-label-active")
          || tab.getAttribute("aria-selected") === "true")) await clickEl(tab);
        if (!destination.label) {
          const hospital = await ask("Which AIIMS campus?", "कौन सा एम्स?", choose("Which AIIMS campus?", optionEls().map(o => o.label)));
          if (!hospital?.choice) return;
          destination.label = hospital.choice;
        }
        if (destination.tab === "STATE") {
          S.state = destination.label;
          updateVisit({ area: destination.label });
          offeredPreferences.usual_area = destination.label;
          updateMemoryControls();
        } else {
          await locateHospital(destination.label);
        }
        await clickText(destination.label);
      } },
    { id: "stateHospitals", detect: () => hasText("Select Hospital") && field("type hospital name"),
      async run() {
        // Live ORS mounts the search control before the async hospital rows.
        const search = field("type hospital name");
        for (let i = 0; REAL_SITE && !search.value && !optionEls().length && i < 30; i++) {
          if (!search.isConnected || S.stopped) return;
          await sleep(120);
        }
        S.excluded ||= new Set();
        const options = optionEls().map(o => o.label);
        if (REAL_SITE && !options.length) {
          $("q").textContent = search.value ? "No hospitals match the current search. Clear it to continue." : "Waiting for ORS to load the hospital list…";
          lastKey = "";
          return;
        }
        const snapshot = REAL_SITE ? null : document.querySelector("[data-demo-schedule]");
        const area = snapshot?.dataset.area || S.state || visit.area || "this state";
        const all = snapshot?.dataset.unfiltered ? JSON.parse(snapshot.dataset.unfiltered) : options;
        const filter = search.value;
        hospitalLog("candidate-list", { area, count: options.length, filtered: Boolean(filter), total: all.length });
        const named = proximityRequest(S.destinationReply) ? [] : options.filter(label => mentions(S.destinationReply, label));
        let choice = named.length === 1 ? named[0] : null;
        let offerTrain = savedPreferences.usual_travel_mode === "train" && !visit.travel_mode && !visit.proximity;
        const question = `Which hospital in ${area}?`;
        let ranked = [];
        let previousRanking = "";
        let correctingPlace = false;
        let lookupKey = "";
        let lookup = null;
        const askNearby = (landmark, kind, placeId) => api({
          kind: "nearby", body: { area, landmark, kind, placeId, hospitalOptions: all },
        });
        $("comparison").hidden = true;
        const session = decision.session();
        let mode = S.compare;
        S.compare = null;
        let proposal = null, adapter = null, department = "", explain = false;
        const makeComparison = async () => {
          const dates = document.querySelector("[data-demo-schedule]");
          // With no geographic preference, compare the first verifiable dates.
          if (dates && !REAL_SITE && !ranked.length && mode === "recommend") mode = "earliest";
          if (!REAL_SITE && dates && mode === "earliest" && !department) {
            const departments = JSON.parse(dates.dataset.departments);
            const exact = departments.find(d => replyKey(d) === replyKey(visit.department));
            const suggested = exact || (S.complaint && (await choose("Which department matches the reported problem? Return no choice if unspecified.", departments)(S.complaint))?.choice);
            if (departments.includes(suggested)) department = suggested;
            else {
              const response = await ask("Which department should I compare? You can also describe the problem.",
                "किस विभाग की तारीख़ें देखूँ? आप तकलीफ़ भी बता सकते हैं।", choose("Which department?", departments));
              if (!departments.includes(response?.choice)) return null;
              department = response.choice;
            }
          }
          adapter = globalThis.orsCandidates(options.filter(o => !S.excluded.has(o)), ranked, department, REAL_SITE);
          // A live portal can expose distances without exposing dates. Keep the
          // shortlist actionable and preserve the date priority for the calendar.
          const pendingDates = mode === "earliest" && !adapter.capabilities.includes("date");
          const order = mode === "earliest" && !pendingDates ? ["date", ...(ranked.length ? ["distance"] : [])]
            : ranked.length || mode === "nearest" ? ["distance"] : [];
          proposal = session.propose(adapter, { order });
          const rows = proposal.options;
          const block = $("comparison");
          block.replaceChildren();
          block.hidden = !rows.length;
          $("nearby").hidden = true;
          if (!rows.length) {
            const message = proposal.status === "empty" ? "No more matching options. Try another area or name a hospital."
              : mode === "nearest" ? "Which neighbourhood or landmark should I measure from?"
              : "This portal only shows dates after hospital selection. Which hospital or nearby area should I check?";
            if (mode === "nearest") correctingPlace = true;
            mode = null;
            return [message, message];
          }
          const dateMode = order[0] === "date";
          const first = rows[0];
          const scope = ranked.length ? "nearby matches" : "listed hospitals";
          let explanation = dateMode
            ? `Demo · ${department}. Earliest among ${proposal.count} ${scope} is ${pretty(first.attributes.date)} at ${first.label}.`
            : ranked.length ? `${first.label} is closest among ${proposal.count} mapped options, ${first.attributes.distance.toFixed(1)} km straight-line.`
            : `I can start with ${first.label}, first in the portal list. I haven't checked dates or distance.`;
          if (visit.date_preference?.value && REAL_SITE) {
            explanation += ` I’ll check ${visit.date_preference.value} on the selected calendar. That day isn’t verified yet.`;
          }
          if (pendingDates) {
            explanation = "ORS shows dates after department selection. " + explanation + " I’ll check the first opening there.";
          }
          if (explain) {
            explanation += dateMode ? " I compared the first open day on each demo calendar. " +
              (ranked.length ? "I break ties by straight-line distance." : "I break ties by portal order.")
              : ranked.length ? " I compared straight-line distances to mapped campuses. Travel time may differ."
              : " The portal has no cross-hospital dates or distances available here.";
            explain = false;
          }
          for (const row of rows) {
            const item = document.createElement("li");
            item.dataset.label = row.label;
            item.append(optionButton(row.label, [dateMode && pretty(row.attributes.date),
              Number.isFinite(row.attributes.distance) && row.attributes.distance.toFixed(1) + " km"].filter(Boolean).join(" · ")));
            block.append(item);
          }
          return [explanation + (ranked.length ? " Pick a hospital or say its number." : " Use this hospital? You can also say a number or ask for another."),
            (pendingDates ? "तारीख़ अस्पताल और विभाग चुनने के बाद दिखेगी। " : "") + (dateMode ? `डेमो में ${department} के लिए ${proposal.count} अस्पतालों में सबसे पहली तारीख़ ${pretty(first.attributes.date)}, ${first.label} में है।`
            : ranked.length ? `${first.label} सबसे पास है, सीधी दूरी ${first.attributes.distance.toFixed(1)} किलोमीटर।`
            : `${first.label} सूची में सबसे पहले है। तारीख़ और दूरी अभी नहीं देखी हैं।`) + (ranked.length ? " अस्पताल का नाम या नंबर बताइए।" : " इसी को चुनें? या दूसरा विकल्प बताइए।")];
        };
        const decide = async reply => {
          const action = decision.intent(reply);
          const key = replyKey(reply);
          const local = localVisitChanges(reply);
          const weekday = rules.weekday(key);
          if (local.proximity === null) {
            updateVisit(local);
            mode = visit.prioritize?.[0] === "earliest_available" ? "earliest" : "recommend";
            return { revised: true };
          }
          if (weekday || /(?:same day|same date|उसी दिन|उसी तारीख)/u.test(key)) {
            let target = weekday?.label || visit.date_preference?.value;
            if (!target) {
              const day = await ask("Which day should I keep? I can check it after you choose a hospital and department.",
                "कौन सा दिन चाहिए? अस्पताल और विभाग चुनकर उस दिन की जाँच करेंगे।", async answer => {
                  const wanted = rules.weekday(replyKey(answer));
                  return wanted ? { value: wanted.label } : localNo.test(replyKey(answer)) ? { skip: true } : null;
                }, { tries: typedMode ? Infinity : 3, retryPrompt: "Say a weekday, or no to skip." });
              if (!day) return null;
              target = day.value;
            }
            if (target) updateVisit({ date_preference: { value: target, strength: "required" } });
            mode = ranked.length ? "nearest" : "recommend";
            return { revised: true };
          }
          const ordinal = listedOption(reply,[1,2,3]);
          if (mode && proposal?.options.length && !$("comparison").hidden) {
            const selected = listedOption(reply, proposal.options)
              || (localYes.test(replyKey(reply)) ? proposal.options[0] : null);
            if (selected) {
              const verified = session.accept(selected.id, adapter);
              if (!verified) return { revised: true };
              if (mode === "earliest" && department) updateVisit({ department });
              return { choice: verified.id };
            }
            if (action === "reject") {
              S.excluded.add(proposal.options[0].id);
              session.reject();
              return { revised: true };
            }
            if (action === "explain") { explain = true; return { revised: true }; }
          }
          if (ordinal && (mode || $("nearby").hidden || !ranked[ordinal-1])) {
            mode ||= "recommend";
            return { revised: true };
          }
          if (!mode && ranked.length && !$("nearby").hidden && ["reject","explain"].includes(action)) {
            mode = "nearest";
            explain = action === "explain";
            if (action === "reject") {
              session.propose(globalThis.orsCandidates(options, ranked, "", REAL_SITE), { order: ["distance"] });
              S.excluded.add(ranked[0].choice);
              session.reject();
            }
            return { revised: true };
          }
          if (["recommend", "nearest", "earliest"].includes(action)) {
            mode = action;
            if (mode === "earliest") updateVisit({ prioritize: ["earliest_available"] });
            if (mode === "nearest") updateVisit({ prioritize: ["shorter_travel"] });
            return { revised: true };
          }
          if (mode) {
            mode = null;
            $("comparison").hidden = true;
          } else {
            const selectedNearby = !$("nearby").hidden && nearbySelection(reply, ranked);
            if (selectedNearby) return { choice: selectedNearby };
          }
          if (nearbyQuestion(reply) && visit.proximity?.landmark_name) {
            hospitalLog("nearby-query", { rankedCount: ranked.length });
            return { revised: true };
          }
          const near = proximityRequest(reply);
          if (near) {
            const changes = localVisitChanges(reply);
            if ((changes.prioritize || visit.prioritize)?.[0] === "earliest_available") mode = "earliest";
            updateVisit(changes);
            hospitalLog("visit-updated", { fields: ["proximity"], source: "local" });
            return { revised: true };
          }
          const candidates = [...new Set([...options, ...ranked.map(row => row.choice)])];
          const inquiry = key.replace(/^(?:what about|how about|can we try|what if we try|can you check|check) /u, "");
          const matches = hospitalMatches(candidates, inquiry);
          const suggestion = !matches.length ? rules.hospitalSuggestion(inquiry, candidates, hospitalAliases)
            : matches.length === 1 && inquiry !== key ? matches[0] : null;
          if (suggestion) {
            const result = await ask(`Did you mean ${suggestion}? Say yes to check it, or no to keep looking.`,
              `क्या आप ${suggestion} की बात कर रहे हैं? यहाँ देखें?`,
              async answer => localYes.test(replyKey(answer)) ? { choice: suggestion } :
                localNo.test(replyKey(answer)) ? { revised: true } : null,
              { tries: typedMode ? Infinity : 3 });
            return result;
          }
          const areaName = !matches.length && rules.locationPhrase(key);
          if (areaName) {
            updateVisit({ proximity: { landmark_type: "other", landmark_name: areaName, strength: "preferred" } });
            if (visit.prioritize?.[0] === "earliest_available") mode = "earliest";
            return { revised: true };
          }
          hospitalLog("name-match", { candidateCount: options.length, matchCount: matches.length, hasLandmark: Boolean(visit.proximity?.landmark_name) });
          if (matches.length === 1) return { choice: matches[0] };
          if (matches.length > 1) {
            const listed = matches.slice(0, 3);
            const names = listed.map((name, index) => `${index + 1}. ${name}`).join(" / ");
            const match = await ask(`I found a few matches. Which one? ${names}`,
              `कुछ अस्पताल मिले। कौन सा चाहिए? ${names}`, async answer => {
                const choice = listedOption(answer, listed);
                if (choice) return { choice };
                if (localNo.test(replyKey(answer)) || replyKey(answer) === "none") return { revised: true };
                const clarified = hospitalMatches(matches, answer);
                return clarified.length === 1 ? { choice: clarified[0] } : null;
              }, { tries: typedMode ? Infinity : 3, retryPrompt: `Type a number or the full name. ${names}` });
            return match;
          }
          if (correctingPlace && !near && !Object.keys(localVisitChanges(reply)).length) {
            const key = replyKey(reply);
            if (/^(?:skip|anywhere|no preference|छोड़ दो)$/u.test(key)) {
              updateVisit({ proximity: null });
              return { revised: true };
            }
            if (key !== "no" && key !== "none") {
              const corrected = reply.trim().replace(/^(?:no[, ]+)?(?:i said|i meant|actually)[, ]+/iu, "");
              updateVisit({ proximity: { landmark_type: "other", strength: "preferred", ...visit.proximity, landmark_name: corrected } });
              return { revised: true };
            }
          }
          const turn = await extractVisit(reply, "hospital", question, shortlist(options, reply));
          if (!turn) return null;
          const requested = decision.intent(reply, turn.request?.type, (turn.changes.prioritize ||
            (turn.changes.proximity ? visit.prioritize : null))?.[0]);
          if (["earliest", "nearest", "recommend"].includes(requested) && !turn.changes.hospital) {
            mode = requested;
            return { revised: true };
          }
          const named = options.find(label => replyKey(turn.changes.hospital) === replyKey(label));
          if (named) {
            if (mentions(reply, named)) return { choice: named };
            const confirmed = await ask(`Did you mean ${named}?`, `क्या आपका मतलब ${named} है?`,
              async answer => localYes.test(replyKey(answer)) ? { yes: true } : localNo.test(replyKey(answer)) ? { yes: false } : null);
            return confirmed?.yes ? { choice: named } : confirmed ? { revised: true } : null;
          }
          if (Object.keys(turn.changes).length || turn.request?.type === "show_options") {
            hospitalLog("visit-updated", { fields: Object.keys(turn.changes) });
            return { revised: true };
          }
          const selected = await choose("Which hospital?", shortlist(options, reply))(reply);
          if (!selected?.choice) hospitalLog("no-selection", { hadLandmark: Boolean(visit.proximity?.landmark_name) });
          return selected;
        };
        while (!choice) {
          const proximity = visit.proximity;
          if (proximity?.landmark_type === "railway_station" && !proximity.landmark_name) {
            const station = await ask(`Which railway station in ${area}?`, `${area} में कौन सा रेलवे स्टेशन?`, async reply => {
              const localStation = globalThis.VoiSevaNearby?.findStation(area, reply);
              if (localStation) {
                updateVisit({ proximity: { ...proximity, landmark_name: localStation.name } });
                hospitalLog("landmark-recorded", { type: "railway_station", area, source: "local" });
                return { revised: true };
              }
              const turn = await extractVisit(reply, "landmark", "Which railway station?");
              if (!turn) return null;
              if (!visit.proximity || visit.proximity.landmark_name) return { revised: true };
              if (turn.changes.travel_mode || turn.changes.prioritize || proximityRequest("near " + reply)?.station) return null;
              updateVisit({ proximity: { ...proximity, landmark_name: reply } });
              hospitalLog("landmark-recorded", { type: proximity.landmark_type, area: S.state || visit.area });
              return { revised: true };
            });
            if (!station) return;
            continue;
          }
          const landmark = proximity?.landmark_name;
          // A neighbourhood can share a name with a station. Use the station
          // coordinates only when the user or the current question specifies it.
          const station = proximity?.landmark_type === "railway_station" || /(?:^| )(?:station|terminal|स्टेशन|टर्मिनल)$/iu.test(replyKey(landmark))
            ? globalThis.VoiSevaNearby?.findStation(area, landmark) : null;
          const placeKey = station || !landmark ? "" : `${area}|${proximity.landmark_type}|${replyKey(landmark)}`;
          if (placeKey !== lookupKey) {
            lookupKey = placeKey;
            lookup = placeKey ? await askNearby(landmark, proximity.landmark_type) : null;
            if (lookup) hospitalLog("nearby-tool", { status: lookup.status || "unavailable", places: lookup.places?.length || 0, hospitals: lookup.hospitals?.length || 0 });
          }
          if (lookup?.status === "confirm_place" && lookup.places?.length === 1) {
            const only = lookup.places[0];
            const needsStation = ["railway_station", "metro_station"].includes(proximity.landmark_type);
            lookup = needsStation && only.kind !== "station" ? { status: "unresolved" }
              : await askNearby(only.name, proximity.landmark_type, only.id);
          }
          if (lookup?.status === "confirm_place" && lookup.places?.length > 1) {
            const places = lookup.places;
            const names = places.map((place, i) => `${i + 1}. ${place.name} (${place.kind})`).join(" / ");
            const confirmed = await ask(`I heard “${landmark}”. Which place did you mean? ${names}`,
              `मैंने “${landmark}” सुना। कौन सी जगह है? ${names}`, async reply => {
                const key = replyKey(reply);
                const choice = listedOption(reply, places) || places.find(place => replyKey(place.name) === key);
                if (choice) return { place: choice };
                if (localNo.test(key) || key === "none" || key === "skip") return { skip: key === "skip" };
                const replacement = reply.trim().replace(/^(?:no[, ]+)?(?:i said|i meant|actually)[, ]+/iu, "");
                return { replacement };
              });
            if (!confirmed) return;
            if (confirmed.place) {
              const accepted = confirmed.place;
              updateVisit({ proximity: { ...proximity, landmark_name: accepted.name } });
              lookupKey = `${area}|${proximity.landmark_type}|${replyKey(accepted.name)}`;
              lookup = await askNearby(accepted.name, proximity.landmark_type, accepted.id);
              continue;
            }
            lookup = { status: "unresolved" };
            if (confirmed.skip || confirmed.replacement) {
              updateVisit({ proximity: confirmed.skip ? null : { ...proximity, landmark_name: confirmed.replacement } });
              continue;
            }
          }
          const center = station || lookup?.place;
          if (lookup?.place && proximity && lookup.place.name !== landmark) {
            updateVisit({ proximity: { ...proximity, landmark_name: center.name } });
            lookupKey = `${area}|${proximity.landmark_type}|${replyKey(center.name)}`;
          }
          correctingPlace = Boolean(landmark && !center && lookup?.status === "unresolved");
          const liveMatches = (lookup?.hospitals || []).filter(item => all.includes(item.choice));
          const mappedMatches = center ? globalThis.VoiSevaNearby.rank(center, all) : [];
          const matches = [...new Map([...liveMatches, ...mappedMatches].map(item => [item.choice, item])).values()]
            .sort((a, b) => a.km - b.km);
          const visibleMatches = matches.filter(item => options.includes(item.choice));
          const outside = !visibleMatches.length && matches.length > 0;
          ranked = (outside ? matches : visibleMatches).filter(row => !S.excluded.has(row.choice)).slice(0, 3);
          if (center) hospitalLog("match-coverage", { area, visible: options.length, total: all.length,
            live: liveMatches.length, fallback: mappedMatches.length, outside, status: lookup?.status });
          showNearbyOptions(center, ranked);
          if (ranked.length) {
            const key = center.name + "|" + ranked.map(option => option.choice).join("|");
            if (key !== previousRanking) hospitalLog("distance-ranked", { place: center.name, rankedCount: ranked.length, nearest: ranked[0].name, nearestKm: Number(ranked[0].km.toFixed(1)), distanceType: "straight-line" });
            previousRanking = key;
          } else if (landmark && !correctingPlace && landmark !== previousRanking) {
            showHospitalMap(center?.name || landmark);
            previousRanking = landmark;
          }
          if (correctingPlace) $("hospital-map").hidden = true;
          const earliest = visit.prioritize?.[0] === "earliest_available";
          const prompt = offerTrain ? "Would you like a hospital near a railway station again? You can also name a hospital."
            : ranked.length
              ? `${outside ? "These matches are outside your current filter. " : ""}Near ${center.name}. Pick a hospital or say its number.`
            : correctingPlace
              ? `I heard “${landmark}” but couldn't locate it in ${area}. Which locality or public landmark did you mean?`
            : center
              ? `${center.name} is mapped. ${lookup?.status === "hospital_lookup_unavailable" ? "The hospital map lookup failed." : "I couldn't verify distances for the " + all.length + " listed hospitals in " + area + "."} ${filter ? "Clear the hospital search to see more options." : "Try another landmark or name a hospital."}`
            : landmark
            ? `Near ${landmark}. This portal doesn't show distances. Compare on the map, then choose a listed hospital.`
            : earliest
              ? `I'll look for the earliest date once you choose a hospital. ${question}`
              : `${question} You can also name a nearby landmark.`;
          const hindi = offerTrain ? "फिर से रेलवे स्टेशन के पास अस्पताल चाहिए? अस्पताल का नाम भी बता सकते हैं।"
            : ranked.length
              ? `${outside ? "आपकी खोज से बाहर, " : ""}${center.name} से ${ranked[0].name} करीब ${ranked[0].km.toFixed(1)} किलोमीटर है, सीधी दूरी। सूची से नंबर या अस्पताल बताइए।`
            : correctingPlace
              ? `मैंने “${landmark}” सुना, लेकिन ${area} में जगह नहीं मिली। कौन सी जगह या पहचान है?`
            : center
              ? `${center.name} मिला, लेकिन पास के अस्पताल इस सूची से नहीं मिले। आप सूची से चुन सकते हैं या नक्शा देख सकते हैं।`
            : landmark
            ? `${landmark} के पास। नक्शे पर देखकर सूची में से अस्पताल बताइए।`
            : earliest
              ? `अस्पताल चुनने के बाद पहली खाली तारीख़ देखेंगे। ${area} में कौन सा अस्पताल?`
              : `${area} में कौन सा अस्पताल? पास की कोई जगह भी बता सकते हैं।`;
          // Never silently widen a landmark-constrained comparison to the whole state.
          if (outside || landmark && !ranked.length) mode = null;
          const comparison = mode ? await makeComparison() : null;
          if (S.stopped || !field("type hospital name")) return;
          if (comparison) offerTrain = false;
          const answer = await ask(comparison?.[0] || prompt, comparison?.[1] || hindi, reply => {
            if (offerTrain && localYes.test(replyKey(reply))) {
              updateVisit({ proximity: { landmark_type: "railway_station", landmark_name: null, strength: "preferred" } });
              return { revised: true };
            }
            return offerTrain && localNo.test(replyKey(reply)) ? { revised: true } : decide(reply);
          }, { tries: typedMode ? Infinity : 3, hospitalList: true, retryPrompt: correctingPlace ? prompt : "I couldn't match that name. Try a hospital name from the list, or use the search box on the page." });
          offerTrain = false;
          if (!answer) return;
          choice = answer.choice;
          // Keep the user's search intact until they pick an explicitly offered result.
          if (choice && outside && filter && search.isConnected && search.value === filter &&
              ranked.some(row => row.choice === choice) && !options.includes(choice)) {
            await fill(search, choice);
          }
          if (choice && !optionEls().some(row => row.label === choice)) {
            lastKey = "";
            return;
          }
        }
        $("hospital-map").hidden = true;
        $("nearby").hidden = true;
        $("comparison").hidden = true;
        await locateHospital(choice, ranked.find(row => row.choice === choice) || lookup?.hospitals?.find(row => row.choice === choice));
        hospitalLog("hospital-selected", { hospital: choice });
        await clickText(choice);
      } },
    { id: "mode", detect: () => hasText("Select consultation mode"),
      async run() { $("q").textContent = `${hospitalName()}: naya appointment`; if ($("campus").hidden) await speak(hospitalName()); await clickText("Appointment"); } },
    { id: "type", detect: () => hasText("Select Appointment Type"),
      async run() {
        const r = await ask("Kya mareez is aspatal mein pehli baar aa rahe hain?", "क्या मरीज़ इस अस्पताल में पहली बार आ रहे हैं?", yesno("First visit to this hospital?"));
        if (!r) return;
        if (r.yes === false) { await speak("पुराने मरीज़ के लिए OPD कार्ड का UHID नंबर लगेगा। अभी नया अपॉइंटमेंट बुक करते हैं।"); }
        await clickText("New Appointment");
      } },
    { id: "center", detect: () => hasText("Center") && optionEls().length > 0,
      async run() { await pickWithComplaint("centre of the hospital should this patient go to? Specialised centres only treat what their name says; every other problem goes to the main hospital OPD", "Kaunsa kendra?", "कौनसा केंद्र?"); } },
    { id: "department", detect: () => hasText("Department") && optionEls().length > 0,
      async run() { await pickWithComplaint("department treats this problem", "Kaunsa vibhag?", "कौनसा विभाग?"); } },
    { id: "clinic", detect: () => hasText("Clinic") && optionEls().length > 0,
      async run() { const o = optionEls(); if (o.length === 1) return clickEl(o[0].el); await pickWithComplaint("clinic", "Kaunsa clinic?", "कौनसा क्लिनिक?"); } },
    { id: "calendar", detect: () => !dateReview() && (hasText("Calander") || hasText("Calendar")),
      async run() {
        const legend = document.querySelector(".avaliablesquare");
        const available = () => {
          const color = legend && getComputedStyle(legend).backgroundColor;
          const min = rules.today();
          return pageEls("td[data-date]").filter(el => rules.openCell(el, REAL_SITE, color, min))
            .map(el => ({ el, iso: el.dataset.date, label: pretty(el.dataset.date) }))
            .sort((a,b) => a.iso.localeCompare(b.iso));
        };
        let days = available();
        for (let i = 0; REAL_SITE && !days.length && i < 15; i++) {
          await sleep(160);
          days = available();
        }
        if (!days.length && !REAL_SITE && document.querySelector("[data-role=next-available]") &&
          document.querySelector(".cal-head h2")?.textContent === new Date().toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" })) {
          const showNext = await ask("No dates here. Show the next available month?", "इस महीने तारीख़ खाली नहीं है। अगला उपलब्ध महीना दिखाऊँ?", yesno("Show the next available month?"));
          if (showNext?.yes) await clickEl(document.querySelector("[data-action=month1]"));
          return;
        }
        if (!days.length) { $("q").textContent = "Is mahine koi tareekh khaali nahi hai."; await speak("इस महीने कोई तारीख़ खाली नहीं है। अगला महीना देखिए।"); return; }
        const labels = days.map(d => d.label);
        let requested = rules.weekday(replyKey(visit.date_preference?.value));
        const onDay = w => days.find(d => new Date(d.iso).getUTCDay() === w.i);
        let listing = false;
        const listDates = () => {
          listing = true;
          return { nav: "reprompt", prompt: "Available this month: " + labels.join(", ") + ". Which date would you like?" };
        };
        const weekdayPrompt = w => onDay(w)
          ? `The first available ${w.label} is ${onDay(w).label}. Use this date?`
          : `No available ${w.label} is shown this month. Choose another weekday or say “any date” to relax the restriction.`;
        const prompt = requested ? weekdayPrompt(requested) : visit.prioritize?.[0] === "earliest_available"
          ? `Earliest date at this hospital is ${labels[0]}. Use this date or choose another?`
          : `Sabse pehli khaali tareekh ${labels[0]} hai. Yeh theek hai ya koi aur din?`;
        const r = await ask(prompt, requested ? prompt : `सबसे पहली खाली तारीख़ ${labels[0]} है। यह ठीक है या कोई और दिन?`, async reply => {
          const key = replyKey(reply);
          if (rules.asksDates(key) || /[?？]/.test(reply) || localNo.test(key)) return listDates();
          if (listing && localYes.test(key)) return listDates();
          const number = key.replace(/[०-९]/g, d => "०१२३४५६७८९".indexOf(d));
          const exact = days.find(d => replyKey(d.label) === key || String(Number(d.iso.slice(-2))) === number);
          const selection = exact || (listing && listedOption(reply, days));
          if (selection && (!requested || new Date(selection.iso).getUTCDay() === requested.i) && !visit.time_preference)
            return { choice: selection.label };
          const weekday = rules.weekday(key);
          if (weekday) listing = false;
          if (weekday) {
            requested = weekday;
            updateVisit({ date_preference: { value: weekday.label, strength: "required" } });
            return { nav: "reprompt", prompt: weekdayPrompt(weekday) };
          }
          if (requested) {
            if (decision.intent(reply) === "earliest") {
              const matching = onDay(requested);
              if (key === "any date") {
                requested = null;
                updateVisit({ date_preference: null });
              }
              else if (matching) return { choice: matching.label };
              else return { nav: "reprompt", prompt: weekdayPrompt(requested) };
            } else if (localYes.test(key) && onDay(requested)) return { choice: onDay(requested).label };
            else return { nav: "reprompt", prompt: weekdayPrompt(requested) };
          }
          if (visit.time_preference && (localYes.test(key) || decision.intent(reply) === "earliest")) {
            const useDate = await ask(`Only dates are shown. Use ${labels[0]} without a guaranteed time?`,
              `यहाँ सिर्फ तारीख़ दिखती है, समय तय नहीं है। ${labels[0]} चुनें?`,
              async answer => localYes.test(replyKey(answer)) ? { yes: true } : localNo.test(replyKey(answer)) ? { yes: false } : null);
            return useDate?.yes ? { choice: labels[0] } : null;
          }
          if (localYes.test(key) || decision.intent(reply) === "earliest") return { choice: labels[0] };
          const turn = await extractVisit(reply, "date", "Which available date works?", labels);
          if (["show_options","show_more","compare","explain"].includes(turn?.request?.type)) return listDates();
          const preferred = turn?.changes?.date_preference?.value;
          if (!preferred && !selection) return listDates();
          const candidate = selection ? { choice: selection.label } : await choose("Which date?", labels)(preferred);
          if (!labels.includes(candidate?.choice)) return listDates();
          const confirmed = await ask(`The calendar shows ${candidate.choice}. Only the date is available, with no guaranteed time. Use that date?`,
            `कैलेंडर में ${candidate.choice} है। समय तय नहीं है। यह तारीख़ चुनें?`,
            async answer => localYes.test(replyKey(answer)) ? { yes: true } : localNo.test(replyKey(answer)) ? { yes: false } : null);
          return confirmed?.yes ? candidate : null;
        }, {
          tries: typedMode ? Infinity : 3,
          retryPrompt: `Koi aur khaali tareekh batayein, ya ${labels[0]} ke liye haan bolein.`,
          retrySpeech: `कोई और खाली तारीख़ बताएं, या ${labels[0]} के लिए हाँ बोलें।`,
        });
        const day = days.find(d => d.label === r?.choice);
        if (!day) return;
        const current = available().find(d => d.iso === day.iso);
        if (!current) {
          $("q").textContent = "That opening changed. Checking the calendar again…";
          lastKey = "";
          return;
        }
        if (REAL_SITE) {
          // FullCalendar handles a press/release on a day frame. An HTML click
          // alone does nothing. Target only this day, never a confirmation button.
          const frame = current.el.querySelector(".fc-daygrid-day-frame");
          if (!frame || !liveRuntime() || S.stopped || pageEls('[role="dialog"]').length) return;
          const rect = frame.getBoundingClientRect();
          const clientX = rect.left + rect.width / 2, clientY = rect.top + rect.height / 2;
          for (const type of ["mousedown", "mouseup"]) {
            frame.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window,
              clientX, clientY, buttons: type === "mousedown" ? 1 : 0 }));
          }
          for (let i=0; i<20 && !pageEls('[role="dialog"]').length; i++) await sleep(120);
          const dialog = pageEls('[role="dialog"], .mat-dialog-container').find(el => el.innerText.includes(day.iso));
          if (!dialog) {
            $("q").textContent = "ORS did not open that date. Choose an available day on the calendar.";
            return;
          }
          lastKey = "";
        } else {
          await clickEl(current.el);
          updateVisit({ date_preference: { value: day.label }, time_preference: null });
        }
      } },
    { id: "login", detect: () => !!field("mobile number") && !!button("get otp"),
      async run() {
        const m = await ask("Mobile number boliye.", "मोबाइल नंबर बोलिए।", mobileNumber, {
          tries: typedMode ? Infinity : 3,
          retryPrompt: "10 digits chahiye. Pehla digit 6, 7, 8 ya 9 hona chahiye. Mobile number dobara batayein.",
          retrySpeech: "दस अंक चाहिए। पहला अंक छह, सात, आठ या नौ होना चाहिए। मोबाइल नंबर दोबारा बताएं।",
        });
        if (!m) return;
        await fill(field("mobile number"), m.value);
        const cap = field("captcha");
        if (cap) {
          const c = await ask("Screen par jo captcha likha hai, woh padhkar boliye.", "स्क्रीन पर जो कैप्चा लिखा है, वह पढ़कर बोलिए।", async reply => { const d = toDigits(reply) || reply.replace(/\s/g, ""); return d ? { value: d } : null; });
          if (!c) return;
          await fill(cap, c.value);
        }
        await clickEl(button("get otp"));
      } },
    { id: "otp", detect: () => !!field("enter otp"),
      async run() {
        const previousType = $("typed").type;
        $("typed").type = "password";
        $("typed").inputMode = "numeric";
        $("typed").placeholder = "6-digit OTP";
        $("mic").hidden = true;
        let o;
        try {
          o = await ask("Phone par aaya OTP type karein.", "फ़ोन पर आया ओटीपी टाइप करें।", digits(6), { privateInput: true, tries: Infinity });
        } finally {
          $("typed").value = "";
          $("typed").type = previousType;
          $("typed").inputMode = "text";
          $("typed").placeholder = "Apna jawaab likhein…";
          $("mic").hidden = false;
        }
        if (!o) return;
        await fill(field("enter otp"), o.value);
        await clickEl(button("verify"));
      } },
    { id: "patient", detect: () => !!field("patient name"),
      run: patientForm },
    { id: "confirm", detect: () => !!button("confirm appointment"),
      async run() {
        $("q").textContent = "Jaankari check kijiye.";
        if (REAL_SITE) { await speak("जानकारी जाँच लीजिए। Confirm का बटन आप ख़ुद दबाइए।"); return; }
        const rows = pageEls(".summary tr").slice(0, 4).map(tr => norm(tr.innerText)).join(". ");
        const review = await ask(`${rows}. Details sahi hain?`, `${rows}। क्या जानकारी सही है?`, reply => reviewEdit(reply) || yesno("Are the appointment details correct?")(reply));
        if (review?.change) return returnToPatient(review.change);
        if (!review || review.yes === false) {
          if (review?.nav === "back" || review?.yes === false) return chooseCorrection();
          return;
        }
        if (!review.yes) return;
        const confirmed = await ask('Book karne ke liye likhiye ya boliye: "Yes, book it".',
          "बुक करने के लिए बोलिए: हाँ, बुक कर दीजिए।", async reply => {
            const correction = reviewEdit(reply);
            if (correction) return correction;
            const key = replyKey(reply);
            if (/^(?:yes (?:please )?book(?: it| the appointment)?|(?:हाँ|हां) (?:अपॉइंटमेंट )?बुक कर (?:दो|दीजिए|दीजिये|दें)|ha+n? book kar (?:do|dijiye))$/u.test(key)) return { yes: true };
            return localNo.test(key) ? { yes: false } : null;
          });
        if (confirmed?.change) return returnToPatient(confirmed.change);
        if (confirmed?.yes) await clickEl(button("confirm appointment"));
        else if (confirmed?.yes === false) {
          const keep = button("keep original appointment");
          if (keep) await clickEl(keep);
          else await chooseCorrection();
        }
      } },
    { id: "slip", detect: () => hasText("Appointment Confirmed"),
      async run() {
        const id = norm(document.querySelector("[data-role=appt]")?.innerText || "");
        $("q").textContent = `Appointment ho gaya. ID: ${id}. Reschedule ya cancel ka button neeche hai.`;
        await speak(`अपॉइंटमेंट हो गया। आपकी अपॉइंटमेंट आईडी है ${id.split("").join(" ")}।`);
      } },
  ];

  // Long lists (UP has 1,000+ hospitals): keep the closest 60 to what was said.
  function shortlist(options, reply) {
    if (options.length <= 60) return options;
    const words = norm(reply).toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const score = o => words.reduce((a, w) => a + (o.toLowerCase().includes(w) ? 1 : 0), 0);
    return [...options].sort((a, b) => score(b) - score(a)).slice(0, 60);
  }

  // Centre, department, clinic: first try the problem they described at the start, and confirm.
  async function pickWithComplaint(what, cap, say) {
    const options = optionEls().map(o => o.label);
    if (S.complaint) {
      const reply = what.startsWith("department") && visit.department || S.complaint;
      // Offer an existing department label for familiar portal vocabulary even
      // when the model is unavailable. A proposal still requires a user choice.
      const wantsOrtho = what.startsWith("department") &&
        /(?:^| )(?:knee|knees|ghutne|ghutna|घुटने|घुटना|orthopaedics|orthopedics)(?: |$)/u.test(
          replyKey(visit.department || [reply,S.originalComplaint].join(" ")));
      const orthopedics = wantsOrtho && options.find(label => /^ortho(?:pae|pe)dics(?: |$)/i.test(label));
      if (wantsOrtho && !orthopedics && REAL_SITE && S.state) {
        const alternative = await ask(`${S.hospital} doesn’t list Orthopedics here. Try another hospital, or name a listed department.`,
          `यहाँ ऑर्थोपेडिक्स सूची में नहीं है। दूसरा अस्पताल देखें? या कोई विभाग बताइए।`,
          async answer => {
            const key = replyKey(answer);
            if (localYes.test(key) || /^(?:another hospital|try another|go back|back|दूसरा अस्पताल)$/u.test(key)) return { another: true };
            if (localNo.test(key)) return { stay: true };
            const choice = options.find(o => replyKey(o) === key);
            return choice ? { choice } : null;
          }, { tries: typedMode ? Infinity : 3 });
        if (!alternative) return;
        if (alternative.choice) return clickText(alternative.choice);
        if (alternative.another) {
          S.excluded.add(S.hospital);
          S.destinationReply = "";
          S.compare = visit.prioritize?.[0] === "earliest_available" ? "earliest" : "recommend";
          S.hospital = "";
          updateVisit({hospital:null});
          for (let i=0;i<4 && !field("type hospital name");i++) {
            if (!["Department","Center","Select Appointment Type","Select consultation mode"].some(hasText)) break;
            const back = button("previous");
            if (!back) break;
            await clickEl(back);
          }
          lastKey = "";
          return;
        }
        return pickListed();
      }
      const g = orthopedics ? { choice: orthopedics } : await choose(`Which ${what}?`, options, { context: S.complaint })(reply);
      if (g?.choice) {
        const short = g.choice.split(/[:,]/)[0];
        const ok = await ask(`Aapki takleef ke hisaab se: ${short}. Theek hai?`, `आपकी तकलीफ़ के हिसाब से: ${short}. ठीक है?`,
          answer => replyKey(answer) === replyKey(g.choice) ? { yes: true } : yesno(`Is ${g.choice} right?`)(answer));
        if (ok?.yes) return clickText(g.choice);
      }
    }
    return pickListed();
    async function pickListed() {
      const r = await ask(cap, say, choose(`Which ${what}?`, options, { context: S.complaint }));
      if (r?.choice) await clickText(r.choice);
    }
  }

  // ---------- Driver ----------
  let lastKey = "";
  async function tick() {
    if (S.stopped || !started) return;
    if (!liveRuntime()) return stopForReload();
    if (S.busy) return;
    if (REAL_SITE && !dateReview() && pageEls('[role="dialog"]').some(el => /confirm appointment/i.test(el.innerText))) return;
    const results = SCREENS.map(s => { try { return [s.id, !!s.detect()]; } catch (e) { return [s.id, "error: " + e.message]; } });
    const screen = SCREENS[results.findIndex(([, v]) => v === true)];
    if (!screen) return;
    const month = screen.id === "calendar" ? document.querySelector(".cal-head h2, .fc-toolbar-title")?.textContent || "" : "";
    const key = screen.id + "|" + location.href + "|" + (document.querySelector("#panel")?.dataset.screen || "") + "|" + optionEls().length + "|" + month;
    if (key === lastKey && screen.id !== "dialog") return;
    lastKey = key;
    S.busy = true;
    console.debug("VoiSeva screen:", screen.id);
    if (screen.id !== "patient") $("edit-hint").hidden = true;
    try { await screen.run(); }
    catch (e) {
      if (!liveRuntime() || wasReloaded(e)) return stopForReload();
      console.warn("VoiSeva:", e);
      const mic = ["NotAllowedError", "NotFoundError", "NotReadableError", "SecurityError"].includes(e?.name);
      if (mic) { $("q").textContent = "Microphone nahi mil raha. Address bar mein 🔒/ⓘ dabakar Microphone 'Allow' kijiye (Mac par: System Settings → Privacy → Microphone → Chrome on). Phir mic dabaiye. Tab tak neeche likhkar jawab de sakte hain."; stream = null; }
      setStatus(`Kuch gadbad hui: ${e?.name || "Error"}: ${String(e?.message || e).slice(0, 120)}`);
      lastKey = "";
    }
    finally { S.busy = false; if (!S.stopped) setTimeout(tick, 600); }
  }
  let started = false, timer = null;
  const pageWatcher = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(tick, 500); });
  pageWatcher.observe(document.body, { childList: true, subtree: true });
  function stopForReload() {
    if (S.stopped) return;
    S.stopped = true;
    clearTimeout(timer);
    pageWatcher.disconnect();
    stream?.getTracks().forEach(track => track.stop());
    pendingAudio?.({error:true});
    voicePort?.disconnect();
    manualStop?.();
    typedResolve?.(null);
    typedResolve = null;
    speechSynthesis.cancel();
    retryVoice = null;
    $("mic").disabled = true;
    $("typed").disabled = true;
    $("start").disabled = true;
    $("start-typed").disabled = true;
    $("save-memory").disabled = true;
    $("forget-memory").disabled = true;
    $("refresh-ors").hidden = false;
    $("q").textContent = "VoiSeva was reloaded. Refresh this page to continue.";
    $("intro").classList.add("hidden");
    $("talk").classList.remove("hidden");
    setStatus("");
  }
  $("refresh-ors").onclick = () => window.location.reload();

  async function start(useText) {
    typedMode = useText;
    $("intro").classList.add("hidden"); $("talk").classList.remove("hidden");
    $("mic").hidden = false;
    setStatus("Connecting…");
    const [st, stored] = await Promise.all([
      api({ kind: "status" }), chrome.storage.local.get(memoryKey).catch(() => ({})),
    ]);
    savedPreferences = stored[memoryKey] || {};
    updateMemoryControls();
    intentAvailable = Boolean(st.llm && st.intent);
    $("mode").textContent = st.error ? " · server nahi mila" : typedMode ? " · Typing" : st.stt ? "" : " · Chrome speech";
    setStatus("");
    started = true; lastKey = ""; tick();
  }
  $("start").onclick = () => start(false).catch(stopForReload);
  $("start-typed").onclick = () => start(true).catch(stopForReload);
})();
