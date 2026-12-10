"use strict";

const { CosmosClient } = require("@azure/cosmos");

function createCosmosSource({ endpoint, key, database, container }) {
  const client = new CosmosClient({
    endpoint,
    key,
    connectionPolicy: {
      requestTimeout: 10000,
      retryOptions: { maxRetryAttemptCount: 2, maxWaitTimeInSeconds: 10 },
    },
  });
  const items = client.database(database).container(container).items;

  return {
    /** Newest 5-minute window for one location, or undefined if none exist yet. */
    async getLatest(location) {
      const { resources } = await items
        .query(
          {
            query:
              "SELECT TOP 1 * FROM c WHERE c.location = @location ORDER BY c.windowEnd DESC",
            parameters: [{ name: "@location", value: location }],
          },
          { partitionKey: location },
        )
        .fetchAll();
      return resources[0];
    },

    async getHistory(location, sinceIso) {
      const { resources } = await items
        .query(
          {
            query:
              "SELECT * FROM c WHERE c.location = @location AND c.windowEnd >= @since ORDER BY c.windowEnd ASC",
            parameters: [
              { name: "@location", value: location },
              { name: "@since", value: sinceIso },
            ],
          },
          { partitionKey: location },
        )
        .fetchAll();
      return resources;
    },
  };
}

module.exports = { createCosmosSource };
