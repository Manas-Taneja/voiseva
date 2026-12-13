(request => {
  if (request.page !== location.href || !document.body) return { state: "stale" };
  const clean = value => String(value ?? "").replace(/\s+/g, " ").trim()
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/\+?\d[\d -]{7,}\d/g, value => value.replace(/\D/g, "").length >= 10 ? "[number]" : value);
  const visible = el => {
    const rect = el.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2 &&
      !el.closest("[hidden], [inert], [aria-hidden=true]") &&
      getComputedStyle(el).visibility === "visible" && getComputedStyle(el).opacity !== "0";
  };
  const host = location.hostname.replace(/^www\./, "");
  const air = host === "air.irctc.co.in";
  const bus = host === "bus.irctc.co.in";
  const irctcFields = ".ui-autocomplete li.ui-menu-item, #stationFrom, #stationTo, #originDate, #departFrom, #goingTo, #departDate, button[type=submit], .datepicker.rdeparturedate .date-table-right td, .datepicker.rdeparturedate td.date span.act, .ui-datepicker-next, .ui-datepicker-prev";
  const label = el => clean([
    air && el.matches("button.home-btn") && el.innerText.trim() === "Search" ? "Search Flights" : "",
    bus && el.matches("button[type=submit]") && el.innerText.trim() === "Search Bus" ? "Search Buses" : "",
    el.matches(".ui-datepicker-next,.ui-datepicker-prev") ?
      (el.matches(".ui-datepicker-next") ? "Next " : "Previous ") + el.parentElement.innerText : "",
    el.matches("button") && /^(English|हिंदी)$/.test(el.innerText.trim()) ? el.innerText : "",
    el.getAttribute("aria-label"),
    el.querySelector("abbr[aria-label]")?.getAttribute("aria-label"),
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
    ...((air || bus) ? [irctcFields] : []),
    ".ui-datepicker td:not(.ui-datepicker-other-month):not(.ui-state-disabled) a:not(.ui-state-disabled)",
    "a[href]", "button", "input", "textarea", "select", "summary", "[role=button]",
    "[role=link]", "[role=tab]", "[role=option]", "[role=menuitem]", "[role=combobox]",
    "[role=radio]", "[role=checkbox]", "[role=gridcell]", "[tabindex]:not([tabindex='-1'])",
    "[contenteditable=true]", "[onclick]", "[data-date]", "label[for]",
  ].join(",");
  // Frameworks attach click handlers as DOM properties without an onclick attribute.
  const candidates = Array.from(document.querySelectorAll(selector + ",div,span,p,li,td"))
    .filter(el => el.matches(selector) || typeof el.onclick === "function" ||
      (getComputedStyle(el).cursor === "pointer" &&
        (el.matches("li,td") || getComputedStyle(el.parentElement).cursor !== "pointer") &&
        !el.querySelector(selector)))
    .filter(el => !el.matches(":disabled, [aria-disabled=true], input[type=hidden]") && visible(el))
    .filter(el => el.matches(selector) || (!el.closest("a[href],button") && clean(el.innerText).length <= 160));
  const unobscured = el => {
    const r = el.getBoundingClientRect();
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
    const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    const hit = document.elementFromPoint(x, y);
    return !hit || el.contains(hit) || hit.contains(el) || el.control === hit;
  };
  const ranked = candidates
    .map(el => ({ el, name: label(el), onScreen: viewport(el) && unobscured(el) }))
    .filter(({ el, name }) => (name || el === document.activeElement) &&
      !sensitive.test(name) &&
      !el.matches("input[type=password],input[type=file],input[type=image]"))
    .sort((a, b) => Number(b.onScreen) - Number(a.onScreen))
    .slice(0, 90);
  // Keep off-screen form controls available without flooding the planner with footer links.
  const pickerField = ranked.find(({ el, name, onScreen }) => onScreen && el === document.activeElement &&
    el.matches("input,textarea") && /airport|station|city|destination|origin|boarding point|dropping point/i.test(name));
  const calendar = ranked.some(({ el, onScreen }) => onScreen && el.querySelector("abbr[aria-label]"));
  const controls = ranked.filter(({ el, onScreen, name }, index) => onScreen ||
      ((air || bus) && el.matches(irctcFields)) || el.matches(".ui-datepicker td a") || /^Search Trains$/i.test(name) || (!pickerField && !calendar &&
      index < 55 && !el.matches("a[href]") && !el.closest("footer, nav")))
    .map(({ el, name, onScreen }, index) => {
      const editable = el.matches("textarea, input:not([type]), input[type=text], input[type=search], input[type=number], input[type=date], input[type=month], input[type=time], [contenteditable=true]") &&
        !el.readOnly;
      const kind = el instanceof HTMLSelectElement ? "select" : editable ? "input" :
        el.getAttribute("role") || (el.matches("li,td") || typeof el.onclick === "function" && !el.matches("a[href]") ? "button" : el.tagName.toLowerCase());
      const item = { id: String(index + 1), label: name || "Focused field", kind, onScreen };
      const displayed = clean(el.innerText).slice(0, 120);
      if (!editable && displayed && displayed !== name && !el.querySelector("abbr[aria-label]")) item.displayed = displayed;
      if (air && el.id === "stationFrom") item.purpose = "Origin";
      if (air && el.id === "stationTo") item.purpose = "Destination";
      if (editable) item.fieldType = el.type || "text";
      if (document.activeElement === el) item.focused = true;
      if (pickerField && !editable && /^[A-Z]{3} .+,/.test(name)) item.kind = "option";
      if (el.hasAttribute("aria-expanded")) item.expanded = el.getAttribute("aria-expanded") === "true";
      if (el.hasAttribute("aria-selected")) item.selected = el.getAttribute("aria-selected") === "true";
      if (el.hasAttribute("aria-checked")) item.checked = el.getAttribute("aria-checked") === "true";
      if (editable) item.filled = Boolean(el.value || (el.isContentEditable && el.textContent));
      if (editable && /^(from|to)$/i.test(name) && el.value) item.city = clean(el.value).slice(0, 60);
      if (el.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) item.date = el.value;
      if (kind === "select") item.options = Array.from(el.options).filter(option => !option.disabled)
        .slice(0, 80).map(option => clean(option.text).slice(0, 85));
      return { el, item, editable };
    });

  // Airport selectors often show just the current IATA code and city instead of From/To.
  const airport = /^(?:[A-Z]{3}\s+[^,]{2,35}|From\s+Enter Origin|To\s+Enter Destination)$/;
  const routeFields = controls.filter(({ item, el }) => item.kind === "button" && airport.test(item.label) &&
    !el.matches("a[href]") && !el.closest("[role=listbox]"));
  if (routeFields.length === 2) {
    const [from, to] = routeFields;
    const first = from.el.getBoundingClientRect();
    const second = to.el.getBoundingClientRect();
    if (Math.abs(first.top - second.top) < 12 && first.left < second.left) {
      from.item.purpose = "Origin";
      to.item.purpose = "Destination";
    }
  }
  let hash = 0;
  const controlData = JSON.stringify(controls.map(control => control.item));
  for (const ch of location.href + "|" + scrollY + "|" + controlData) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const fingerprint = String(hash);

  if (request.action === "serviceStep") {
    const { origin, destination, date } = request.route;
    const click = control => ({ action: "click", target: control.item.id, value: "", message: control.item.label.slice(0, 50) });
    const pause = message => ({ action: "done", target: "", value: "", message });
    const find = pattern => controls.find(c => pattern.test(c.item.label));
    const match = key => {
      const words = key.toLowerCase().split(/[^a-z0-9]+/).filter(word => word && word !== "new");
      const matches = controls.filter(c => words.length && words.every(w => c.item.label.toLowerCase().split(/[^a-z0-9]+/).includes(w)));
      return matches.length === 1 ? matches[0] : undefined;
    };
    if (request.route.service === "hospital") {
      const { hospital, centre, visit, department } = request.route;
      const text = clean(document.body.innerText);
      if (/cal[ae]nd[ae]r/i.test(text) && /available|slots/i.test(text)) return pause("The appointment calendar is open. Check available dates before continuing.");
      const mainHospital = /\bmain hospital\b/i;
      const facility = match(hospital.replace(mainHospital, ""));
      if (facility && /chevron_right/.test(facility.item.label)) return click(facility);
      const tab = find(/^AIIMS$/i);
      if (tab && /aiims/i.test(hospital) && !request.last) return click(tab);
      const appointment = find(/^Appointment directions_walk/i);
      if (appointment) return click(appointment);
      if (find(/^New Appointment/i)) {
        const type = visit === "new" ? find(/^New Appointment/i) : visit === "followup" ? find(/^Followup Appointment/i) : null;
        return type ? click(type) : { action: "ask", message: "Is this a new appointment or a follow-up?" };
      }
      const exact = controls.find(c => c.item.label.toLowerCase() === department.toLowerCase());
      const next = exact || match(centre) || (mainHospital.test(hospital) && find(/^Main Hospital\b/i)) || match(department);
      return next ? click(next) : null;
    }
    const day = new Date(date + "T12:00:00Z");
    const month = day.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    const fullDate = day.toLocaleString("en-US", { year: "numeric", day: "numeric", month: "long", timeZone: "UTC" });
    const last = request.last;
    const jqueryDate = dateField => {
      const picker = Array.from(document.querySelectorAll(".ui-datepicker")).find(visible);
      if (!picker) return click(dateField);
      const year = picker.querySelector(".ui-datepicker-year")?.innerText;
      const monthName = picker.querySelector(".ui-datepicker-month")?.innerText;
      const months = "January February March April May June July August September October November December".split(" ");
      if (!/^\d{4}$/.test(year) || !months.includes(monthName)) return null;
      const offset = (day.getUTCFullYear() - Number(year)) * 12 + day.getUTCMonth() - months.indexOf(monthName);
      const choice = offset === 0
        ? controls.find(c => c.el.matches(".ui-datepicker td:not(.ui-datepicker-other-month):not(.ui-state-disabled) a:not(.ui-state-disabled)") &&
            c.item.label === String(day.getUTCDate()))
        : controls.find(c => c.el.matches(offset > 0 ? ".ui-datepicker-next" : ".ui-datepicker-prev"));
      return choice ? click(choice) : { action: "ask", message: "That date isn't available. Which date should I try?" };
    };
    if ((air && request.route.service === "flight") || (bus && request.route.service === "bus")) {
      const fields = air ? ["stationFrom", "stationTo"] : ["departFrom", "goingTo"];
      for (const [id, value] of [[fields[0], origin], [fields[1], destination]]) {
        const field = controls.find(c => c.editable && c.el.id === id);
        if (!field) return null;
        // A typed city can look identical to a selected bus stop. Commit the menu choice first.
        const options = controls.filter(c => c.el.matches(".ui-autocomplete li.ui-menu-item") &&
          (air ? c.item.label.includes("(" + value + ")") : c.item.label.toLowerCase() === value.toLowerCase()));
        if (field.el === document.activeElement && options.length === 1) return click(options[0]);
        const selected = air ? field.el.value.endsWith("(" + value + ")") :
          field.el.value.toLowerCase() === value.toLowerCase() && !options.length && field.el !== document.activeElement;
        if (selected) continue;
        if (last === value && field.el === document.activeElement) return pause("Please select the exact location from the suggestions.");
        return { action: "fill", target: field.item.id, value, message: "Looking up " + value };
      }
      const departure = controls.find(c => c.el.id === (air ? "originDate" : "departDate"));
      if (!departure) return null;
      if (departure.el.value !== date.split("-").reverse().join("-")) {
        if (bus) return jqueryDate(departure);
        const picker = departure.el.closest(".date-wrapper")?.querySelector(".datepicker");
        if (!picker || !visible(picker)) return click(departure);
        const monthCell = controls.find(c => picker.contains(c.el) && c.el.matches(".date-table-right td") &&
          c.el.querySelector(".ML-Month")?.textContent.trim() === day.toLocaleString("en-US", { month: "long", timeZone: "UTC" }) &&
          c.el.querySelector("sub")?.textContent.trim() === String(day.getUTCFullYear()));
        if (monthCell && !monthCell.el.closest("tr.active")) return click(monthCell);
        const choice = monthCell && controls.find(c => picker.contains(c.el) && c.el.matches("td.date span.act") &&
          parseInt(c.item.label, 10) === day.getUTCDate());
        return choice ? click(choice) : { action: "ask", message: "That date isn't available. Which date should I try?" };
      }
      const submit = find(air ? /^Search Flights$/ : /^Search Buses$/);
      return submit ? click(submit) : null;
    }
    if (request.route.service === "train") {
      const language = find(/^English$/);
      if (language && /select your preferred language/i.test(document.body.innerText)) return click(language);
      const fill = (field, value) => ({ action: "fill", target: field.item.id, value, message: "Entering " + value });
      for (const [pattern, station] of [[/Enter From station/i, origin], [/Enter To station/i, destination]]) {
        const field = find(pattern);
        if (!field) return null;
        const query = station.trim().toUpperCase();
        const matches = label => {
          const [name, code] = label.toUpperCase().split(/\s+-\s+/);
          return name === query || code?.split(" ")[0] === query;
        };
        if (field.el.value.includes(" - ") && matches(field.el.value)) continue;
        if (field.el.value.trim().toUpperCase() !== query) return fill(field, station);
        const options = controls.filter(c => c.item.kind === "option" && / - [A-Z]+\b/.test(c.item.label));
        const exact = options.filter(c => matches(c.item.label));
        if (exact.length === 1) return click(exact[0]);
        const choices = (exact.length ? exact : options).slice(0, 4).map(c => c.item.label.split(" (")[0]);
        return { action: "ask", stationField: station === origin ? "origin" : "destination",
          message: "Which station in " + station + "? " + choices.join(", ") };
      }
      const dateField = controls.find(c => c.editable && /^DD\/MM\/YYYY/i.test(c.item.label));
      if (!dateField) return null;
      const formatted = date.split("-").reverse().join("/");
      if (dateField.el.value !== formatted) {
        return jqueryDate(dateField);
      }
      const submit = find(/^Search Trains$/i);
      return submit ? click(submit) : null;
    }
    if (request.route.service === "bus") {
      const entry = controls.find(c => c.editable && /enter city or station|search (boarding|dropping) point/i.test(c.item.label));
      const normal = name => name.toLowerCase().split(/,| - | \(/)[0].trim();
      if (entry) {
        const city = request.side === "to" || /dropping/i.test(entry.item.label) ? destination : origin;
        const options = controls.filter(c => !c.editable && normal(c.item.label) === normal(city));
        const option = options.find(c => /all stations|all locations/i.test(c.item.label)) || options[0];
        if (option) return click(option);
        if (last === city) return null;
        return { action: "fill", target: entry.item.id, value: city, message: "Looking up " + city };
      }
      const citySet = (field, city) => controls.some(c =>
        c.item.label === field && c.item.city && normal(c.item.city) === normal(city));
      if (!citySet("From", origin)) {
        const from = find(/^From$/i);
        return from ? click(from) : null;
      }
      if (!citySet("To", destination)) {
        const to = find(/^To$/i);
        return to ? click(to) : null;
      }
      const selected = find(new RegExp("^(?:Date of Journey |[A-Za-z]{3}, )0?" + day.getUTCDate() + " " + month + "\\b"));
      if (!selected) {
        if (day - new Date(request.today + "T12:00:00Z") !== 86400000) return null;
        const tomorrow = find(/^Search for Tomorrow$/i);
        return tomorrow ? click(tomorrow) : null;
      }
      const submit = find(/^Search buses$/i);
      return submit ? click(submit) : null;
    }
    if (calendar) {
      if (last === fullDate) {
        const done = controls.find(c => /^(done|apply|ok)$/i.test(c.item.label) && c.item.onScreen);
        return done ? click(done) : pause("Check the selected date and apply it on this calendar.");
      }
      const choice = controls.find(c => c.item.label === fullDate);
      return choice ? click(choice) : null;
    }
    if (pickerField) {
      const code = /origin|from/i.test(pickerField.name) ? origin :
        /destination|\bto\b/i.test(pickerField.name) ? destination : null;
      if (!code) return null;
      const options = controls.filter(c => c.item.kind === "option" && c.item.label.startsWith(code + " "));
      if (options.length === 1) return click(options[0]);
      const field = controls.find(c => c.el === pickerField.el);
      if (!field || !field.editable || last === code) return null;
      return { action: "fill", target: field.item.id, value: code, message: "Looking up " + code };
    }
    const from = controls.find(c => c.item.purpose === "Origin");
    const to = controls.find(c => c.item.purpose === "Destination");
    if (!from || !to) return null;
    if (!from.item.label.startsWith(origin + " ")) return click(from);
    if (!to.item.label.startsWith(destination + " ")) return click(to);
    const departure = controls.find(c => c.item.kind === "button" && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun),? \d{1,2} [A-Za-z]{3}/.test(c.item.label));
    if (!departure) return null;
    if (!new RegExp("\\b0?" + day.getUTCDate() + " " + month + "\\b").test(departure.item.label)) return click(departure);
    const search = controls.find(c => /^(search|find) flights$/i.test(c.item.label));
    return search ? click(search) : null;
  }
  if (request.action === "inspect") {
    const main = document.querySelector("main, [role=main]") || document.body;
    const panel = pickerField ? `Active picker: ${pickerField.name}. Click the matching option for this field.` :
      calendar ? "Calendar open. Choose the requested full date and apply the selection." : "";
    return {
      state: "ready",
      fingerprint,
      page: {
        host: location.hostname,
        hasTravelResults: (air && location.pathname === "/onewaytrip" && /view prices/i.test(main.innerText)) ||
          (bus && location.pathname === "/search" && /select seats?|view seats?/i.test(main.innerText)),
        title: clean(document.title).slice(0, 150),
        headings: panel ? [] : Array.from(main.querySelectorAll("h1,h2,h3,[role=heading]")).filter(visible)
          .slice(0, 16).map(el => label(el)),
        text: panel || clean(main.innerText).slice(0, 1500),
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
  const languageChoice = location.hostname === "www.irctc.co.in" && item.label === "English" &&
    /select your preferred language/i.test(document.body.innerText);
  if (el.form && el.type === "submit" && !languageChoice && !/\b(search|find|filter|show results|view results)\b|खोज/i.test(item.label)) {
    return { state: "blocked", message: "Submit this form directly on the site." };
  }
  if (el.matches("button") && /^(search buses|search for tomorrow)$/i.test(item.label)) {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (!el.contains(document.elementFromPoint(x, y))) return { state: "stale" };
    return { state: "tap", x: x / innerWidth, y: y / innerHeight, message: "Tap " + item.label };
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
