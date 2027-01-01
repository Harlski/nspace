/** How high somebody got in Big Bounce, as people read it. Shared with the client. */
const LIGHT_YEAR = 9.4607e15;
const raised = (n: number): string => [...String(n)].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");

/** `tenths` of a meter, of which there is no end. `lightYears`: the unit in the language of `locale`. */
export function heightText(tenths: number, locale: string, lightYears: string): string {
  const meters = tenths / 10;
  if (meters < 1000) return `${meters.toFixed(1)} m`;
  const [n, unit] = meters < LIGHT_YEAR ? [meters / 1000, "km"] : [meters / LIGHT_YEAR, lightYears];
  return `${n < 1e15 ? new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 3 }).format(n) : `10${raised(Math.floor(Math.log10(n)))}`} ${unit}`;
}
