"use strict";

require("dotenv").config(); // loads .env for local development; App Service uses app settings

const path = require("path");
const express = require("express");

const { createCosmosSource } = require("./lib/cosmos");
const demoSource = require("./lib/demo-data");
const { toAggregation, withFreshness } = require("./lib/aggregation");
const { overallStatus } = require("./lib/safety");

const PORT = process.env.PORT || 3000;
const DEMO_MODE = String(process.env.DEMO_MODE).toLowerCase() === "true";

// minutes that decide how long data is considered old
const STALE_MINUTES = Number(process.env.STALE_MINUTES) || 15;
const LOCATIONS = (process.env.LOCATIONS || "Dow's Lake,Fifth Avenue,NAC")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// setting some defaults for regular runs
const DEFAULT_HISTORY_MINUTES = 60;
const MAX_HISTORY_MINUTES = 24 * 60;

let source;
let mode;

// demo mode is just to populate test data
if (DEMO_MODE) {
  source = demoSource;
  mode = "demo";
  console.warn(
    "DEMO_MODE is on: serving generated sample data, not Cosmos DB.",
  );
} else {
  // load cosmos credentials for production
  const { COSMOS_ENDPOINT, COSMOS_KEY } = process.env;
  if (!COSMOS_ENDPOINT || !COSMOS_KEY) {
    console.error(
      "Missing COSMOS_ENDPOINT or COSMOS_KEY. Copy .env.example to .env and fill them in,\n" +
        "or run with DEMO_MODE=true to try the UI with sample data.",
    );
    process.exit(1);
  }
  // creating the connection
  source = createCosmosSource({
    endpoint: COSMOS_ENDPOINT,
    key: COSMOS_KEY,
    database: process.env.COSMOS_DATABASE || "RideauCanalDB",
    container: process.env.COSMOS_CONTAINER || "SensorAggregations",
  });
  mode = "cosmos";
}

const app = express();
app.disable("x-powered-by");

app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// load chart.js for the dashboard
app.use(
  "/vendor/chart.js",
  express.static(path.join(__dirname, "node_modules", "chart.js", "dist")),
);
app.use(express.static(path.join(__dirname, "public")));

// load location for each
async function loadLatest() {
  return Promise.all(
    LOCATIONS.map(async (location) => {
      const doc = await source.getLatest(location);
      return withFreshness(location, toAggregation(doc), STALE_MINUTES);
    }),
  );
}

const DB_TIMEOUT_MS = 15000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const route = (handler) => async (req, res) => {
  try {
    await withTimeout(handler(req, res), DB_TIMEOUT_MS);
  } catch (err) {
    console.error(`${req.method} ${req.originalUrl} failed:`, err.message);
    if (!res.headersSent) {
      res
        .status(502)
        .json({ error: "Could not read sensor data from the database." });
    }
  }
};

// GET /api/health - check to see the status
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    mode,
    locations: LOCATIONS,
    time: new Date().toISOString(),
  });
});

// GET /api/latest - get the latest 5minute window from cosmos db
app.get(
  "/api/latest",
  route(async (req, res) => {
    const locations = await loadLatest();
    res.json({
      mode,
      generatedAt: new Date().toISOString(),
      staleMinutes: STALE_MINUTES,
      overallStatus: overallStatus(locations),
      locations,
    });
  }),
);

// GET /api/status - get the saftey status for each of the locations
app.get(
  "/api/status",
  route(async (req, res) => {
    const locations = await loadLatest();
    res.json({
      mode,
      generatedAt: new Date().toISOString(),
      overallStatus: overallStatus(locations),
      offlineLocations: locations
        .filter((l) => l.offline)
        .map((l) => l.location),
      locations: locations.map((l) => ({
        location: l.location,
        safetyStatus: l.safetyStatus,
      })),
    });
  }),
);

// GET /api/history - get the 60 minute history with optional params for minutes, default is 60 minutes
app.get(
  "/api/history",
  route(async (req, res) => {
    const minutes =
      req.query.minutes === undefined
        ? DEFAULT_HISTORY_MINUTES
        : Number(req.query.minutes);
    if (
      !Number.isInteger(minutes) ||
      minutes < 5 ||
      minutes > MAX_HISTORY_MINUTES
    ) {
      return res.status(400).json({
        error: `minutes must be a whole number from 5 to ${MAX_HISTORY_MINUTES}.`,
      });
    }
    const requested = req.query.location;
    if (requested !== undefined && !LOCATIONS.includes(requested)) {
      return res.status(400).json({
        error: `Unknown location. Use one of: ${LOCATIONS.join(", ")}.`,
      });
    }

    const since = new Date(Date.now() - minutes * 60 * 1000).toISOString();
    const targets = requested ? [requested] : LOCATIONS;
    const series = {};

    // promise to get the data for each location from cosmos db
    await Promise.all(
      targets.map(async (location) => {
        const docs = await source.getHistory(location, since);
        series[location] = docs.map(toAggregation);
      }),
    );

    res.json({
      mode,
      generatedAt: new Date().toISOString(),
      minutes,
      since,
      series,
    });
  }),
);

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

if (require.main === module) {
  app.listen(PORT, () =>
    console.log(
      `Rideau Canal dashboard listening on port ${PORT} (${mode} mode)`,
    ),
  );
}

module.exports = app;
