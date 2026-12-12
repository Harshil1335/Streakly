import { app } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { once } from "node:events";

try {
  const connection = await connectDatabase(env.MONGODB_URI);
  connection.on("error", error => console.error("Database connection error", error.name));
  await Promise.all(Object.values(connection.models).map(model => model.init()));
  const server = app.listen(env.PORT);
  await once(server, "listening");
  console.log("Streakly API listening on port", env.PORT);
  const shutdown = () => server.close(async () => {
    await disconnectDatabase();
  });
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} catch (error) {
  console.error("Server startup failed", error.name);
  await disconnectDatabase();
  process.exitCode = 1;
}
