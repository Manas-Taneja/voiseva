# Browser planner

`POST /v1/plan` accepts a JSON object containing `goal` (the user's request and any clarification), `page` (the current hostname, title, visible headings and bounded text, and allowed controls), and `history` (the last actions and their observed outcomes). The optional `today` field is the user's local date in ISO format. A control has a numeric string ID, a label, and a kind. IDs apply to that one page snapshot.

The response is `{ "action": "ask|done|click|fill|select|scroll", "target": "", "value": "", "message": "" }`. Click, fill, and select require a current control ID. Fill and select additionally carry the value. Scroll uses an empty target and a value of `up` or `down`. Ask pauses for an answer; done reports the outcome. The relay does not execute browser actions.

First send `POST /v1/session` and use the returned `token` as a Bearer credential on `POST /v1/plan`. Renew on HTTP 401. Sessions are held in memory. A configured private relay token disables session issuance.

For travel and appointment extraction send `goal`, `today` and `service` (flight, train, bus or hospital) to the same planner endpoint. The response contains the string fields defined in [service-request.json](service-request.json).

For home interpretation send `goal`, `today`, and `service: "home"`. The response adds `intent` and `provider` to the extraction fields. The app uses the intent to route the request, ask a follow-up, or show urgent-care guidance. Provider names are restricted to those built into the app.

Error responses have an `error` string and an appropriate HTTP status. Groq rate limits return 429 with a `Retry-After` delay in seconds. A model connection problem is returned as a 502 or 503. Raw provider errors and credentials stay on the server.
