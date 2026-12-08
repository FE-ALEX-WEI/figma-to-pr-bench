import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { GRADER_WEIGHTS } from '../config/weights.js';
import type { D3ViewportMetric } from '../types.js';

function padPngToSize(
  src: PNG,
  targetW: number,
  targetH: number,
  padRgba: [number, number, number, number],
): PNG {
  if (src.width === targetW && src.height === targetH) return src;
  const out = new PNG({ width: targetW, height: targetH });
  for (let y = 0; y < targetH; y += 1) {
    for (let x = 0; x < targetW; x += 1) {
      const dstIdx = (y * targetW + x) * 4;
      if (x < src.width && y < src.height) {
        const srcIdx = (y * src.width + x) * 4;
        out.data[dstIdx] = src.data[srcIdx]!;
        out.data[dstIdx + 1] = src.data[srcIdx + 1]!;
        out.data[dstIdx + 2] = src.data[srcIdx + 2]!;
        out.data[dstIdx + 3] = src.data[srcIdx + 3]!;
      } else {
        out.data[dstIdx] = padRgba[0];
        out.data[dstIdx + 1] = padRgba[1];
        out.data[dstIdx + 2] = padRgba[2];
        out.data[dstIdx + 3] = padRgba[3];
      }
    }
  }
  return out;
}

function createSolidPng(width: number, height: number, rgba: [number, number, number, number]): PNG {
  const out = new PNG({ width, height });
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = rgba[0];
    out.data[i + 1] = rgba[1];
    out.data[i + 2] = rgba[2];
    out.data[i + 3] = rgba[3];
  }
  return out;
}

function toLuminanceArray(png: PNG): Float64Array {
  const n = png.width * png.height;
  const lum = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const idx = i * 4;
    const r = png.data[idx]!;
    const g = png.data[idx + 1]!;
    const b = png.data[idx + 2]!;
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return lum;
}

/**
 * Wang et al. (2004) 8x8 sliding-window luminance SSIM via summed-area tables (integral images).
 */
export function computeSsim8x8(imgA: PNG, imgB: PNG): number {
  const w = imgA.width;
  const h = imgA.height;
  if (w !== imgB.width || h !== imgB.height) {
    throw new Error(`SSIM requires matching dimensions (${w}x${h} vs ${imgB.width}x${imgB.height})`);
  }
  if (w === 0 || h === 0) return 1;

  const win = Math.min(8, w, h);
  const N = win * win;
  const x = toLuminanceArray(imgA);
  const y = toLuminanceArray(imgB);

  const stride = w + 1;
  const size = (h + 1) * stride;
  const satX = new Float64Array(size);
  const satY = new Float64Array(size);
  const satXX = new Float64Array(size);
  const satYY = new Float64Array(size);
  const satXY = new Float64Array(size);

  for (let r = 1; r <= h; r += 1) {
    let rowX = 0;
    let rowY = 0;
    let rowXX = 0;
    let rowYY = 0;
    let rowXY = 0;
    for (let c = 1; c <= w; c += 1) {
      const p = (r - 1) * w + (c - 1);
      const vx = x[p]!;
      const vy = y[p]!;
      rowX += vx;
      rowY += vy;
      rowXX += vx * vx;
      rowYY += vy * vy;
      rowXY += vx * vy;

      const cur = r * stride + c;
      const above = (r - 1) * stride + c;
      satX[cur] = satX[above]! + rowX;
      satY[cur] = satY[above]! + rowY;
      satXX[cur] = satXX[above]! + rowXX;
      satYY[cur] = satYY[above]! + rowYY;
      satXY[cur] = satXY[above]! + rowXY;
    }
  }

  const boxSum = (sat: Float64Array, r1: number, c1: number, r2: number, c2: number): number =>
    sat[r2 * stride + c2]! - sat[r1 * stride + c2]! - sat[r2 * stride + c1]! + sat[r1 * stride + c1]!;

  const C1 = (0.01 * 255) ** 2; // 6.5025
  const C2 = (0.03 * 255) ** 2; // 58.5225

  let ssimSum = 0;
  let winCount = 0;

  for (let r = 0; r <= h - win; r += 1) {
    for (let c = 0; c <= w - win; c += 1) {
      const r2 = r + win;
      const c2 = c + win;

      const mx = boxSum(satX, r, c, r2, c2) / N;
      const my = boxSum(satY, r, c, r2, c2) / N;
      const exx = boxSum(satXX, r, c, r2, c2) / N;
      const eyy = boxSum(satYY, r, c, r2, c2) / N;
      const exy = boxSum(satXY, r, c, r2, c2) / N;

      const vx = Math.max(0, exx - mx * mx);
      const vy = Math.max(0, eyy - my * my);
      const vxy = exy - mx * my;

      const num = (2 * mx * my + C1) * (2 * vxy + C2);
      const den = (mx * mx + my * my + C1) * (vx + vy + C2);
      ssimSum += den > 0 ? num / den : 1;
      winCount += 1;
    }
  }

  return winCount > 0 ? ssimSum / winCount : 1;
}

export function compareVisualScreenshots(
  refPngBuffer: Buffer,
  actualPngBuffer: Buffer,
  viewportName: string,
): D3ViewportMetric {
  const ref = PNG.sync.read(refPngBuffer);
  const actual = PNG.sync.read(actualPngBuffer);

  const targetW = Math.max(ref.width, actual.width);
  const targetH = Math.max(ref.height, actual.height);
  const heightDeltaPx = actual.height - ref.height;

  // Pad shorter image with distinct neutral colors so height mismatch is properly penalized
  const refPad = padPngToSize(ref, targetW, targetH, [209, 213, 219, 255]);
  const actualPad = padPngToSize(actual, targetW, targetH, [156, 163, 175, 255]);

  const bgPixel: [number, number, number, number] = [
    ref.data[0] ?? 255,
    ref.data[1] ?? 255,
    ref.data[2] ?? 255,
    255,
  ];
  const blankPad = createSolidPng(targetW, targetH, bgPixel);

  const rawSsim = computeSsim8x8(refPad, actualPad);
  const blankBaselineSsim = computeSsim8x8(refPad, blankPad);
  const normSsim = Math.min(
    1,
    Math.max(0, (rawSsim - blankBaselineSsim) / Math.max(1 - blankBaselineSsim, 0.05)),
  );

  const diffPng = new PNG({ width: targetW, height: targetH });
  const diffPixels = pixelmatch(
    refPad.data,
    actualPad.data,
    diffPng.data,
    targetW,
    targetH,
    {
      threshold: GRADER_WEIGHTS.d3.pixelmatchThreshold,
      includeAA: false,
    },
  );

  const pixelDiffRatio = targetW * targetH > 0 ? diffPixels / (targetW * targetH) : 0;
  const pixelScore = Math.max(0, 1 - pixelDiffRatio / GRADER_WEIGHTS.d3.pixelDiffZeroRatio);
  const score = 100 * (GRADER_WEIGHTS.d3.normSsim * normSsim + GRADER_WEIGHTS.d3.pixelDiff * pixelScore);

  return {
    viewport: viewportName,
    rawSsim: Number(rawSsim.toFixed(4)),
    blankBaselineSsim: Number(blankBaselineSsim.toFixed(4)),
    normSsim: Number(normSsim.toFixed(4)),
    pixelDiffRatio: Number(pixelDiffRatio.toFixed(4)),
    heightDeltaPx,
    score: Number(Math.min(100, Math.max(0, score)).toFixed(2)),
    diffPngBuffer: PNG.sync.write(diffPng),
  };
}
