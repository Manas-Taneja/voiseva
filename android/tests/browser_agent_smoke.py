"""Exercise the APK's exact browser action code against a live, unmodified site."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


SCRIPT = (Path(__file__).resolve().parents[1] / "app/src/main/assets/browser-agent.js").read_text(encoding="utf-8")


def act(page, action, **kwargs):
    request = {"action": action, "page": page.url, **kwargs}
    return page.evaluate(f"{SCRIPT}({json.dumps(request)})")


parser = argparse.ArgumentParser()
parser.add_argument("--channel", help="Optional installed Chromium channel, such as chrome")
args = parser.parse_args()

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=args.channel)
    page = browser.new_page(viewport={"width": 412, "height": 860}, is_mobile=True, has_touch=True)
    page.goto("https://www.gutenberg.org/", wait_until="load", timeout=25_000)
    initial = act(page, "inspect")
    assert initial["state"] == "ready" and "Gutenberg" in initial["title"], initial

    query = "Pride and Prejudice"
    home = page.url
    searched = act(page, "search", target=query, reveal=True)
    if searched["state"] == "revealed":
        page.wait_for_function(f"""previous => {{
            const snapshot = {SCRIPT}({{action: "inspect", page: location.href}});
            return snapshot.signature !== previous;
        }}""", arg=searched["signature"])
        home = page.url
        searched = act(page, "search", target=query)
    assert searched["state"] == "acted", searched
    page.wait_for_url(lambda url: url != home, wait_until="domcontentloaded")
    search_page = page.url
    assert act(page, "inspect")["signature"] != initial["signature"]

    result = act(page, "result", query=query, result=1)
    assert result["state"] == "acted", result
    page.wait_for_url(lambda url: url != search_page, wait_until="domcontentloaded")
    expect(page).to_have_title("Pride and Prejudice by Jane Austen | Project Gutenberg")
    book = page.url

    clicked = act(page, "click", target="Read online")
    assert clicked["state"] == "acted", clicked
    page.wait_for_url(lambda url: url != book, wait_until="domcontentloaded")
    reading = act(page, "read")
    assert reading["state"] == "read" and "Pride and Prejudice" in reading["message"], reading
    print(f"PASS live search, first result, and Read online across four pages: {page.url}")

    page.set_content("""<main><h1>Independent controls</h1>
        <button onclick="this.textContent='Open'; document.querySelector('h1').textContent='Filters'">Show filters</button>
        <button>Help with filters</button><button>Filter help</button>
        <button onclick="document.title='Unexpected'">Confirm payment</button></main>""")
    before = act(page, "inspect")
    assert act(page, "click", target="Show filters")["state"] == "acted"
    expect(page.get_by_role("heading", name="Filters")).to_be_visible()
    assert act(page, "inspect")["signature"] != before["signature"]
    assert act(page, "click", target="help")["state"] == "stop"
    assert act(page, "click", target="Confirm payment")["state"] == "stop"
    assert page.title() != "Unexpected"
    print("PASS generic button click, same-page change, ambiguity, and checkout handoff")
    page.set_content("""<main><div role="search">
        <input aria-label="Search articles">
        <button onclick="document.querySelector('h1').textContent = document.querySelector('input').value">Search</button>
        </div><h1>Articles</h1></main>""")
    assert act(page, "search", target="Library hours")["state"] == "acted"
    expect(page.get_by_role("heading", name="Library hours")).to_be_visible()
    print("PASS same-page search widget without an HTML form")
    browser.close()
