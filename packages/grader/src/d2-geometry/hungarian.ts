/**
 * Exact minimum-cost bipartite matching (Hungarian / Jonker-Volgenant potential algorithm).
 * Returns pairs [rowIndex, colIndex] for min(rows, cols) assignments.
 */
export function solveAssignment(costMatrix: number[][]): Array<[number, number]> {
  const nRows = costMatrix.length;
  if (nRows === 0) return [];
  const nCols = costMatrix[0]?.length ?? 0;
  if (nCols === 0) return [];

  if (nRows > nCols) {
    // Transpose so rows <= cols, then flip coordinates back
    const transposed: number[][] = Array.from({ length: nCols }, (_, c) =>
      Array.from({ length: nRows }, (__, r) => costMatrix[r]![c]!),
    );
    return solveAssignment(transposed).map(([c, r]) => [r, c]);
  }

  const INF = 1e15;
  const u = new Float64Array(nRows + 1);
  const v = new Float64Array(nCols + 1);
  const p = new Int32Array(nCols + 1);
  const way = new Int32Array(nCols + 1);

  for (let i = 1; i <= nRows; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(nCols + 1).fill(INF);
    const used = new Uint8Array(nCols + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0]!;
      let delta = INF;
      let j1 = 0;

      for (let j = 1; j <= nCols; j += 1) {
        if (used[j]) continue;
        const cur = costMatrix[i0 - 1]![j - 1]! - u[i0]! - v[j]!;
        if (cur < minv[j]!) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j]! < delta) {
          delta = minv[j]!;
          j1 = j;
        }
      }

      for (let j = 0; j <= nCols; j += 1) {
        if (used[j]) {
          u[p[j]!] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0]!;
      p[j0] = p[j1]!;
      j0 = j1;
    } while (j0 !== 0);
  }

  const result: Array<[number, number]> = [];
  for (let j = 1; j <= nCols; j += 1) {
    if (p[j]! > 0) {
      result.push([p[j]! - 1, j - 1]);
    }
  }
  result.sort((a, b) => a[0] - b[0]);
  return result;
}
