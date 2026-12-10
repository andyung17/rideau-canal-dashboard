"use strict";

/**
 * Generated sample data for DEMO_MODE (local UI work without Azure).
 *
 * Data is a pure function of (location, 5-minute bucket), so every request sees
 * a consistent history with no timers or stored state. The three locations are
 * tuned to land in different safety states so the UI can be checked end to end.
 */

const { classify } = require("./safety");

const WINDOW_MS = 5 * 60 * 1000;

// Per-location baseline: [ice cm, surface C, snow cm, external C]
const BASELINES = {
  "Dow's Lake": [34.0, -4.5, 6, -7],
  "Fifth Avenue": [27.0, -1.0, 9, -4],
  NAC: [31.5, -3.0, 5, -6],
};

// Small deterministic PRNG (mulberry32) so noise is repeatable per bucket.
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const hashString = (s) =>
  [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/** Build the aggregation document for one location and one window. */
function makeWindow(location, bucket) {
  const [ice0, surf0, snow0, ext0] = BASELINES[location] || [30, -2, 6, -5];
  const rand = rng(hashString(location) ^ bucket);
  const drift = Math.sin(bucket / 24); // slow swing, roughly a 2 hour cycle
  const jitter = (amp) => (rand() - 0.5) * 2 * amp;

  const avgIce = ice0 + drift * 1.2 + jitter(0.6);
  const avgSurface = surf0 + drift * 0.9 + jitter(0.5);
  const windowEnd = new Date(bucket * WINDOW_MS).toISOString();

  return {
    id: `${location}-${windowEnd}`,
    location,
    windowEnd,
    avgIceThickness: avgIce,
    minIceThickness: avgIce - 0.4 - rand() * 0.4,
    maxIceThickness: avgIce + 0.4 + rand() * 0.4,
    avgSurfaceTemperature: avgSurface,
    minSurfaceTemperature: avgSurface - 0.5 - rand() * 0.5,
    maxSurfaceTemperature: avgSurface + 0.5 + rand() * 0.5,
    maxSnowAccumulation: snow0 + rand() * 1.5,
    avgExternalTemperature: ext0 + drift * 1.5 + jitter(0.4),
    readingCount: 30, // one reading every 10 s x 300 s
    safetyStatus: classify(avgIce, avgSurface),
  };
}

const latestBucket = (now) => Math.floor(now / WINDOW_MS);

async function getLatest(location, now = Date.now()) {
  return makeWindow(location, latestBucket(now));
}

async function getHistory(location, sinceIso, now = Date.now()) {
  const since = Date.parse(sinceIso);
  const docs = [];
  for (let b = latestBucket(now); b * WINDOW_MS >= since; b--)
    docs.push(makeWindow(location, b));
  return docs.reverse(); // oldest first, like the Cosmos query
}

module.exports = { getLatest, getHistory };
