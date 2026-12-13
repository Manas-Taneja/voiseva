(command => {
  if (location.href !== command.page) return "The page changed. Run the command again.";

  const normalize = text => text?.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ") ?? "";
  const labelsFor = field => [
    field.getAttribute("aria-labelledby")?.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? "").join(" "),
    field.getAttribute("aria-label"),
    ...Array.from(field.labels ?? [], label => label.innerText),
    field.placeholder,
    field.name,
    field.id,
  ].map(label => label?.replace(/\s*\*\s*$/, "").trim()).filter(Boolean);

  const editableTypes = new Set(["text", "search", "email", "tel", "url", "number", "date", "time"]);
  const fields = Array.from(document.querySelectorAll("input, textarea")).filter(field => {
    const style = getComputedStyle(field);
    return (!("type" in field) || field.type === "textarea" || editableTypes.has(field.type)) &&
      !field.matches(":disabled") && !field.readOnly &&
      !field.closest("[inert], [aria-hidden='true']") &&
      field.getClientRects().length > 0 && style.visibility === "visible";
  }).map(field => ({ field, labels: labelsFor(field) }));

  const query = normalize(command.label);
  const exact = fields.filter(entry => entry.labels.some(label => normalize(label) === query));
  const matches = exact.length ? exact : fields.filter(entry => entry.labels.some(label => normalize(label).includes(query)));
  if (!matches.length) return `No visible editable field matches “${command.label}”.`;
  if (matches.length > 1) {
    const names = matches.slice(0, 5).map(({ labels }) => labels[0]).join(", ");
    return `More than one field matches. Try a full label: ${names}.`;
  }

  const { field, labels } = matches[0];
  const name = labels[0];
  if (command.action === "fill") {
    const sensitive = /\b(otp|one[ -]time(?:[ -](?:code|password))?|password|captcha|cvv|cvc|card number|security code|pin)\b/i;
    const autocomplete = field.autocomplete.split(/\s+/);
    if (labels.some(label => sensitive.test(label)) ||
      autocomplete.some(token => token === "one-time-code" || token.endsWith("-password") || token.startsWith("cc-"))) {
      return `Complete “${name}” directly on the page.`;
    }

    if (field.maxLength >= 0 && command.value.length > field.maxLength) {
      return `${name} accepts at most ${field.maxLength} characters.`;
    }
    const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setValue = Object.getOwnPropertyDescriptor(prototype, "value").set;
    const previous = field.value;
    setValue.call(field, command.value);
    if (field.value !== command.value) {
      setValue.call(field, previous);
      return `${name} does not accept that format.`;
    }
    field.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }

  if (field.isConnected) {
    field.scrollIntoView({ block: "center", behavior: "smooth" });
    field.animate(
      [{ outline: "3px solid #216a51", outlineOffset: "3px" }, { outline: "3px solid #216a51", outlineOffset: "3px" }],
      { duration: 3000 },
    );
  }
  return command.action === "fill" ? `Filled ${name}.` : `Highlighted ${name}.`;
})
