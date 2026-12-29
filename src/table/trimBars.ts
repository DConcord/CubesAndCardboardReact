/*
 * The API pads game art to a 600x600 square with black bars. The new look fills that space itself,
 * so it trims them here. Remove this file once the API stops padding and the saved images are cleaned up.
 */

export type Crop = { x: number; y: number; width: number; height: number };

// Brave shifts a few of the pixels a page reads by one step, to prevent fingerprinting. Allow one step per color
const NEARLY_BLACK = 3;

/**
 * Finds the API's padding in RGBA pixels: black, the same width (within a pixel) on two opposite sides,
 * in a square image. Anything else, such as art that is simply dark at one edge, is left alone.
 */
export function findArt(pixels: Uint8ClampedArray, width: number, height: number): Crop | undefined {
  if (width !== height) return undefined;
  const size = width;
  const isBlack = (x: number, y: number) => {
    const i = (y * size + x) * 4;
    return pixels[i] + pixels[i + 1] + pixels[i + 2] <= NEARLY_BLACK;
  };
  const countBlackLines = (blackAt: (line: number, along: number) => boolean) => {
    let lines = 0;
    for (; lines < size; lines++)
      for (let along = 0; along < size; along++) if (!blackAt(lines, along)) return lines;
    return lines;
  };
  // The API only pads art that is at least 5% off square
  const isPadding = (a: number, b: number) => Math.abs(a - b) <= 1 && a + b >= size * 0.04 && a + b < size;

  const top = countBlackLines((line, x) => isBlack(x, line));
  const bottom = countBlackLines((line, x) => isBlack(x, size - 1 - line));
  const left = countBlackLines((line, y) => isBlack(line, y));
  const right = countBlackLines((line, y) => isBlack(size - 1 - line, y));
  const rows = isPadding(top, bottom);
  const columns = isPadding(left, right);
  if (rows === columns) return undefined;
  return rows
    ? { x: 0, y: top, width: size, height: size - top - bottom }
    : { x: left, y: 0, width: size - left - right, height: size };
}

// One entry per image address, kept until the page is reloaded
const finished = new Map<string, string>();
/** The address to show for this image, once trimArt has looked at it */
export const trimmedArt = (src: string) => finished.get(src);

/** Returns the address of a copy without bars, or the original if it has none or cannot be read. */
export async function trimArt(image: HTMLImageElement, src: string): Promise<string> {
  let result = src;
  try {
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    const art = findArt(context.getImageData(0, 0, width, height).data, width, height);
    if (art) {
      canvas.width = art.width;
      canvas.height = art.height;
      context.drawImage(image, -art.x, -art.y);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
      if (blob) result = URL.createObjectURL(blob);
    }
  } catch (error) {
    console.warn("Could not trim game art", src, error);
  }
  finished.set(src, result);
  return result;
}
