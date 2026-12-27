/**
 * The icons of `nimiq-icons` that the client uses. The build leaves out the others
 * (`client/vite.nimiqIcons.ts`), so add an id here to use a new one.
 */
export const NIMIQ_ICON_IDS = [
  "check",
  "duotone-document",
  "eye",
  "eyeslash",
  "logos-nimiq-hexagon-outline-mono",
  "person-1",
  "starburst",
  "thumbs-up",
] as const;

export type NimiqIconId = (typeof NIMIQ_ICON_IDS)[number];
