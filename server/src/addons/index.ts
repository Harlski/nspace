import type { Express, RequestHandler } from "express";
import {
  addonSnapshot,
  addonState,
  enableAddons,
  listAddons,
  registerAddon,
  resetAddon,
  setAddonEnabled,
} from "./host.js";
import { createMeasureAddon } from "./measure.js";

/** Every addon the server knows. All are off until named in `SERVER_ADDONS` or switched on by an admin. */
export function startAddons(): void {
  registerAddon(createMeasureAddon());
  enableAddons(process.env.SERVER_ADDONS);
}

/** Switching here lasts until the next restart; `SERVER_ADDONS` decides what is on at boot. */
export function registerAddonRoutes(app: Express, requireAdmin: RequestHandler): void {
  app.get("/api/admin/addons", requireAdmin, (_req, res) => {
    res.json({ addons: listAddons() });
  });

  app.get("/api/admin/addons/:name", requireAdmin, (req, res) => {
    const name = String(req.params.name);
    if (addonState(name) === null) {
      res.status(404).json({ error: "unknown_addon" });
      return;
    }
    const data = addonSnapshot(name) ?? null;
    res.json({ name, state: addonState(name), data });
  });

  app.post("/api/admin/addons/:name", requireAdmin, (req, res) => {
    const name = String(req.params.name);
    if (addonState(name) === null) {
      res.status(404).json({ error: "unknown_addon" });
      return;
    }
    const action = (req.body as { action?: unknown } | undefined)?.action;
    if (action === "reset") resetAddon(name);
    else if (action === "on" || action === "off") setAddonEnabled(name, action === "on");
    else {
      res.status(400).json({ error: "invalid_action" });
      return;
    }
    res.json({ name, state: addonState(name) });
  });
}
