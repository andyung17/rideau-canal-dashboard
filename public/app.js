"use strict";

/**
 * Rideau Canal dashboard - front end.
 *
 * Every REFRESH_SECONDS the page asks the backend for:
 *   GET /api/latest   -> newest 5-minute window per location + overall status
 *   GET /api/history  -> last hour of windows, used for the two trend charts
 * and redraws the overall banner, the location cards, the charts and the tables.
 *
 * Text from the API is always inserted with textContent (never innerHTML), so a
 * strange location name or value can't inject markup.
 */

const REFRESH_SECONDS = 30;
const HISTORY_MINUTES = 60;

// ------------------------------------------------------------------ status look-up

// Icon + label always travel together so status never relies on color alone.
const STATUS = {
  Safe: {
    cls: "safe",
    color: "var(--good)",
    glyph: "#fff",
    text: "All locations are safe for skating.",
  },
  Caution: {
    cls: "caution",
    color: "var(--warning)",
    glyph: "#0b0b0b",
    text: "Skate with caution.",
  },
  Unsafe: {
    cls: "unsafe",
    color: "var(--critical)",
    glyph: "#fff",
    text: "Unsafe: stay off the ice.",
  },
  Unknown: {
    cls: "unknown",
    color: "var(--unknown)",
    glyph: "#fff",
    text: "Waiting for sensor data.",
  },
};

// Static, trusted SVG strings (no API data in here): circle+check, triangle+!, diamond+x, circle+?
function statusIcon(status) {
  const s = STATUS[status] || STATUS.Unknown;
  const shapes = {
    Safe: `<circle cx="12" cy="12" r="11" fill="${s.color}"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="${s.glyph}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    Caution: `<path d="M12 1.5L23 21H1z" fill="${s.color}" stroke="${s.color}" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 9v5.5" stroke="${s.glyph}" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.4" fill="${s.glyph}"/>`,
    Unsafe: `<path d="M12 .8L23.2 12 12 23.2.8 12z" fill="${s.color}"/><path d="M8 8l8 8M16 8l-8 8" stroke="${s.glyph}" stroke-width="2.4" stroke-linecap="round"/>`,
    Unknown: `<circle cx="12" cy="12" r="11" fill="${s.color}"/><path d="M9.3 9.4a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2.9-1.2 1.8" fill="none" stroke="${s.glyph}" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.5" r="1.3" fill="${s.glyph}"/>`,
  };
  const wrap = document.createElement("span");
  wrap.className = "icon";
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%">${shapes[status] || shapes.Unknown}</svg>`;
  return wrap;
}

