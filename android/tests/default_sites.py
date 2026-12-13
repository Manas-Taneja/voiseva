"""Opt-in public search checks. Uses a Groq key, no account logins or orders."""
import argparse
import json
import os
import re
import subprocess
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "android/app/src/main/assets"
BRIDGE = (ASSETS / "model-browser.js").read_text(encoding="utf8")
TODAY = date.today()
CASES = {
    "flight": ("https://www.air.irctc.co.in/", "Find a flight from Bombay to Delhi in two days"),
    "train": ("https://www.irctc.co.in/nget/train-search", "Find a train from Mumbai Central to New Delhi tomorrow"),
    "bus": ("https://www.bus.irctc.co.in/home", "Find a bus from Mumbai to Pune tomorrow"),
    "hospital": ("https://ors.gov.in/orsportal/selectAppointment",
                 "Show the Medicine calendar for a new appointment at AIIMS New Delhi Main Hospital"),
}


def plan(service, goal):
    template = json.loads((ROOT / "planner/service-request.json").read_text())
    request = dict(service=service, goal=goal, today=TODAY.isoformat())
    template["messages"].append(dict(role="user", content=json.dumps(request)))
    args = ["node"]
    if not os.environ.get("GROQ_API_KEY"):
        args.append("--env-file=.env")
    args.extend(["--input-type=module", "-e", """
        import fs from 'node:fs';
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST', body: fs.readFileSync(0), signal: AbortSignal.timeout(25000),
          headers: {Authorization: 'Bearer ' + process.env.GROQ_API_KEY, 'Content-Type':'application/json'}
        });
        if (!res.ok) throw Error('Groq HTTP ' + res.status);
        const choice = (await res.json()).choices[0];
        if (choice.finish_reason !== 'stop') throw Error('Incomplete plan');
        console.log(choice.message.content);
    """])
    route = json.loads(subprocess.check_output(args, input=json.dumps(template).encode(), cwd=ROOT))
    assert not route["question"], route
    if service != "hospital":
        days = {"flight": 2, "train": 1, "bus": 1}[service]
        assert route["date"] == (TODAY + timedelta(days=days)).isoformat(), route
    return dict(route, service=service)


def local_plan(service, goal):
    classes = ROOT / "android/app/build/tmp/kotlin-classes/debug"
    libs = ROOT / "android/.gradle-user-home"
    stdlib = os.getenv("KOTLIN_STDLIB") or next(libs.glob("gradle-*/lib/kotlin-stdlib-*.jar"))
    cp = os.pathsep.join(map(str, (classes, stdlib)))
    output = subprocess.check_output(["java", "-cp", cp, str(Path(__file__).with_name("LocalPlan.java")),
                                      goal, TODAY.isoformat()], text=True)
    route = dict(line.split("=", 1) for line in output.splitlines())
    assert route["service"] == service
    return route


