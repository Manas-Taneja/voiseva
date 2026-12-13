// Run the same message handler as the extension, on the same origin as the demo.
let handle;
const chrome = {
  runtime: {
    id: "voiseva-demo",
    getManifest: () => ({version: demoVersion}),
    getURL: () => "/voiseva.png",
    onConnect: {addListener() {}},
    onMessage: {addListener(fn) { handle = fn; }},
    sendMessage(message, reply) {
      if (message.kind !== "campus") return handle(message, {}, reply);
      const query = new URLSearchParams({name: message.name, state: message.state || ""});
      fetch("/api/campus?" + query, {signal: AbortSignal.timeout(3900)})
        .then(response => response.json()).then(reply, () => reply({}));
    }
  },
  storage: {
    sync: {get: async () => ({backend: location.origin})},
    local: {
      async get(key) { return {[key]: JSON.parse(localStorage.getItem(key))}; },
      async set(values) { for (const [key,value] of Object.entries(values)) localStorage.setItem(key, JSON.stringify(value)); },
      async remove(key) { localStorage.removeItem(key); }
    }
  }
};
