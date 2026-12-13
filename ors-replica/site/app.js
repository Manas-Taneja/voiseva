// Demo replica of the ors.gov.in appointment flow.
// Screens up to the calendar copy the live site (text, order, lists). Screens after Register/Login are approximations.
(() => {
  const D = window.ORS_DATA;
  const panel = document.getElementById("panel");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const DEMO_OTP = "123456";
  const indiaDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "numeric", day: "numeric" });
  const todayInIndia = () => {
    const { year, month, day } = Object.fromEntries(indiaDate.formatToParts(new Date()).map(p => [p.type, Number(p.value)]));
    return new Date(year, month - 1, day);
  };
  const displayDate = date => new Date(date + "T00:00:00").toDateString();
  const available = (day, today, hospital = s.hospital, department = s.department) => {
    const ahead = Math.round((day - today) / 864e5);
    if (ahead < 0 || ahead > 21 || day.getDay() === 0) return false;
    if (["12-25", "1-1", "1-26"].includes(`${day.getMonth() + 1}-${day.getDate()}`)) return false;
    if (/ortho/i.test(department || "") && [1, 2].includes(day.getDay())) return false;
    // Simulated full days vary by hospital. Both the preview and the form use this rule.
    const offset = Array.from(hospital || "").reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5;
    return (day.getDate() + offset) % 5 !== 0;
  };
  function firstDate(today, hospital, department) {
    for (let n = 0; n <= 21; n++) {
      const day = new Date(today);
      day.setDate(today.getDate() + n);
      if (available(day, today, hospital, department)) return day;
    }
  }
  const preview = hospitals => {
    const today = todayInIndia();
    const iso = day => day && [day.getFullYear(), String(day.getMonth()+1).padStart(2,"0"), String(day.getDate()).padStart(2,"0")].join("-");
    return Object.fromEntries(hospitals.map(name => [name, {
      regular: iso(firstDate(today, name, "regular")), ortho: iso(firstDate(today, name, "Orthopedics"))
    }]));
  };

  const blank = () => ({ screen: "hospital", tab: "STATE", state: null, hospital: null, mode: null, type: null, center: null, department: null, clinic: null, date: null, mobile: null, loggedIn: false, patient: null, appt: null, rescheduleFrom: null, month: null, query: "" });
  let s = blank();
  const history = [];
  const go = (screen, patch = {}) => { history.push({ ...s }); s = { ...s, ...patch, screen }; render(); };
  const back = () => { if (history.length) { s = history.pop(); render(); } };
  const restart = () => { history.length = 0; s = blank(); render(); };

  // Left-hand list of steps, as on the live site.
  function renderSteps() {
    const hasCenter = !!D.centers[s.hospital];
    const items = [
      ["sq", "Select State/Hospital", !!s.hospital],
      ["ok", "Select Mode of Appointment", !!s.mode],
      ["ok", "Select Appointment Type", !!s.type],
      ["sq", hasCenter ? "Select Center/Department/Clinic" : "Select Department", !!s.clinic],
      ["cal", "Select Date of Appointment", !!s.date],
      ["ok", "Register/Login", s.loggedIn],
      ["sms", "Get Confirmation SMS", !!s.appt],
    ];
    document.getElementById("steps").innerHTML = items.map(([ic, t, done]) =>
      `<li class="${done ? "done" : ""}"><span class="ic ${ic === "sq" || ic === "cal" || ic === "sms" ? "sq" : ""}">${done ? "✓" : ic === "sq" ? "+" : ic === "cal" ? "▦" : ic === "sms" ? "…" : "✓"}</span>${t}</li>`).join("");
  }

  const actions = (extra = "") => `<div class="actions">${extra}<button class="btn-prev" data-action="back">← Previous</button><button class="btn-again" data-action="restart">⟳ Start Again</button></div>`;
  const hospHead = (label) => `<div class="hosp">${esc(s.hospital)}</div><label class="label">${label}</label>`;
  const navItem = (value, title, small = "") => `<div class="mat-list-item" tabindex="0" role="button" data-pick="${esc(value)}"><span>${esc(title)}${small ? `<small>${esc(small)}</small>` : ""}</span><span class="chev">›</span></div>`;
  const tile = (value, icon = "") => `<div class="list-li" tabindex="0" role="button" data-pick="${esc(value)}">${icon}<span>${esc(value)}</span></div>`;

  const screens = {
    hospital() {
      const tabs = ["STATE", "AIIMS", "DEFENCE(AFMS)"].map(t => `<div class="mat-tab-label ${s.tab === t ? "active" : ""}" role="tab" tabindex="0" data-tab="${t}">${t}</div>`).join("");
      let body;
      if (s.tab === "STATE") body = `<div class="grid">${D.states.map(x => tile(x)).join("")}</div>`;
      else if (s.tab === "AIIMS") body = `<div class="mat-nav-list">${D.aiims.map(x => navItem(x, x)).join("")}</div>`;
      else body = `<div class="mat-nav-list">${D.afms.map(x => navItem(x, x)).join("")}</div><p class="note">For Defence Personnel only</p>`;
      return `<div class="mat-tab-labels" role="tablist" data-destinations="${esc(JSON.stringify({ STATE: D.states, AIIMS: D.aiims, "DEFENCE(AFMS)": D.afms }))}">${tabs}</div>${body}`;
    },
    stateHospitals() {
      const all = D.stateHospitals[s.state] || [`District Hospital, ${s.state}`, `Government Medical College, ${s.state}`];
      const q = s.query.trim().toLowerCase();
      const list = q ? all.filter(h => h.toLowerCase().includes(q)) : all;
      return `<label class="label" data-area="${esc(s.state)}" data-demo-schedule="${esc(JSON.stringify(preview(list.slice(0,300))))}" ${q ? `data-unfiltered="${esc(JSON.stringify(all.slice(0,300)))}"` : ""} data-departments="${esc(JSON.stringify(D.departments))}">Select Hospital</label>
        <input class="search" type="search" placeholder="Type Hospital Name" aria-label="Type Hospital Name" value="${esc(s.query)}" data-role="search">
        <div class="mat-nav-list scroll">${list.slice(0, 300).map(x => navItem(x, x)).join("") || "<p>No hospital found.</p>"}</div>${actions()}`;
    },
    mode() {
      return `${hospHead("Appointment booking")}<p class="sub">Select consultation mode</p>
        <div class="mat-nav-list">${navItem("Appointment", "Appointment", "( For physical consultation with doctors )")}</div>
        <div class="section-title">For existing appointment</div>
        <div class="mat-nav-list">${navItem("Appointment status", "Appointment status")}${navItem("View/Print appointment slip", "View/Print appointment slip")}${navItem("Cancel appointment", "Cancel appointment")}</div>${actions()}`;
    },
    type() {
      return `${hospHead("Select Appointment Type")}<div class="mat-nav-list">
        ${navItem("New Appointment", "New Appointment", "( Don’t have UHID/Registration Number )")}
        ${navItem("Followup Appointment", "Followup Appointment", "( Have UHID/ Registration Number )")}</div>
        <p class="note">NOTE ** Please check your OPD Card for UHID/ Registration Number</p>${actions()}`;
    },
    center() {
      return `${hospHead("Center")}<div class="mat-nav-list">${D.centers[s.hospital].map(x => navItem(x, x)).join("")}</div>${actions()}`;
    },
    department() {
      return `${hospHead("Department")}<div class="mat-tab-labels"><div class="mat-tab-label active">New</div></div>
        <div class="grid">${D.departments.map(x => tile(x, "💊")).join("")}</div>${actions()}`;
    },
    clinic() {
      return `${hospHead("Clinic")}<div class="mat-nav-list">${navItem(s.department, s.department)}</div>${actions()}`;
    },
    calendar() {
      const today = todayInIndia();
      const m = s.month || new Date(today.getFullYear(), today.getMonth(), 1);
      const first = new Date(m.getFullYear(), m.getMonth(), 1);
      const start = new Date(first); start.setDate(1 - first.getDay());
      const holidays = { "12-25": "Christmas Day", "1-1": "New Year", "1-26": "Republic Day" };
      const postOpOnly = /ortho/i.test(s.department || "");
      let rows = "";
      for (let w = 0; w < 6; w++) {
        rows += "<tr>";
        for (let d = 0; d < 7; d++) {
          const day = new Date(start); day.setDate(start.getDate() + w * 7 + d);
          const other = day.getMonth() !== m.getMonth();
          const ahead = Math.round((day - today) / 864e5);
          const key = `${day.getMonth() + 1}-${day.getDate()}`;
          let cls = "", tag = "";
          if (other) cls = "other";
          else if (holidays[key] && ahead >= 0) { cls = "hol"; tag = holidays[key]; }
          else if (day.getDay() === 0 && ahead >= 0) cls = "sunday";
          else if (ahead >= 0 && postOpOnly && (day.getDay() === 1 || day.getDay() === 2)) cls = "nosch";
          else if (ahead < 0) cls = "nosch";
          else if (ahead <= 21) { const full = !available(day, today); cls = full ? "full" : "avail"; tag = full ? "NA" : "Available"; }
          else if (ahead > 21) cls = "nosch";
          const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
          rows += `<td class="${cls}" ${cls === "avail" ? `tabindex="0" role="button" data-date="${iso}" aria-label="${day.toDateString()} available"` : ""}>${tag ? `<span class="tag">${tag}</span>` : ""}${day.getDate()}</td>`;
        }
        rows += "</tr>";
      }
      const title = m.toLocaleString("en-US", { month: "long", year: "numeric" });
      const next = firstDate(today, s.hospital, s.department);
      const nextLabel = next?.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long" });
      return `${hospHead("Calander")}
        ${nextLabel ? `<p class="sub" data-role="next-available">Next available: ${esc(nextLabel)}</p>` : ""}
        <div class="legend"><span class="avail">Available</span><span class="full">All slots are full</span><span class="hol">Holiday</span><span class="notopen">Slots not opened yet</span><span class="nosch">Not a scheduled Day</span></div>
        <div class="cal-head"><h2>${title}</h2><div class="cal-nav"><button class="today" data-action="month0">today</button><button data-action="month-1" aria-label="prev">‹</button><button data-action="month1" aria-label="next">›</button></div></div>
        <table class="cal"><thead><tr>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<th>${d}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>${s.rescheduleFrom ? `<div class="actions"><button class="btn-prev" data-action="keep">Keep original appointment</button></div>` : actions()}`;
    },
    login() {
      const code = (s.captcha ||= String(Math.floor(10000 + Math.random() * 89999)));
      return `<label class="label">Register/Login</label>
        <form class="form" data-form="login" autocomplete="off">
          <div class="field full"><label for="mobile">Mobile Number <span class="req">*</span></label><input id="mobile" name="mobile" inputmode="tel" autocomplete="tel" placeholder="Enter Mobile Number"></div>
          <div class="field full"><label for="captcha">Enter Captcha <span class="req">*</span></label><div class="captcha"><span class="code">${code}</span><input id="captcha" name="captcha" maxlength="5" inputmode="numeric" placeholder="Enter Captcha"></div></div>
          <div class="error full" data-role="error"></div>
          <div class="full"><button class="btn-primary" type="submit">Get OTP</button></div>
        </form>${actions()}`;
    },
    otp() {
      return `<label class="label">Verify OTP</label><p class="sub">OTP sent to ******${esc(String(s.mobile).slice(-4))}. Demo OTP: ${DEMO_OTP}</p>
        <form class="form" data-form="otp" autocomplete="off">
          <div class="field full"><label for="otp">Enter OTP <span class="req">*</span></label><input id="otp" name="otp" inputmode="numeric" maxlength="6" placeholder="Enter OTP"></div>
          <div class="error full" data-role="error"></div>
          <div class="full"><button class="btn-primary" type="submit">Verify</button></div>
        </form>${actions()}`;
    },
    patient() {
      const states = D.states.map(x => `<option>${esc(x)}</option>`).join("");
      return `${hospHead("Patient Registration Details")}
        <form class="form" data-form="patient" autocomplete="off">
          <div class="field full"><label for="pname">Patient Name <span class="req">*</span></label><input id="pname" name="name" placeholder="Patient Name"></div>
          <div class="field"><label>Gender <span class="req">*</span></label><div class="radio-row">
            <label><input type="radio" name="gender" value="Male"> Male</label><label><input type="radio" name="gender" value="Female"> Female</label><label><input type="radio" name="gender" value="Transgender"> Transgender</label></div></div>
          <div class="field"><label for="age">Age (Years) <span class="req">*</span></label><input id="age" name="age" inputmode="numeric" maxlength="3" placeholder="Age"></div>
          <div class="field"><label for="relation">Relation <span class="req">*</span></label><select id="relation" name="relation"><option value="">Select</option><option>Father</option><option>Mother</option><option>Husband</option><option>Guardian</option></select></div>
          <div class="field"><label for="relname">Father/Husband/Guardian Name <span class="req">*</span></label><input id="relname" name="relativeName" placeholder="Name"></div>
          <div class="field"><label for="pmobile">Mobile Number</label><input id="pmobile" name="mobile" value="${esc(s.mobile || "")}" readonly></div>
          <div class="field"><label for="aadhaar">Aadhaar Number (optional)</label><input id="aadhaar" name="aadhaar" inputmode="numeric" maxlength="12" placeholder="Aadhaar Number"></div>
          <div class="field full"><label for="address">Address <span class="req">*</span></label><textarea id="address" name="address" placeholder="House No., Street, Locality"></textarea></div>
          <div class="field"><label for="pstate">State <span class="req">*</span></label><select id="pstate" name="state"><option value="">Select State</option>${states}</select></div>
          <div class="field"><label for="district">District <span class="req">*</span></label><input id="district" name="district" placeholder="District"></div>
          <div class="error full" data-role="error"></div>
          <div class="full"><button class="btn-primary" type="submit">Submit</button></div>
        </form>${actions()}`;
    },
    confirm() {
      const p = s.patient;
      const rows = [["Hospital", s.hospital], s.center && ["Center", s.center], ["Department", s.department], ["Date", displayDate(s.date)],
        ["Patient", p.name], ["Gender / Age", `${p.gender} / ${p.age}`], [p.relation, p.relativeName], ["Mobile", p.mobile], ["Address", `${p.address}, ${p.district}, ${p.state}`]].filter(Boolean);
      return `${hospHead("Confirm Appointment")}<table class="summary">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
        <button class="btn-primary" data-action="book">Confirm Appointment</button>${s.rescheduleFrom ? `<div class="actions"><button class="btn-prev" data-action="keep">Keep original appointment</button></div>` : actions()}`;
    },
    slip() {
      return `${hospHead("Appointment Confirmed")}<div class="slip"><div>Appointment ID</div><div class="num" data-role="appt">${esc(s.appt)}</div>
        <div>${esc(s.department)} · ${esc(displayDate(s.date))}</div><p>A confirmation SMS would be sent to ******${esc(String(s.mobile).slice(-4))} (demo: nothing is sent).</p></div>
        <div class="actions receipt-actions"><button class="btn-again" data-action="reschedule">Reschedule appointment</button>
        <button class="btn-prev" data-action="cancel">Cancel appointment</button>
        <button class="btn-again" data-action="restart">⟳ Book another appointment</button></div>`;
    },
    cancel() {
      return `${hospHead("Cancel this appointment?")}<p class="sub">Appointment ${esc(s.appt)} · ${esc(displayDate(s.date))}</p>
        <div class="actions"><button class="btn-prev" data-action="keep">Keep appointment</button>
        <button class="btn-primary" data-action="cancel-confirm">Yes, cancel appointment</button></div>`;
    },
    cancelled() {
      return `${hospHead("Appointment cancelled")}<p class="sub">Your demo appointment is cancelled.</p>
        <div class="actions"><button class="btn-again" data-action="restart">Book another appointment</button></div>`;
    },
  };

  function render() {
    renderSteps();
    panel.innerHTML = screens[s.screen]();
    panel.dataset.screen = s.screen;
    if (s.screen === "patient" && s.patient) {
      const controls = panel.querySelector("form").elements;
      for (const [name, value] of Object.entries(s.patient)) {
        const control = controls.namedItem(name);
        if (control && !control.readOnly) control.value = value;
      }
    }
    const search = panel.querySelector("[data-role=search]");
    if (search && document.activeElement !== search && s.query) { search.focus(); search.setSelectionRange(s.query.length, s.query.length); }
  }

  function pick(value) {
    switch (s.screen) {
      case "hospital":
        if (s.tab === "STATE") return go("stateHospitals", { state: value, query: "" });
        return go("mode", { hospital: value, state: s.tab === "AIIMS" ? null : s.state });
      case "stateHospitals": return go("mode", { hospital: value });
      case "mode":
        if (value !== "Appointment") return showDialog("This demo replica only books new appointments.");
        return go("type", { mode: value });
      case "type": return go(D.centers[s.hospital] ? "center" : "department", { type: value });
      case "center": return go("department", { center: value });
      case "department":
        go("clinic", { department: value });
        if (/ortho/i.test(value)) showDialog("Only post operative cases will be seen on Mondays & Tuesdays , so please choose appropriate date !");
        return;
      case "clinic": return go("calendar", { clinic: value, month: null });
    }
  }

  function showDialog(text) {
    document.getElementById("dialog-text").textContent = text;
    document.getElementById("dialog").hidden = false;
    document.getElementById("dialog-ok").focus();
  }
  document.getElementById("dialog-ok").addEventListener("click", () => { document.getElementById("dialog").hidden = true; });

  function formError(form, msg) { form.querySelector("[data-role=error]").textContent = msg; return false; }

  function submit(form) {
    const f = Object.fromEntries(new FormData(form));
    if (form.dataset.form === "login") {
      f.mobile = (f.mobile || "").replace(/[०-९]/g, c => c.charCodeAt(0) - 0x966)
        .replace(/[\s().-]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, "");
      if (!/^[6-9]\d{9}$/.test(f.mobile || "")) return formError(form, "Enter 10 digits starting with 6, 7, 8 or 9.");
      if (f.captcha !== s.captcha) return formError(form, "Invalid captcha. Please try again.");
      return go("otp", { mobile: f.mobile, captcha: null });
    }
    if (form.dataset.form === "otp") {
      if (f.otp !== DEMO_OTP) return formError(form, "Invalid OTP.");
      return go(s.date ? "patient" : "hospital", { loggedIn: true });
    }
    if (form.dataset.form === "patient") {
      const missing = ["name", "gender", "age", "relation", "relativeName", "address", "state", "district"].filter(k => !String(f[k] || "").trim());
      if (missing.length) return formError(form, "Please fill all mandatory fields.");
      if (!(+f.age > 0 && +f.age < 121)) return formError(form, "Please enter a valid age.");
      if (f.aadhaar && !/^\d{12}$/.test(f.aadhaar)) return formError(form, "Aadhaar number must be 12 digits.");
      s.patient = { ...f, mobile: s.mobile };
      return go("confirm");
    }
  }

  panel.addEventListener("click", e => {
    const t = e.target.closest("[data-pick],[data-tab],[data-date],[data-action]");
    if (!t) return;
    if (t.dataset.pick) pick(t.dataset.pick);
    else if (t.dataset.tab) { s.tab = t.dataset.tab; render(); }
    else if (t.dataset.date && available(new Date(t.dataset.date + "T00:00:00"), todayInIndia())) {
      go(s.rescheduleFrom ? "confirm" : s.loggedIn ? "patient" : "login", { date: t.dataset.date });
    }
    else act(t.dataset.action);
  });
  panel.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("[role=button],[role=tab]")) { e.preventDefault(); e.target.click(); } });
  panel.addEventListener("input", e => { if (e.target.dataset.role === "search") { s.query = e.target.value; render(); } });
  panel.addEventListener("submit", e => { e.preventDefault(); submit(e.target); });
  document.querySelector("header").addEventListener("click", e => { const t = e.target.closest("[data-action]"); if (t) { e.preventDefault(); act(t.dataset.action); } });

  function act(a) {
    const today = todayInIndia();
    if (a === "back") back();
    else if (a === "restart") restart();
    else if (a === "login") { if (!s.loggedIn) go("login"); }
    else if (a === "month0") { s.month = null; render(); }
    else if (a === "month1" || a === "month-1") { const m = s.month || new Date(today.getFullYear(), today.getMonth(), 1); s.month = new Date(m.getFullYear(), m.getMonth() + (a === "month1" ? 1 : -1), 1); render(); }
    else if (a === "book" && s.screen === "confirm") {
      if (!available(new Date(s.date + "T00:00:00"), today)) {
        go("calendar", { date: null });
        return showDialog("That day is no longer available. Choose another date.");
      }
      go("slip", { appt: s.appt || "ORS" + today.getFullYear() + String(Math.floor(1e7 + Math.random() * 9e7)), rescheduleFrom: null });
      history.length = 0;
    } else if (a === "reschedule" && s.screen === "slip") {
      go("calendar", { rescheduleFrom: s.date, month: null });
    } else if (a === "cancel" && s.screen === "slip") {
      go("cancel");
    } else if (a === "keep" && s.appt) {
      go("slip", { date: s.rescheduleFrom || s.date, rescheduleFrom: null });
      history.length = 0;
    } else if (a === "cancel-confirm" && s.screen === "cancel") {
      go("cancelled", { appt: null, date: null, patient: null, mobile: null });
      history.length = 0;
    }
  }

  render();
})();
