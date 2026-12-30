/**
 * What somebody without an account may do. The server only listens to these messages from them, so nothing that is
 * added later opens to guests by itself. The client hides the rest, or asks them to sign in (`docs/guests.md`).
 */
import { isArcadeRoomId } from "./arcadeRoom.js";
import { isGameWorldRoomId } from "../gameWorlds.js";
import { isHallRunRoomId } from "../hall/rooms.js";

/** The emojis of the wheel (`client/src/ui/emoteWheelEmotes.ts`, a test compares them). Guests say these and nothing else. */
export const GUEST_EMOJIS: ReadonlySet<string> = new Set(["👍", "❤️", "😂", "🎉", "😮", "😢", "🔥", "👏", "🙌", "🤔", "😎", "🙏", "🤓", "😍", "😭", "💀", "👀", "💯", "✨", "💪", "🦟"]);

const ALWAYS: ReadonlySet<string> = new Set(["clientPing", "playTrace", "setViewInterest", "movementWatchClickIntent", "moveTo", "wave", "blockPlayer", "hall"]);
/** What a page sends by itself. Nobody is asked to sign in because of it. */
const QUIET: ReadonlySet<string> = new Set(["achievementSignal", "chatTyping", "listRooms", "nimSendIntent", "campaignImpression", "roomLikesSeen", "listOnlinePlayers"]);
/** Into the world of a game, and out of it. Never an invitation of their own. */
const GAME_CALLS: ReadonlySet<unknown> = new Set(["banner.enter", "place.enter", "place.room", "place.mode", "game.leave"]);

/** `quiet`: nothing happens. `signIn`: nothing happens, and they are told that it takes an account. `plays`: they are in the world of a game. */
export function guestMay(msg: Record<string, unknown>, plays: boolean): "yes" | "quiet" | "signIn" {
  const type = typeof msg.type === "string" ? msg.type : "";
  if (ALWAYS.has(type)) return "yes";
  if (type === "chat") return typeof msg.text === "string" && GUEST_EMOJIS.has(msg.text.trim()) ? "yes" : "signIn";
  if (type === "addonCall") return plays || GAME_CALLS.has(msg.fn) ? "yes" : "signIn";
  return QUIET.has(type) ? "quiet" : "signIn";
}

/** They are in the Arcade and in the games there, and nowhere else. */
export const guestMayBeIn = (roomId: string): boolean => isArcadeRoomId(roomId) || isHallRunRoomId(roomId) || isGameWorldRoomId(roomId);
