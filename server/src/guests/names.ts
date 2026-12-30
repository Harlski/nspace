/** Names for people who have not chosen one. Nobody can type a name in here, so nobody has to check one. */
import { createHash } from "node:crypto";

const FIRST = [
  "Swift", "Bold", "Calm", "Keen", "Lucky", "Neon", "Pixel", "Cosmic", "Turbo", "Mighty", "Silent", "Happy", "Golden", "Brave", "Clever", "Sunny",
  "Misty", "Snowy", "Merry", "Jolly", "Velvet", "Amber", "Coral", "Mellow", "Nimble", "Breezy", "Curious", "Dandy", "Fuzzy", "Gentle", "Lively", "Rapid",
] as const;
const LAST = [
  "Fox", "Panda", "Otter", "Hawk", "Star", "Comet", "Owl", "Turtle", "Finch", "Wolf", "Cloud", "Sparrow", "Maple", "Lynx", "Badger", "Heron",
  "Koala", "Dolphin", "Falcon", "Hedgehog", "Lantern", "Meteor", "Narwhal", "Pebble", "Penguin", "Puffin", "Raven", "Robin", "Seal", "Tiger", "Walrus", "Willow",
] as const;

/** 1024 of them. The same id has the same name every time. */
export function guestNameFor(guestId: string): string {
  const h = createHash("sha256").update(guestId).digest();
  return `${FIRST[h[0]! % FIRST.length]} ${LAST[h[1]! % LAST.length]}`;
}
