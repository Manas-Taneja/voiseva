// Pure rules for public ORS choices. No field values or speech are persisted.
(() => {
  const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
  function openCell(el, live, legend, min = today()) {
    const iso = el.dataset.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < min || !el.isConnected ||
      el.matches('.fc-day-past,.fc-day-other,.fc-day-disabled,[aria-disabled="true"],[disabled]')) return false;
    if (!live) return el.matches("td.avail");
    const events = [...el.querySelectorAll(".fc-bg-event")];
    return events.length === 1 && /^(?:a|available|few slots available)$/i.test(events[0].textContent.trim())
      && (!legend || events[0].style.backgroundColor === legend);
  }
  const weekdays = [
    ["sunday","रविवार","ravivar"], ["monday","सोमवार","somvar"], ["tuesday","मंगलवार","mangalvar"],
    ["wednesday","बुधवार","budhvar"], ["thursday","गुरुवार","गुरूवार","guruvar"],
    ["friday","शुक्रवार","shukravar","shukrawar"], ["saturday","शनिवार","shanivar"]
  ];
  function weekday(input) {
    if (/(?:^| )(?:not|except|avoid|can t|cannot|नहीं|नही|nahi|next|after|before)(?: |$)/u.test(input)) return null;
    const words = input.split(" ");
    const days = weekdays.flatMap(([label,...aliases], i) =>
      [label,label.slice(0,3),label+"s",...aliases].some(a => words.includes(a)) ? [{ i, label: label[0].toUpperCase()+label.slice(1) }] : []);
    return days.length === 1 ? days[0] : null;
  }
  function locationPhrase(input) {
    // Short public area names, or an explicit residence phrase. Do not send arbitrary free text.
    const residence = input.match(/(?:^| )(?:i live in|i stay in|main|mai|मैं) (.+?)(?: (?:mein|me|में) (?:reht[ai]|रहत[ाी]) (?:hoon|hu|हूँ|हूं))?$/u);
    const location = residence?.[1] || input;
    if (!/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+){0,4}$/u.test(location)) return null;
    return residence || /(?:^| )(?:nagar|enclave|vihar|colony|puram|gardens?|sector|market|park|station|road|sarai|नगर|विहार|कॉलोनी|एन्क्लेव|एनक्लेव|स्टेशन|मार्ग|सराय|सराए)$/u.test(location) ? location : null;
  }
  function hospitalSuggestion(input, options, aliases) {
    // Compare noisy short transcripts with *listed* aliases in the same script.
    // A fuzzy match can only trigger a clarification, never a click.
    const compress = s => s.normalize("NFD").toLowerCase().replace(/[\s\p{M}]/gu,"");
    const a = compress(input);
    if (a.length < 5 || a.length > 40) return;
    const scores = [];
    for (const label of options) {
      for (const token of [label, ...(aliases[label.toLowerCase()] || [])]) {
        const b = compress(token);
        if (a[0] !== b[0] || Math.abs(a.length-b.length)>2) continue;
        let row = Array.from({length:b.length+1},(_,i)=>i);
        for (const c of a) {
          const next = [row[0]+1];
          for (let i=0;i<b.length;i++) next.push(Math.min(row[i+1]+1,next[i]+1,row[i]+Number(c!==b[i])));
          row = next;
        }
        if (row[b.length] <= Math.min(2,Math.floor(b.length/3))) scores.push({label,score:row[b.length]});
      }
    }
    scores.sort((x,y)=>x.score-y.score);
    if (scores.length && !scores.some(x=>x.score===scores[0].score && x.label!==scores[0].label)) return scores[0].label;
  }
  function campus(features, name, state) {
    const key = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim();
    const identity = s => key(s).split(" ").filter(w => !["dr","and","the","gnctd"].includes(w)).join(" ");
    const matches = (features || []).filter(({properties:p}) => p?.countrycode === "IN" &&
      p.osm_value === "hospital" && identity(p.name) === identity(name) &&
      (!state || [p.city,p.state,p.district].some(v => key(v) === key(state))));
    if (matches.length !== 1) return null;
    const {properties:p,geometry} = matches[0];
    const [lon,lat] = geometry?.coordinates || [];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const address = [p.street && [p.housenumber,p.street].filter(Boolean).join(" "),p.locality || p.suburb,
      p.city || p.district,p.postcode].filter(Boolean);
    return { address: p.street || p.locality || p.suburb ? [...new Set(address)].join(", ") : "",
      pin: lat + "," + lon };
  }
  function asksDates(key) {
    return /(?:^| )(?:which|when|what|show|list|tell|options|alternatives|how many|anything else|other dates|more dates|available dates|available days|kaun|kon|koun|kab|kya|batao|bataiye|dikhao|कौन|कोन|कब|क्या|कितने|बताओ|बताइए|दिखाओ|और दिन)(?: |$)/u.test(key)
      || /^(?:is|are|do|does|can|could|would|will) /u.test(key);
  }
  function dismissReview(key) {
    return /^(?:please )?(?:cancel(?: this date)?|go back|back|choose another date|कैंसिल|कैंसल|कैनसल|रद्द|वापस)(?: please| karo| कर दो| करो)?$/u.test(key);
  }
  globalThis.orsRules = { campus, asksDates, dismissReview, today, openCell, weekday, locationPhrase, hospitalSuggestion };
})();
