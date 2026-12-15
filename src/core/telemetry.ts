// src/core/telemetry.ts

export type GlazeId = 'pink_glitter' | 'lipkow_blue';

export interface GlazeSpec {
  id: GlazeId;
  label: string;
  primaryHex: string;
  accentHex: string;
  sparkleHex: string;
  diplomaNote: string;
  catSpritePath: string;
  paddleSpritePath: string;
}

export const GLAZES: Record<GlazeId, GlazeSpec> = {
  pink_glitter: {
    id: 'pink_glitter',
    label: 'Różowy Brokat 5A',
    primaryHex: '#F538A0',
    accentHex: '#FFB3DE',
    sparkleHex: '#FFF4FA',
    diplomaNote: 'Szkliwo: Różowy Brokat 5A',
    catSpritePath: 'assets/sprites/clay_cat_glaze_pink.png',
    paddleSpritePath: 'assets/sprites/paddle_pink_glitter.png',
  },
  lipkow_blue: {
    id: 'lipkow_blue',
    label: 'Błękit Lipkowski (Persjarnia 1792)',
    primaryHex: '#1A73E8',
    accentHex: '#7CC6FE',
    sparkleHex: '#FCC934',
    diplomaNote: 'Szkliwo: Błękit Lipkowski (Persjarnia 1792)',
    catSpritePath: 'assets/sprites/clay_cat_glaze_lipkow_blue.png',
    paddleSpritePath: 'assets/sprites/paddle_lipkow_blue.png',
  },
};

export interface SessionTelemetry {
  startPushSpeedPxPerSec: number;
  startPushMethod: 'drag' | 'tap_boost';
  musicFightWon: boolean;
  temptationClicked: boolean;
  temptationWaitMs: number;
  scratchPct: number;
  catPetsMisia: number;
  catPetsKuki: number;
  fuse1905Flipped: boolean;
  selectedGlaze: GlazeId;
  rhythmHits: number;
  foundBackNote: boolean;
  cubeElapsedSec: number;
  scannerCaught: number;
  pingpongHits: number;
  pingpongMaxCombo: number;
}

export function createInitialTelemetry(): SessionTelemetry {
  return {
    startPushSpeedPxPerSec: 680,
    startPushMethod: 'drag',
    musicFightWon: true,
    temptationClicked: true,
    temptationWaitMs: 1400,
    scratchPct: 74,
    catPetsMisia: 2,
    catPetsKuki: 2,
    fuse1905Flipped: false,
    selectedGlaze: 'pink_glitter',
    rhythmHits: 3,
    foundBackNote: false,
    cubeElapsedSec: 60,
    scannerCaught: 0,
    pingpongHits: 8,
    pingpongMaxCombo: 4,
  };
}

export type VipRankId =
  | 'vip_kotow_it'
  | 'talent_ceramiczny_lipkow'
  | 'legenda_brokatu'
  | 'gwiazda_parkietu_5a'
  | 'ikona_kamuflazu'
  | 'energia_ewulkanu_5a';

export interface VipRankSpec {
  id: VipRankId;
  priority: number;
  title: string;
  honorNote: string;
  badgeColorHex: string;
}

export const VIP_RANKS: readonly VipRankSpec[] = [
  {
    id: 'vip_kotow_it',
    priority: 1,
    title: 'VIP KOTÓW IT',
    honorNote: 'Misia i Kuki oddały Ci hasło do całej serwerowni!',
    badgeColorHex: '#12B5CB',
  },
  {
    id: 'talent_ceramiczny_lipkow',
    priority: 2,
    title: 'TALENT CERAMICZNY Z LIPKOWA',
    honorNote: 'Szybkie ręce do gliny i sokoli wzrok na ukryte sekrety!',
    badgeColorHex: '#1A73E8',
  },
  {
    id: 'legenda_brokatu',
    priority: 3,
    title: 'LEGENDA BROKATU',
    honorNote: 'Zdrapka wyczyszczona z perfekcyjną dokładnością!',
    badgeColorHex: '#F538A0',
  },
  {
    id: 'gwiazda_parkietu_5a',
    priority: 4,
    title: 'GWIAZDA PARKIETU 5A',
    honorNote: 'Turniej tańca uratowany, a zakazy rozbite serią combo!',
    badgeColorHex: '#FCC934',
  },
  {
    id: 'ikona_kamuflazu',
    priority: 5,
    title: 'IKONA KAMUFLAŻU',
    honorNote: 'Skaner Ciszy nie wykrył ani jednego ruchu!',
    badgeColorHex: '#81C995',
  },
  {
    id: 'energia_ewulkanu_5a',
    priority: 6,
    title: 'ENERGIA e-WULKANU 5A',
    honorNote: 'Pełna moc klasy 5A — od zaciętego 99% aż po finał!',
    badgeColorHex: '#F538A0',
  },
] as const;

export function evaluateVipRank(t: SessionTelemetry): VipRankSpec {
  if (t.catPetsMisia + t.catPetsKuki >= 7) {
    return VIP_RANKS[0]!;
  }
  if (t.foundBackNote && t.cubeElapsedSec <= 52) {
    return VIP_RANKS[1]!;
  }
  if (t.scratchPct >= 82) {
    return VIP_RANKS[2]!;
  }
  if (t.musicFightWon && t.pingpongMaxCombo >= 5) {
    return VIP_RANKS[3]!;
  }
  if (t.scannerCaught === 0) {
    return VIP_RANKS[4]!;
  }
  return VIP_RANKS[5]!;
}

export interface TelemetryProofTile {
  heading: string;
  detail: string;
}

export function buildTelemetryProofs(t: SessionTelemetry): [
  TelemetryProofTile,
  TelemetryProofTile,
  TelemetryProofTile,
] {
  const speedRounded = Math.max(120, Math.round(t.startPushSpeedPxPerSec));
  const startDetail = !t.temptationClicked
    ? `Brokat zdrapany: ${Math.round(t.scratchPct)}% • Oparcie pokusie brokatu przez 4,5 s!`
    : t.startPushMethod === 'tap_boost'
      ? `Brokat zdrapany: ${Math.round(t.scratchPct)}% • Pasek 99% wybity serią 3 tapnięć`
      : `Brokat zdrapany: ${Math.round(t.scratchPct)}% • Pasek 99% popchnięty z impetem ${speedRounded} px/s`;

  const totalPets = t.catPetsMisia + t.catPetsKuki;
  const glazeSpec = GLAZES[t.selectedGlaze];
  const noteSuffix = t.foundBackNote ? ' + Odkryto karteczkę z Lipkowa!' : '';
  const cubeDetail = `Misia i Kuki pogłaskane łącznie ${totalPets} razy • ${glazeSpec.diplomaNote}${noteSuffix}`;

  const scannerNote =
    t.scannerCaught === 0
      ? '0 wykryć — 100% kamuflaż!'
      : 'ukończono z pełną energią';
  const arcadeDetail = `Parkiet Odbić: seria Combo ×${Math.max(1, t.pingpongMaxCombo)} • Skaner Ciszy: ${scannerNote}`;

  return [
    { heading: 'START I BROKAT', detail: startDetail },
    { heading: 'KOSTKA 3D I LIPKÓW', detail: cubeDetail },
    { heading: 'PARKIET I KAMUFLAŻ', detail: arcadeDetail },
  ];
}
