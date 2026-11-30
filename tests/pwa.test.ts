import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";
import { startupImages } from "@/lib/pwa";

/** Width and height of a PNG file. */
function pngSize(path: string) {
  const file = readFileSync(path);
  expect(file.subarray(1, 4).toString(), path).toBe("PNG");
  return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
}

describe("web app manifest", () => {
  const data = manifest();

  it("has every picture it names, in the size it says", () => {
    const images = [
      ...(data.icons ?? []),
      ...(data.screenshots ?? []),
      ...(data.shortcuts ?? []).flatMap((shortcut) => shortcut.icons ?? []),
    ];
    expect(images.length).toBeGreaterThan(10);
    for (const image of images) {
      expect(pngSize(`public${image.src}`), image.src).toBe(image.sizes);
    }
  });

  it("has what browsers need to install the app", () => {
    const sizes = data.icons?.map((icon) => `${icon.sizes} ${icon.purpose}`);
    expect(sizes).toContain("192x192 any");
    expect(sizes).toContain("512x512 any");
    expect(sizes).toContain("512x512 maskable");
    expect(data.display).toBe("standalone");
  });

  it("only opens pages that exist", () => {
    for (const url of [
      data.start_url ?? "",
      ...(data.shortcuts ?? []).map((shortcut) => shortcut.url),
    ]) {
      const path = url.split(/[?#]/)[0];
      expect(existsSync(`app${path}/page.tsx`), url).toBe(true);
    }
  });
});

describe("launch screens", () => {
  it("match the files, in the size of the screen", () => {
    expect(startupImages.map(({ url }) => url.replace("/splash/", "")).sort()).toEqual(
      readdirSync("public/splash").sort(),
    );
    for (const { url } of startupImages) {
      const [width, height, ratio] = url.match(/\d+/g)!.map(Number);
      expect(pngSize(`public${url}`)).toBe(`${width * ratio}x${height * ratio}`);
    }
  });
});

describe("service worker", () => {
  it("keeps its offline page and the workout page", () => {
    const code = readFileSync("public/sw.js", "utf8");
    for (const [, path] of code.matchAll(/const (?:OFFLINE|WORKOUT) = "(.+?)"/g)) {
      expect(
        existsSync(`public${path}`) || existsSync(`app${path}/page.tsx`),
        path,
      ).toBe(true);
    }
  });
});
