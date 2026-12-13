import { KEY, assist } from "./core.mjs";

const photonUrl = process.env.VOISEVA_PHOTON_URL || "https://photon.komoot.io/api/";
const cache = new Map();
const norm = value => String(value ?? "").normalize("NFKD").toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const publicPlace = value => {
  const text = String(value ?? "").trim();
  if (!text || text.length > 100 || !/^[\p{L}\p{M}\p{N}\s,.'’()-]+$/u.test(text)
    || /\d{4,}|\b(?:flat|house|door|apartment)\s*(?:no\b|number\b|#|\d)/iu.test(text)) return "";
  return text;
};

async function geocode(params) {
  const url = new URL(photonUrl);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const key = url.href;
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.promise;
  if (cache.size >= 96) cache.delete(cache.keys().next().value);
  const entry = {
    until: Date.now() + 10 * 60000,
    promise: (async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(2800), headers: { "User-Agent": "VoiSeva/0.1 (public landmark lookup demo)" } });
      if (!response.ok) throw new Error("Map provider unavailable");
      const data = await response.json();
      return Array.isArray(data.features) ? data.features : [];
    })(),
  };
  cache.set(key, entry);
  try { return await entry.promise; }
  catch (error) {
    if (cache.get(key) === entry) cache.delete(key);
    throw error;
  }
}

export function mapKind({ osm_key: key, osm_value: value }) {
  if (key === "place" || (key === "boundary" && value === "administrative")) return "locality";
  if (key === "railway") {
    if (["construction", "proposed", "abandoned", "disused"].includes(value)) return null;
    if (["station", "halt", "tram_stop"].includes(value)) return "station";
  }
  return "landmark";
}

function placeFrom(feature) {
  const properties = feature.properties || {};
  const [lon, lat] = feature.geometry?.coordinates || [];
  const type = { N: "node", W: "way", R: "relation" }[properties.osm_type];
  const kind = mapKind(properties);
  if (!kind || !type || !Number.isInteger(properties.osm_id) || !Number.isFinite(lat) || !Number.isFinite(lon)
    || !properties.name || properties.countrycode?.toUpperCase() !== "IN") return null;
  return {
    id: `${properties.osm_type}${properties.osm_id}`,
    name: properties.name,
    area: properties.city || properties.district || properties.state || "",
    kind,
    coordinates: [lat, lon],
    source: `https://www.openstreetmap.org/${type}/${properties.osm_id}`,
  };
}

const distinctPlaces = places => [...new Map(places.map(place => [place.id, place])).values()];
const genericWords = new Set(["nagar", "colony", "station", "railway", "metro", "area", "sector", "नगर", "कॉलोनी", "रेलवे", "स्टेशन", "मेट्रो"]);
function matchesPlaceName(query, name) {
  const words = norm(query).split(" ").filter(word => word && !genericWords.has(word));
  const labelWords = new Set(norm(name).split(" "));
  return nameMatch(query, name) < 2 || (words.length > 0 && words.every(word => labelWords.has(word)));
}

function nameMatch(query, name) {
  const input = norm(query);
  const label = norm(name);
  if (input === label) return 0;
  const given = input.split(" ");
  const mapped = label.split(" ");
  if (given.length !== mapped.length) return 2;
  const differences = given.flatMap((word, i) => word === mapped[i] ? [] : [[word, mapped[i]]]);
  if (differences.length !== 1) return 2;
  const [first, second] = differences[0];
  if (!/^[a-z]{5,}$/u.test(first) || !/^[a-z]{5,}$/u.test(second)) return 2;
  const [shorter, longer] = first.length <= second.length ? [first, second] : [second, first];
  const i = [...shorter].findIndex((letter, index) => letter !== longer[index]);
  const start = i < 0 ? shorter.length : i;
  if (longer.length - shorter.length === 1 && shorter.slice(start) === longer.slice(start + 1)) return 1;
  if (longer.length === shorter.length && (
    shorter.slice(start + 1) === longer.slice(start + 1)
    || shorter[start] === longer[start + 1] && shorter[start + 1] === longer[start] && shorter.slice(start + 2) === longer.slice(start + 2)
  )) return 1;
  return 2;
}

function inArea(feature, area) {
  const p = feature.properties || {};
  const key = norm(area);
  return [p.city, p.district, p.county, p.state].some(value => ` ${norm(value)} `.includes(` ${key} `));
}

async function placesFor(query, area) {
  const features = await geocode({ q: `${query} ${area}`, limit: 12 });
  return distinctPlaces(features.filter(feature => inArea(feature, area)).map(placeFrom)
    .filter(place => place && matchesPlaceName(query, place.name)));
}

async function spellingOptions(query, area) {
  if (!KEY) return [];
  try {
    const result = await assist({ task: "place_names", reply: query, context: area });
    return Array.isArray(result.names) ? [...new Set(result.names.filter(value => typeof value === "string").map(publicPlace).filter(Boolean))].slice(0, 2) : [];
  } catch {
    return [];
  }
}

