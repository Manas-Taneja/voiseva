# Browser planner

`POST /v1/plan` accepts a JSON object containing `goal` (the user's request and any clarification), `page` (the current hostname, title, visible headings and bounded text, and allowed controls), and `history` (the last actions and their observed outcomes). The optional `today` field is the user's local date in ISO format. A control has a numeric string ID, a label, and a kind. IDs apply to that one page snapshot.

The response is `{ "action": "ask|done|click|fill|select|scroll", "target": "", "value": "", "message": "" }`. Click, fill, and select require a current control ID. Fill and select additionally carry the value. Scroll uses an empty target and a value of `up` or `down`. Ask pauses for an answer; done reports the outcome. The relay does not execute browser actions.

The relay binds to loopback. It requires the configured relay bearer token when one is set. Error responses have an `error` string and an appropriate HTTP status. A model connection problem is returned as a 502 or 503. Raw provider errors and credentials stay on the server.