// ------------------------------------------------------------------ small helpers

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Format a number with fixed decimals, or an em dash when the value is missing. */
function fmt(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

const timeOnly = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

async function getJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

const cssVar = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ------------------------------------------------------------------ banners

function showBanners({ mode, offline, error }) {
  const box = $("banners");
  box.replaceChildren();

  const add = (cls, strongText, rest) => {
    const b = el("div", `banner ${cls}`);
    b.append(el("strong", "", strongText), " ", rest);
    box.append(b);
  };

  if (error)
    add(
      "error",
      "Connection problem.",
      `${error} Showing the last data received.`,
    );
  if (mode === "demo")
    add(
      "",
      "Demo data.",
      "Values are generated samples, not live sensor readings.",
    );
  if (offline.length) {
    add(
      "",
      "No recent data from:",
      `${offline.join(", ")}. Check that the sensor simulator is running.`,
    );
  }
}

// ------------------------------------------------------------------ overall status

// One short piece of advice per overall status, added to the sentence under the headline.
const ADVICE = {
  Safe: "",
  Caution: " Skate with caution.",
  Unsafe: " Stay off the ice at unsafe locations.",
  Unknown: "",
};

/** ["A"] -> "A", ["A","B"] -> "A and B", ["A","B","C"] -> "A, B and C" */
function joinNames(parts) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function renderOverall(latest) {
  const status = STATUS[latest.overallStatus]
    ? latest.overallStatus
    : "Unknown";
  const box = $("overall");
  box.replaceChildren();
  box.className = `overall ${STATUS[status].cls}`; // colors the left edge by status

  // Explain the headline: name every location that isn't plainly Safe.
  const notSafe = latest.locations
    .filter((l) => l.safetyStatus !== "Safe")
    .map(
      (l) =>
        `${l.location} is ${l.offline && l.safetyStatus !== "Unknown" ? l.safetyStatus + " (stale)" : l.safetyStatus}`,
    );
  const detail = notSafe.length
    ? `${joinNames(notSafe)}.${ADVICE[status]}`
    : STATUS.Safe.text;

  // Headline: icon + label + status word
  const text = el("div");
  text.append(
    el("div", "label", "Overall skating conditions"),
    el("div", "value", status),
  );
  const main = el("div", "overall-main");
  main.append(statusIcon(status), text);

  // How many locations are in each state
  const counts = el("div", "counts");
  const names = ["Safe", "Caution", "Unsafe"];
  if (latest.locations.some((l) => l.safetyStatus === "Unknown"))
    names.push("Unknown");
  for (const name of names) {
    const n = latest.locations.filter((l) => l.safetyStatus === name).length;
    const item = el("div", "count");
    item.append(el("div", "n", String(n)), name);
    counts.append(item);
  }

  box.append(main, el("div", "detail", detail), counts);
}

// ------------------------------------------------------------------ location cards

function range(min, max) {
  return Number.isFinite(min) && Number.isFinite(max)
    ? `${fmt(min)} to ${fmt(max)}`
    : "";
}

function stat(label, value, unit) {
  const wrap = el("div", "stat");
  wrap.append(
    el("div", "k", label),
    el("div", "v", Number.isFinite(value) ? `${fmt(value)}${unit}` : "—"),
  );
  return wrap;
}

/** Tiny trend line of the last hour's average ice thickness, in the location's chart color. */
function sparkline(series, slot) {
  const NS = "http://www.w3.org/2000/svg";
  const W = 240,
    H = 56,
    PAD = 6;
  const lo = Math.min(...series) - 0.6;
  const hi = Math.max(...series) + 0.6;
  const x = (i) => PAD + (i * (W - 2 * PAD)) / (series.length - 1);
  const y = (v) => PAD + ((hi - v) / (hi - lo)) * (H - 2 * PAD);
  const color = `var(--series-${(slot % 3) + 1})`;

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "spark");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Ice thickness over the last hour");

  const line = document.createElementNS(NS, "polyline");
  line.setAttribute("class", "spark-line");
  line.setAttribute(
    "points",
    series.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" "),
  );
  line.style.stroke = color;

  const dot = document.createElementNS(NS, "circle");
  dot.setAttribute("class", "spark-dot");
  dot.setAttribute("cx", x(series.length - 1).toFixed(1));
  dot.setAttribute("cy", y(series[series.length - 1]).toFixed(1));
  dot.setAttribute("r", "4.5");
  dot.style.fill = color;

  svg.append(line, dot);
  return svg;
}

function renderCards(latest, history) {
  const box = $("cards");
  box.replaceChildren();

  latest.locations.forEach((loc, slot) => {
    const status = STATUS[loc.safetyStatus] ? loc.safetyStatus : "Unknown";
    const card = el("article", "card");

    // Header: location name + status badge
    const head = el("div", "card-head");
    const badge = el("span", "badge");
    badge.append(statusIcon(status), status);
    head.append(el("h2", "", loc.location), badge);
    card.append(head);

    if (!loc.windowEnd) {
      card.append(el("p", "when", "No data received yet."));
      box.append(card);
      return;
    }

    // Headline number: average ice thickness for the newest window
    const big = el("div", "big");
    big.append(
      el("span", "num", fmt(loc.avgIceThickness)),
      el("span", "unit", "cm ice"),
    );
    card.append(big);

    const r = range(loc.minIceThickness, loc.maxIceThickness);
    if (r) card.append(el("p", "range", `Range ${r} this window`));
    const readings = loc.readingCount ? ` · ${loc.readingCount} readings` : "";
    card.append(
      el(
        "p",
        "when",
        `Window ending ${timeOnly(loc.windowEnd)} (${loc.ageMinutes} min ago)${readings}`,
      ),
    );

    // Last-hour ice trend
    const series = ((history.series && history.series[loc.location]) || [])
      .map((d) => d.avgIceThickness)
      .filter(Number.isFinite);
    if (series.length >= 2) card.append(sparkline(series, slot));

    // Other readings
    const stats = el("div", "stats");
    stats.append(
      stat("Surface", loc.avgSurfaceTemperature, " °C"),
      stat("Snow (max)", loc.maxSnowAccumulation, " cm"),
      stat("Air", loc.avgExternalTemperature, " °C"),
    );
    card.append(stats);

    if (loc.stale) {
      card.append(
        el(
          "p",
          "stale-note",
          `Stale: last update was over ${latest.staleMinutes} minutes ago.`,
        ),
      );
    }
    box.append(card);
  });
}

