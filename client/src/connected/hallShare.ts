/** A link goes to somebody: with what the phone has for that, and otherwise into the clipboard. */
export async function shareLink(title: string, url: string, copied: string, tell: (text: string) => void): Promise<void> {
  try {
    if (matchMedia("(pointer: coarse)").matches && navigator.share) await navigator.share({ title, url });
    else {
      await navigator.clipboard.writeText(url);
      tell(copied);
    }
  } catch (e) {
    // They changed their mind, or it has to be copied by hand.
    if (!(e instanceof DOMException && e.name === "AbortError")) tell(url);
  }
}
