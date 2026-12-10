# CST8916 Final Project Assignment: Rideau Canal Dashboard

**Student Name**: Andy Ung <br/>
**Student ID**: 041299387 <br/>
**Course**: CST8915 Remote Data and RT Applications <br/>
**Semester**: Fall 2026 <br/>

---

## Overview

### Features

The Rideau Canal Dashboard is a dashboard that **automatically** pulls the newest information from CosmosDB about the three locations where the sensors are located (Dow's Lake, Fifth Avenue, and NAC). It has a refresh now feature to allow users to update metrics on demand with cards and charts to display key information about the sensors. Charts showcase the 60 minute interval of a sensor ice thickness and surface temperature with data point values able to be inspected. The skating condition is displayed based on the least safe condition from the three locations.

### Technologies Used

| Part | Technology |
| --- | --- |
| Backend | Node.js, Express |
| Database SDK | `@azure/cosmos` |
| Frontend | HTML, CSS, vanilla JavaScript, Chart.js 4 |
| Data source | Azure Cosmos DB |
| Hosting | Azure App Service (Linux, Node.js) |

## Prerequisites

- Node.js 18 or newer and npm
- An Azure Cosmos DB account with database `RideauCanalDB` and container `SensorAggregations` (partition key `/location`)
- The Cosmos DB endpoint and primary key

## Installation

Clone the Repo
```bash
git clone https://github.com/andyung17/rideau-canal-dashboard
cd rideau-canal-dashboard
```

Install the dependencies

```bash
npm install
```

## Configuration

Copy the example environment file and fill in t he CosmosDB credentials

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `COSMOS_ENDPOINT` | Yes | | The account's URI. `https://<account>.documents.azure.com:443/` |
| `COSMOS_KEY` | Yes | | The primary key |
| `COSMOS_DATABASE` | No | `RideauCanalDB` | Database name |
| `COSMOS_CONTAINER` | No | `SensorAggregations` | Container name |
| `PORT` | No | `3000` | Port to listen on |
| `LOCATIONS` | No | `Dow's Lake,Fifth Avenue,NAC` | Comma-separated. Must match the `location` values in Cosmos DB exactly |
| `STALE_MINUTES` | No | `15` | A location is flagged offline if its newest window is older than this |
| `DEMO_MODE` | No | `false` | Set to `true` to use hardcoded defaults |

## API Endpoints

| Endpoint | Description |
| --- | --- |
| `/api/health` | Liveness check|
| `/api/latest` | The newest 5-minute window for each location with the overall saftey status|
| `/api/status` | The overall status only |
| `/api/history` | Windows for the last hour by default, oldest first, grouped by location. Optional parameters: `minutes` (5 to 1440, default `60`) and `location` |

### Example: `/api/latest`

```bash
curl https://rideau-canal-dashboard-au.azurewebsites.net/api/latest
```

```json
{
  "mode": "cosmos",
  "overallStatus": "Caution",
  "locations": [
    {
      "location": "Dow's Lake",
      "windowEnd": "2026-12-09T22:40:00.0000000Z",
      "avgIceThickness": 33.9,
      "avgSurfaceTemperature": -4.5,
      "readingCount": 32,
      "safetyStatus": "Safe",
      "ageMinutes": 1,
      "stale": false,
      "offline": false
    }
  ]
}
```

The real response has one object for each of the three locations, with more fields (min and max values, snow, external temperature). The overall status is the worst of the three. If every location is Safe but one is offline, it is downgraded to Caution.

### Example: `/api/history`

```bash
curl https://rideau-canal-dashboard-au.azurewebsites.net/api/history
```

```json
{
  "mode": "cosmos",
  "minutes": 60,
  "series": {
    "Dow's Lake": [ { "windowEnd": "2026-12-09T22:20:00.0000000Z", "avgIceThickness": 33.8, "safetyStatus": "Safe" } ],
    "Fifth Avenue": [],
    "NAC": []
  }
}
```

### Errors

| Status | When |
| --- | --- |
| 400 | `minutes` is not a whole number from 5 to 1440 or `location` is unknown |
| 502 | Cosmos DB is unreachable or takes longer than 15 seconds |

## Deployment to Azure App Service

### Steps

1. Create the App Service plan and web app

```bash
app="rideau-canal-dashboard-au"
az appservice plan create --name plan-rideau-canal --resource-group rg-rideau-canal \
    --sku F1 --is-linux --location <region>
az webapp create --name "$app" --resource-group rg-rideau-canal \
    --plan plan-rideau-canal --runtime "NODE:22-lts"
```

2. Connect the GitHub repository. 

In the Azure Portal, open the web app, go to Deployment Center, choose GitHub as the source. Select this repository and the `main` branch.

3. Add the configuration settings

```bash
cosmos="cosmos-rideau-au-be"
az webapp config appsettings set --resource-group rg-rideau-canal --name "$app" -o none --settings \
    COSMOS_ENDPOINT="$(az cosmosdb show --name "$cosmos" --resource-group rg-rideau-canal --query documentEndpoint -o tsv)" \
    COSMOS_KEY="$(az cosmosdb keys list --name "$cosmos" --resource-group rg-rideau-canal --query primaryMasterKey -o tsv)" \
    COSMOS_DATABASE="RideauCanalDB" \
    COSMOS_CONTAINER="SensorAggregations"

az webapp restart --resource-group rg-rideau-canal --name "$app"
```

4. Check the deployment

Open the site and its health endpoint

```
https://rideau-canal-dashboard-au.azurewebsites.net
https://rideau-canal-dashboard-au.azurewebsites.net/api/health
```

### Configuration settings

| Setting | Value |
| --- | --- |
| `COSMOS_ENDPOINT` | Your Cosmos DB account URI |
| `COSMOS_KEY` | Your primary key (kept in App Service settings only) |
| `COSMOS_DATABASE` / `COSMOS_CONTAINER` | `RideauCanalDB` / `SensorAggregations` |
| `PORT` | Set automatically by App Service. Do not add it |

App Service runs `npm start` by default, so no startup command is needed.

## Dashboard Features

### Real-Time Updates

The dashboard has real-time updates with auto refreshing 30 second intervals to pull newest data from CosmosDB. It also contains a refresh now button to allow the user to pull information if available.

![timer](./assets/timer.png)

### Charts and visualizations

The dashboard contains a couple components to showcase the real-time data captured from the simulated hardware from the sensors. It shows each locations metrics about ice thickness, surface temperature, snow amount, air temperature, and each having its own saftey condition. There are charts that contain a line graph of each location of the 60 minute history for ice thickness and surface temperature thats updated in realtime.

![saftey](./assets/dashboard.png)

### Safety Status Indicators

The dashboard contains a overall saftey condition that is the lowest saftey from the three locations. It displays the most cautious condition the NCC needs to take into account with each location displaying their own saftey condition

![saftey](./assets/saftey.png)

## Troubleshooting

Test Run

- **Challenge:** Had some issues at the start trying to populate the dashboard with the `demo-data.js`
- **Solution:** Instead of powershell, used WSL and it resolved the issue of the command not being recognized

## Acknowledgements
- Had AI help create the tables, frontend, server, and helper files

## References
- https://azurecosmosdb.github.io/labs/dotnet/labs/03-querying_in_azure_cosmosdb.html
- https://learn.microsoft.com/en-us/azure/cosmos-db/quickstart-nodejs?pivots=programming-language-ts
- https://learn.microsoft.com/en-us/azure/cosmos-db/sdk-nodejs
