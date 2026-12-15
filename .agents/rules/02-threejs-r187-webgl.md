---
trigger: glob
globs: "src/acts/act3/**/*.ts, src/engine/three/**/*.ts"
description: "Ścisłe wymagania dla Three.js r187 WebGLRenderer, matematyki kamery zStart/zOrbit, kolorów sRGB oraz pełnego dispose WebGL."
---

# Reguły Three.js r187 (Akt 3 — Kostka 3D)

1. **Renderer i kompatybilność WebView**: Używaj wyłącznie `THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })` z `renderer.setPixelRatio(getCappedDpr())`. Nie importuj `three/webgpu` ani `three/tsl`.
2. **Timer zamiast Clock**: `THREE.Clock` jest zdeprecjonowany od r183. Używaj `const timer = new THREE.Timer(); timer.connect(document);`. W pętli `renderer.setAnimationLoop` wywołuj ZAWSZE `timer.update()` **bez argumentów** i ograniczaj `const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05);` (obejście błędu ujemnej delty w r186/r187 po powrocie karty).
3. **Zgodność kolorów 2D → 3D**: Ustaw `THREE.ColorManagement.enabled = true`, `renderer.outputColorSpace = THREE.SRGBColorSpace`, `renderer.toneMapping = THREE.NoToneMapping`. Każda tekstura koloru (`CanvasTexture`, sprajty) musi mieć `tex.colorSpace = THREE.SRGBColorSpace`.
4. **Cienie i API r187**: Nie używaj usuniętych symboli (`PCFSoftShadowMap`, `CubeUVReflectionMapping`, `sRGBEncoding`). Jeśli używasz cieni, wyłącznie `THREE.PCFShadowMap`.
5. **Matematyka kamery zStart i zOrbit**: Dla sześcianu o boku `S = 2.0` i `vFOV = 45°` obliczaj `zStart = S/2 + (aspect < 1 ? S / (2 * tan(vFOV/2) * aspect) : S / (2 * tan(vFOV/2)))`, a `zOrbit` z kuli opisanej `R = (sqrt(3)/2) * S` przy 80% mniejszej osi ekranu. Na `t = 0` dołącz górną i dolną klapkę UV pokrywające resztę pionowego ekranu i złóż je w 950 ms.
6. **Przenoszenie szkliwa i pełny dispose**: Zapisz wybór szkliwa (`pink_glitter` lub `lipkow_blue`) w `telemetry.selectedGlaze`. Przed wyjściem z Aktu 3 wykonaj pełny `disposeThreeScene(renderer, scene)` sprawdzając `!gl.isContextLost()` przed `renderer.forceContextLoss()`.
