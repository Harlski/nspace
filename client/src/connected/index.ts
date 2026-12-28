import { t } from "@nspace/i18n";
import type { ServerMessage } from "../net/ws.js";
import { topWindow, windowClosed, windowOpened } from "../ui/oneWindow.js";
import type { OverlayBackStack } from "../ui/overlayBackStack.js";
import type { WorldController, WorldFeatures, WorldHost, WorldPanel } from "./shared.js";
import "./shared.css";
import { createFriends } from "./friends.js";
import { createHomes } from "./homes.js";
import { createCourses } from "./courses.js";

/** One game session owns these windows, including their back-button entries. */
export function mountConnectedWorld(
  host: Omit<WorldHost, "opened" | "closed" | "visitHome" | "friendsOpen">,
  back: OverlayBackStack,
  featuresChanged: (features: WorldFeatures) => void = () => {}
) {
  const notices = document.createElement("div");
  notices.className = "cw-notices";
  host.parent.append(notices);
  let active: WorldPanel | null = null;
  let popping: WorldPanel | null = null;
  let features: WorldFeatures = { friends: false, homes: false, courses: false };
  const forWindow = (id: WorldPanel): WorldHost => ({
    ...host,
    notices,
    friendsOpen: () => features.friends,
    get visitHome() {
      return features.homes ? (address: string) => panels.homes.openPlayer?.(address) : undefined;
    },
    opened(close) {
      windowOpened(id, close);
      active = id;
      back.push(id, () => {
        // The history handler removes its own entry after the callback.
        popping = id;
        try { close(); } finally { popping = null; }
      });
    },
    closed() {
      if (active === id) active = null;
      windowClosed(id);
      if (popping !== id) back.dismiss(id);
    },
  });
  const panels: Record<WorldPanel, WorldController> = {
    friends: createFriends(forWindow("friends")),
    homes: createHomes(forWindow("homes")),
    courses: createCourses(forWindow("courses")),
  };
  const all = Object.values(panels);
  function setFeatures(next: WorldFeatures): void {
    const lost = (Object.keys(panels) as WorldPanel[]).filter((id) => features[id] && !next[id]);
    features = next;
    for (const id of lost) panels[id].reset();
    featuresChanged(next);
  }
  const allowed = () => !!host.self() && !host.self().startsWith("guest:");
  return {
    open(id: WorldPanel, player?: string) {
      if (!allowed() || !features[id]) return;
      if (host.game.isRoomChangePending()) {
        host.toast(t("world.changingRoom"));
        return;
      }
      const panel = panels[id];
      if (player && panel.openPlayer) panel.openPlayer(player);
      else panel.open();
    },
    handleKey(event: KeyboardEvent): boolean {
      if (!active || topWindow() !== active) return false;
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        panels[active].close();
      }
      return true;
    },
    receive(msg: ServerMessage) {
      if (msg.type === "welcome") {
        if (allowed()) for (const panel of all) panel.receive(msg);
      } else if (msg.type === "connectedFeatures") {
        setFeatures({ friends: msg.friends, homes: msg.homes, courses: msg.courses });
      } else if (msg.type === "homes" || msg.type === "courses") {
        panels[msg.type].receive(msg);
      } else if (msg.type.startsWith("friends")) {
        panels.friends.receive(msg);
      }
    },
    frame(now: number) {
      panels.courses.frame?.(now);
    },
    dispose() {
      if (active) panels[active].close();
      for (const panel of all) panel.dispose();
      notices.remove();
    },
  };
}