// ------------------------------------------------------------------ charts

// The two charts. Thresholds come from the assignment's safety rules.
const CHARTS = {
  ice: {
    canvas: "chart-ice",
    empty: "empty-ice",
    table: "table-ice",
    field: "avgIceThickness",
    unit: " cm",
    digits: 1,
    lines: [
      { value: 30, label: "Safe 30 cm" },
      { value: 25, label: "Caution 25 cm" },
    ],
  },
  temp: {
    canvas: "chart-temp",
    empty: "empty-temp",
    table: "table-temp",
    field: "avgSurfaceTemperature",
    unit: " °C",
    digits: 1,
    lines: [
      { value: -2, label: "Safe -2 °C" },
      { value: 0, label: "Caution 0 °C" },
    ],
  },
};

// Different marker shapes per location as a second channel besides color.
const POINT_STYLES = ["circle", "rectRounded", "triangle"];

const charts = {}; // key -> Chart instance

// Thin vertical line that follows the hovered X position.
const crosshairPlugin = {
  id: "crosshair",
  afterDatasetsDraw(chart) {
    const active = chart.tooltip && chart.tooltip.getActiveElements();
    if (!active || !active.length) return;
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(active[0].element.x, chartArea.top);
    ctx.lineTo(active[0].element.x, chartArea.bottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = cssVar("--axis");
    ctx.stroke();
    ctx.restore();
  },
};

// Dashed reference lines for the safety thresholds. Labels sit in a margin to the right of
// the plot (see layout.padding below), so they never cover the data.
const thresholdPlugin = {
  id: "thresholds",
  beforeDatasetsDraw(chart, args, opts) {
    const { ctx, chartArea, scales } = chart;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = cssVar("--ink-2");
    ctx.fillStyle = cssVar("--ink-2");
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    for (const line of opts.lines) {
      const y = scales.y.getPixelForValue(line.value);
      if (y < chartArea.top || y > chartArea.bottom) continue;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, y);
      ctx.lineTo(chartArea.right, y);
      ctx.stroke();
      ctx.setLineDash([]); // text must not be dashed
      ctx.fillText(line.label, chartArea.right + 8, y);
      ctx.setLineDash([5, 4]);
    }
    ctx.restore();
  },
};

function createChart(key) {
  const cfg = CHARTS[key];
  const ink2 = cssVar("--ink-2");
  const surface = cssVar("--surface");

  charts[key] = new Chart($(cfg.canvas), {
    type: "line",
    data: { labels: [], datasets: [] },
    plugins: [crosshairPlugin, thresholdPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 84 } }, // room for the threshold labels
      animation: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        thresholds: { lines: cfg.lines },
        legend: {
          position: "top",
          align: "start",
          labels: {
            usePointStyle: true,
            boxWidth: 9,
            boxHeight: 9,
            padding: 16,
            color: ink2,
          },
        },
        tooltip: {
          backgroundColor: surface,
          titleColor: ink2,
          bodyColor: cssVar("--ink"),
          borderColor: cssVar("--axis"),
          borderWidth: 1,
          padding: 10,
          usePointStyle: true,
          boxWidth: 9,
          boxHeight: 9,
          callbacks: {
            title: (items) => `Window ending ${items[0].label}`,
            // Value leads, series name follows.
            label: (item) =>
              ` ${fmt(item.parsed.y, cfg.digits)}${cfg.unit}  ${item.dataset.label}`,
            // Key each row with the same marker shape + color used on the chart.
            labelColor: (item) => ({
              borderColor: item.dataset.borderColor,
              backgroundColor: item.dataset.borderColor,
            }),
          },
        },
      },
      scales: {
        x: {
          grid: { color: cssVar("--grid") },
          border: { color: cssVar("--axis") },
          ticks: { color: ink2, maxRotation: 0, autoSkipPadding: 12 },
        },
        y: {
          grid: { color: cssVar("--grid") },
          border: { color: cssVar("--axis") },
          ticks: { color: ink2 },
          // Make sure both threshold lines are always inside the visible range.
          afterDataLimits(scale) {
            const values = cfg.lines.map((l) => l.value);
            scale.min = Math.min(scale.min, ...values) - 1;
            scale.max = Math.max(scale.max, ...values) + 1;
          },
        },
      },
    },
  });
}

