(() => {
  // Only the demo publishes a cross-hospital snapshot. Never probe a live form by clicking it.
  globalThis.orsCandidates = (options, nearby, department, real) => {
    const snapshot = () => real ? null : document.querySelector("[data-demo-schedule]");
    const calendar = department && snapshot();
    const capabilities = [];
    if (calendar) capabilities.push("date");
    if (nearby.length) capabilities.push("distance");
    return {
      capabilities,
      discover() {
        const data = snapshot();
        const dates = data && department ? JSON.parse(data.dataset.demoSchedule) : {};
        const visible = new Set([...document.querySelectorAll("[data-pick]")].map(el => el.dataset.pick));
        const rows = nearby.length ? nearby : options.map(choice => ({ choice, name: choice }));
        return rows.filter(row => options.includes(row.choice) && (real || visible.has(row.choice))).map(row => ({
          id: row.choice, label: row.name, source: data ? "demo calendar" : "portal list",
          attributes: { distance: row.km, date: dates[row.choice]?.[/ortho/i.test(department) ? "ortho" : "regular"] },
        }));
      }
    };
  };
})();
