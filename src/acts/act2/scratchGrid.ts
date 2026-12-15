// src/acts/act2/scratchGrid.ts
// Lekka siatka pokrycia Uint8Array(32 * 32) w pamięci RAM (ZERO ctx.getImageData w pętli dotyku!)

export const GRID_SIDE = 32;
export const GRID_TOTAL_CELLS = GRID_SIDE * GRID_SIDE; // 1024 komórki

export class ScratchCoverageGrid {
  private readonly cells = new Uint8Array(GRID_TOTAL_CELLS);
  private clearedCount = 0;
  private zoneLeft = 24;
  private zoneTop = 200;
  private zoneWidth = 342;
  private zoneHeight = 342;

  public configureZone(viewportW: number, viewportH: number): void {
    // Strefa zliczania pokrywa dokładnie centralny kwadrat matrycy Kostki (tam gdzie gracz zdrapuje brokat!)
    const sqSize = Math.min(viewportW, viewportH) * 0.88;
    this.zoneWidth = Math.max(160, sqSize);
    this.zoneHeight = Math.max(160, sqSize);
    this.zoneLeft = (viewportW - this.zoneWidth) * 0.5;
    this.zoneTop = (viewportH - this.zoneHeight) * 0.5;
  }

  public stampSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radiusCssPx: number
  ): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(4, radiusCssPx * 0.42);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let s = 0; s <= steps; s += 1) {
      const t = steps === 0 ? 0 : s / steps;
      this.stampCircle(x0 + dx * t, y0 + dy * t, radiusCssPx);
    }
    return this.getProgress01();
  }

  public stampCircle(cx: number, cy: number, radiusCssPx: number): void {
    const cellW = this.zoneWidth / GRID_SIDE;
    const cellH = this.zoneHeight / GRID_SIDE;
    const rEff = radiusCssPx * 0.78;

    const minCol = Math.max(0, Math.floor((cx - rEff - this.zoneLeft) / cellW));
    const maxCol = Math.min(GRID_SIDE - 1, Math.floor((cx + rEff - this.zoneLeft) / cellW));
    const minRow = Math.max(0, Math.floor((cy - rEff - this.zoneTop) / cellH));
    const maxRow = Math.min(GRID_SIDE - 1, Math.floor((cy + rEff - this.zoneTop) / cellH));

    const rSq = rEff * rEff;

    for (let row = minRow; row <= maxRow; row += 1) {
      const cellCenterY = this.zoneTop + (row + 0.5) * cellH;
      const dy = cellCenterY - cy;
      for (let col = minCol; col <= maxCol; col += 1) {
        const idx = row * GRID_SIDE + col;
        if (this.cells[idx] === 1) continue;
        const cellCenterX = this.zoneLeft + (col + 0.5) * cellW;
        const dx = cellCenterX - cx;
        if (dx * dx + dy * dy <= rSq) {
          this.cells[idx] = 1;
          this.clearedCount += 1;
        }
      }
    }
  }

  public getProgress01(): number {
    return this.clearedCount / GRID_TOTAL_CELLS;
  }

  public getPercentage(): number {
    return (this.clearedCount / GRID_TOTAL_CELLS) * 100;
  }
}