function distance([lat1, lon1], [lat2, lon2]) {
  const radians = value => value * Math.PI / 180;
  const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2))
    * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// For a nearby search the user needs one search centre per geographic area.
// Keep real map coordinates and compare to the chosen centre, never to a
// discarded neighbour (a chain of short hops must not merge distant areas).
const vicinityKm = 5;
export function resolvePlaces(places, queries, kind) {
  const score = place => Math.min(...queries.map(query => nameMatch(query, place.name)));
  const ordered = [...places].sort((a, b) => score(a) - score(b)
    || Number(b.kind === kind) - Number(a.kind === kind));
  const exact = ordered.filter(place => score(place) === 0);
  const preferred = exact.filter(place => place.kind === kind);
  const best = preferred.length ? preferred : exact.length ? exact
    : ordered.filter(place => score(place) === 1 && place.kind === kind);
  const candidates = best.length ? best : ordered;
  const choices = [];
  for (const candidate of candidates) {
    if (!choices.some(anchor => distance(anchor.coordinates, candidate.coordinates) <= vicinityKm)) {
      choices.push(candidate);
    }
  }
  return { choices, match: choices.length === 1 ? choices[0] : null };
}

const hospitalKey = value => norm(value).split(" ").filter(word => !["and", "the", "gnctd", "delhi", "new", "govt", "government", "ndmc", "dr", "hospital"].includes(word)).join(" ");
const clearlySpecialized = value => /\b(?:maternity|dental|eye|chest|homeopathic|dispensary|ayurveda|paediatric|pediatric|cancer)\b/i.test(value);

async function hospitalsAround(place, options, area) {
  const [lat, lon] = place.coordinates;
  const radiusDegrees = 0.10;
  const bbox = [lon - radiusDegrees, lat - radiusDegrees, lon + radiusDegrees, lat + radiusDegrees].join(",");
  const features = await geocode({ q: "hospital", osm_tag: "amenity:hospital", lat, lon, bbox, limit: 50 });
  const portal = new Map();
  for (const choice of options) {
    if (clearlySpecialized(choice)) continue;
    const key = hospitalKey(choice);
    if (key) portal.set(key, portal.has(key) ? null : choice);
  }
  const candidates = new Map();
  for (const feature of features) {
    const hospital = inArea(feature, area) && placeFrom(feature);
    if (!hospital || clearlySpecialized(hospital.name)) continue;
    const choice = portal.get(hospitalKey(hospital.name));
    if (!choice) continue;
    const km = distance(place.coordinates, hospital.coordinates);
    const row = { choice, name: hospital.name, km, source: hospital.source };
    const existing = candidates.get(choice);
    if (!existing || row.km < existing.km) candidates.set(choice, row);
  }
  return [...candidates.values()].sort((a, b) => a.km - b.km).slice(0, 5);
}

export async function nearbyHospitals(body) {
  const area = publicPlace(body?.area);
  const query = publicPlace(body?.landmark);
  if (!area || !query) return { status: "unresolved", places: [] };
  const options = Array.isArray(body.hospitalOptions) ? body.hospitalOptions.slice(0, 300).filter(option => typeof option === "string" && option.length <= 180) : [];
  const queries = [query];
  let places = await placesFor(query, area);
  if (!places.length && !body.placeId) {
    for (const spelling of await spellingOptions(query, area)) {
      if (norm(spelling) === norm(query)) continue;
      const results = await placesFor(spelling, area);
      places.push(...results);
      // Compare cross-script results in the script used for the lookup.
      // Same-script guesses still need to match the original or be confirmed.
      if (results.length && /[^\p{Script=Latin}\p{M}\p{N}\p{P}\s]/u.test(query) && /\p{Script=Latin}/u.test(spelling)) queries.push(spelling);
    }
  }
  const kind = body.kind === "railway_station" || body.kind === "metro_station" ? "station" : "locality";
  places = distinctPlaces(places);
  // Only offer stations for a station-specific request. A district alone
  // cannot answer it, even if it is the only map result.
  if (kind === "station") places = places.filter(place => place.kind === "station");
  const { choices, match } = resolvePlaces(places, queries, kind);
  const place = body.placeId ? places.find(candidate => candidate.id === body.placeId) : match;
  if (!place) {
    return choices.length > 1 ? { status: "confirm_place", places: choices.slice(0, 3) } : { status: "unresolved", places: [] };
  }
  let hospitals;
  try { hospitals = await hospitalsAround(place, options, area); }
  catch { return { status: "hospital_lookup_unavailable", place, hospitals: [] }; }
  return { status: "ranked", place, hospitals };
}

export async function campusFeatures(name, state) {
  const hospital = publicPlace(name);
  const area = publicPlace(state);
  if (!hospital || (state && !area)) return [];
  return geocode({ q: [hospital, area].filter(Boolean).join(" "), osm_tag: "amenity:hospital", limit: 8 });
}
