/**
 * People without an account. There are two kinds: guests of a Play Space, who came by its link and stay in it
 * (`directInvite/`), and guests of the Arcade, who came by the front page (`docs/guests.md`). Neither has a wallet.
 * Their id is made by the server and signed into their session, so it says what they are.
 */
const PLAIN = "arcade-";
/** Started by an admin while the Arcade is open to admins only, to see it as a guest does. */
const PREVIEW = "arcade-preview-";

export const isGuest = (address: string): boolean => /^guest:/i.test(address);
export const isArcadeGuest = (address: string): boolean => /^guest:arcade-/i.test(address);
export const isPreviewGuest = (address: string): boolean => /^guest:arcade-preview-/i.test(address);

export const arcadeGuestId = (key: string, preview: boolean): string => `${preview ? PREVIEW : PLAIN}${key}`;
/** What a browser says it was before. */
export const isArcadeGuestId = (id: unknown): id is string => typeof id === "string" && /^arcade-(preview-)?[0-9a-f]{24}$/.test(id);
