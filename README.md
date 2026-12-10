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

## Configuration

## API Endpoints

GET `/api/health`

## Deployment to Azure App Service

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
