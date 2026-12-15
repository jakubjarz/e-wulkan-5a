// src/acts/act5/diplomaCanvas.ts
// Renderowanie kolekcjonerskiego Dyplomu VIP 1024×1536 PNG z oczekiwaniem na document.fonts.ready
// i natychmiastowym wywołaniem releaseCanvas(exportCanvas) po wygenerowaniu obrazu.

import { loadImage } from '@/core/assets';
import { releaseCanvas } from '@/core/canvasMemory';
import {
  buildTelemetryProofs,
  evaluateVipRank,
  GLAZES,
  type SessionTelemetry,
} from '@/core/telemetry';

export interface RenderedDiplomaPng {
  dataUrl: string;
  file: File;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderDiplomaPng1024x1536(
  telemetry: SessionTelemetry
): Promise<RenderedDiplomaPng> {
  // KRYTYCZNE: gwarantuje pełne polskie znaki (ą ć ę ł ń ś ź ż ó) z @fontsource
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const glazeSpec = GLAZES[telemetry.selectedGlaze];
  const rank = evaluateVipRank(telemetry);
  const proofs = buildTelemetryProofs(telemetry);

  const [catImg, sealImg, logoImg] = await Promise.all([
    loadImage(glazeSpec.catSpritePath).catch(() => null),
    loadImage('assets/sprites/vip_seal_1905.png').catch(() => null),
    loadImage('assets/sprites/logo_ewulkan_5a.png').catch(() => null),
  ]);

  const W = 1024;
  const H = 1536;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = W;
  exportCanvas.height = H;

  try {
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    // 1. Głębokie granatowo-holograficzne tło karty kolekcjonerskiej
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#121726');
    bgGrad.addColorStop(0.45, '#1D253B');
    bgGrad.addColorStop(1, '#131928');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Holograficzne poświaty w kolorze wybranego szkliwa
    const rad1 = ctx.createRadialGradient(512, 420, 30, 512, 420, 440);
    rad1.addColorStop(0, `${glazeSpec.primaryHex}55`);
    rad1.addColorStop(1, 'rgba(20, 25, 38, 0)');
    ctx.fillStyle = rad1;
    ctx.fillRect(0, 0, W, 900);

    // 2. Zewnętrzna i wewnętrzna giloszowa ramka VIP
    ctx.strokeStyle = '#FCC934';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(38, 38, W - 76, H - 76, 42);
    ctx.stroke();

    ctx.strokeStyle = glazeSpec.primaryHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(56, 56, W - 112, H - 112, 32);
    ctx.stroke();

    // 3. Nagłówek i logo
    if (logoImg) {
      ctx.drawImage(logoImg, 84, 82, 128, 128);
    }
    ctx.fillStyle = '#12B5CB';
    ctx.font = '700 22px "Space Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('HOLOGRAFICZNY CERTYFIKAT KLASY 5A', 232, 130);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DYPLOM VIP • e-WULKAN 5A', 232, 190);

    // 4. Odbiorca (ZAWSZE "UCZEŃ 5A" — zgodność z RODO art. 8, zero PII!)
    ctx.fillStyle = 'rgba(42, 51, 72, 0.72)';
    ctx.beginPath();
    ctx.roundRect(88, 238, W - 176, 118, 24);
    ctx.fill();

    ctx.fillStyle = '#9AA5B8';
    ctx.font = '700 20px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WYSTAWIONO HONOROWO DLA:', W * 0.5, 276);

    ctx.fillStyle = '#FCC934';
    ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('UCZEŃ 5A', W * 0.5, 332);

    // 5. Centralny ceramiczny medalion kota w wybranym szkliwie
    ctx.fillStyle = 'rgba(20, 25, 38, 0.85)';
    ctx.strokeStyle = glazeSpec.primaryHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(W * 0.5, 535, 152, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (catImg) {
      ctx.drawImage(catImg, W * 0.5 - 134, 401, 268, 268);
    }

    // 6. Przyznana 1 z 6 neutralnych płciowo, pozytywnych rang VIP
    ctx.fillStyle = rank.badgeColorHex;
    ctx.font = '700 22px "Space Mono", monospace';
    ctx.fillText('PRZYZNANA RANGA SPECJALNA:', W * 0.5, 738);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(rank.title, W * 0.5, 792);

    ctx.fillStyle = '#FFB3DE';
    ctx.font = '600 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(rank.honorNote, W * 0.5, 836);

    // 7. Trzy dynamiczne kafelki dowodów z telemetrii sesji
    let cardY = 884;
    for (const tile of proofs) {
      ctx.fillStyle = 'rgba(34, 43, 64, 0.88)';
      ctx.strokeStyle = 'rgba(124, 198, 254, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(88, cardY, W - 176, 128, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#12B5CB';
      ctx.font = '700 20px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(tile.heading, 120, cardY + 38);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
      const lines = wrapTextLines(ctx, tile.detail, W - 240);
      lines.slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, 120, cardY + 76 + idx * 30);
      });

      cardY += 144;
    }

    // 8. Pieczęć holograficzna i mikrodruk: LIPKÓW • OBLĘGOREK 1900 • 5A • 1905 (Mikro-detal #10)
    if (sealImg) {
      ctx.drawImage(sealImg, W - 246, H - 224, 154, 154);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FCC934';
    ctx.font = '700 21px "Space Mono", monospace';
    ctx.fillText('LIPKÓW • OBLĘGOREK 1900 • 5A • 1905', 92, H - 148);

    ctx.fillStyle = '#9AA5B8';
    ctx.font = '700 18px "Space Mono", monospace';
    ctx.fillText('LITWOS-OS v5A • SEKTOR 05-082 • STARE BABICE', 92, H - 112);

    // Jawny eksport 'image/png' (nigdy 'image/webp')
    const dataUrl = exportCanvas.toDataURL('image/png');
    const blob = await new Promise<Blob>((resolve, reject) => {
      exportCanvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error('PNG toBlob failed'));
      }, 'image/png');
    });

    const file = new File([blob], 'dyplom-ewulkan-5a.png', { type: 'image/png' });
    return { dataUrl, file };
  } finally {
    // Natychmiastowe zwolnienie 6,00 MB bufora 1024×1536!
    releaseCanvas(exportCanvas);
  }
}
