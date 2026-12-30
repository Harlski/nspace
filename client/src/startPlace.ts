/**
 * Where somebody with an account wants to begin: in the Hub, or in the Arcade with its games. They choose on the login
 * card, and the browser keeps what they chose. Nothing is kept about the Hub, which is where everybody else begins.
 */
export type StartPlace = "hub" | "arcade";

const KEY = "nspace_start_place";

export function startPlace(): StartPlace {
  try {
    return localStorage.getItem(KEY) === "arcade" ? "arcade" : "hub";
  } catch {
    return "hub";
  }
}

export function keepStartPlace(place: StartPlace): void {
  try {
    if (place === "arcade") localStorage.setItem(KEY, place);
    else localStorage.removeItem(KEY);
  } catch {
    /* Then they choose again next time. */
  }
}