/** Push fresh history into one chart and its table view. */
function renderChart(key, history, locationOrder) {
  const cfg = CHARTS[key];
  if (!charts[key]) createChart(key);
  const chart = charts[key];

  // Shared X axis: every distinct window end across all locations, oldest first.
  const stamps = [
    ...new Set(
      locationOrder.flatMap((l) =>
        (history.series[l] || []).map((d) => d.windowEnd),
      ),
    ),
  ].sort();
  const labels = stamps.map(timeOnly);

  chart.data.labels = labels;
  chart.data.datasets = locationOrder.map((location, i) => {
    const byTime = new Map(
      (history.series[location] || []).map((d) => [d.windowEnd, d[cfg.field]]),
    );
    const color = cssVar(`--series-${(i % 3) + 1}`);
    return {
      label: location,
      data: stamps.map((s) => (byTime.has(s) ? byTime.get(s) : null)),
      borderColor: color,
      backgroundColor: color,
      borderWidth: 2,
      pointStyle: POINT_STYLES[i % POINT_STYLES.length],
      pointRadius: 5,
      pointHoverRadius: 7,
      pointBackgroundColor: color,
      pointBorderColor: cssVar("--surface"), // 2px ring keeps overlapping markers legible
      pointBorderWidth: 2,
      spanGaps: true,
      tension: 0,
    };
  });
  chart.update("none");

  const empty = stamps.length === 0;
  $(cfg.empty).hidden = !empty;
  $(cfg.canvas).parentElement.hidden = empty;

  renderTable(cfg, stamps, locationOrder, history);
}

/** Accessible table view of the same numbers the chart shows. */
function renderTable(cfg, stamps, locationOrder, history) {
  const wrap = $(cfg.table).querySelector(".table-wrap");
  wrap.replaceChildren();
  if (!stamps.length) return;

  const table = el("table");
  const headRow = el("tr");
  headRow.append(el("th", "", "Window ending"));
  for (const l of locationOrder) headRow.append(el("th", "", l));
  const thead = el("thead");
  thead.append(headRow);

  const tbody = el("tbody");
  const lookup = locationOrder.map(
    (l) =>
      new Map(
        (history.series[l] || []).map((d) => [d.windowEnd, d[cfg.field]]),
      ),
  );
  // Newest first reads best in a table.
  [...stamps].reverse().forEach((stamp) => {
    const row = el("tr");
    row.append(el("td", "", timeOnly(stamp)));
    lookup.forEach((byTime) =>
      row.append(el("td", "", fmt(byTime.get(stamp), cfg.digits))),
    );
    tbody.append(row);
  });

  table.append(thead, tbody);
  wrap.append(table);
}

// ------------------------------------------------------------------ refresh loop

let secondsLeft = REFRESH_SECONDS;
let inFlight = false;
let lastData = null; // { latest, history } kept so a theme change can redraw without refetching

function renderAll({ latest, history }, error) {
  const order = latest.locations.map((l) => l.location);
  renderOverall(latest);
  renderCards(latest, history);
  renderChart("ice", history, order);
  renderChart("temp", history, order);
  showBanners({
    mode: latest.mode,
    offline: latest.locations.filter((l) => l.offline).map((l) => l.location),
    error,
  });
}

async function refresh() {
  if (inFlight) return;
  inFlight = true;
  $("main").classList.add("loading");
  try {
    const [latest, history] = await Promise.all([
      getJson("/api/latest"),
      getJson(`/api/history?minutes=${HISTORY_MINUTES}`),
    ]);
    lastData = { latest, history };
    renderAll(lastData, null);
    $("updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    console.error(err);
    if (lastData) renderAll(lastData, "Could not refresh.");
    else
      showBanners({ mode: null, offline: [], error: "Could not load data." });
    $("updated").textContent = "Update failed";
  } finally {
    inFlight = false;
    secondsLeft = REFRESH_SECONDS;
    $("main").classList.remove("loading");
  }
}

// Countdown ticks every second; at zero we fetch again.
setInterval(() => {
  secondsLeft -= 1;
  if (secondsLeft <= 0) refresh();
  $("countdown").textContent = inFlight
    ? ""
    : `Next refresh in ${Math.max(secondsLeft, 0)}s`;
}, 1000);

$("refresh-btn").addEventListener("click", refresh);

// Chart colors are read from CSS variables, so rebuild the charts if the OS theme flips.
window
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", () => {
    Object.values(charts).forEach((c) => c.destroy());
    Object.keys(charts).forEach((k) => delete charts[k]);
    if (lastData) renderAll(lastData, null);
  });

refresh();
