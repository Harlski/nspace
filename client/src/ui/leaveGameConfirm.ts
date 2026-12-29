import { t } from "@nspace/i18n";
import { ask } from "./window.js";

/** Nimiq Pay: confirm before hardware back exits the mini-app. */
export function showLeaveGameConfirm(): Promise<boolean> {
  return new Promise((resolve) => {
    ask({
      parent: document.body,
      id: "leave-game",
      title: t("confirm.leaveGame"),
      text: t("confirm.leaveGame.text"),
      yes: t("playerMenu.leave"),
      no: t("confirm.leaveGame.stay"),
      danger: true,
      onYes: () => resolve(true),
      onNo: () => resolve(false),
    });
  });
}
