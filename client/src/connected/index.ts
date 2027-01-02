import { t } from "@nspace/i18n";
import type { ServerMessage } from "../net/ws.js";
import { notes as noteColumn } from "../ui/notes.js";
import { topWindow, windowClosed, windowOpened } from "../ui/oneWindow.js";
import { gameLinkAsked, gameLinkDone } from "../invite/gameLink.js";
import type { HallGameId } from "./hallTypes.js";
import type { WorldController, WorldFeatures, WorldHost, WorldPanel } from "./shared.js";
import "./shared.css";
import { createAtlas } from "./atlas.js";
import { createFriends } from "./friends.js";
import { createHomes } from "./homes.js";
import { createCourses } from "./courses.js";
import { createHall } from "./hall.js";

/** One game session owns these windows. Their frame looks after Escape and the back button. */
export function mountConnectedWorld(
  host: Omit<WorldHost, "opened" | "closed" | "visitHome" | "friendsOpen" | "playerMade">,
  featuresChanged: (features: WorldFeatures, hallGames: readonly HallGameId[]) => void = () => {}
) {
  const notices = document.createElement("div");
  notices.className = "cw-notices";
  noteColumn(host.parent).append(notices);
  let active: WorldPanel | null = null;
  let games: readonly HallGameId[] = [];
  let features: WorldFeatures = { friends: false, homes: false, atlas: false, courses: false, hall: false };
  const forWindow = (id: WorldPanel): WorldHost => ({
    ...host,
    notices,
    friendsOpen: () => features.friends,
    games: () => (features.hall ? games : []),
    get visitHome() {
      return features.homes ? (address: string) => panels.homes.openPlayer?.(address) : undefined;
    },
    get playerMade() {
      return features.courses ? () => panels.courses.open() : undefined;
    },
    opened(close) {
      windowOpened(id, close);
      active = id;
    },
    closed() {
      if (active === id) active = null;
      windowClosed(id);
    },
  });
  const hall = createHall(forWindow("hall"));
  const panels: Record<WorldPanel, WorldController> = {
    friends: createFriends(forWindow("friends")),
    homes: createHomes(forWindow("homes")),
    atlas: createAtlas(forWindow("atlas")),
    courses: createCourses(forWindow("courses")),
    hall,
  };
  const all = Object.values(panels);
  function setFeatures(next: WorldFeatures, hallGames: readonly HallGameId[] = []): void {
    const lost = (Object.keys(panels) as WorldPanel[]).filter((id) => features[id] && !next[id]);
    features = next;
    games = hallGames;
    for (const id of lost) panels[id].reset();
    featuresChanged(next, hallGames);
  }
  /** The server has said what is open to them. */
  let told = false;
  /** They came with a link to somebody's game (`invite/gameLink.ts`). */
  function followLink(): void {
    const code = told ? gameLinkAsked() : null;
    if (!code || !host.arrived?.()) return;
    gameLinkDone();
    if (!features.hall) host.toast(t("hall.note.gameClosed"));
    else host.send({ type: "hall", op: "link", code });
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
    /** Whether one of these windows is in front: then no key is for the game. */
    takesKeys: (): boolean => !!active && topWindow() === active,
    receive(msg: ServerMessage) {
      if (msg.type === "welcome") {
        if (allowed()) for (const panel of all) panel.receive(msg);
      } else if (msg.type === "connectedFeatures") {
        told = true;
        setFeatures({ friends: msg.friends, homes: msg.homes, atlas: msg.atlas, courses: msg.courses, hall: msg.hall }, msg.hallGames);
      } else if (msg.type === "homes" || msg.type === "courses" || msg.type === "hall") {
        panels[msg.type].receive(msg);
      } else if (msg.type.startsWith("friends")) {
        panels.friends.receive(msg);
      } else if (msg.type.startsWith("atlas")) {
        panels.atlas.receive(msg);
      } else if (msg.type === "chat") hall.receive(msg);
    },
    frame(now: number) {
      panels.courses.frame?.(now);
      panels.hall.frame?.(now);
      followLink();
    },
    hidesRoom: (): boolean => panels.hall.hidesRoom?.() ?? false,
    covers: (): boolean => hall.covers(),
    roomShown: (roomId: string): void => hall.roomShown(roomId),
    /** See `HallWayIn`. */
    expects: (game: string): void => hall.expects(game),
    landing: () => hall.landing(),
    playing: (): boolean => panels.hall.playing?.() ?? false,
    calls: () => panels.hall.calls?.() ?? [],
    called: (action: string, id: number): void => panels.hall.called?.(action, id),
    dispose() {
      if (active) panels[active].close();
      for (const panel of all) panel.dispose();
      notices.remove();
    },
  };
}
