"""Drive the exact APK page bridge with simulated model actions on a flight form."""

import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


SCRIPT = (Path(__file__).resolve().parents[1] / "app/src/main/assets/model-browser.js").read_text(encoding="utf-8")
PAGE = """<!doctype html><title>Flight finder</title><main><h1>Book a flight</h1>
<form onsubmit="event.preventDefault(); document.querySelector('h1').textContent =
  document.querySelector('#origin').textContent + ' to ' + document.querySelector('#destination').textContent">
<button type="button" id="origin" aria-label="From">From</button>
<button type="button" id="destination" aria-label="To">To</button>
<div id="picker" hidden><input aria-label="Airport name"><div id="choices"></div></div>
<label>Departure date <input type="date"></label>
<button type="submit">Search flights</button>
</form></main>
<script>
const picker = document.querySelector('#picker');
const entry = picker.querySelector('input');
const choices = document.querySelector('#choices');
let field;
for (const button of document.querySelectorAll('#origin, #destination')) {
  button.onclick = () => { field = button; picker.hidden = false; entry.value = ''; choices.replaceChildren(); }
}
entry.oninput = () => {
  choices.replaceChildren();
  for (const airport of ['Mumbai (BOM)', 'Delhi (DEL)'].filter(city => city.toLowerCase().includes(entry.value.toLowerCase()))) {
    const result = document.createElement('button');
    result.type = 'button';
    result.setAttribute('role', 'option');
    result.textContent = airport;
    result.onclick = () => { field.textContent = airport; picker.hidden = true; };
    choices.append(result);
  }
};
</script>"""


def evaluate(page, action, **fields):
    args = {"action": action, "page": page.url, **fields}
    return page.evaluate(f"{SCRIPT}({json.dumps(args)})")


def simulate_action(page, action, label, value=""):
    view = evaluate(page, "inspect")
    assert view["state"] == "ready", view
    control = next(item for item in view["page"]["controls"] if item["label"] == label)
    outcome = evaluate(page, action, target=control["id"], value=value, fingerprint=view["fingerprint"])
    assert outcome["state"] == "actions", outcome


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.route("https://flight-fixture.invalid/", lambda route: route.fulfill(status=200, content_type="text/html", body=PAGE))
    page.goto("https://flight-fixture.invalid/")
    assert not page.get_by_role("searchbox").count()
    simulate_action(page, "click", "From")
    expect(page.get_by_label("Airport name")).to_be_visible()
    simulate_action(page, "fill", "Airport name", "Mumbai")
    simulate_action(page, "click", "Mumbai (BOM)")
    expect(page.get_by_role("button", name="From")).to_have_text("Mumbai (BOM)")
    assert evaluate(page, "inspect")["page"]["controls"][0]["displayed"] == "Mumbai (BOM)"
    simulate_action(page, "click", "To")
    expect(page.get_by_label("Airport name")).to_be_visible()
    simulate_action(page, "fill", "Airport name", "Delhi")
    simulate_action(page, "click", "Delhi (DEL)")
    expect(page.get_by_role("button", name="To")).to_have_text("Delhi (DEL)")
    simulate_action(page, "fill", "Departure date", "2027-01-20")
    simulate_action(page, "click", "Search flights")
    expect(page.get_by_role("heading", name="Mumbai (BOM) to Delhi (DEL)")).to_be_visible()

    previous = evaluate(page, "inspect")
    page.locator("form").evaluate('form => form.insertAdjacentHTML("beforeend", "<button>Pay now</button>")')
    assert evaluate(page, "click", target="1", fingerprint=previous["fingerprint"])["state"] == "stale"
    fresh = evaluate(page, "inspect")
    payment = next(x for x in fresh["page"]["controls"] if x["label"] == "Pay now")
    assert evaluate(page, "click", target=payment["id"], fingerprint=fresh["fingerprint"])["state"] == "blocked"
    page.locator("form").evaluate('form => form.insertAdjacentHTML("beforeend", "<input type=password>")')
    assert evaluate(page, "inspect")["state"] == "private"
    browser.close()
    print("PASS flight search without a search box, stale targets, payment handoff, protected fields")
