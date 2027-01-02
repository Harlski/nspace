/** Rows and buttons that stay the same ones while something on them changes: a press on something that is put in anew gets lost. */
import { el, type Child } from "./coursesDom.js";
import { faceOf } from "./hallFaces.js";
import type { HallFace } from "./hallTypes.js";

const only = (children: readonly Child[]): Node[] => children.flatMap((c) => (!c ? [] : typeof c === "string" ? [document.createTextNode(c)] : [c]));

/** Leaves alone what is there already. */
export function put(box: HTMLElement, ...children: Child[]): void {
  const next = only(children);
  if (next.length === box.childNodes.length && next.every((c, i) => c === box.childNodes[i])) return;
  box.replaceChildren(...next);
}

/** So many faces next to each other say enough. The number stands beside them. */
const FACES = 4;

export class Rows {
  private readonly kept = new Map<string, HTMLElement>();
  private readonly drawn = new WeakMap<HTMLElement, string>();

  keep<T extends HTMLElement>(id: string, make: () => T): T {
    let e = this.kept.get(id) as T | undefined;
    if (!e) this.kept.set(id, (e = make()));
    return e;
  }
  /** Again only when `says` is something else. */
  fill(box: HTMLElement, says: string, make: () => Child[]): void {
    if (this.drawn.get(box) === says) return;
    this.drawn.set(box, says);
    box.replaceChildren(...only(make()));
  }
  faces(box: HTMLElement, players: readonly HallFace[], most = FACES): void {
    this.fill(box, players.slice(0, most).map((p) => p.address).join(), () => players.slice(0, most).map((p) => faceOf(p.address)));
  }
  /** What is not on screen any more and does not come back. */
  drop(which: RegExp): void {
    for (const [id, e] of this.kept) if (which.test(id) && !e.isConnected) this.kept.delete(id);
  }
  /** A row with faces, two lines and something at its end. */
  row(id: string, className: string): { root: HTMLElement; faces: HTMLElement; text: HTMLElement; end: HTMLElement } {
    const root = this.keep(id, () => el("div", `cwx-row ${className}`, el("span", "cwx-faces"), el("span", "cwx-row__text"), el("span", "cwx-row__end")));
    const [faces, text, end] = root.children as unknown as [HTMLElement, HTMLElement, HTMLElement];
    return { root, faces, text, end };
  }
}
