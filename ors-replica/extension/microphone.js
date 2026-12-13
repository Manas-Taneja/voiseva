// ORS disallows microphone use in its documents. This separate extension
// window owns the permission, records one answer and releases the device.
const port = chrome.tabs.connect(Number(location.hash.slice(1)), {name:"voice-reply",frameId:0});
const state = document.getElementById("state");
const meter = document.getElementById("level");
const retry = document.getElementById("retry");
retry.onclick = () => port.postMessage({retry:true});
let finish, busy = false, closed = false, stream;
function stop() {
  closed = true;
  stream?.getTracks().forEach(track=>track.stop());
  window.close();
}
document.getElementById("close").onclick = stop;
port.onDisconnect.addListener(stop);
port.onMessage.addListener(msg => {
  if (msg === "retry") {
    state.textContent = "Try speaking again";
    retry.hidden = false;
  }
  if (msg === "idle") {
    state.textContent = "Waiting for the next question…";
    retry.hidden = true;
  }
  if (msg === "stop") finish?.();
  if (msg === "close") stop();
  if (msg === "record" && !busy) capture();
});
let sharedContext;
async function capture() {
  busy = true;
  retry.hidden = true;
  state.textContent = "Allow microphone access…";
  let context;
  try {
    stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    if (closed) return;
    context = sharedContext ||= new AudioContext();
    if (context.state === "suspended") {
      state.textContent = "Tap to enable voice";
      const enable = document.createElement("button");
      enable.textContent = "Enable microphone";
      enable.id = "enableVoice";
      document.body.prepend(enable);
      await new Promise(resolve => { enable.onclick = async () => {
        await context.resume();
        enable.remove();
        resolve();
      }; });
    }
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const chunks = [];
    const rec = new MediaRecorder(stream,{mimeType:"audio/webm;codecs=opus"});
    rec.ondataavailable = event => chunks.push(event.data);
    const ended = new Promise(resolve => rec.onstop = resolve);
    const start = performance.now();
    let lastVoice = 0, peak = 0;
    rec.start(200);
    state.textContent = "Listening…";
    state.className = "active";
    meter.hidden = false;
    port.postMessage({listening:true});
    await new Promise(resolve => {
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const now = performance.now();
        const rms = Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
        peak = Math.max(peak,rms);
        meter.value = Math.min(1,rms*10);
        if (rms > .009) lastVoice = now;
        if (now-start > 15000 || (lastVoice ? now-lastVoice>1300 : now-start>8000)) finish();
      },50);
      finish = () => { clearInterval(timer); finish = null; resolve(); };
    });
    rec.stop();
    stream.getTracks().forEach(track=>track.stop());
    meter.hidden = true;
    state.className = "";
    state.textContent = "Waiting for the next question…";
    await ended;
    const reader = new FileReader();
    const encoded = new Promise(resolve => reader.onload = () => resolve(reader.result.split(",")[1]));
    reader.readAsDataURL(new Blob(chunks,{type:"audio/webm"}));
    port.postMessage({audio:await encoded, spoke:Boolean(lastVoice),silent:peak<.0001,type:"audio/webm"});
  } catch (error) {
    if (!closed) { port.postMessage({error:error.name}); stop(); }
  } finally {
    stream?.getTracks().forEach(track=>track.stop());

    busy = false;
  }
}
