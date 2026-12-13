// Package the same offline runtime for the independently shipped MV3 extension.
import { readFileSync, writeFileSync } from "node:fs";
const source = readFileSync(new URL("../decision.js", import.meta.url));
const target = new URL("../../ors-replica/extension/decision.js", import.meta.url);
if (process.argv.includes("--check")) {
  if (!source.equals(readFileSync(target))) throw Error("Run node tools/sync-decision.mjs to refresh the extension");
} else {
  writeFileSync(target, source);
}
