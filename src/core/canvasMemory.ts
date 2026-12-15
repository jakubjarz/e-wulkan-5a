// src/core/canvasMemory.ts

export function getCappedDpr(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

export function releaseCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = 1;
  canvas.height = 1;
  ctx?.clearRect(0, 0, 1, 1);
  canvas.width = 0;
  canvas.height = 0;
  canvas.remove();
}
