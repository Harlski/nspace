/** The banners of games in a room, with the pictures that they have now. Who was in a game is not shown on them. */
import type { Game } from "../game/Game.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { GameBanners } from "../communityGames/banner.js";
import { addonBanner, hallBanner, hallTitle, isHallBanner, type BannerGame } from "../communityGames/hallBanners.js";
import { manifestOf, type Manifest } from "./gameReplay.js";

export function drawBanners(game: Game): void {
  const known = new Map<string, Manifest | null>();
  const entry = (id: string): BannerGame | undefined => {
    if (isHallBanner(id)) return hallBanner(id);
    const m = known.get(id);
    return m ? addonBanner({ ...m, titles: {} }) : undefined;
  };
  const title = (id: string): string => (isHallBanner(id) ? hallTitle(id) : (known.get(id)?.strings.en!.title ?? id));
  const banners = new GameBanners({ game, entry, title, playable: () => false, picture: identiconDataUrl });
  game.setGameBannerDrawer({
    mount(id, gameId, root) {
      if (!isHallBanner(gameId) && !known.has(gameId)) {
        known.set(gameId, null);
        void manifestOf(gameId).then((m) => {
          known.set(gameId, m);
          banners.sync();
        });
      }
      return banners.mount(id, gameId, root);
    },
    tapped: () => true,
  });
}
