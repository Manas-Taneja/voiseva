"""Generate realistic speech-recognition transcripts for every VoiSeva field with an LLM.

Reads XAI_API_KEY (or LLM_API_KEY + LLM_BASE_URL) from the environment or ../../.env.
Writes JSON lines to the output file. Usage:
  python3 tools/stress/generate.py out.jsonl --rounds 3 --per 40 --model grok-...
"""
import argparse, json, os, pathlib, random, sys, urllib.request, concurrent.futures as cf

ROOT = pathlib.Path(__file__).resolve().parents[2]

def load_env():
    env = dict(os.environ)
    f = ROOT / ".env"
    if f.exists():
        for line in f.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    return env

ENV = load_env()
KEY = ENV.get("LLM_API_KEY") or ENV.get("XAI_API_KEY")
BASE = ENV.get("LLM_BASE_URL", "https://api.x.ai/v1").rstrip("/")

STYLE = (
    "You simulate the exact text that Google Chrome's Web Speech API (lang hi-IN) returns when Indian users speak. "
    "Chrome writes Hindi in Devanagari, often writes English loanwords in Devanagari (मेल, फीमेल, मॉर्निंग, ऑर्थोपेडिक, अपॉइंटमेंट), "
    "drops or changes nasal marks (हा, हां, हाँ), writes numbers as digits or as words in Devanagari or English, may split numbers "
    "with spaces or commas, sometimes returns Latin-script Hinglish, and adds no punctuation or a trailing danda. "
    "Users come from Bihar, UP, Delhi, Rajasthan, MP, Punjab, Haryana; some are elderly, some are hurried relatives, some add filler "
    "words (अच्छा, जी, हाँ तो, वो, भैया), politeness, or repeat themselves. Vary length, register and dialect a lot. "
    "Do NOT invent impossible answers. Output only JSON."
)

DEPTS = ["General Medicine", "Orthopaedics", "Cardiology", "ENT", "Eye", "Skin", "Paediatrics", "Gynaecology"]
HOSP = {"AIIMS New Delhi": "Delhi", "Safdarjung": "Delhi", "AIIMS Patna": "Bihar", "IGIMS Patna": "Bihar",
        "KGMU Lucknow": "Uttar Pradesh", "SGPGI Lucknow": "Uttar Pradesh"}

def tasks():
    """Each task: (group, field, extra-context, instruction, expect-builder description)."""
    t = []
    t.append(("yes", "age", {"confirming": True},
              "The assistant just read back a value and asked 'सही है?'. The user CONFIRMS it is correct.",
              {"intent": "yes"}))
    t.append(("no", "age", {"confirming": True},
              "The assistant just read back a value and asked 'सही है?'. The user says it is WRONG (no new value, just rejection).",
              {"intent": "no"}))
    t.append(("review-yes", "review", {},
              "The assistant read the whole booking summary and asked 'बुक कर दूँ?'. The user agrees to book.",
              {"intent": "yes"}))
    for g in ["Male", "Female"]:
        t.append((f"gender", "gender", {}, f"Asked the patient's gender. The patient is {g}. The user states it.", {"value": g}))
    for s, hint in [("Morning", "morning / सुबह"), ("Afternoon", "afternoon / दोपहर")]:
        t.append(("slot", "slot", {}, f"Asked 'सुबह या दोपहर?'. The user picks the {hint} slot.", {"value": s}))
    for d, ordinal in [("3 December", "first"), ("5 December", "second"), ("8 December", "third")]:
        t.append(("date", "date", {}, f"The assistant offered dates '3 December, 5 December, या 8 December?'. The user picks {d} "
                  f"(sometimes by the date, sometimes as the {ordinal} option, e.g. 'पहली वाली', 'दूसरा', 'आखिरी वाली').", {"value": d}))
    for dept in DEPTS:
        t.append(("department", "department", {"state": "Delhi"},
                  f"Asked which department/doctor. The user wants {dept}; describe it the way laypeople do (body part, symptom, "
                  f"English name in Devanagari, Hindi word).", {"value": dept}))
    for age in [7, 34, 62, 85]:
        t.append(("age", "age", {}, f"Asked the patient's age. The patient is {age} years old.", {"value": str(age)}))
    t.append(("mobile", "mobile", {}, "Asked for a 10-digit mobile number. The user says the full number in one go. "
              "Include the exact digits you used in expect.", "DIGITS10"))
    t.append(("aadhaar", "aadhaar", {}, "Asked for the last 4 digits of Aadhaar. The user says all 4 digits in one go. "
              "Include the exact digits in expect.", "DIGITS4"))
    t.append(("otp", "otp", {}, "Asked for the 6-digit OTP. The user reads all 6 digits in one go. Include the exact digits in expect.", "DIGITS6"))
    for hosp, state in HOSP.items():
        for dept in random.sample(DEPTS, 2):
            t.append(("location", "location", {},
                      f"First request. The user asks for an OPD appointment at {hosp} ({state}) in the {dept} department, "
                      f"often for a family member, describing the department in lay terms.",
                      {"intent": "location", "values": {"state": state, "hospital": hosp, "department": dept}}))
    t.append(("name", "name", {}, "Asked the patient's name. The user says a realistic Indian name, sometimes with 'नाम ... है'. "
              "Put the bare name exactly as written in the utterance into expect.", "NAME"))
    return t

def call(messages, model, temperature=1.0):
    body = json.dumps({"model": model, "messages": messages, "temperature": temperature,
                       "response_format": {"type": "json_object"}}).encode()
    req = urllib.request.Request(f"{BASE}/chat/completions", data=body, method="POST",
                                 headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(json.loads(r.read())["choices"][0]["message"]["content"])

def run_task(task, per, model):
    group, field, extra, instruction, expect = task
    if isinstance(expect, str):
        shape = ('{"cases":[{"utterance":"...","expect":{"value":"<exact '
                 + ("name" if expect == "NAME" else "digits only") + '>"}}]}')
    else:
        shape = '{"cases":[{"utterance":"..."}]}'
    prompt = (f"{instruction}\nGenerate {per} DIFFERENT transcripts of what Chrome would return. "
              f"Return JSON exactly like {shape}.")
    data = call([{"role": "system", "content": STYLE}, {"role": "user", "content": prompt}], model)
    out = []
    for c in data.get("cases", []):
        u = str(c.get("utterance", "")).strip()
        if not u:
            continue
        e = c.get("expect") if isinstance(expect, str) else expect
        if not e:
            continue
        out.append({"group": group, "field": field, **extra, "utterance": u, "expect": e})
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--rounds", type=int, default=1)
    ap.add_argument("--per", type=int, default=30)
    ap.add_argument("--model", required=True)
    ap.add_argument("--workers", type=int, default=16)
    a = ap.parse_args()
    if not KEY:
        sys.exit("No XAI_API_KEY / LLM_API_KEY found in environment or .env")
    jobs = [t for _ in range(a.rounds) for t in tasks()]
    n = 0
    with open(a.out, "a") as f, cf.ThreadPoolExecutor(a.workers) as ex:
        for fut in cf.as_completed([ex.submit(run_task, t, a.per, a.model) for t in jobs]):
            try:
                rows = fut.result()
            except Exception as e:  # keep going on individual failures
                print("task failed:", str(e)[:200], file=sys.stderr)
                continue
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
            n += len(rows)
    print(f"wrote {n} cases from {len(jobs)} tasks")

if __name__ == "__main__":
    main()
