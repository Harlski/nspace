/**
 * The two ways to play, with the same questions to both. A height `y` is as the world is drawn; `points` are
 * tenths of a meter. In `standard` a meter is a meter up to the top, in `infinite` they lie closer and closer.
 */
import { space } from "/addons/sdk/1/space.js";
import * as endless from "./endless.js";
import * as rules from "./rules.js";

const { B } = rules;
const LIGHT_YEAR = 9.4607e15;
const raised = (n) => [...String(n)].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]).join("");
/** Made once: they are used in every picture. */
let formats = null;
const inWords = (kind, n) => (formats ??= { all: new Intl.NumberFormat(space.lang), compact: new Intl.NumberFormat(space.lang, { notation: "compact", maximumSignificantDigits: 3 }) })[kind].format(n);

/** Up to the last one, as long as that can be read. */
export const countText = (n) => (n < 1e15 ? inWords("all", Math.floor(n)) : `${(n / 10 ** Math.floor(Math.log10(n))).toFixed(2)}·10${raised(Math.floor(Math.log10(n)))}`);

export function farText(meters) {
  if (meters < 1000) return `${meters < 100 ? meters.toFixed(1) : Math.floor(meters)} m`;
  const [n, unit] = meters < LIGHT_YEAR ? [meters / 1000, "km"] : [meters / LIGHT_YEAR, space.t("lightYears")];
  return `${n < 1e15 ? inWords("compact", n) : `10${raised(Math.floor(Math.log10(n)))}`} ${unit}`;
}

const shown = (l) => Math.max(0, Math.min(1, l.ageMs / 900, (B.lightMs - l.ageMs) / 1200));

export const WAYS = {
  standard: {
    id: "standard",
    endless: false,
    first: B.v0,
    airMs: rules.airMs,
    heightAt: rules.heightAt,
    angleAt: rules.angleAt,
    top: rules.peak,
    points: (v) => Math.round(rules.peak(v) * 10),
    height: (points) => points / 10,
    text: (points) => (points / 10).toFixed(1),
    now: (y) => y.toFixed(0),
    land: rules.land,
    gives: (l) => l.worth,
    lights: (world, ms) =>
      Array.from({ length: world.lights }, (_, i) => {
        const l = rules.lightAt(i, world.lights, world.seed, world.width, ms);
        return { ...l, shown: shown(l) };
      }),
  },
  infinite: {
    id: "infinite",
    endless: true,
    first: endless.E.first,
    airMs: endless.airMs,
    heightAt: endless.heightAt,
    angleAt: (v, from, held, ms) => endless.flown(v, from, held, ms).angle,
    top: endless.levelOf,
    points: (v) => Math.round(v * 10),
    height: (points) => endless.levelOf(points / 10),
    text: (points) => farText(points / 10),
    now: (y) => farText(endless.metersAt(y)),
    land: endless.land,
    gives: endless.gives,
    /** Only those between `from` and `to`. */
    lights(world, ms, from, to) {
      const out = [];
      for (let band = Math.max(0, Math.floor(from / endless.E.band)); band <= to / endless.E.band; band++)
        for (let i = 0; i < endless.E.inBand; i++) {
          const l = endless.lightIn(band, i, world.seed, world.width, ms);
          out.push({ ...l, shown: shown(l) });
        }
      return out;
    },
  },
};

/** Whole turns until then, also those that nobody can see. */
export function spunAt(way, v, from, held, ms) {
  if (!way.endless) return Math.max(0, Math.floor((rules.angleAt(v, from, held, ms) + 20) / 360));
  const { angle, more } = endless.flown(v, from, held, ms);
  return Math.max(0, Math.floor((angle + 20) / 360) + Math.floor(more));
}

/** Milliseconds until time slows down, and for how long; how fast they turn before; how crooked they may land. Null where it never does. */
export function slowOf(way, v) {
  if (!way.endless) return null;
  const { fly, slow, blur, more } = endless.flight(v);
  return { fly, slow, blur, each: more + blur / 360, limit: Math.max(B.perfect, endless.forgives(v)) };
}
