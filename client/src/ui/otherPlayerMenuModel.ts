/** Pure shape of the Other Player Menu (viewer + target → panels/rows). */

import { t } from "@nspace/i18n";

export type OtherPlayerMenuPanelId =
  | "root"
  | "actions"
  | "play"
  | "more"
  | "administrative";

export type OtherPlayerMenuRowId =
  | "view"
  | "wave"
  | "accept1v1"
  | "joinMosquitoTag"
  | "play"
  | "playGame"
  | "viewProfile"
  | "friends"
  | "homes"
  | "whisper"
  | "block"
  | "unblock"
  | "more"
  | "administrative"
  | "freeze";

export type OtherPlayerMenuRow = {
  id: OtherPlayerMenuRowId;
  label: string;
  kind: "drill" | "action";
  drillTo?: OtherPlayerMenuPanelId;
  disabled?: boolean;
  showIdenticon?: boolean;
  /** Community game of a `playGame` row. */
  gameId?: string;
};

export type OtherPlayerMenuPanel = {
  id: OtherPlayerMenuPanelId;
  /** Present on non-root panels for the header Back row. */
  title?: string;
  rows: OtherPlayerMenuRow[];
};

export type OtherPlayerMenuModel = {
  panels: Record<OtherPlayerMenuPanelId, OtherPlayerMenuPanel | undefined>;
};

export type OtherPlayerMenuModelInput = {
  username: string;
  challengeOpen: boolean;
  tagCallOpen: boolean;
  viewerIsGameAdmin: boolean;
  /** Asking to be friends, and going to their home. */
  social?: { friends: boolean; homes: boolean };
  targetIsGameAdmin: boolean;
  targetFrozen: boolean;
  /** The viewer blocked them, can block them, or (left out) neither: switched off, or an admin. */
  block?: "blocked" | "can";
  canWave?: boolean;
  /** One of the two plays without an account: there is no profile, no whisper and nothing to ask. */
  brief?: boolean;
  /** Community games this player can be asked to. */
  games?: readonly { id: string; icon: string; title: string }[];
};

export function buildOtherPlayerMenuModel(
  input: OtherPlayerMenuModelInput
): OtherPlayerMenuModel {
  const name = input.username.trim() || "Player";
  const blocked = input.block === "blocked";

  const adminRows: OtherPlayerMenuRow[] = [];
  if (input.viewerIsGameAdmin) {
    adminRows.push({
      id: "freeze",
      label: input.targetFrozen ? "Unfreeze Player" : "Freeze Player",
      kind: "action",
      disabled: input.targetIsGameAdmin,
    });
  }

  const moreRows: OtherPlayerMenuRow[] = [];
  if (adminRows.length > 0) {
    moreRows.push({
      id: "administrative",
      label: "Administrative",
      kind: "drill",
      drillTo: "administrative",
    });
  }

  const actionRows: OtherPlayerMenuRow[] = [
    { id: "viewProfile", label: "View Profile", kind: "action" },
  ];
  if (!blocked) {
    actionRows.push({ id: "whisper", label: "Whisper", kind: "action" });
    if (input.social?.friends) actionRows.push({ id: "friends", label: t("world.friends"), kind: "action" });
    if (input.social?.homes) actionRows.push({ id: "homes", label: t("world.visitHome"), kind: "action" });
  }
  if (input.block) {
    actionRows.push({ id: blocked ? "unblock" : "block", label: t(blocked ? "block.unblock" : "block.block"), kind: "action" });
  }
  if (moreRows.length > 0) {
    actionRows.push({
      id: "more",
      label: "More",
      kind: "drill",
      drillTo: "more",
    });
  }

  const rootRows: OtherPlayerMenuRow[] = input.brief ? [] : [
    {
      id: "view",
      label: `View ${name}`,
      kind: "drill",
      drillTo: "actions",
      showIdenticon: true,
    },
  ];
  if (input.canWave && !blocked) rootRows.push({ id: "wave", label: `👋 ${t("wave.wave")}`, kind: "action" });
  if (input.brief) {
    rootRows.push(...actionRows.filter((r) => r.id === "block" || r.id === "unblock"), ...moreRows);
    return { panels: { root: { id: "root", title: name, rows: rootRows }, actions: undefined, play: undefined, more: undefined, administrative: adminRows.length ? { id: "administrative", title: "Administrative", rows: adminRows } : undefined } };
  }
  if (input.challengeOpen && !blocked) {
    rootRows.push({
      id: "accept1v1",
      label: "⚽ Accept 1v1 challenge",
      kind: "action",
    });
  }
  if (input.tagCallOpen) {
    rootRows.push({
      id: "joinMosquitoTag",
      label: `\uD83E\uDD9F ${t("mosquitoTag.join")}`,
      kind: "action",
    });
  }

  const games = blocked ? [] : (input.games ?? []);
  if (games.length > 0) rootRows.push({ id: "play", label: t("games.play"), kind: "drill", drillTo: "play" });

  return {
    panels: {
      play:
        games.length > 0
          ? {
              id: "play",
              title: t("games.play"),
              rows: games.map((g) => ({ id: "playGame", label: `${g.icon} ${g.title}`, kind: "action", gameId: g.id })),
            }
          : undefined,
      root: { id: "root", rows: rootRows },
      actions: { id: "actions", title: name, rows: actionRows },
      more:
        moreRows.length > 0
          ? { id: "more", title: "More", rows: moreRows }
          : undefined,
      administrative:
        adminRows.length > 0
          ? {
              id: "administrative",
              title: "Administrative",
              rows: adminRows,
            }
          : undefined,
    },
  };
}
