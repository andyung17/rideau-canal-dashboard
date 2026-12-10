"use strict";

const { classify, normalizeStatus, STATUS } = require("./safety");

const round = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
const num = (v) =>
  v === null || v === undefined || v === "" ? NaN : Number(v);

function toAggregation(doc) {
  if (!doc) return null;

  const avgIce = num(doc.avgIceThickness);
  const avgSurface = num(doc.avgSurfaceTemperature);

  return {
    id: doc.id,
    location: doc.location,
    windowEnd: doc.windowEnd, // ISO-8601 timestamp for the END of the 5-minute window
    avgIceThickness: round(avgIce),
    minIceThickness: round(num(doc.minIceThickness)),
    maxIceThickness: round(num(doc.maxIceThickness)),
    avgSurfaceTemperature: round(avgSurface),
    minSurfaceTemperature: round(num(doc.minSurfaceTemperature)),
    maxSurfaceTemperature: round(num(doc.maxSurfaceTemperature)),
    maxSnowAccumulation: round(num(doc.maxSnowAccumulation)),
    avgExternalTemperature: round(num(doc.avgExternalTemperature)),
    readingCount: Number.isFinite(num(doc.readingCount))
      ? num(doc.readingCount)
      : null,
    safetyStatus:
      normalizeStatus(doc.safetyStatus) ||
      classify(avgIce, avgSurface) ||
      STATUS.UNKNOWN,
  };
}

function withFreshness(location, aggregation, staleMinutes, now = Date.now()) {
  if (!aggregation) {
    return {
      location,
      safetyStatus: STATUS.UNKNOWN,
      windowEnd: null,
      ageMinutes: null,
      stale: false,
      offline: true,
    };
  }
  const ageMinutes = Math.max(
    0,
    Math.round((now - Date.parse(aggregation.windowEnd)) / 60000),
  );
  const stale = ageMinutes > staleMinutes;
  return { ...aggregation, ageMinutes, stale, offline: stale };
}

module.exports = { toAggregation, withFreshness };
