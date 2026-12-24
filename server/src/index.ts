import { createApp } from "./app.js";
import { databaseUrl, port } from "./config.js";
import { createPool } from "./db.js";

const db = createPool(databaseUrl());
// Without this, a dropped idle connection would crash the process.
db.on("error", (error) => console.error("Database connection error:", error.message));

createApp(db).listen(port, (error) => {
  if (error) throw error;
  console.log(`API listening on http://localhost:${port}`);
});
