import { collectUpdates } from "./collect.js";

// Only the addresses are bundled: a picture is fetched when it is shown.
const images = import.meta.glob<string>("../../../patchnote/versions/*/cards/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const lists = import.meta.glob<unknown>("../../../patchnote/versions/*/cards/cards.json", {
  eager: true,
  import: "default",
});

/** For the splash and the Updates tab: only what players can notice. */
export const GAME_UPDATES = collectUpdates(lists, images, "game");
/** For the patch notes page: admin work too. */
export const PATCHNOTES_UPDATES = collectUpdates(lists, images, "patchnotes");
