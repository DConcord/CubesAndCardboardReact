import { describe, expect, it } from "vitest";
import { findArt } from "./trimBars";

/** A black image with lighter art in the given area. Noise shifts some pixels by one step, as Brave does. */
function image(
  width: number,
  height: number,
  art: { x: number; y: number; width: number; height: number },
  noise = false
) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  if (noise) for (let i = 0; i < pixels.length; i += 7) pixels[i] = 1;
  for (let y = art.y; y < art.y + art.height; y++)
    for (let x = art.x; x < art.x + art.width; x++) pixels[(y * width + x) * 4] = 40;
  return findArt(pixels, width, height);
}

describe("findArt", () => {
  it.each([
    ["wide art", { x: 0, y: 19, width: 100, height: 61 }],
    ["tall art", { x: 15, y: 0, width: 69, height: 100 }],
    ["tall art that is itself black at the top", { x: 15, y: 9, width: 70, height: 91 }],
  ])("trims the API's bars from %s", (_name, art) => {
    const found = image(100, 100, art);
    expect(found).toMatchObject(art.x ? { x: art.x, width: art.width, height: 100 } : art);
  });

  it("trims the bars when the browser adds noise", () => {
    const art = { x: 0, y: 19, width: 100, height: 61 };
    expect(image(100, 100, art, true)).toEqual(art);
  });

  it.each([
    ["art without bars", { x: 0, y: 0, width: 100, height: 100 }],
    ["art that is black on one side", { x: 30, y: 0, width: 70, height: 100 }],
    ["uneven black edges", { x: 10, y: 0, width: 75, height: 100 }],
    ["a thin black border line", { x: 0, y: 1, width: 100, height: 98 }],
    ["art surrounded by black", { x: 20, y: 20, width: 60, height: 60 }],
    ["an all-black image", { x: 0, y: 0, width: 0, height: 0 }],
  ])("leaves %s alone", (_name, art) => expect(image(100, 100, art)).toBeUndefined());

  it("leaves images that are not square alone", () =>
    expect(image(100, 80, { x: 10, y: 0, width: 80, height: 80 })).toBeUndefined());
});
