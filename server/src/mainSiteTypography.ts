/**
 * Main-site typography aligned with [@nimiq/style](https://nimiq.github.io/submodules/style/demo.html)
 * (Muli + Fira Mono; same stacks as `nimiq-style.min.css`).
 */

/** Muli (Nimiq UI) + Fira Mono (wallet / numeric mono), served with the client: `client/public/fonts`. */
export function mainSiteNimiqFontLinkTags(): string {
  return `<link rel="preload" href="/fonts/muli-v34-latin.woff2" as="font" type="font/woff2" crossorigin/>
<link rel="stylesheet" href="/fonts/main-site.css"/>`;
}

/** Base font stacks for server-rendered `body.ms-site` pages. */
export function mainSiteTypographyCss(): string {
  return `
    html {
      font-size: 16px;
      font-family: Muli, Mulish, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans,
        Ubuntu, Cantarell, "Helvetica Neue", sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility;
    }
    body.ms-site {
      font-family: inherit;
      font-weight: 600;
      font-size: 1rem;
      line-height: 1.45;
    }
    body.ms-site .ms-mono,
    body.ms-site .mono,
    .ms-mono {
      font-family: "Fira Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    }
  `;
}

/** @deprecated Use {@link mainSiteNimiqFontLinkTags} */
export function analyticsFontLinkTags(): string {
  return mainSiteNimiqFontLinkTags();
}

/** @deprecated Use {@link mainSiteTypographyCss} */
export function analyticsPageRootCss(): string {
  return mainSiteTypographyCss();
}
