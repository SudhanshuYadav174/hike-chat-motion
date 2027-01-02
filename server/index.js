import { database, init } from "./db.js";
import { createApp } from "./app.js";
const pool = database(process.env.DATABASE_URL);
await init(pool);
createApp(pool).listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log("Hike is listening"),
);
