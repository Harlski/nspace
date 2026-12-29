import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BILLBOARD_ADVERTS_CATALOG, billboardPictureUrl } from "./billboardAdvertsCatalog.js";

const publicFile = (url: string): string => path.join(import.meta.dirname, "../../public", url);

describe("built-in billboard pictures", () => {
  const stored = [...new Set(BILLBOARD_ADVERTS_CATALOG.flatMap((a) => a.slides))];

  it.each(stored)("%s has a lighter copy, and its own address still works", (url) => {
    const light = billboardPictureUrl(url);
    expect(light).toBe(url.replace(".png", ".webp"));
    expect(existsSync(publicFile(url))).toBe(true);
    expect(statSync(publicFile(light)).size).toBeLessThan(statSync(publicFile(url)).size / 5);
  });

  it("leaves every other picture alone", () => {
    for (const url of ["", "/nim-billboard-chart-placeholder.png", "/api/x/a.png", "https://example.com/nimiq-bb.png"]) {
      expect(billboardPictureUrl(url)).toBe(url);
    }
  });
});
