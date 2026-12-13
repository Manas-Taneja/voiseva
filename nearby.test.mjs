import test from "node:test";
import assert from "node:assert/strict";
import { mapKind, resolvePlaces } from "./nearby.mjs";

const queries = ["मालविया नगर", "Malviya Nagar"];
const locality = { name: queries[1], kind: "locality", coordinates: [28.534, 77.212] };
const station = { name: queries[1], kind: "station", coordinates: [28.529, 77.205] };
const road = { name: "Maharishi Daya Nand Marg (Malviya Nagar)", kind: "landmark", coordinates: [28.54, 77.213] };
const results = [road, station, locality];

test("a transliterated locality beats a station and a road mentioning it", () => {
  assert.equal(resolvePlaces(results, queries, "locality").match, locality);
});
test("explicit station intent selects the station", () => {
  assert.equal(resolvePlaces(results, queries, "station").match, station);
});
test("two distant localities remain ambiguous, with irrelevant matches excluded", () => {
  const other = { ...locality, coordinates: [28.66, 77.22] };
  const { match, choices } = resolvePlaces([...results, other], queries, "locality");
  assert.equal(match, null);
  assert.deepEqual(choices, [locality, other]);
});
test("a road explicitly requested by name stays selectable", () => {
  assert.equal(resolvePlaces(results, [road.name], "locality").match, road);
});

test("an administrative district outranks a same-name bus stop for an area search", () => {
  const district = { name: "Sheikh Sarai", coordinates: [28.5369,77.2222],
    kind: mapKind({ osm_key: "boundary", osm_value: "administrative" }) };
  const stop = { name: district.name, coordinates: [28.5297,77.2319],
    kind: mapKind({ osm_key: "highway", osm_value: "bus_stop" }) };
  assert.equal(resolvePlaces([stop, district], ["शेख सराए", district.name], "locality").match, district);
});

test("railway construction is not a station candidate", () => {
  assert.equal(mapKind({ osm_key: "railway", osm_value: "construction" }), null);
  assert.equal(mapKind({ osm_key: "railway", osm_value: "station" }), "station");
});

test("mixed-script results in one neighbourhood resolve without a place menu", () => {
  const area = { name: "Sarvodaya Enclave", kind: "locality", coordinates: [28.5374084,77.2018601] };
  const park = { name: area.name + " Park", kind: "landmark", coordinates: [28.5352843,77.2028494] };
  const office = { name: area.name + " Resident's Welfare Association", kind: "landmark", coordinates: [28.5367845,77.2016963] };
  const rows = [office, park, area];
  const result = resolvePlaces(rows, ["सर्वोदय enclave"], "locality");
  assert.deepEqual(result, { choices: [area], match: area });
  assert.equal(resolvePlaces(rows, ["सर्वोदय enclave park", park.name], "locality").match, park);
});

test("group within 5 km, keep separate centres beyond 5 km, never chain", () => {
  const a = {name:"Lake Road", kind:"locality", coordinates:[28,77]};
  const b = {...a, coordinates:[28.0449,77]};
  const c = {...a, coordinates:[28.0451,77]};
  assert.equal(resolvePlaces([a,b],[a.name],"locality").match,a);
  assert.deepEqual(resolvePlaces([a,b,c],[a.name],"locality"),{choices:[a,c],match:null});
});

test("unrelated feature types within a single search area need no suffix list", () => {
  const a = {name:"Green Colony", kind:"locality", coordinates:[28,77]};
  const b = {name:"Green Colony Library",kind:"landmark",coordinates:[28.04,77]};
  const c = {...a,name:"Green Extension",coordinates:[28.12,77]};
  assert.equal(resolvePlaces([b,a],["Green"],"locality").match,a);
  assert.deepEqual(resolvePlaces([b,a,c],["Green"],"locality").choices,[a,c]);
  assert.equal(resolvePlaces([a,b],[b.name],"locality").match,b);
});

test("a single matching area never produces a one-item confirmation", () => {
  const area = {name:"Green Colony", kind:"locality", coordinates:[28,77]};
  assert.equal(resolvePlaces([area], ["Green"], "locality").match,area);
  assert.equal(resolvePlaces([], ["Green"], "locality").match,null);
});
