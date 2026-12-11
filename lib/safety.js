"use strict";

const STATUS = Object.freeze({
  SAFE: "Safe",
  CAUTION: "Caution",
  UNSAFE: "Unsafe",
  UNKNOWN: "Unknown", // no data for a location yet
});

const RANK = { [STATUS.SAFE]: 0, [STATUS.CAUTION]: 1, [STATUS.UNSAFE]: 2 };

// classify saftey status given params
function classify(iceThicknessCm, surfaceTempC) {
  if (!Number.isFinite(iceThicknessCm) || !Number.isFinite(surfaceTempC)) {
    return STATUS.UNKNOWN;
  }
  if (iceThicknessCm >= 30 && surfaceTempC <= -2) return STATUS.SAFE;
  if (iceThicknessCm >= 25 && surfaceTempC <= 0) return STATUS.CAUTION;
  return STATUS.UNSAFE;
}

function normalizeStatus(value) {
  if (typeof value !== "string") return null;
  const wanted = value.trim().toLowerCase();
  return Object.values(STATUS).find((s) => s.toLowerCase() === wanted) || null;
}

function overallStatus(locations) {
  const known = locations.filter((l) => l.safetyStatus in RANK);
  if (known.length === 0) return STATUS.UNKNOWN;

  const worst = known.reduce(
    (acc, l) => (RANK[l.safetyStatus] > RANK[acc] ? l.safetyStatus : acc),
    STATUS.SAFE,
  );
  const anyOffline = locations.some((l) => l.offline);
  return worst === STATUS.SAFE && anyOffline ? STATUS.CAUTION : worst;
}

module.exports = { STATUS, classify, normalizeStatus, overallStatus };
