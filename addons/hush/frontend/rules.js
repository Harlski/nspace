/** How people walk. The same as in `server/src/communityGames/kinds/dark.ts`, where the reasons are. */
export const H = {
  walkMs: 165,
  heavyMs: 5,
  mostCarried: 9,
  sight: 3,
  glow: 5,
  view: 5.6,
  callReach: 9,
  callRestMs: 900,
  waveMs: 55,
  glowMs: 1800,
  home: 1,
  forgive: 0.45,
  brightMs: 6000,
  outMs: 900,
  flareMs: 1500,
};
/** None, up, right, down, left. */
export const DX = [0, 0, 1, 0, -1];
export const DY = [0, -1, 0, 1, 0];
export const back = (d) => (d === 0 ? 0 : ((d + 1) % 4) + 1);

export const stepOf = (carried) => H.walkMs + H.heavyMs * carried;
const can = (w, d, free) => d !== 0 && free(w.x + DX[d], w.y + DY[d]);

function turn(w, t, free) {
  if (can(w, w.want, free)) w.dir = w.want;
  else if (w.want === 0 || !can(w, w.dir, free)) w.dir = 0;
  w.at = t;
}
export function walk(w, t, free, enter, on) {
  while (w.dir !== 0 && t >= w.at + w.step) {
    const at = w.at + w.step;
    w.x += DX[w.dir];
    w.y += DY[w.dir];
    w.at = at;
    enter();
    turn(w, at, free);
    on(at);
  }
}
export function press(w, want, t, free) {
  w.want = want;
  if (want === 0 || want === w.dir) return;
  if (w.dir === 0) return turn(w, t, free);
  const done = Math.min(1, (t - w.at) / w.step);
  if (want === back(w.dir)) {
    w.x += DX[w.dir];
    w.y += DY[w.dir];
    w.dir = want;
    w.at = Math.round(t - (1 - done) * w.step);
  } else if (done < H.forgive && can(w, want, free)) {
    w.dir = want;
    w.at = t;
  }
}
export function placeOf(w, t) {
  const part = w.dir === 0 ? 0 : Math.min(1, Math.max(0, (t - w.at) / w.step));
  return { x: w.x + DX[w.dir] * part, y: w.y + DY[w.dir] * part };
}
