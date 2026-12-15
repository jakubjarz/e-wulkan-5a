// src/acts/act3/Act3Cube.ts
// Three.js r187 WebGLRenderer — 6-ścienna Kostka 3D e-WULKAN 5A z pixel-perfect wejściem 2D→3D

import * as THREE from 'three';
import { ACT_IMAGE_BUNDLES, loadImage, preloadImages } from '@/core/assets';
import { getCappedDpr, releaseCanvas } from '@/core/canvasMemory';
import { GLAZES, type SessionTelemetry } from '@/core/telemetry';
import type { AudioEngine } from '@/audio/AudioEngine';
import type { Act2TransitionSnapshot } from '@/acts/act2/Act2GlitterScratch';
import { computeCubeCameraRig, easeOutQuinticBezier } from './cameraMath';
import { ClayWorkshopDrawer } from './clayWorkshop';
import { disposeThreeScene } from './disposeThree';

export interface Act3Callbacks {
  onEnterCore: () => void;
}

type CubeFaceId = 'front' | 'server' | 'clay' | 'rhythm' | 'back' | 'core';

export class Act3Cube {
  private root: HTMLElement;
  private audio: AudioEngine;
  private telemetry: SessionTelemetry;
  private callbacks: Act3Callbacks;
  private snapshot: Act2TransitionSnapshot | null;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private timer!: THREE.Timer;
  private cubeGroup!: THREE.Group;
  private raycaster = new THREE.Raycaster();

  // Klapki UV na t = 0..950 ms
  private topFlapPivot: THREE.Group | null = null;
  private bottomFlapPivot: THREE.Group | null = null;
  private topFlapMat: THREE.MeshBasicMaterial | null = null;
  private bottomFlapMat: THREE.MeshBasicMaterial | null = null;
  private flapsDisposed = false;

  // Dynamiczne płótna 2D na ścianach Kostki (zwalniane przez releaseCanvas przy dispose)
  private dynamicCanvases: HTMLCanvasElement[] = [];
  private clayFaceCanvas: HTMLCanvasElement | null = null;
  private clayFaceTex: THREE.CanvasTexture | null = null;
  private coreFaceCanvas: HTMLCanvasElement | null = null;
  private coreFaceTex: THREE.CanvasTexture | null = null;
  private rhythmRingMesh: THREE.Mesh | null = null;
  private frontLedsGroup: THREE.Group | null = null;
  private fuseMesh: THREE.Mesh | null = null;
  private fuseOffTex: THREE.Texture | null = null;
  private fuseOnTex: THREE.Texture | null = null;
  private misiaMesh: THREE.Mesh | null = null;
  private kukiMesh: THREE.Mesh | null = null;
  private stickyNoteMesh: THREE.Mesh | null = null;

  // Stan zadań 3 głównych podsystemów
  private clayCompleted = false;
  private rhythmCompleted = false;
  private clayStage = 1;
  private clayDrawer: ClayWorkshopDrawer | null = null;

  // Animacje i kwaterniony obrotu
  private introElapsedSec = 0;
  private readonly introDurationSec = 0.95;
  private zStart = 6.225;
  private zOrbit = 11.517;
  private cubeStartMs = performance.now();
  private targetQuat: THREE.Quaternion | null = null;
  private misiaBounce = 0;
  private kukiBounce = 0;
  private stickyTilt = 0;
  private destroyed = false;
  private toastTimer = 0;

  constructor(
    container: HTMLElement,
    audio: AudioEngine,
    telemetry: SessionTelemetry,
    snapshot: Act2TransitionSnapshot | null,
    callbacks: Act3Callbacks
  ) {
    this.root = document.createElement('section');
    this.root.id = 'act3-cube-screen';
    this.root.className = 'act-screen act3-screen';
    this.audio = audio;
    this.telemetry = telemetry;
    this.snapshot = snapshot;
    this.callbacks = callbacks;
    this.telemetry.rhythmHits = 0;
    this.telemetry.fuse1905Flipped = false;
    this.cubeStartMs = performance.now();
    container.appendChild(this.root);

    // Preload zasobów Aktu 4 w tle podczas zabawy Kostką 3D
    preloadImages(ACT_IMAGE_BUNDLES.act4);
    void this.audio.preloadKeys(['loop_c', 'sfx_scanner_alert', 'sfx_paddle_ceramic']);
    this.audio.startSingleLoop('loop_c', 0.78);

    this.renderHud();
    this.initThree();
    void this.populateInteractiveFaces();
  }

