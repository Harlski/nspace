/** "How to play" in a post, the same as in the hall. Loaded when somebody asks for it. */
import { t } from "@nspace/i18n";
import type { HallPostGameId } from "../../../server/src/hall/postLink.js";
import { Demo } from "../connected/hallDemo.js";
import { GAMES } from "../connected/hallGames.js";
import { HallInfo } from "../connected/hallInfo.js";

export class HowTo {
  private readonly info: HallInfo;
  constructor(parent: HTMLElement, private readonly id: HallPostGameId, me: string) {
    let demo: Demo | null = null;
    this.info = new HallInfo(parent, (game) => {
      const { scenes, side } = GAMES[game];
      demo ??= new Demo(scenes(false), { side, me, label: t(`hall.about.${game}`), as: "page" });
      demo.play();
      return demo.root;
    });
  }
  get isOpen(): boolean {
    return this.info.isOpen;
  }
  toggle(): void {
    this.info.toggle(this.id, { mode: "alone" });
  }
}