def run(browser, service, local=False):
    url, goal = CASES[service]
    route = local_plan(service, goal) if local else plan(service, goal)
    if local:
        assert route.pop("url") == url
    print("Sample request parsed", route, flush=True)
    page = browser.new_page(viewport={"width": 369, "height": 540}, is_mobile=True, has_touch=True,
                            user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
    page.goto(url, wait_until="domcontentloaded", timeout=30000)
    if service == "train":
        page.locator("input#origin:visible").wait_for(timeout=20000)
    page.wait_for_timeout(3200)

    def act(action, **kwargs):
        args = dict(page=page.url, action=action, **kwargs)
        return page.evaluate(f"{BRIDGE}({json.dumps(args)})")

    last, side = "", "from"
    for _ in range(18):
        snapshot = act("inspect")
        controls = snapshot["page"]["controls"]
        if not last:
            labels = {c["label"].lower() for c in controls}
            expected = {"flight": "search flights", "bus": "search buses", "train": "search trains", "hospital": "aiims"}
            assert expected[service] in labels, labels
            if service == "flight":
                assert any(c.get("purpose") == "Origin" for c in controls)
        step = act("serviceStep", route=route, side=side, last=last, today=TODAY.isoformat())
        if not step:
            raise AssertionError([c["label"][:50] for c in controls][:32])
        if step["action"] == "done":
            assert service == "hospital" and "slots" in snapshot["page"]["text"].lower()
            print("PASS hospital calendar", flush=True)
            return
        if service == "train" and step["action"] == "ask":
            question = step["message"]
            answer = "MMCT" if " - MMCT" in question else "NDLS"
            assert f" - {answer}" in question and f"User answered: {answer}" not in goal, question
            print(question, "Answer:", answer, flush=True)
            goal += f"\nAgent asked: {question}\nUser answered: {answer}"
            route[step["stationField"]] = answer
            last = ""
            continue
        assert step["action"] in ("click", "fill"), step
        label = next(c["label"] for c in controls if c["id"] == step["target"])
        if service == "train" and label == "Search Trains":
            assert " - MMCT" in page.locator("input#origin:visible").input_value()
            assert " - NDLS" in page.locator("input#destination:visible").input_value()
            assert page.locator("input#jDate:visible").input_value() == (TODAY + timedelta(days=1)).strftime("%d/%m/%Y")
        print(service, step["action"], label[:45], flush=True)
        result = act(**step, fingerprint=snapshot["fingerprint"])
        if result["state"] == "stale":
            page.wait_for_timeout(300)
            continue
        if result["state"] == "tap":
            page.touchscreen.tap(result["x"] * 369, result["y"] * 540)
        else:
            assert result["state"] == "actions", result
        last = step["value"] or label
        if label in ("From", "To"):
            side = label.lower()
        page.wait_for_timeout(1100)
        if label.lower() in ("search flights", "search trains", "search buses"):
            page.wait_for_url(lambda current: urlparse(current).path != urlparse(url).path, timeout=15000)
            if service in ("flight", "bus"):
                print(page.url[:180], flush=True)
                if service == "bus":
                    card = page.locator(".search-result-card:visible").first
                    card.get_by_text(re.compile(r"^select seats?$", re.I)).first.wait_for(timeout=35000)
                    assert "₹" in card.inner_text()
                    print("First listed bus", card.inner_text().splitlines()[0], flush=True)
                else:
                    page.get_by_text(re.compile("view prices", re.I)).first.wait_for(timeout=35000)
            else:
                page.wait_for_timeout(3200)
            if service in ("flight", "bus"):
                assert act("inspect")["page"]["hasTravelResults"]
            body = page.locator("body").inner_text().lower()
            print(service, page.url[:120], body[:125], flush=True)
            if service == "flight":
                assert urlparse(page.url).hostname == "www.air.irctc.co.in"
                query = parse_qs(urlparse(page.url).query)
                assert query["origin"] == ["BOM"] and query["destination"] == ["DEL"]
                assert query["flight_depart_date"] == [route["date"]]
                assert "bom" in body and "del" in body
            elif service == "train":
                assert urlparse(page.url).hostname == "www.irctc.co.in"
                assert urlparse(page.url).path == "/nget/booking/train-list"
                assert "mumbai central to new delhi" in body
                assert (TODAY + timedelta(days=1)).strftime("%d %b").lower() in body
                train = page.get_by_text(re.compile(r"\(\d{5}\)")).first
                train.wait_for(state="visible", timeout=10000)
                print("First listed train", train.inner_text()[:70], flush=True)
            else:
                assert urlparse(page.url).hostname == "www.bus.irctc.co.in"
                query = parse_qs(urlparse(page.url).query)
                assert query["originCity"] == [route["origin"]] and query["destinationCity"] == [route["destination"]]
                assert query["originCityCode"][0].isdigit() and query["destinationCityCode"][0].isdigit()
                assert query["departDate"] == [date.fromisoformat(route["date"]).strftime("%d-%m-%Y")]
            print("PASS", service, flush=True)
            return
    raise AssertionError("Action limit reached")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("service", choices=CASES)
    parser.add_argument("--local", action="store_true", help="Use compiled Android search parser without Groq")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        run(playwright.chromium.launch(channel="chrome"), args.service, args.local)
