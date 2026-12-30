import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { el } from "./coursesDom.js";

/** The face of a player. Their name has to stand somewhere else. */
export function faceOf(address: string): HTMLImageElement {
  const img = el("img", "cwx-face");
  img.alt = "";
  img.draggable = false;
  void identiconDataUrl(address).then((url) => {
    if (url) img.src = url;
  }, () => {});
  return img;
}
