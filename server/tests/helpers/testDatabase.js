import { MongoMemoryReplSet } from "mongodb-memory-server";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";

export async function startTestDatabase(t) {
  const replica = await MongoMemoryReplSet.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.24" },
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  t.after(async () => {
    try {
      await disconnectDatabase();
    } finally {
      await replica.stop();
    }
  });
  return connectDatabase(replica.getUri("habitforge_test"));
}
