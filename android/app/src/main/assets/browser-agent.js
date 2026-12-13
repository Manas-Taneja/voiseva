(request => {
  const response = (state, message, extra = {}) => ({ state, message, ...extra });
  if (location.href !== request.page) return response("retry", "The page changed.");

  const text = value => String(value ?? "").replace(/\s+/g, " ").trim();
  const norm = value => text(value).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const main = document.querySelector("main, [role=main]") || document.body;
  const visible = el => {
    if (!el.getClientRects().length || el.closest("[hidden], [inert], [aria-hidden=true]")) return false;
    const style = getComputedStyle(el);
    return style.visibility === "visible" && style.display !== "none" && style.opacity !== "0";
  };
  const label = el => text([
    el.getAttribute("aria-labelledby")?.split(/\s+/).map(id => document.getElementById(id)?.textContent || "").join(" "),
    el.getAttribute("aria-label"),
    ...Array.from(el.labels || [], item => item.innerText),
    el.innerText,
    el.matches("input[type=submit], input[type=button]") ? el.value : "",
    el.placeholder,
    el.title,
    el.querySelector("img[alt]")?.alt,
    el.control?.id,
  ].find(value => text(value)));
  const headings = Array.from(main.querySelectorAll("h1,h2,h3,[role=heading]")).filter(visible)
    .map(label).filter(Boolean).slice(0, 5);
  const title = text(document.title || headings[0] || location.hostname).slice(0, 120);
  const controls = Array.from(document.querySelectorAll("a[href], button, input[type=button], input[type=submit], summary, label[for], [role=button], [role=link], [role=tab]"))
    .filter(el => visible(el) && !el.matches(":disabled, [aria-disabled=true]") &&
      (!el.matches("label") || el.control?.matches("input[type=checkbox], input[type=radio]")))
    .map(el => ({ el, name: label(el) })).filter(item => item.name);
  const signature = [location.href, title, ...headings, ...controls.slice(0, 80).map(item => item.name)].join("|");
  const summary = { title, signature };
  const done = (state, message) => response(state, message, summary);

  if (request.action === "inspect") return done("ready", title);
  if (request.action === "read") {
    const paragraph = Array.from(main.querySelectorAll("p")).find(el => visible(el) && text(el.innerText).length >= 35);
    const options = headings.length ? ` Sections: ${headings.join(", ")}.` : "";
    const actions = controls.slice(0, 5).map(item => item.name);
    return done("read", `${title}.${options}${paragraph ? " " + text(paragraph.innerText).slice(0, 240) : ""}${actions.length ? " Available: " + actions.join(", ") + "." : ""}`);
  }

  const searchWords = /(?:^|\b)(search|find|filter)(?:\b|$)|खोज|सर्च/i;
  const riskyWords = /\b(pay|payment|purchase|buy|place order|reserve|book now|delete|remove|submit|send|publish|unsubscribe|cancel|checkout|confirm|download|sign out|log out)\b|भुगतान|खरीद|बुक करें/i;
  const canOpen = url => {
    try { return new URL(url, location.href).protocol === "https:"; } catch { return false; }
  };
  const safeControl = ({ el, name }) => {
    if (riskyWords.test(name)) return false;
    if (el.matches("a[href]")) return !el.hasAttribute("download") && canOpen(el.href);
    return !(el.form && el.type === "submit");
  };
  const activate = ({ el }) => {
    el.scrollIntoView({ block: "center" });
    const target = el.matches("a[target]:not([target=_self])") ? el.getAttribute("target") : null;
    setTimeout(() => {
      if (location.href !== request.page || !el.isConnected) return;
      if (target !== null) el.setAttribute("target", "_self");
      try { el.click(); }
      finally { if (target !== null) el.setAttribute("target", target); }
    }, 0);
  };
  const safeSearchForm = form => form && form.method.toLowerCase() === "get" &&
    canOpen(form.action) && form.target !== "_blank" &&
    !form.querySelector("input[type=password], input[type=file], [autocomplete=one-time-code]");
  const searchFieldScore = el => (el.type === "search" ? 4 : 0) +
    (el.getAttribute("role") === "searchbox" ? 4 : 0) +
    (el.closest("[role=search], search") ? 3 : 0) +
    (searchWords.test(label(el)) ? 3 : 0) +
    (/^(q|query|search|keyword|keywords)$/i.test(el.name) ? 2 : 0);

  if (request.action === "search") {
    const fields = Array.from(document.querySelectorAll("input:not([type]), input[type=text], input[type=search], textarea"))
      .filter(el => visible(el) && !el.matches(":disabled, [readonly], [aria-disabled=true]"))
      .map(el => ({ el, score: searchFieldScore(el) })).filter(item => item.score >= 3)
      .sort((a, b) => b.score - a.score);
    if (!fields.length) {
      if (request.reveal) {
        const launchers = controls.filter(item => safeControl(item) &&
          searchWords.test(item.name + " " + (item.el.control?.id || "")) &&
          !/\b(close|hide|clear)\b/i.test(item.name + " " + (item.el.control?.id || "")) &&
          item.el.closest("header, nav, [role=banner], [role=search]"));
        const buttons = launchers.filter(item => !item.el.matches("a[href]"));
        const choices = buttons.length ? buttons : launchers;
        if (choices.length === 1) {
          activate(choices[0]);
          return done("revealed", "Opened the page’s search control.");
        }
      }
      return done("retry", "I couldn’t find a visible search box on this page.");
    }
    if (fields[1]?.score === fields[0].score) return done("stop", "I found several search boxes. Tell me which search control to open first.");
    const { el } = fields[0];
    const form = el.form;
    const searchRegion = el.closest("[role=search], search");
    const submitters = form ? Array.from(form.elements).filter(button => visible(button) &&
      button.type === "submit" && !button.matches(":disabled") && !riskyWords.test(label(button)) &&
      !["formaction", "formmethod", "formtarget"].some(attribute => button.hasAttribute(attribute))) :
      controls.filter(item => searchRegion?.contains(item.el) && item.el.matches("button, [role=button]") &&
        searchWords.test(item.name) && !riskyWords.test(item.name)).map(item => item.el);
    const named = submitters.filter(button => searchWords.test(label(button)));
    const submitter = named.length === 1 ? named[0] : submitters.length === 1 ? submitters[0] : undefined;
    if (form ? !safeSearchForm(form) : !submitter) {
      return done("stop", "I found a search box, but couldn’t identify how to submit the search.");
    }
    if (!submitter && submitters.length > 1) return done("stop", "This search box has several submit buttons. Choose one directly.");
    const prototype = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.scrollIntoView({ block: "nearest" });
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(el, request.target);
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    if (el.value !== request.target || !el.isConnected || (form && !safeSearchForm(form)) ||
      (submitter && !submitter.isConnected)) {
      return done("stop", "The search field changed before I could submit it. Try again.");
    }
    setTimeout(() => {
      if (location.href !== request.page) return;
      if (submitter?.isConnected) submitter.click();
      else if (form?.isConnected) HTMLFormElement.prototype.requestSubmit.call(form);
    }, 0);
    return done("acted", `Searched for “${request.target}”.`);
  }

  let selected;
  if (request.action === "result") {
    if (!request.query) return done("stop", "Search first so I can identify the results you mean.");
    const terms = norm(request.query).split(" ").filter(word => word.length > 1);
    const links = controls.filter(item => item.el.matches("a[href]") && safeControl(item) &&
      main.contains(item.el) && !item.el.closest("header, nav, footer, aside") && item.el.href.split("#")[0] !== location.href.split("#")[0]);
    const results = links.filter(item => {
      const words = new Set(norm(item.name).split(" "));
      return terms.length && terms.filter(term => words.has(term)).length >= Math.ceil(terms.length * 0.6);
    });
    const unique = results.filter((item, index) => results.findIndex(other => other.el.href === item.el.href) === index);
    selected = unique[request.result - 1];
    if (!selected) return done("retry", `I couldn’t identify result ${request.result} for “${request.query}”.`);
  } else if (request.action === "click") {
    const requested = norm(request.target);
    const variants = new Set([requested, requested.replace(/^the | (?:button|link|tab)$/g, "")]);
    const exact = controls.filter(item => variants.has(norm(item.name)));
    const partial = controls.filter(item => Array.from(variants).some(value => value && ` ${norm(item.name)} `.includes(` ${value} `)));
    const matches = exact.length ? exact : partial;
    const unique = matches.filter((item, index) => !item.el.matches("a[href]") ||
      matches.findIndex(other => other.el.href === item.el.href) === index);
    if (unique.length > 1) return done("stop", `Several controls match: ${unique.slice(0, 4).map(item => item.name).join(", ")}.`);
    selected = unique[0];
    if (!selected) return done("retry", `I couldn’t find “${request.target}” on this page.`);
  } else {
    return done("stop", "I couldn’t understand that step.");
  }

  if (!safeControl(selected)) return done("stop", `Please use “${selected.name}” directly on the page.`);
  activate(selected);
  return done("acted", `Opened “${selected.name.slice(0, 100)}”.`);
})
