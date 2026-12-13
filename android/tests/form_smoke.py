"""Run the exact WebView command script against both packaged pages in Chromium."""

import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ANDROID = Path(__file__).resolve().parents[1]
ASSETS = ANDROID / "app/src/main/assets"
ASSISTANT = (ASSETS / "form-assistant.js").read_text(encoding="utf-8")


def run(page, action, label, value=None, url=None):
    request = {"action": action, "label": label, "value": value, "page": url or page.url}
    return page.evaluate(f"{ASSISTANT}({json.dumps(request)})")


def assert_highlighted(locator):
    assert locator.evaluate("field => field.getAnimations().length > 0")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 640}, reduced_motion="reduce")
    page.route("https://**/*", lambda route: route.abort())

    page.goto((ANDROID.parent / "site/index.html").as_uri())
    page.get_by_role("link", name="Register/Login").click()
    mobile = page.locator("#mobile")
    assert run(page, "highlight", "mobile number") == "Highlighted Mobile Number."
    assert_highlighted(mobile)
    expect(mobile).to_have_value("")
    assert run(page, "fill", "Mobile Number", "9000000000") == "Filled Mobile Number."
    expect(mobile).to_have_value("9000000000")
    assert run(page, "fill", "Mobile Number", "90000000000").endswith("at most 10 characters.")
    expect(mobile).to_have_value("9000000000")
    assert run(page, "fill", "Captcha", "12345") == "Complete “Enter Captcha” directly on the page."
    expect(page.locator("#captcha")).to_have_value("")
    ors_url = page.url
    print("PASS ORS replica: highlight, fill, length check, CAPTCHA handoff")

    page.goto((ASSETS / "sample-form.html").as_uri())
    attendee = page.get_by_label("Attendee name")
    assert run(page, "highlight", "Attendee name") == "Highlighted Attendee name."
    assert_highlighted(attendee)
    page.evaluate("""() => {
        window.fieldEvents = [];
        for (const type of ["input", "change"]) {
            document.addEventListener(type, event => window.fieldEvents.push([type, event.target.value]));
        }
    }""")
    value = 'Asha Rao = "Workshop attendee"'
    assert run(page, "fill", "Attendee name", value) == "Filled Attendee name."
    expect(attendee).to_have_value(value)
    assert page.evaluate("window.fieldEvents") == [["input", value], ["change", value]]
    assert run(page, "fill", "Email address", "asha@example.com") == "Filled Email address."
    expect(page.get_by_label("Email address")).to_have_value("asha@example.com")
    assert run(page, "fill", "Accessibility needs", "Step-free entry") == "Filled Accessibility needs."
    expect(page.get_by_label("Accessibility needs")).to_have_value("Step-free entry")
    assert run(page, "fill", "Attendee name", "Wrong page", url=ors_url).startswith("The page changed.")
    expect(attendee).to_have_value(value)
    page.locator("form").evaluate("""form => form.insertAdjacentHTML("beforeend",
        '<label>Trainer name <input name="trainer"></label>')""")
    assert run(page, "fill", "name", "Ambiguous").startswith("More than one field matches.")
    expect(attendee).to_have_value(value)
    print("PASS workshop form: highlight, fill, accessible labels, form events, stale URL, ambiguous match")

    browser.close()
