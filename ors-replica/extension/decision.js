// Shared by the browser forms and the packaged MV3 content script.
// An adapter discovers read-only candidates. Only the caller can act on an accepted ID.
(() => {
  const key = text => String(text ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const ordinal = [
    /^(?:1|१|one|वन|एक|first|1st|पहला|पहली)$/,
    /^(?:2|२|two|टू|दो|second|2nd|दूसरा|दूसरी)$/,
    /^(?:3|३|three|थ्री|तीन|third|3rd|तीसरा|तीसरी)$/,
  ];
  function resolve(text, list) {
    const input = key(text).replace(/^the /, "").replace(/^(?:(?:option|विकल्प|ऑप्शन) )?(?:(?:number|नंबर|नम्बर) )?/, "")
      .replace(/ (?:one|1|option|वाला|वाली)$/, "");
    return list[ordinal.findIndex(pattern => pattern.test(input))];
  }

  // Offline fallbacks. Structured requests can express the same operations in other words.
  function intent(text, request, priority) {
    const input = key(text);
    if (/^(?:no|nahi|nahin|नहीं|नही|ना|another one|something else)$/.test(input)) return "reject";
    if (/^(?:why|why this one|क्यों|kyun)$/.test(input) || request === "explain") return "explain";
    if (/^(?:the )?(?:closest|nearest)(?: one| hospital)?$|^(?:jo |जो )?(?:sabse paas|सबसे पास)(?: hai| है| wala| वाला)?$/.test(input)) return "nearest";
    if (/^(?:whatever is available|any date|first available|earliest(?: available| slot| date)?|as soon as possible|(?:jo )?(?:sabse )?jaldi(?: mil ja[ay]e)?|(?:जो )?सबसे जल्दी(?: मिल जाए)?)$/.test(input)) return "earliest";
    if (priority === "earliest_available") return "earliest";
    if (priority === "shorter_travel") return "nearest";
    if (/^(?:anything|anywhere|any hospital|any one|whatever)(?: is fine| works)?$|^(?:help|compare|you (?:pick|choose|decide)|i don t know|(?:pata nahi )?aap batao|pata nahi|koi bhi|कोई भी|पता नहीं|आप बताओ|पता नहीं आप बताओ)$/.test(input)
        || ["compare","recommend","show_options","show_more"].includes(request)) return "recommend";
    return null;
  }

  const known = v => typeof v === "number" ? Number.isFinite(v) : typeof v === "string" && v.length > 0;
  function plan(adapter, { order = [], constraints = {}, excluded = [], limit = 3 } = {}) {
    const capabilities = new Set(adapter.capabilities);
    const missing = [...order, ...Object.keys(constraints)].filter(k => !capabilities.has(k));
    if (missing.length) return { status: "unsupported", missing, options: [] };
    const seen = new Set();
    const options = adapter.discover().filter(row => {
      if (!row.id || seen.has(row.id) || excluded.includes(row.id) || !row.source) return false;
      seen.add(row.id);
      return Object.entries(constraints).every(([k,v]) => row.attributes[k] === v)
        && (!order.length || known(row.attributes[order[0]]));
    });
    options.sort((a,b) => {
      for (const k of order) {
        const x = a.attributes[k], y = b.attributes[k];
        if (!known(x) && !known(y)) continue;
        if (!known(x)) return 1;
        if (!known(y)) return -1;
        if (x !== y) return x < y ? -1 : 1;
      }
      return 0;
    });
    return { status: options.length ? "ready" : "empty", count: options.length, options: options.slice(0,limit) };
  }

  function session() {
    const excluded = [];
    let pending;
    return {
      propose(adapter, preferences) {
        const result = plan(adapter, { ...preferences, excluded });
        pending = structuredClone(result);
        return result;
      },
      reject() {
        if (pending?.options.length) excluded.push(pending.options[0].id);
        pending = undefined;
      },
      accept(id, adapter) {
        const candidate = pending?.options.find(row => row.id === id);
        pending = undefined;
        if (!candidate) return;
        const current = adapter.discover().find(row => row.id === id);
        if (current && current.source === candidate.source && current.label === candidate.label && Object.keys(candidate.attributes).every(k => candidate.attributes[k] === current.attributes[k])) return current;
      }
    };
  }
  // Corrections are scoped to fields already filled in this form. Keep the
  // original spelling of the replacement and never treat it as a new command.
  function correction(text, fields, previous) {
    const raw = String(text).trim().replace(/[.!?।]+$/u, "").trim();
    if (/^(?:go back|back|previous(?: question| answer)?|undo|last answer was wrong|wapas|peeche jao|पीछे जाओ|वापस|पिछला जवाब गलत है)$/iu.test(raw))
      return previous ? { field: previous } : null;
    const input = raw.replace(/^(?:(?:actually|sorry|no|please|wait|नहीं|नही|अरे|सॉरी)[,\s]+)+/iu,"")
      .replace(/^(?:i (?:want|need) to |can (?:i|you) |go back and |i (?:gave|said|entered) (?:the )?wrong |wrong )/i,"");
    const edit = /^(?:change|edit|fix|correct|update|replace|बदलो)\s+/iu;
    const body = input.replace(edit,"").replace(/^(?:the |my |his |her |our |मेरा |उसका )/iu,"");
    const terms = Object.entries(fields).flatMap(([field,names]) => names.map(name => ({field,name})))
      .sort((a,b) => b.name.length-a.name.length);
    for (const {field,name} of terms) {
      if (!body.toLowerCase().startsWith(name.toLowerCase())) continue;
      const rest = body.slice(name.length);
      if (rest && !/^[\s,:]/u.test(rest)) continue;
      const tail = rest.replace(/^[\s,:]+/u,"");
      if (!tail || /^(?:(?:is |was |galat |गलत )?(?:wrong|incorrect|change|galat|galat hai|गलत है|बदलो|बदलना है|सही करो|change karo|badlo|badal do|बदल दो)|is incorrect|is not right)$/iu.test(tail))
        return { field };
      const value = tail.replace(/^(?:is|should be|to|with|actually|hai|है|को)\s+/iu,"")
        .replace(/\s+(?:hai|है|kar do|कर दो|कर दीजिए)$/iu,"").trim();
      if (value !== tail || edit.test(input) || /^[,:]/.test(rest)) {
        if (/^(?:not |wrong|incorrect|galat|गलत|नहीं|change )/iu.test(value)) return { field };
        return { field, value };
      }
    }
    if (previous && /^(?:i meant |make that |it['’]s actually )/i.test(input))
      return { field: previous, value: input.replace(/^(?:i meant |make that |it['’]s actually )/i,"") };
    return null;
  }
  globalThis.VoiSevaDecision = { plan, session, intent, resolve, correction };
})();
