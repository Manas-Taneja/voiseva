# VoiSeva for ORS

The [Chrome extension](extension/) supports the [live ORS portal](https://ors.gov.in/orsportal/selectAppointment) and a [local replica](site/). This independent demo has no government affiliation. Use fictional details on the replica. Its calendar and post-login screens are simulated.

## Try the replica

1. From the repository root, run `python3 -m http.server 8092 --bind 127.0.0.1 --directory ors-replica/site`.
2. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `ors-replica/extension`.
3. Open [localhost:8092](http://localhost:8092). Choose voice or typing. Try “Delhi”, then “near Malviya Nagar”. Pick a listed hospital by name or number. At the calendar ask “कौन से कौन से दिन हैं”. The demo OTP is `123456`.

The extension uses the hosted VoiSeva backend by default. To use your own backend, follow the [root setup](../README.md), run the server on port 8091 and select **This computer** in the extension popup.

On live ORS, dates depend on hospital and department. Distance estimates are straight-line distances. Only the user can press the final Confirm button. Saying “cancel” in date review dismisses the pending dialog.

## Tests

Run from the repository root.

```sh
node --test ors-replica/*.test.mjs
node tools/sync-decision.mjs --check
```

After changing the shared decision logic, run `node tools/sync-decision.mjs` to refresh the extension copy.
