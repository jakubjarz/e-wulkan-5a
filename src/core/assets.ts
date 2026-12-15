// src/core/assets.ts

const RAW_BASE =
  (import.meta.env.VITE_ASSET_BASE_URL as string | undefined)?.trim() ||
  import.meta.env.BASE_URL;

const NORMALIZED_BASE = RAW_BASE.endsWith('/') ? RAW_BASE : `${RAW_BASE}/`;

export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${NORMALIZED_BASE}${clean}`;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(relativePath: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(relativePath);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${relativePath}`));
    img.src = assetUrl(relativePath);
  });

  imageCache.set(relativePath, promise);
  return promise;
}

export function preloadImages(relativePaths: readonly string[]): void {
  for (const rel of relativePaths) {
    void loadImage(rel).catch(() => undefined);
  }
}

export const ACT_IMAGE_BUNDLES = {
  act0: ['assets/sprites/logo_ewulkan_5a.png'],
  act2: [
    'assets/textures/act2_glitter_top.png',
    'assets/textures/act2_music_staff.png',
    'assets/textures/act2_metal_base.png',
  ],
  act3: [
    'assets/textures/cube_face_server.png',
    'assets/textures/cube_face_rhythm.png',
    'assets/sprites/cat_misia_tortie.png',
    'assets/sprites/cat_kuki_black.png',
    'assets/sprites/fuse_1905_off.png',
    'assets/sprites/fuse_1905_on.png',
    'assets/sprites/clay_cat_stage1_lump.png',
    'assets/sprites/clay_cat_stage2_sculpted.png',
    'assets/sprites/clay_cat_stage3_raw_bisque.png',
    'assets/sprites/clay_cat_glaze_pink.png',
    'assets/sprites/clay_cat_glaze_lipkow_blue.png',
    'assets/sprites/back_sticky_note.png',
  ],
  act4: [
    'assets/sprites/scanner_eye_green.png',
    'assets/sprites/scanner_eye_red.png',
    'assets/sprites/paddle_pink_glitter.png',
    'assets/sprites/paddle_lipkow_blue.png',
  ],
  act5: [
    'assets/sprites/vip_seal_1905.png',
    'assets/sprites/clay_cat_glaze_pink.png',
    'assets/sprites/clay_cat_glaze_lipkow_blue.png',
    'assets/sprites/logo_ewulkan_5a.png',
  ],
} as const;