  private renderHud(): void {
    this.root.innerHTML = `
      <div class="act3-webgl-mount" id="act3-webgl-mount"></div>

      <header class="act3-hud-top">
        <div class="act3-status-pills">
          <span class="act3-diode-pill" id="act3-pill-server">⚡ 1905: OFF</span>
          <span class="act3-diode-pill" id="act3-pill-clay">🏺 Glina: 0/1</span>
          <span class="act3-diode-pill" id="act3-pill-rhythm">🎵 Rytm: 0/3</span>
        </div>
        <p class="act3-face-caption" id="act3-face-caption">
          Obracaj Kostkę 1 palcem — zalicz 3 ściany (Koty IT, Ceramika, Rytm)!
        </p>
      </header>

      <div class="act3-toast" id="act3-toast" aria-live="polite"></div>

      <div class="act3-note-modal" id="act3-note-modal" hidden>
        <div class="act3-note-card">
          <span class="act3-note-badge">SEKRET Z TYŁU KOSTKI • LIPKÓW</span>
          <p class="act3-note-quote">
            „Parol kawalerski! Jeśli tu zajrzysz — pamiętaj o Wydmie nad potokiem Struga. — T. II, R. XII”
          </p>
          <button type="button" class="act3-note-close" id="act3-note-close">Schowaj sekret ✓</button>
        </div>
      </div>

      <div class="act3-bottom-bar">
        <button
          type="button"
          class="act3-core-cta"
          id="act3-enter-core-btn"
          hidden
        >
          ⚡ WEJDŹ DO RDZENIA e-WULKANU 5A
        </button>

        <nav class="act3-face-dock" aria-label="Szybki obrót ścian Kostki 3D">
          <button type="button" class="face-nav-btn is-active" data-face="front" id="act3-nav-front">🚪 Front</button>
          <button type="button" class="face-nav-btn" data-face="server" id="act3-nav-server">🐱 Koty IT</button>
          <button type="button" class="face-nav-btn" data-face="clay" id="act3-nav-clay">🏺 Glina</button>
          <button type="button" class="face-nav-btn" data-face="rhythm" id="act3-nav-rhythm">🎵 Rytm</button>
          <button type="button" class="face-nav-btn" data-face="back" id="act3-nav-back">🔄 180°</button>
        </nav>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('.face-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const face = (btn.dataset.face as CubeFaceId) || 'front';
        this.rotateToFace(face);
      });
    });

    this.root.querySelector('#act3-note-close')?.addEventListener('click', () => {
      const modal = this.root.querySelector<HTMLElement>('#act3-note-modal');
      if (modal) modal.hidden = true;
    });

    this.root.querySelector('#act3-enter-core-btn')?.addEventListener('click', () => {
      this.finishAct3AndDispose();
    });
  }

  private showToast(msg: string, durationMs = 2000): void {
    const el = this.root.querySelector<HTMLElement>('#act3-toast');
    if (!el) return;
    window.clearTimeout(this.toastTimer);
    el.textContent = msg;
    el.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => {
      el.classList.remove('is-visible');
    }, durationMs);
  }

  private initThree(): void {
    const mount = this.root.querySelector<HTMLElement>('#act3-webgl-mount');
    if (!mount) return;

    THREE.ColorManagement.enabled = true;

    const w = Math.max(320, window.innerWidth || 390);
    const h = Math.max(520, window.innerHeight || 844);
    const rig = computeCubeCameraRig(w, h, 2.0, 45);
    this.zStart = rig.zStart;
    this.zOrbit = rig.zOrbit;

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
      });
    }
    this.renderer.setPixelRatio(getCappedDpr());
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.id = 'act3-webgl-canvas';
    mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#141926');

    this.camera = new THREE.PerspectiveCamera(rig.vFovDeg, rig.aspect, 0.1, 100);
    this.camera.position.set(0, 0, this.zStart);
    this.camera.lookAt(0, 0, 0);

    // Światło otoczenia + kierunkowe dla głębi podczas obrotu (ściana +Z startuje na MeshBasicMaterial dla 100% zgodności barw!)
    const ambient = new THREE.AmbientLight(0xffffff, 1.45);
    const keyLight = new THREE.DirectionalLight(0xfff6ff, 1.15);
    keyLight.position.set(3.5, 4.5, 6.0);
    const rimLight = new THREE.DirectionalLight(0x12b5cb, 0.65);
    rimLight.position.set(-4.0, -3.0, 2.0);
    this.scene.add(ambient, keyLight, rimLight);

    this.cubeGroup = new THREE.Group();
    this.scene.add(this.cubeGroup);

    this.buildBaseCubeAndFlaps(rig.flapWorldHeight);
    this.bindPointerControls();
    window.addEventListener('resize', this.handleResize);

    // THREE.Timer (r187): OBOWIĄZKOWO timer.update() BEZ argumentów!
    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.renderer.setAnimationLoop(() => {
      if (this.destroyed) return;
      this.timer.update();
      const dt = Math.min(Math.max(this.timer.getDelta(), 0), 0.05);
      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);
    });
  }

  private createCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  }

  private buildFallbackFrontCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    this.dynamicCanvases.push(c);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#1B2336';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#F538A0';
      ctx.lineWidth = 10;
      ctx.strokeRect(20, 20, 472, 472);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BRAMA KOSTKI 5A', 256, 250);
      ctx.font = '700 14px "Space Mono", monospace';
      ctx.fillStyle = '#9AA5B8';
      ctx.fillText('MODUŁ 1846–1916 • PROTOKÓŁ 1998', 256, 476);
    }
    return c;
  }

  private buildBackMetalCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    this.dynamicCanvases.push(c);
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 512, 512);
      grad.addColorStop(0, '#171E2E');
      grad.addColorStop(0.5, '#253047');
      grad.addColorStop(1, '#151B29');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#3B4866';
      ctx.lineWidth = 8;
      ctx.strokeRect(18, 18, 476, 476);
      ctx.fillStyle = '#7E8BA3';
      ctx.font = '700 14px "Space Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PANEL TYLNY • SEKTOR LIPKÓW', 256, 56);
    }
    return c;
  }

  private paintClayFaceCanvas(catImg?: HTMLImageElement): void {
    if (!this.clayFaceCanvas) {
      this.clayFaceCanvas = document.createElement('canvas');
      this.clayFaceCanvas.width = 512;
      this.clayFaceCanvas.height = 512;
      this.dynamicCanvases.push(this.clayFaceCanvas);
    }
    const ctx = this.clayFaceCanvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#1B2234');
    grad.addColorStop(1, '#2B2428');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = this.clayCompleted ? GLAZES[this.telemetry.selectedGlaze].primaryHex : '#C68B59';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, 480, 480);

    // Mikro-detal #7: LIPKÓW • SZETKIEWICZ 1880 oraz Persjarnia 1792
    ctx.fillStyle = '#FCC934';
    ctx.font = '700 15px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LIPKÓW • SZETKIEWICZ 1880', 256, 52);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PRACOWNIA CERAMICZNA', 256, 86);

    // Koło garncarskie
    ctx.fillStyle = 'rgba(198, 139, 89, 0.18)';
    ctx.beginPath();
    ctx.arc(256, 266, 136, 0, Math.PI * 2);
    ctx.fill();

    if (catImg) {
      ctx.drawImage(catImg, 120, 130, 272, 272);
    }

    ctx.fillStyle = this.clayCompleted ? '#81C995' : '#FFB3DE';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    const label = this.clayCompleted
      ? `✓ ${GLAZES[this.telemetry.selectedGlaze].label}`
      : 'DOTKNIJ, ABY ULEPIĆ KOTA Z GLINY!';
    ctx.fillText(label, 256, 446);

    ctx.fillStyle = '#9AA5B8';
    ctx.font = '700 13px "Space Mono", monospace';
    ctx.fillText('PERSJARNIA LIPKOWSKA 1792', 256, 476);

    if (this.clayFaceTex) {
      this.clayFaceTex.needsUpdate = true;
    }
  }

  private paintCoreFaceCanvas(): void {
    if (!this.coreFaceCanvas) {
      this.coreFaceCanvas = document.createElement('canvas');
      this.coreFaceCanvas.width = 512;
      this.coreFaceCanvas.height = 512;
      this.dynamicCanvases.push(this.coreFaceCanvas);
    }
    const ctx = this.coreFaceCanvas.getContext('2d');
    if (!ctx) return;

    const unlocked = this.isAllThreeSubsystemsComplete();
    ctx.fillStyle = '#121826';
    ctx.fillRect(0, 0, 512, 512);

    const radGrad = ctx.createRadialGradient(256, 256, 24, 256, 256, 210);
    radGrad.addColorStop(0, unlocked ? '#81C995' : '#F538A0');
    radGrad.addColorStop(0.55, unlocked ? '#12B5CB' : '#2A3348');
    radGrad.addColorStop(1, '#141926');
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(256, 256, 200, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = unlocked ? '#81C995' : '#4A5878';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 476, 476);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RDZEŃ e-WULKANU 5A', 256, 248);

    ctx.font = '700 16px "Space Mono", monospace';
    ctx.fillStyle = unlocked ? '#FFF4FA' : '#9AA5B8';
    ctx.fillText(unlocked ? 'DOTKNIJ — START AKTU 4!' : 'ZALICZ 3 ŚCIANY KOSTKI', 256, 288);

    if (this.coreFaceTex) {
      this.coreFaceTex.needsUpdate = true;
    }
  }

  private buildBaseCubeAndFlaps(flapWorldHeight: number): void {
    const frontCanvas = this.snapshot?.frontSquareCanvas ?? this.buildFallbackFrontCanvas();
    if (this.snapshot?.frontSquareCanvas) {
      this.dynamicCanvases.push(this.snapshot.frontSquareCanvas);
    }
    const frontTex = this.createCanvasTexture(frontCanvas);

    this.paintClayFaceCanvas();
    this.clayFaceTex = this.createCanvasTexture(this.clayFaceCanvas!);

    this.paintCoreFaceCanvas();
    this.coreFaceTex = this.createCanvasTexture(this.coreFaceCanvas!);

    const backTex = this.createCanvasTexture(this.buildBackMetalCanvas());

    // Kolejność materiałów w BoxGeometry(2, 2, 2): [+X (Prawa), -X (Lewa), +Y (Góra), -Y (Dół), +Z (Front), -Z (Tył)]
    const matRightServer = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.25,
    });
    const matLeftClay = new THREE.MeshStandardMaterial({
      map: this.clayFaceTex,
      roughness: 0.4,
      metalness: 0.15,
    });
    const matTopRhythm = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.2,
    });
    const matBottomCore = new THREE.MeshBasicMaterial({
      map: this.coreFaceTex,
    });
    // Ściana +Z używa MeshBasicMaterial z sRGB, aby na t=0 nie było żadnego skoku barwy względem Canvas 2D!
    const matFrontGate = new THREE.MeshBasicMaterial({
      map: frontTex,
    });
    const matBackSecret = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.5,
      metalness: 0.3,
    });

    const boxGeo = new THREE.BoxGeometry(2.0, 2.0, 2.0);
    const cubeMesh = new THREE.Mesh(boxGeo, [
      matRightServer,
      matLeftClay,
      matTopRhythm,
      matBottomCore,
      matFrontGate,
      matBackSecret,
    ]);
    cubeMesh.name = 'main_cube';
    this.cubeGroup.add(cubeMesh);

    // Dwie zawiasowe klapki UV (górna i dolna) dopełniające pionowy viewport 390×844 na t = 0
    if (flapWorldHeight > 0.01 && (this.snapshot?.topFlapCanvas || this.snapshot?.bottomFlapCanvas)) {
      if (this.snapshot.topFlapCanvas) {
        const topTex = this.createCanvasTexture(this.snapshot.topFlapCanvas);
        this.topFlapMat = new THREE.MeshBasicMaterial({
          map: topTex,
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
        });
        const topGeo = new THREE.PlaneGeometry(2.0, flapWorldHeight);
        const topMesh = new THREE.Mesh(topGeo, this.topFlapMat);
        topMesh.position.set(0, flapWorldHeight * 0.5, 0);
        this.topFlapPivot = new THREE.Group();
        this.topFlapPivot.position.set(0, 1.0, 1.0);
        this.topFlapPivot.add(topMesh);
        this.cubeGroup.add(this.topFlapPivot);
      }

      if (this.snapshot.bottomFlapCanvas) {
        const botTex = this.createCanvasTexture(this.snapshot.bottomFlapCanvas);
        this.bottomFlapMat = new THREE.MeshBasicMaterial({
          map: botTex,
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
        });
        const botGeo = new THREE.PlaneGeometry(2.0, flapWorldHeight);
        const botMesh = new THREE.Mesh(botGeo, this.bottomFlapMat);
        botMesh.position.set(0, -flapWorldHeight * 0.5, 0);
        this.bottomFlapPivot = new THREE.Group();
        this.bottomFlapPivot.position.set(0, -1.0, 1.0);
        this.bottomFlapPivot.add(botMesh);
        this.cubeGroup.add(this.bottomFlapPivot);
      }
    }

    // 3 diody statusu na froncie (+Z)
    this.frontLedsGroup = new THREE.Group();
    const ledPositions = [-0.55, 0, 0.55];
    for (let i = 0; i < 3; i += 1) {
      const ledGeo = new THREE.SphereGeometry(0.085, 16, 16);
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x3a4660 });
      const led = new THREE.Mesh(ledGeo, ledMat);
      led.position.set(ledPositions[i]!, 0.78, 1.03);
      this.frontLedsGroup.add(led);
    }
    this.cubeGroup.add(this.frontLedsGroup);

    // Pulsujący pierścień Zegara Rytmu 120 BPM na górnej ścianie (+Y)
    const ringGeo = new THREE.RingGeometry(0.32, 0.44, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x12b5cb,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.rhythmRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.rhythmRingMesh.rotation.x = -Math.PI * 0.5;
    this.rhythmRingMesh.position.set(0, 1.02, 0);
    this.rhythmRingMesh.userData = { action: 'rhythm_tap' };
    this.cubeGroup.add(this.rhythmRingMesh);
  }

  private async loadThreeTexture(relPath: string): Promise<THREE.Texture> {
    const img = await loadImage(relPath);
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private async populateInteractiveFaces(): Promise<void> {
    try {
      const [
        serverTex,
        rhythmTex,
        misiaTex,
        kukiTex,
        fuseOffTex,
        fuseOnTex,
        stickyTex,
        clayLumpImg,
      ] = await Promise.all([
        this.loadThreeTexture('assets/textures/cube_face_server.png'),
        this.loadThreeTexture('assets/textures/cube_face_rhythm.png'),
        this.loadThreeTexture('assets/sprites/cat_misia_tortie.png'),
        this.loadThreeTexture('assets/sprites/cat_kuki_black.png'),
        this.loadThreeTexture('assets/sprites/fuse_1905_off.png'),
        this.loadThreeTexture('assets/sprites/fuse_1905_on.png'),
        this.loadThreeTexture('assets/sprites/back_sticky_note.png'),
        loadImage('assets/sprites/clay_cat_stage1_lump.png'),
      ]);

      if (this.destroyed) {
        for (const t of [serverTex, rhythmTex, misiaTex, kukiTex, fuseOffTex, fuseOnTex, stickyTex]) {
          t.dispose();
        }
        return;
      }

      const mainCube = this.cubeGroup.getObjectByName('main_cube') as THREE.Mesh | undefined;
      if (mainCube && Array.isArray(mainCube.material)) {
        const rightMat = mainCube.material[0] as THREE.MeshStandardMaterial;
        rightMat.map = serverTex;
        rightMat.needsUpdate = true;

        const topMat = mainCube.material[2] as THREE.MeshStandardMaterial;
        topMat.map = rhythmTex;
        topMat.needsUpdate = true;
      }

      this.paintClayFaceCanvas(clayLumpImg);

      // Ściana +X (Serwerownia): Misia, Kuki oraz bezpiecznik FUSE-1905 (10.12) + etykieta BAGAMOYO-GW
      this.fuseOffTex = fuseOffTex;
      this.fuseOnTex = fuseOnTex;

      const makeSpritePlane = (
        tex: THREE.Texture,
        w: number,
        h: number,
        action: string
      ): THREE.Mesh => {
        const geo = new THREE.PlaneGeometry(w, h);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.06,
        });
        const m = new THREE.Mesh(geo, mat);
        m.userData = { action };
        return m;
      };

      // Grupa na ścianie +X (patrząca w kierunku +X: rotation.y = +PI/2)
      const serverGroup = new THREE.Group();
      serverGroup.position.set(1.03, 0, 0);
      serverGroup.rotation.y = Math.PI * 0.5;

      this.misiaMesh = makeSpritePlane(misiaTex, 0.74, 0.74, 'pet_misia');
      this.misiaMesh.position.set(-0.46, -0.34, 0.02);

      this.kukiMesh = makeSpritePlane(kukiTex, 0.74, 0.74, 'pet_kuki');
      this.kukiMesh.position.set(0.06, -0.36, 0.03);

      this.fuseMesh = makeSpritePlane(fuseOffTex, 0.64, 0.64, 'toggle_fuse_1905');
      this.fuseMesh.position.set(0.46, 0.24, 0.015);

      // Mikro-detal #5 i #6: tabliczka "10.12 • BAGAMOYO-GW" na ścianie serwerowni
      const badgeCanvas = document.createElement('canvas');
      badgeCanvas.width = 256;
      badgeCanvas.height = 64;
      this.dynamicCanvases.push(badgeCanvas);
      const bctx = badgeCanvas.getContext('2d');
      if (bctx) {
        bctx.fillStyle = 'rgba(20, 25, 38, 0.88)';
        bctx.fillRect(0, 0, 256, 64);
        bctx.strokeStyle = '#12B5CB';
        bctx.lineWidth = 3;
        bctx.strokeRect(2, 2, 252, 60);
        bctx.fillStyle = '#FCC934';
        bctx.font = '700 16px "Space Mono", monospace';
        bctx.textAlign = 'center';
        bctx.fillText('FUSE-1905 (10.12)', 128, 26);
        bctx.fillStyle = '#81C995';
        bctx.font = '700 13px "Space Mono", monospace';
        bctx.fillText('BAGAMOYO-GW • KOTY IT', 128, 48);
      }
      const badgeMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.24),
        new THREE.MeshBasicMaterial({ map: this.createCanvasTexture(badgeCanvas) })
      );
      badgeMesh.position.set(-0.34, 0.68, 0.01);

      serverGroup.add(badgeMesh, this.fuseMesh, this.misiaMesh, this.kukiMesh);
      this.cubeGroup.add(serverGroup);

      // Ściana -Z (Tył Kostki): Ukryta Karteczka z Lipkowa (Mikro-detal #8)
      this.stickyNoteMesh = makeSpritePlane(stickyTex, 1.18, 1.18, 'inspect_back_note');
      this.stickyNoteMesh.position.set(0, 0.04, -1.03);
      this.stickyNoteMesh.rotation.y = Math.PI;
      this.cubeGroup.add(this.stickyNoteMesh);
    } catch {
      // W razie błędu sieci Kostka pozostaje grywalna przez interaktywne ściany bazowe
    }
  }

  private disposeIntroFlaps(): void {
    if (this.flapsDisposed) return;
    this.flapsDisposed = true;

    for (const pivot of [this.topFlapPivot, this.bottomFlapPivot]) {
      if (!pivot) continue;
      pivot.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material as THREE.MeshBasicMaterial;
          m.map?.dispose();
          m.dispose();
        }
      });
      this.cubeGroup.remove(pivot);
    }
    this.topFlapPivot = null;
    this.bottomFlapPivot = null;
    this.topFlapMat = null;
    this.bottomFlapMat = null;

    if (this.snapshot) {
      releaseCanvas(this.snapshot.topFlapCanvas);
      releaseCanvas(this.snapshot.bottomFlapCanvas);
      this.snapshot.topFlapCanvas = null;
      this.snapshot.bottomFlapCanvas = null;
    }
  }

  private updateFrame(dt: number): void {
    // 1. Odjazd kamery zStart -> zOrbit i złożenie klapek UV o 90° w 950 ms
    if (this.introElapsedSec < this.introDurationSec) {
      this.introElapsedSec = Math.min(this.introDurationSec, this.introElapsedSec + dt);
      const rawT = this.introElapsedSec / this.introDurationSec;
      const eased = easeOutQuinticBezier(rawT);

      this.camera.position.z = THREE.MathUtils.lerp(this.zStart, this.zOrbit, eased);

      const foldAngle = eased * (Math.PI * 0.5);
      const alpha = Math.max(0, 1 - rawT * 1.15);
      if (this.topFlapPivot && this.topFlapMat) {
        this.topFlapPivot.rotation.x = -foldAngle;
        this.topFlapMat.opacity = alpha;
      }
      if (this.bottomFlapPivot && this.bottomFlapMat) {
        this.bottomFlapPivot.rotation.x = foldAngle;
        this.bottomFlapMat.opacity = alpha;
      }

      if (this.introElapsedSec >= this.introDurationSec) {
        this.disposeIntroFlaps();
      }
    }

    // 2. Płynny slerp kwaternionu przy szybkim przeskoku między ścianami
    if (this.targetQuat) {
      this.cubeGroup.quaternion.slerp(this.targetQuat, Math.min(1, dt * 9.5));
      if (this.cubeGroup.quaternion.angleTo(this.targetQuat) < 0.008) {
        this.cubeGroup.quaternion.copy(this.targetQuat);
        this.targetQuat = null;
      }
    }

    // 3. Zegar Rytmu 120 BPM na ścianie +Y (zero dryfu FPS — napędzany z AudioContext)
    if (this.rhythmRingMesh) {
      const phase = this.audio.getBeatPhase120Bpm();
      const pulse = 0.55 + 0.65 * (1 - phase);
      this.rhythmRingMesh.scale.setScalar(pulse);
      const inZone = phase <= 0.28 || phase >= 0.72;
      const mat = this.rhythmRingMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(this.rhythmCompleted ? 0x81c995 : inZone ? 0xfcc934 : 0xf538a0);
    }

    // 4. Sprężyste mikro-animacje głaskanych kotów i odginanej karteczki
    if (this.misiaMesh && this.misiaBounce > 0) {
      this.misiaBounce = Math.max(0, this.misiaBounce - dt * 3.2);
      const s = 1 + Math.sin(this.misiaBounce * Math.PI) * 0.16;
      this.misiaMesh.scale.set(s, s, 1);
    }
    if (this.kukiMesh && this.kukiBounce > 0) {
      this.kukiBounce = Math.max(0, this.kukiBounce - dt * 3.2);
      const s = 1 + Math.sin(this.kukiBounce * Math.PI) * 0.16;
      this.kukiMesh.scale.set(s, s, 1);
    }
    if (this.stickyNoteMesh && this.stickyTilt > 0) {
      this.stickyNoteMesh.rotation.x = THREE.MathUtils.lerp(
        this.stickyNoteMesh.rotation.x,
        -0.22,
        Math.min(1, dt * 6)
      );
    }
  }

  private rotateToFace(face: CubeFaceId): void {
    const euler = new THREE.Euler(0, 0, 0, 'XYZ');
    switch (face) {
      case 'front':
        euler.set(0, 0, 0);
        this.setCaption('Front (+Z): Brama Zdrapki — zapal wszystkie 3 diody!');
        break;
      case 'server':
        euler.set(0, -Math.PI * 0.5, 0);
        this.setCaption('Serwerownia (+X): Pogłaszcz Misię i Kukiego (min. po 2×) i włącz FUSE-1905!');
        break;
      case 'clay':
        euler.set(0, Math.PI * 0.5, 0);
        this.setCaption('Pracownia Ceramiczna (-X): Dotknij ściany, aby ulepić i poszkliwić kota!');
        break;
      case 'rhythm':
        euler.set(Math.PI * 0.5, 0, 0);
        this.setCaption('Zegar Rytmu (+Y): Stuknij 3 razy w tarczę, gdy pierścień rozbłyśnie na złoto!');
        break;
      case 'back':
        euler.set(0, Math.PI, 0);
        this.setCaption('Tył Kostki (-Z): Sprawdź, co przyklejono z tyłu obudowy...');
        break;
      case 'core':
        euler.set(-Math.PI * 0.5, 0, 0);
        this.setCaption('Rdzeń e-WULKANU 5A (-Y): Dotknij portalu, aby wejść do Aktu 4!');
        break;
    }

    this.targetQuat = new THREE.Quaternion().setFromEuler(euler);
    this.root.querySelectorAll<HTMLButtonElement>('.face-nav-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.face === face);
    });
  }

  private setCaption(text: string): void {
    const cap = this.root.querySelector<HTMLElement>('#act3-face-caption');
    if (cap) cap.textContent = text;
  }

  private bindPointerControls(): void {
    const canvas = this.renderer.domElement;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let prevX = 0;
    let prevY = 0;
    let totalMoved = 0;

    const axisY = new THREE.Vector3(0, 1, 0);
    const axisX = new THREE.Vector3(1, 0, 0);
    const qYaw = new THREE.Quaternion();
    const qPitch = new THREE.Quaternion();

    canvas.addEventListener('pointerdown', (ev: PointerEvent) => {
      this.audio.unlockFromUserGesture();
      dragging = true;
      downX = ev.clientX;
      downY = ev.clientY;
      prevX = ev.clientX;
      prevY = ev.clientY;
      totalMoved = 0;
      this.targetQuat = null;
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
    });

    canvas.addEventListener('pointermove', (ev: PointerEvent) => {
      if (!dragging) return;
      const dx = ev.clientX - prevX;
      const dy = ev.clientY - prevY;
      prevX = ev.clientX;
      prevY = ev.clientY;
      totalMoved += Math.hypot(dx, dy);

      if (totalMoved >= 4) {
        const rotSpeed = 0.0075;
        qYaw.setFromAxisAngle(axisY, dx * rotSpeed);
        qPitch.setFromAxisAngle(axisX, dy * rotSpeed);
        this.cubeGroup.quaternion.premultiply(qYaw);
        this.cubeGroup.quaternion.premultiply(qPitch);
      }
    });

    const onUp = (ev: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      const netDist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      // Raycaster rozróżnia tapnięcie od obrotu po progu przesunięcia palca < 10 px
      if (totalMoved < 10 && netDist < 10) {
        this.handleCanvasTap(ev.clientX, ev.clientY);
      }
    };

    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', () => {
      dragging = false;
    });
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1)
    );

    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.cubeGroup.children, true);
    if (hits.length === 0) return;

    // 1. Sprawdź najpierw sprajty i pierścień z jawną akcją userData.action
    for (const hit of hits) {
      const act = hit.object.userData?.action as string | undefined;
      if (act === 'pet_misia') {
        this.petCat('misia', clientX, clientY);
        return;
      }
      if (act === 'pet_kuki') {
        this.petCat('kuki', clientX, clientY);
        return;
      }
      if (act === 'toggle_fuse_1905') {
        this.tryToggleFuse1905();
        return;
      }
      if (act === 'inspect_back_note') {
        this.revealBackStickyNote();
        return;
      }
      if (act === 'rhythm_tap') {
        this.handleRhythmTap();
        return;
      }
    }

    // 2. Sprawdź kliknięcie w ścianę głównego sześcianu (materialIndex 0..5)
    const cubeHit = hits.find((h) => h.object.name === 'main_cube');
    if (!cubeHit || !cubeHit.face) return;

    const matIdx = cubeHit.face.materialIndex;
    if (matIdx === 1) {
      // Lewa ściana (-X): Pracownia Ceramiczna
      this.openClayWorkshop();
    } else if (matIdx === 2) {
      // Górna ściana (+Y): Parkietowy Zegar Rytmu
      this.handleRhythmTap();
    } else if (matIdx === 3 || (matIdx === 4 && this.isAllThreeSubsystemsComplete())) {
      // Dolna ściana (-Y) lub odblokowany Front (+Z): Rdzeń
      if (this.isAllThreeSubsystemsComplete()) {
        this.finishAct3AndDispose();
      } else {
        this.showToast('Zapal najpierw 3 diody: Koty IT, Ceramikę i Zegar Rytmu!');
      }
    } else if (matIdx === 5) {
      this.revealBackStickyNote();
    } else if (matIdx === 0) {
      this.showToast('Pogłaszcz Misię i Kukiego, a potem przełącz FUSE-1905!');
    }
  }

  private spawnHeart(x: number, y: number): void {
    const h = document.createElement('span');
    h.className = 'cat-heart-pop';
    h.textContent = '💖';
    h.style.left = `${x}px`;
    h.style.top = `${y}px`;
    this.root.appendChild(h);
    window.setTimeout(() => h.remove(), 800);
  }

  private petCat(which: 'misia' | 'kuki', x: number, y: number): void {
    if (which === 'misia') {
      this.telemetry.catPetsMisia += 1;
      this.misiaBounce = 1;
      this.audio.playSfx('sfx_cat_purr_misia', 0.9);
      this.showToast(
        `Misia mruczy! (Głaski Misi: ${this.telemetry.catPetsMisia}, Kukiego: ${this.telemetry.catPetsKuki})`
      );
    } else {
      this.telemetry.catPetsKuki += 1;
      this.kukiBounce = 1;
      this.audio.playSfx('sfx_cat_meow_kuki', 0.9);
      this.showToast(
        `Kuki: „Mrr-miau!” (Głaski Misi: ${this.telemetry.catPetsMisia}, Kukiego: ${this.telemetry.catPetsKuki})`
      );
    }
    this.spawnHeart(x, y);
  }

  private tryToggleFuse1905(): void {
    if (this.telemetry.fuse1905Flipped) {
      this.showToast('FUSE-1905 (10.12) już zasila Kostkę 5A!');
      return;
    }
    if (this.telemetry.catPetsMisia < 2 || this.telemetry.catPetsKuki < 2) {
      this.audio.playSfx('sfx_cat_meow_kuki', 0.85);
      this.showToast(
        `Miau! Najpierw głaski! (Misia ${this.telemetry.catPetsMisia}/2, Kuki ${this.telemetry.catPetsKuki}/2)`
      );
      return;
    }

    this.telemetry.fuse1905Flipped = true;
    this.audio.playSfx('sfx_fuse_1905', 0.95);
    if (this.fuseMesh && this.fuseOnTex) {
      const mat = this.fuseMesh.material as THREE.MeshBasicMaterial;
      mat.map = this.fuseOnTex;
      mat.needsUpdate = true;
    }
    this.showToast('⚡ Bezpiecznik FUSE-1905 (10.12) WŁĄCZONY!');
    this.refreshSubsystemStatus();
  }

  private openClayWorkshop(): void {
    if (this.clayDrawer) return;
    this.clayDrawer = new ClayWorkshopDrawer(
      this.root,
      this.audio,
      this.telemetry,
      {
        onStateChanged: (stage, glaze, completed) => {
          this.clayStage = stage;
          if (completed) {
            this.clayCompleted = true;
          }
          const relPath =
            completed && glaze
              ? GLAZES[glaze].catSpritePath
              : stage === 3
                ? 'assets/sprites/clay_cat_stage3_raw_bisque.png'
                : stage === 2
                  ? 'assets/sprites/clay_cat_stage2_sculpted.png'
                  : 'assets/sprites/clay_cat_stage1_lump.png';
          void loadImage(relPath)
            .then((img) => {
              if (!this.destroyed) this.paintClayFaceCanvas(img);
            })
            .catch(() => this.paintClayFaceCanvas());
          this.refreshSubsystemStatus();
        },
        onClose: () => {
          this.clayDrawer?.destroy();
          this.clayDrawer = null;
        },
      },
      this.clayCompleted
    );
  }

  private handleRhythmTap(): void {
    const phase = this.audio.getBeatPhase120Bpm();
    // Przyjazna tolerancja ±140 ms wokół beatu 120 BPM (0.5 s / beat => ±0.28 fazy)
    const inBeatWindow = phase <= 0.29 || phase >= 0.71;

    if (inBeatWindow || this.rhythmCompleted) {
      this.telemetry.rhythmHits += 1;
      this.audio.playSfx('sfx_rhythm_hit', 0.9);
      const capped = Math.min(3, this.telemetry.rhythmHits);
      if (this.telemetry.rhythmHits >= 3) {
        this.rhythmCompleted = true;
        this.showToast('🎵 Zegar Rytmu 120 BPM zsynchronizowany!');
      } else {
        this.showToast(`🎵 Idealnie w beat! (${capped}/3)`);
      }
      this.refreshSubsystemStatus();
    } else {
      this.audio.playSfx('sfx_bot_bleep', 0.45);
      this.showToast('Stuknij, gdy pierścień błyśnie na złoto w rytm 120 BPM!');
    }
  }

  private revealBackStickyNote(): void {
    this.telemetry.foundBackNote = true;
    this.stickyTilt = 1;
    this.audio.playSfx('sfx_note_crinkle', 0.9);
    const modal = this.root.querySelector<HTMLElement>('#act3-note-modal');
    if (modal) {
      modal.hidden = false;
    }
  }

  private isAllThreeSubsystemsComplete(): boolean {
    return this.telemetry.fuse1905Flipped && this.clayCompleted && this.rhythmCompleted;
  }

  private refreshSubsystemStatus(): void {
    const pillServer = this.root.querySelector<HTMLElement>('#act3-pill-server');
    const pillClay = this.root.querySelector<HTMLElement>('#act3-pill-clay');
    const pillRhythm = this.root.querySelector<HTMLElement>('#act3-pill-rhythm');

    if (pillServer) {
      pillServer.textContent = this.telemetry.fuse1905Flipped ? '⚡ 1905: ON ✓' : '⚡ 1905: OFF';
      pillServer.classList.toggle('is-done', this.telemetry.fuse1905Flipped);
    }
    if (pillClay) {
      pillClay.textContent = this.clayCompleted
        ? `🏺 ${this.telemetry.selectedGlaze === 'lipkow_blue' ? 'Lipków ✓' : 'Brokat ✓'}`
        : `🏺 Glina: ${Math.max(0, this.clayStage - 1)}/3`;
      pillClay.classList.toggle('is-done', this.clayCompleted);
    }
    if (pillRhythm) {
      const hits = Math.min(3, this.telemetry.rhythmHits);
      pillRhythm.textContent = this.rhythmCompleted ? '🎵 Rytm: 3/3 ✓' : `🎵 Rytm: ${hits}/3`;
      pillRhythm.classList.toggle('is-done', this.rhythmCompleted);
    }

    // Aktualizacja 3 diod na przedniej ścianie (+Z)
    if (this.frontLedsGroup) {
      const states = [this.telemetry.fuse1905Flipped, this.clayCompleted, this.rhythmCompleted];
      states.forEach((on, idx) => {
        const mesh = this.frontLedsGroup!.children[idx] as THREE.Mesh | undefined;
        if (mesh) {
          (mesh.material as THREE.MeshBasicMaterial).color.setHex(on ? 0x81c995 : 0x3a4660);
        }
      });
    }

    this.paintCoreFaceCanvas();

    if (this.isAllThreeSubsystemsComplete()) {
      const coreBtn = this.root.querySelector<HTMLButtonElement>('#act3-enter-core-btn');
      if (coreBtn && coreBtn.hidden) {
        coreBtn.hidden = false;
        this.showToast('✨ Wszystkie 3 diody świecą! Wejdź do Rdzenia e-WULKANU 5A!', 2800);
      }
    }
  }

  private handleResize = (): void => {
    if (this.destroyed || !this.renderer || !this.camera) return;
    const w = Math.max(320, window.innerWidth || 390);
    const h = Math.max(520, window.innerHeight || 844);
    const rig = computeCubeCameraRig(w, h, 2.0, 45);
    this.zOrbit = rig.zOrbit;
    this.camera.aspect = rig.aspect;
    this.camera.updateProjectionMatrix();
    if (this.introElapsedSec >= this.introDurationSec) {
      this.camera.position.z = this.zOrbit;
    }
    this.renderer.setSize(w, h);
  };

  private finishAct3AndDispose(): void {
    if (this.destroyed) return;
    this.telemetry.cubeElapsedSec = Math.max(
      1,
      Math.round((performance.now() - this.cubeStartMs) / 1000)
    );

    // KRYTYCZNE: Pełne zwolnienie WebGL i usunięcie <canvas> z DOM PRZED alokacją Aktu 4!
    this.disposeEverything();
    this.callbacks.onEnterCore();
  }

  private disposeEverything(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.removeEventListener('resize', this.handleResize);
    window.clearTimeout(this.toastTimer);
    this.clayDrawer?.destroy();
    this.clayDrawer = null;

    this.disposeIntroFlaps();
    this.fuseOffTex?.dispose();
    this.fuseOnTex?.dispose();
    this.fuseOffTex = null;
    this.fuseOnTex = null;
    if (this.renderer && this.scene) {
      disposeThreeScene(this.renderer, this.scene);
    }

    for (const c of this.dynamicCanvases) {
      releaseCanvas(c);
    }
    this.dynamicCanvases = [];
    this.root.remove();
  }

  public destroy(): void {
    this.disposeEverything();
  }
}
