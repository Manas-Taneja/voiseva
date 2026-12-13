(request => {
  if (request.page !== location.href) return { state: "stale" };
  const clean = value => String(value ?? "").replace(/\s+/g, " ").trim()
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/\+?\d[\d -]{7,}\d/g, value => value.replace(/\D/g, "").length >= 10 ? "[number]" : value);
  const visible = el => {
    const rect = el.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2 &&
      !el.closest("[hidden], [inert], [aria-hidden=true]") &&
      getComputedStyle(el).visibility === "visible" && getComputedStyle(el).opacity !== "0";
  };
  const label = el => clean([
    el.getAttribute("aria-label"),
    el.getAttribute("aria-labelledby")?.split(/\s+/).map(id => document.getElementById(id)?.textContent).join(" "),
    ...Array.from(el.labels || [], item => item.innerText),
    el.placeholder,
    el.title,
    el.matches("input[type=submit], input[type=button]") ? el.value : "",
    el.innerText,
    el.querySelector("img[alt]")?.alt,
    el.getAttribute("data-date"),
    el.name,
  ].find(value => clean(value)) || "").slice(0, 160);
  const sensitive = /\b(password|passcode|one.time|otp|cvv|cvc|captcha|cardholder|card number|aadhaar|passport|security code)\b|पासवर्ड|कैप्चा/i;
  const finalAction = /\b(pay|payment|purchase|buy|place order|book now|confirm booking|reserve|delete|remove|send|publish|unsubscribe|cancel booking|checkout|download|sign in|log in|sign out|log out|register|verify)\b|भुगतान|खरीद|बुक करें/i;
  const transactionalPage = Array.from(document.querySelectorAll("input, textarea")).some(el => visible(el) &&
    !el.matches("input[type=hidden], input[type=checkbox], input[type=radio], input[type=button], input[type=submit]") &&
    (el.type === "password" || sensitive.test(label(el)) || /^(?:cc-|one-time-code|current-password|new-password)/.test(el.autocomplete || "")));
  if (transactionalPage) return { state: "private", message: "This page has a password, verification, identity, or payment field. Continue directly on the page." };

  const viewport = el => {
    const rect = el.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
  };
  const selector = [
    "a[href]", "button", "input", "textarea", "select", "summary", "[role=button]",
    "[role=link]", "[role=tab]", "[role=option]", "[role=menuitem]", "[role=combobox]",
    "[role=radio]", "[role=checkbox]", "[role=gridcell]", "[tabindex]:not([tabindex='-1'])",
    "[contenteditable=true]", "[onclick]", "[data-date]", "label[for]",
  ].join(",");
  const controls = Array.from(document.querySelectorAll(selector))
    .filter(el => visible(el) && !el.matches(":disabled, [aria-disabled=true], input[type=hidden]"))
    .map(el => ({ el, name: label(el), onScreen: viewport(el) }))
    .filter(({ el, name }) => (name || el === document.activeElement) &&
      !sensitive.test(name) &&
      !el.matches("input[type=password],input[type=file],input[type=image]"))
    .sort((a, b) => Number(b.onScreen) - Number(a.onScreen))
    .slice(0, 145)
    .map(({ el, name, onScreen }, index) => {
      const editable = el.matches("textarea, input:not([type]), input[type=text], input[type=search], input[type=number], input[type=date], input[type=month], input[type=time], [contenteditable=true]") &&
        !el.readOnly;
      const kind = el instanceof HTMLSelectElement ? "select" : editable ? "input" : el.getAttribute("role") || el.tagName.toLowerCase();
      const item = { id: String(index + 1), label: name || "Focused field", kind, onScreen };
      const displayed = clean(el.innerText).slice(0, 120);
      if (!editable && displayed && displayed !== name) item.displayed = displayed;
      if (editable) item.fieldType = el.type || "text";
      if (document.activeElement === el) item.focused = true;
      if (el.hasAttribute("aria-expanded")) item.expanded = el.getAttribute("aria-expanded") === "true";
      if (el.hasAttribute("aria-selected")) item.selected = el.getAttribute("aria-selected") === "true";
      if (el.hasAttribute("aria-checked")) item.checked = el.getAttribute("aria-checked") === "true";
      if (editable) item.filled = Boolean(el.value || (el.isContentEditable && el.textContent));
      if (el.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) item.date = el.value;
      if (kind === "select") item.options = Array.from(el.options).filter(option => !option.disabled)
        .slice(0, 80).map(option => clean(option.text).slice(0, 85));
      return { el, item, editable };
    });

  let hash = 0;
  const controlData = JSON.stringify(controls.map(control => control.item));
  for (const ch of location.href + "|" + scrollY + "|" + controlData) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const fingerprint = String(hash);

  if (request.action === "inspect") {
    const main = document.querySelector("main, [role=main]") || document.body;
    return {
      state: "ready",
      fingerprint,
      page: {
        host: location.hostname,
        title: clean(document.title).slice(0, 150),
        headings: Array.from(main.querySelectorAll("h1,h2,h3,[role=heading]")).filter(visible)
          .slice(0, 16).map(el => label(el)),
        text: clean(main.innerText).slice(0, 2200),
        controls: controls.map(control => control.item),
      },
    };
  }
  if (request.fingerprint !== fingerprint) return { state: "stale" };
  if (request.action === "scroll") {
    if (!["up", "down"].includes(request.value)) return { state: "blocked", message: "Invalid scrolling direction." };
    const before = scrollY;
    window.scrollBy(0, innerHeight * (request.value === "up" ? -0.8 : 0.8));
    return { state: "actions", message: scrollY !== before ? `Scrolled ${request.value}.` : "Reached the edge of the page." };
  }
  const target = controls.find(control => control.item.id === request.target);
  if (!target) return { state: "stale" };
  const { el, item, editable } = target;
  if (finalAction.test(item.label)) {
    return { state: "blocked", message: `Please use “${item.label}” directly on the site.` };
  }

  if (request.action === "fill" && editable && typeof request.value === "string" && request.value.length <= 300) {
    el.scrollIntoView({ block: "nearest" });
    el.focus({ preventScroll: true });
    if (el.isContentEditable) el.textContent = request.value;
    else {
      const prototype = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(el, request.value);
      if (el.value !== request.value) return { state: "blocked", message: "The field rejected that value." };
    }
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (["date", "month", "time"].includes(el.type)) el.dispatchEvent(new Event("change", { bubbles: true }));
    return { state: "actions", message: `Filled “${item.label}”.` };
  }
  if (request.action === "select" && el instanceof HTMLSelectElement) {
    const option = Array.from(el.options).find(choice => !choice.disabled && clean(choice.text) === request.value);
    if (!option) return { state: "stale" };
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, option.value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { state: "actions", message: `Selected “${request.value}” in “${item.label}”.` };
  }
  if (request.action !== "click") return { state: "blocked", message: "The control doesn’t support that action." };
  const link = el.closest("a[href]");
  if (link && (!link.href.startsWith("https://") || link.hasAttribute("download"))) {
    return { state: "blocked", message: "Open this link directly on the site." };
  }
  if (el.form && el.type === "submit" && !/\b(search|find|filter|show results|view results)\b|खोज/i.test(item.label)) {
    return { state: "blocked", message: "Submit this form directly on the site." };
  }
  el.scrollIntoView({ block: "nearest" });
  setTimeout(() => {
    if (location.href !== request.page || !el.isConnected) return;
    const old = link?.getAttribute("target");
    if (old) link.setAttribute("target", "_self");
    try { el.click(); }
    finally { if (old) link.setAttribute("target", old); }
  }, 0);
  return { state: "actions", message: `Clicked “${item.label}”.` };
})
