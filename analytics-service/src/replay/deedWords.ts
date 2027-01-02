/**
 * Says what a player did in a game, in the Wilds or in the shop, from the `kind` and `payload` that
 * `server/src/replay/deeds.ts` and `communityGames/engine.ts` log. The viewer and the AI review
 * both show it as it is, so nothing in it may name another player.
 */
type Payload = Record<string, unknown>;

/** `usable-shaper-disco-ball`, `Green Slime` → `disco ball`, `green slime` */
function plain(id: unknown): string {
  return String(id ?? "")
    .replace(/^[a-z]+-shaper-/, "")
    .replace(/[-_]+/g, " ")
    .trim()
    .toLowerCase();
}

const one = (id: unknown): string => `${/^[aeiou]/.test(plain(id)) ? "an" : "a"} ${plain(id)}`;
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const plus = (words: string, detail: unknown): string => (detail ? `${words} ${String(detail)}` : words);
/** Seconds as `40 s` or `3 min`. */
const long = (s: number): string => (s < 60 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);

/** Something done while playing a game or in the Wilds. */
const PLAY: Record<string, (p: Payload) => string> = {
  goal: () => "Scored a goal",
  match_goal: (p) => `Got a goal in a soccer match, ${num(p.scored)} : ${num(p.against)}`,
  match_over: (p) => {
    const how = { won: "Won", lost: "Lost" }[String(p.result)] ?? "Drew";
    const why = p.why !== "opponent_left" ? "" : p.result === "won" ? ", the other player left" : ", left early";
    return `${how} a soccer match ${num(p.scored)} : ${num(p.against)}${why}`;
  },
  maze_finished: (p) => plus("Finished the maze", p.position && `as number ${num(p.position)}`),
  mosquito_tag_raise: () => "Called for Mosquito Tag",
  mosquito_tag_cancel: () => "Called Mosquito Tag off",
  mosquito_tag_join: () => "Joined Mosquito Tag",
  mosquito_tag_start: () => "Started Mosquito Tag",
  mosquito_tag_leave: () => "Left Mosquito Tag",
  community_game_start: (p) => `Began a game of ${plain(p.addonId)}`,
  // With points it was in a world of its own, where only they themselves can leave it early.
  community_game_end: (p) => `Game of ${plain(p.addonId)} over after ${long(num(p.seconds))}${p.points === undefined ? (p.why === "left" ? ", somebody left" : "") : `, with ${num(p.points)} points`}`,
  hall_banner: (p) => `Jumped into the banner of ${plain(p.game)}`,
  hall_line: (p) => `Got in line for a game of ${plain(p.game)}`,
  hall_invite: (p) => `Invited others to a game of ${plain(p.game)}`,
  hall_ask: (p) => `Asked somebody to a game of ${plain(p.game)}`,
  hall_join: (p) => `Joined a game of ${plain(p.game)}`,
  hall_start: (p) => `Began a game of ${plain(p.game)} ${p.mode === "together" ? `with ${num(p.players) - 1} more` : p.mode === "daily" ? "on the floor of the day" : "alone"}`,
  hall_end: (p) => `${p.left ? "Left" : p.mode !== "together" ? "Finished" : num(p.place) === 1 && num(p.points) > 0 ? "Won" : `Came in place ${num(p.place)} in`} a game of ${plain(p.game)} with ${num(p.points)} points`,
  wilds_gain: (p) => `Got ${Object.entries((p.items ?? {}) as Record<string, number>).map(([id, n]) => `${n} ${plain(id)}`).join(", ")}`,
  wilds_kill: (p) => `Beat ${one(p.enemy)}${p.shared ? " together with others" : ""}`,
  wilds_knockout: (p) => plus("Was knocked out", p.by && `by ${one(p.by)}`),
  wilds_level: (p) => `Reached level ${num(p.level)}`,
  wilds_gate_opened: () => "Paid for the way on in the Wilds",
  wilds_cleared: (p) => `Reached the end of the Wilds${p.first ? " for the first time" : ""}`,
  wilds_ranked: (p) => `Ended a ranked run in the Wilds after ${long(num(p.timeMs) / 1000)}`,
};

const OTHER: Record<string, (p: Payload) => string> = {
  achievement: (p) => `Got the achievement “${String(p.title ?? plain(p.id))}”`,
  cosmetic_unlocked: (p) => `Got ${String(p.name ?? "something to wear")}`,
  item_used: (p) => `Used ${plain(p.item)}`,
  undo_build: () => "Took back a building step",
  membership_paid: (p) => plus("Became a member", p.level && `(${plain(p.level)})`),
};

/** `play`: it belongs to playing a game or the Wilds. Null for a kind without words of its own. */
export function deedWords(kind: string, payload: Payload): { text: string; play: boolean } | null {
  const play = Object.hasOwn(PLAY, kind);
  const say = play ? PLAY[kind] : Object.hasOwn(OTHER, kind) ? OTHER[kind] : undefined;
  return say ? { text: say(payload), play } : null;
}
