// src/acts/act3/cameraMath.ts

export interface CubeCameraRigSpec {
  cubeSize: number;
  vFovDeg: number;
  aspect: number;
  zStart: number;
  zOrbit: number;
  flapWorldHeight: number;
}

export function computeCubeCameraRig(
  viewportW: number,
  viewportH: number,
  cubeSize = 2.0,
  vFovDeg = 45
): CubeCameraRigSpec {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const aspect = safeW / safeH;
  const vFovRad = (vFovDeg * Math.PI) / 180;
  const halfTanV = Math.tan(vFovRad * 0.5);

  // Pixel-perfect pokrycie przedniej ściany S×S (w płaszczyźnie z = +S/2) z centralnym kwadratem W×W ekranu
  const dStart =
    aspect < 1
      ? cubeSize / (2 * halfTanV * aspect)
      : cubeSize / (2 * halfTanV);
  const zStart = cubeSize * 0.5 + dStart;

  // Kula opisana na sześcianie R = (sqrt(3)/2)*S wewnątrz 80% krótszej osi ekranu
  const radius = (Math.sqrt(3) * 0.5) * cubeSize;
  const hFovRad = 2 * Math.atan(halfTanV * aspect);
  const minHalfSin = Math.min(Math.sin(vFovRad * 0.5), Math.sin(hFovRad * 0.5));
  const zOrbit = radius / (0.80 * Math.max(0.05, minHalfSin));

  // Wysokość świata górnej i dolnej klapki UV na płaszczyźnie z = +S/2 dla ekranu pionowego (aspect < 1)
  const flapWorldHeight = aspect < 1 ? 0.5 * (cubeSize / aspect - cubeSize) : 0;

  return {
    cubeSize,
    vFovDeg,
    aspect,
    zStart,
    zOrbit,
    flapWorldHeight,
  };
}

/** Dokładna aproksymacja cubic-bezier(0.22, 1, 0.36, 1) dla 950 ms odjazdu kamery i składania klapek */
export function easeOutQuinticBezier(t01: number): number {
  const t = Math.min(1, Math.max(0, t01));
  // Rozwiązanie parametryczne krzywej Beziera (0.22, 1.0, 0.36, 1.0) metodą Newtona-Raphsona
  let u = t;
  for (let i = 0; i < 5; i += 1) {
    const oneMinusU = 1 - u;
    const x =
      3 * oneMinusU * oneMinusU * u * 0.22 +
      3 * oneMinusU * u * u * 0.36 +
      u * u * u -
      t;
    const dx =
      3 * oneMinusU * oneMinusU * 0.22 +
      6 * oneMinusU * u * (0.36 - 0.22) +
      3 * u * u * (1 - 0.36);
    if (Math.abs(dx) < 1e-6) break;
    u = Math.min(1, Math.max(0, u - x / dx));
  }
  const om = 1 - u;
  return 3 * om * om * u * 1.0 + 3 * om * u * u * 1.0 + u * u * u;
}
