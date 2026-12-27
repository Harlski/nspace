/**
 * Colour of the phone's own bar above the page. In the colour of what is under it the picture runs
 * to the edge of the screen, as it does in an app.
 */
export function setSystemBar(color: string | null): void {
  const found = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (color === null) {
    found?.remove();
    return;
  }
  const meta = found ?? document.createElement("meta");
  meta.name = "theme-color";
  meta.content = color;
  if (!found) document.head.append(meta);
}
