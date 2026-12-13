(() => {
  "use strict";

  // Station coordinates use the named station articles. Hospital coordinates locate
  // the campuses, so the estimate is straight-line distance, not a road route.
  const stations = [
    {
      name: "Hazrat Nizamuddin railway station",
      aliases: ["nizamuddin", "hazrat nizamuddin", "nizamudin", "nzm", "निजामुद्दीन", "हजरत निजामुद्दीन"],
      coordinates: [28.58917, 77.25417],
      source: "https://en.wikipedia.org/wiki/Hazrat_Nizamuddin_railway_station",
    },
    {
      name: "New Delhi railway station",
      aliases: ["new delhi", "ndls", "नई दिल्ली", "न्यू दिल्ली"],
      coordinates: [28.6428, 77.21908],
      source: "https://en.wikipedia.org/wiki/New_Delhi_railway_station",
    },
    {
      name: "Anand Vihar Terminal",
      aliases: ["anand vihar", "anand vihar terminal", "anvt", "आनंद विहार", "आनन्द विहार"],
      coordinates: [28.650775, 77.315239],
      source: "https://en.wikipedia.org/wiki/Anand_Vihar_Terminal_railway_station",
    },
  ];

  const hospitals = [
    { portalNames: ["AIIMS, New Delhi"], name: "AIIMS New Delhi", coordinates: [28.565, 77.21], source: "https://en.wikipedia.org/wiki/All_India_Institute_of_Medical_Sciences,_New_Delhi" },
    { portalNames: ["VMMC and SAFDARJUNG HOSPITAL"], name: "Safdarjung Hospital", coordinates: [28.5673381, 77.2049728], source: "https://www.openstreetmap.org/way/454523330" },
    { portalNames: ["Lok Nayak Hospital, GNCTD", "Lok Nayak Hospital"], name: "Lok Nayak Hospital", coordinates: [28.6388085, 77.2386726], source: "https://www.openstreetmap.org/way/289405081" },
    { portalNames: ["Lal Bahadur Shastri Hospital"], name: "Lal Bahadur Shastri Hospital", coordinates: [28.6178479, 77.3114762], source: "https://www.openstreetmap.org/way/286838808" },
  ];

  const normalize = value => String(value ?? "").normalize("NFD").replace(/\u093c/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

  function findStation(area, name) {
    if (!["delhi", "new delhi", "दिल्ली", "नई दिल्ली"].includes(normalize(area))) return null;
    const key = normalize(name).replace(/\s+(?:railway station|rail station|train station|station|रेलवे स्टेशन|रेल स्टेशन|स्टेशन)$/u, "");
    return stations.find(station => station.aliases.some(alias => normalize(alias) === key)) || null;
  }

  function distance([lat1, lon1], [lat2, lon2]) {
    const radians = degrees => degrees * Math.PI / 180;
    const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2))
      * Math.sin(radians(lon2 - lon1) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(a));
  }

  function rank(station, options) {
    const available = new Map(options.map(option => [normalize(option), option]));
    return hospitals.flatMap(hospital => {
      const choice = hospital.portalNames.map(name => available.get(normalize(name))).find(Boolean);
      return choice ? [{ choice, name: hospital.name, coordinates: hospital.coordinates, km: distance(station.coordinates, hospital.coordinates), source: hospital.source }] : [];
    }).sort((a, b) => a.km - b.km);
  }

  globalThis.VoiSevaNearby = { findStation, rank };
})();
