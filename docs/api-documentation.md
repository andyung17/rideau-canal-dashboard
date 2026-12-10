# API Documentation

Base URL: `http://localhost:3000` locally, or `https://<your-app-name>.azurewebsites.net` once deployed.

## Location names

The API only knows the locations in the `LOCATIONS` setting (default `Dow's Lake`, `Fifth Avenue`, `NAC`)

## The aggregation object

Every endpoint that returns sensor data uses this structure

| Field | Type | Description |
|---|---|---|
| `id` | string | Cosmos document ID, `{location}-{timestamp}` |
| `location` | string | Partition key, e.g. `NAC` |
| `windowEnd` | string | End of the 5-minute window (`System.Timestamp()` in the query) |
| `avgIceThickness` / `minIceThickness` / `maxIceThickness` | number (cm) | Ice thickness over the window |
| `avgSurfaceTemperature` / `minSurfaceTemperature` / `maxSurfaceTemperature` | number (°C) | Surface temperature over the window |
| `maxSnowAccumulation` | number (cm) | Highest snow accumulation in the window |
| `avgExternalTemperature` | number (°C) | Average air temperature |
| `readingCount` | integer | Sensor readings in the window (about 30 at one reading per 10 s) |
| `safetyStatus` | string | `Safe`, `Caution` or `Unsafe` |

| Status | Rule |
|---|---|
| Safe | ice ≥ 30 cm **and** surface temperature ≤ -2 °C |
| Caution | ice ≥ 25 cm **and** surface temperature ≤ 0 °C |
| Unsafe | conditions that do not match Safe or Caution |

---

## `GET /api/health`

Liveness check

```json
{
  "status": "ok",
  "mode": "cosmos",
  "locations": ["Dow's Lake", "Fifth Avenue", "NAC"],
  "time": "2026-01-10T15:42:07.512Z"
}
```

---

## `GET /api/latest`

The newest window for every location and the overall status

```bash
curl http://localhost:3000/api/latest
```

```json
{
  "mode": "cosmos",
  "generatedAt": "2026-01-10T15:42:07.512Z",
  "staleMinutes": 15,
  "overallStatus": "Caution",
  "locations": [
    {
      "id": "Dow's Lake-2026-01-10T15:40:00.0000000Z",
      "location": "Dow's Lake",
      "windowEnd": "2026-01-10T15:40:00.0000000Z",
      "avgIceThickness": 35.51,
      "minIceThickness": 34.89,
      "maxIceThickness": 35.97,
      "avgSurfaceTemperature": -4.16,
      "minSurfaceTemperature": -4.92,
      "maxSurfaceTemperature": -3.34,
      "maxSnowAccumulation": 6.15,
      "avgExternalTemperature": -5.58,
      "readingCount": 30,
      "safetyStatus": "Safe",
      "ageMinutes": 2,
      "stale": false,
      "offline": false
    }
  ]
}
```

Extra fields added by the API on top of the aggregation object:

| Field | Description |
|---|---|
| `ageMinutes` | Minutes since `windowEnd` |
| `stale` | `true` if `ageMinutes` is greater than `STALE_MINUTES` |
| `offline` | `true` if the location has no data at all or its data is stale |

OverallStatus is computed with the following

1. The worst known status wins: any `Unsafe` gives `Unsafe`; otherwise any `Caution` gives `Caution`.
2. If everything visible is `Safe` but a location is `offline`, the result is downgraded to `Caution`
3. If no location has data, the result is `Unknown`.

---

## `GET /api/status`

The overall status only

```bash
curl http://localhost:3000/api/status
```

```json
{
  "mode": "cosmos",
  "generatedAt": "2026-01-10T15:42:07.512Z",
  "overallStatus": "Caution",
  "offlineLocations": [],
  "locations": [
    { "location": "Dow's Lake", "safetyStatus": "Safe" },
    { "location": "Fifth Avenue", "safetyStatus": "Caution" },
    { "location": "NAC", "safetyStatus": "Safe" }
  ]
}
```

---

## `GET /api/history`

Windows/Intervals for the trend charts with oldest events coming first

| Query parameter | Default | Description |
|---|---|---|
| `minutes` | `60` | How far back to look. Whole number from 5 to 1440 |
| `location` | all | Return location specified |

```bash
curl "http://localhost:3000/api/history?minutes=60"
curl "http://localhost:3000/api/history?minutes=30&location=Dow%27s%20Lake"
```

```json
{
  "mode": "cosmos",
  "generatedAt": "2026-01-10T15:42:07.512Z",
  "minutes": 60,
  "since": "2026-01-10T14:42:07.512Z",
  "series": {
    "Dow's Lake": [
      { "id": "...", "location": "Dow's Lake", "windowEnd": "2026-01-10T14:45:00.0000000Z", "avgIceThickness": 35.2, "safetyStatus": "Safe" }
    ],
    "Fifth Avenue": [],
    "NAC": []
  }
}
```

---

## Errors

| Status | When | Body |
|---|---|---|
| 400 | `minutes` is not a whole number from 5 to 1440, or `location` is unknown | `{"error": "..."}` explaining the valid values |
| 404 | Unknown `/api/*` path | `{"error": "Not found."}` |
| 502 | Cosmos DB is unreachable, returned an error, or took longer than 15 seconds | `{"error": "Could not read sensor data from the database."}` |