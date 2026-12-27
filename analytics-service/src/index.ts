import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startAnalyticsService } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../../.env") });
dotenv.config({ path: path.join(__dirname, "../.env"), override: true });

startAnalyticsService();

// Read-only service: nothing to flush. As PID 1 it would otherwise ignore SIGTERM and every stop
// would take Docker's full 10 s grace period.
process.on("SIGTERM", () => process.exit(0));
