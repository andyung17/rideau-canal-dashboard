# CST8916 Final Project Assignment: Rideau Canal Dashboard

**Student Name**: Andy Ung <br/>
**Student ID**: 041299387 <br/>
**Course**: CST8915 Remote Data and RT Applications <br/>
**Semester**: Fall 2026 <br/>

---

## Overview

### Features


### Technologies Used

## Prerequisites

## Installation

## Configuration

## API Endpoints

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
