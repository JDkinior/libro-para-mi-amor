import * as THREE from 'three';
import type { StoryPageData } from '../config/storyData';
import type { AlbumPhoto } from '../config/albumPhotos';

const PAGE_W = 1024;
const PAGE_H = 1448;

let fontsReadyPromise: Promise<void> | null = null;

export function ensureFontsLoaded(): Promise<void> {
  if (!fontsReadyPromise) {
    fontsReadyPromise = (async () => {
      try {
        await Promise.all([
          document.fonts.load('700 72px "Cinzel Decorative"'),
          document.fonts.load('400 44px "Cormorant Garamond"'),
          document.fonts.load('italic 500 44px "Cormorant Garamond"'),
          document.fonts.load('400 40px "IM Fell English"'),
          document.fonts.load('600 42px "Caveat"'),
        ]);
        await document.fonts.ready;
      } catch {
        // Fallback silently if offline
      }
    })();
  }
  return fontsReadyPromise;
}

function createParchmentBase(gutterSide: 'left' | 'right'): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d')!;

  // Warm antique cream cotton paper
  const bg = ctx.createRadialGradient(
    PAGE_W * 0.5,
    PAGE_H * 0.45,
    120,
    PAGE_W * 0.5,
    PAGE_H * 0.5,
    PAGE_H * 0.72
  );
  bg.addColorStop(0, '#faf4e6');
  bg.addColorStop(0.7, '#f5ebd6');
  bg.addColorStop(1, '#eadbc0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle paper fiber speckles
  let seed = gutterSide === 'left' ? 911 : 313;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * PAGE_W;
    const y = rand() * PAGE_H;
    const r = 0.7 + rand() * 1.6;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 96, 58, 0.032)' : 'rgba(255, 252, 244, 0.08)';
    ctx.fillRect(x, y, r, r);
  }

  // Spine gutter shadow
  const gutterGrad =
    gutterSide === 'left'
      ? ctx.createLinearGradient(0, 0, 120, 0)
      : ctx.createLinearGradient(PAGE_W, 0, PAGE_W - 120, 0);
  gutterGrad.addColorStop(0, 'rgba(42, 22, 12, 0.24)');
  gutterGrad.addColorStop(0.35, 'rgba(60, 34, 18, 0.08)');
  gutterGrad.addColorStop(1, 'rgba(60, 34, 18, 0)');
  ctx.fillStyle = gutterGrad;
  ctx.fillRect(gutterSide === 'left' ? 0 : PAGE_W - 120, 0, 120, PAGE_H);

  return [canvas, ctx];
}

function drawPageBorder(ctx: CanvasRenderingContext2D): void {
  const m1 = 56;
  const m2 = 68;
  ctx.save();
  ctx.strokeStyle = 'rgba(162, 122, 62, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(m1, m1, PAGE_W - m1 * 2, PAGE_H - m1 * 2);

  ctx.strokeStyle = 'rgba(162, 122, 62, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(m2, m2, PAGE_W - m2 * 2, PAGE_H - m2 * 2);

  // Subtle corner botanical dots/arcs
  const corners = [
    [m2, m2, 1, 1],
    [PAGE_W - m2, m2, -1, 1],
    [m2, PAGE_H - m2, 1, -1],
    [PAGE_W - m2, PAGE_H - m2, -1, -1],
  ];
  ctx.strokeStyle = 'rgba(138, 92, 42, 0.5)';
  ctx.lineWidth = 1.8;
  for (const [cx, cy, sx, sy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.quadraticCurveTo(8, 8, 26, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function makeFeatheredIllustration(img: HTMLImageElement, targetW: number, targetH: number): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = targetW;
  off.height = targetH;
  const octx = off.getContext('2d')!;

  // Cover-fit image into targetW x targetH
  const imgRatio = img.width / img.height;
  const boxRatio = targetW / targetH;
  let drawW = targetW;
  let drawH = targetH;
  let dx = 0;
  let dy = 0;

  if (imgRatio > boxRatio) {
    drawH = targetH;
    drawW = targetH * imgRatio;
    dx = (targetW - drawW) / 2;
  } else {
    drawW = targetW;
    drawH = targetW / imgRatio;
    dy = (targetH - drawH) / 2;
  }

  octx.drawImage(img, dx, dy, drawW, drawH);

  // Soft organic feathered vignette alpha mask so edges dissolve into parchment
  octx.globalCompositeOperation = 'destination-in';
  const rad = octx.createRadialGradient(
    targetW * 0.5,
    targetH * 0.5,
    Math.min(targetW, targetH) * 0.3,
    targetW * 0.5,
    targetH * 0.5,
    Math.max(targetW, targetH) * 0.54
  );
  rad.addColorStop(0, 'rgba(0,0,0,1)');
  rad.addColorStop(0.68, 'rgba(0,0,0,0.94)');
  rad.addColorStop(0.88, 'rgba(0,0,0,0.45)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  octx.fillStyle = rad;
  octx.fillRect(0, 0, targetW, targetH);

  return off;
}

function makeRadiantPortraitIllustration(
  img: HTMLImageElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = targetW;
  off.height = targetH;
  const octx = off.getContext('2d')!;

  // Intimate crop on the young woman's smiling portrait and golden butterflies
  const sx = img.width * 0.31;
  const sy = img.height * 0.15;
  const sw = img.width * 0.34;
  const sh = img.height * 0.47;

  const cropRatio = sw / sh;
  const boxRatio = targetW / targetH;
  let drawW = targetW;
  let drawH = targetH;
  let dx = 0;
  let dy = 0;

  if (cropRatio > boxRatio) {
    drawH = targetH;
    drawW = targetH * cropRatio;
    dx = (targetW - drawW) / 2;
  } else {
    drawW = targetW;
    drawH = targetW / cropRatio;
    dy = (targetH - drawH) / 2;
  }

  octx.drawImage(img, sx, sy, sw, sh, dx, dy, drawW, drawH);

  // Warm golden radial bloom & diagonal sunbeam rays
  octx.save();
  octx.globalCompositeOperation = 'screen';
  const bloom = octx.createRadialGradient(
    targetW * 0.54,
    targetH * 0.46,
    10,
    targetW * 0.54,
    targetH * 0.46,
    targetW * 0.52
  );
  bloom.addColorStop(0, 'rgba(255, 231, 163, 0.55)');
  bloom.addColorStop(0.45, 'rgba(255, 210, 120, 0.24)');
  bloom.addColorStop(1, 'rgba(255, 200, 100, 0)');
  octx.fillStyle = bloom;
  octx.fillRect(0, 0, targetW, targetH);

  // Soft diagonal sunbeams
  for (let r = 0; r < 4; r++) {
    const rayGrad = octx.createLinearGradient(0, 0, targetW, targetH);
    rayGrad.addColorStop(0, 'rgba(255, 238, 185, 0.18)');
    rayGrad.addColorStop(1, 'rgba(255, 238, 185, 0)');
    octx.fillStyle = rayGrad;
    octx.beginPath();
    const x0 = targetW * (0.1 + r * 0.18);
    octx.moveTo(x0, 0);
    octx.lineTo(x0 + 68, 0);
    octx.lineTo(x0 + 210, targetH);
    octx.lineTo(x0 + 115, targetH);
    octx.closePath();
    octx.fill();
  }

  // Orbiting golden stardust particles & 4-point sparkles
  let seed = 777;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 28; i++) {
    const px = targetW * (0.14 + rand() * 0.72);
    const py = targetH * (0.12 + rand() * 0.74);
    const rad = 2 + rand() * 5;
    const pGrad = octx.createRadialGradient(px, py, 0, px, py, rad * 2.2);
    pGrad.addColorStop(0, 'rgba(255, 248, 210, 0.92)');
    pGrad.addColorStop(1, 'rgba(255, 215, 130, 0)');
    octx.fillStyle = pGrad;
    octx.beginPath();
    octx.arc(px, py, rad * 2.2, 0, Math.PI * 2);
    octx.fill();

    if (i % 4 === 0) {
      octx.fillStyle = 'rgba(255, 245, 200, 0.85)';
      octx.font = `${Math.round(14 + rand() * 14)}px serif`;
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText('✦', px, py);
    }
  }
  octx.restore();

  // Soft organic feathered vignette alpha mask
  octx.globalCompositeOperation = 'destination-in';
  const rad = octx.createRadialGradient(
    targetW * 0.5,
    targetH * 0.5,
    Math.min(targetW, targetH) * 0.28,
    targetW * 0.5,
    targetH * 0.5,
    Math.max(targetW, targetH) * 0.54
  );
  rad.addColorStop(0, 'rgba(0,0,0,1)');
  rad.addColorStop(0.66, 'rgba(0,0,0,0.92)');
  rad.addColorStop(0.88, 'rgba(0,0,0,0.42)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  octx.fillStyle = rad;
  octx.fillRect(0, 0, targetW, targetH);

  return off;
}

function toCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders one of the 13 story pages (top fairytale typography + drop cap, bottom feathered watercolor illustration)
 */
export function renderStoryPageTexture(
  page: StoryPageData,
  illustrationImg: HTMLImageElement | null
): THREE.CanvasTexture {
  const [canvas, ctx] = createParchmentBase('left');
  drawPageBorder(ctx);

  // Parse leading punctuation + drop cap letter
  const startsWithInvertedQ = page.text.startsWith('¿');
  const leadPrefix = startsWithInvertedQ ? '¿' : '';
  const bodyAfterPrefix = startsWithInvertedQ ? page.text.slice(1) : page.text;
  const dropChar = bodyAfterPrefix.charAt(0).toUpperCase();
  const restText = bodyAfterPrefix.slice(1);

  const marginLeft = startsWithInvertedQ ? 132 : 114;
  const marginRight = 104;
  const textAreaW = PAGE_W - marginLeft - marginRight;

  // Draw illuminated Drop Cap
  const dropX = marginLeft + 8;
  const dropY = 148;

  ctx.save();
  // Subtle cream-gold medallion behind drop cap
  const capBg = ctx.createRadialGradient(dropX + 34, dropY + 28, 6, dropX + 34, dropY + 28, 56);
  capBg.addColorStop(0, 'rgba(218, 174, 92, 0.24)');
  capBg.addColorStop(1, 'rgba(218, 174, 92, 0)');
  ctx.fillStyle = capBg;
  ctx.beginPath();
  ctx.arc(dropX + 34, dropY + 28, 56, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 92px "Cinzel Decorative", Georgia, serif';
  ctx.fillStyle = '#6d1626';
  ctx.textBaseline = 'top';
  if (leadPrefix) {
    ctx.font = '600 48px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = '#5c2a1d';
    ctx.fillText(leadPrefix, dropX - 24, dropY + 12);
    ctx.font = '700 90px "Cinzel Decorative", Georgia, serif';
    ctx.fillStyle = '#6d1626';
  }
  ctx.fillText(dropChar, dropX, dropY - 6);
  const dropWidth = ctx.measureText(dropChar).width + 18;
  ctx.restore();

  // Body text lines (first 2 lines wrap beside the drop cap)
  ctx.save();
  ctx.font = '500 44px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#2e1d16';
  ctx.textBaseline = 'top';

  const firstLineMaxW = textAreaW - dropWidth;
  const words = restText.split(' ');
  const lines: Array<{ text: string; x: number; y: number }> = [];

  let lineY = 152;
  const lineH = 58;
  let currentLine = '';
  let lineIdx = 0;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const maxW = lineIdx < 2 ? firstLineMaxW : textAreaW;
    const test = currentLine ? `${currentLine} ${word}` : word;

    if (ctx.measureText(test).width <= maxW) {
      currentLine = test;
    } else {
      lines.push({
        text: currentLine,
        x: lineIdx < 2 ? dropX + dropWidth : marginLeft,
        y: lineY,
      });
      lineIdx++;
      lineY += lineH;
      currentLine = word;
    }
  }
  if (currentLine) {
    lines.push({
      text: currentLine,
      x: lineIdx < 2 ? dropX + dropWidth : marginLeft,
      y: lineY,
    });
  }

  for (const l of lines) {
    ctx.fillText(l.text, l.x, l.y);
  }
  ctx.restore();

  // Ornamental divider between text and artwork
  const dividerY = Math.max(430, lineY + 86);
  ctx.save();
  ctx.strokeStyle = 'rgba(154, 112, 54, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(PAGE_W * 0.25, dividerY);
  ctx.lineTo(PAGE_W * 0.44, dividerY);
  ctx.moveTo(PAGE_W * 0.56, dividerY);
  ctx.lineTo(PAGE_W * 0.75, dividerY);
  ctx.stroke();

  ctx.font = '400 26px "Cormorant Garamond", serif';
  ctx.fillStyle = '#9a7036';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦  ❦  ✦', PAGE_W * 0.5, dividerY);
  ctx.restore();

  // Bottom watercolor illustration
  const artTop = dividerY + 34;
  const artMaxH = PAGE_H - 128 - artTop;
  const artW = Math.min(800, Math.round(artMaxH * 1.15));
  const artH = Math.min(artMaxH, Math.round(artW * 0.82));
  const artX = Math.round((PAGE_W - artW) / 2);
  const artY = Math.round(artTop + (artMaxH - artH) * 0.42);

  if (illustrationImg) {
    const feathered = page.radiantPortraitEffect
      ? makeRadiantPortraitIllustration(illustrationImg, artW, artH)
      : makeFeatheredIllustration(illustrationImg, artW, artH);
    ctx.drawImage(feathered, artX, artY);
  }

  // Roman numeral footer
  ctx.save();
  ctx.font = '500 28px "Cinzel Decorative", serif';
  ctx.fillStyle = 'rgba(110, 74, 42, 0.78)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`— ${page.roman} —`, PAGE_W * 0.5, PAGE_H - 92);
  ctx.restore();

  return toCanvasTexture(canvas);
}

/**
 * Soft antique parchment reverse side for the left-hand page while reading
 */
export function renderBackOfPageTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createParchmentBase('right');
  drawPageBorder(ctx);

  ctx.save();
  ctx.font = '400 48px "Cormorant Garamond", serif';
  ctx.fillStyle = 'rgba(154, 112, 54, 0.22)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('❦', PAGE_W * 0.5, PAGE_H * 0.48);

  ctx.font = 'italic 400 26px "Cormorant Garamond", serif';
  ctx.fillStyle = 'rgba(122, 86, 52, 0.34)';
  ctx.fillText('Nuestra Historia', PAGE_W * 0.5, PAGE_H * 0.53);
  ctx.restore();

  return toCanvasTexture(canvas);
}

/**
 * Marbled burgundy-and-gold inside front cover endpaper (guarda)
 */
export function renderInsideCoverTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, PAGE_W, PAGE_H);
  grad.addColorStop(0, '#44101a');
  grad.addColorStop(0.5, '#5b1624');
  grad.addColorStop(1, '#320911');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle gold marbled waves
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 195, 122, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    ctx.beginPath();
    const yBase = (i / 36) * PAGE_H;
    for (let x = 0; x <= PAGE_W; x += 32) {
      const y = yBase + Math.sin(x * 0.012 + i * 0.6) * 28;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Cream ex-libris bookplate
  const plateW = 540;
  const plateH = 380;
  const px = (PAGE_W - plateW) / 2;
  const py = (PAGE_H - plateH) / 2;

  ctx.fillStyle = '#f5ebd6';
  ctx.fillRect(px, py, plateW, plateH);
  ctx.strokeStyle = '#c89c4d';
  ctx.lineWidth = 4;
  ctx.strokeRect(px + 14, py + 14, plateW - 28, plateH - 28);

  ctx.fillStyle = '#5a1623';
  ctx.textAlign = 'center';
  ctx.font = '700 32px "Cinzel Decorative", serif';
  ctx.fillText('EX LIBRIS', PAGE_W * 0.5, py + 95);

  ctx.fillStyle = '#3a241c';
  ctx.font = 'italic 500 34px "Cormorant Garamond", serif';
  const lines = wrapTextLines(ctx, 'Este cuento pertenece a nuestra historia', plateW - 80);
  lines.forEach((line, idx) => {
    ctx.fillText(line, PAGE_W * 0.5, py + 175 + idx * 46);
  });

  ctx.fillStyle = '#9a7036';
  ctx.font = '400 28px serif';
  ctx.fillText('✦  ❦  ✦', PAGE_W * 0.5, py + 305);

  return toCanvasTexture(canvas);
}

function drawAlbumPageBase(
  albumPageIdx: number,
  totalAlbumPages: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [canvas, ctx] = createParchmentBase('left');
  drawPageBorder(ctx);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6d1626';
  ctx.font = '700 44px "Cinzel Decorative", serif';
  const heading = albumPageIdx === 0 ? 'Y esto fue lo que pasó...' : 'Nuestros Momentos';
  ctx.fillText(heading, PAGE_W * 0.5, 134);

  ctx.fillStyle = '#75523b';
  ctx.font = 'italic 500 30px "Cormorant Garamond", serif';
  ctx.fillText(
    albumPageIdx === 0
      ? 'Toca cada recuerdo para verlo de cerca'
      : 'Cada foto, un capítulo más contigo',
    PAGE_W * 0.5,
    182
  );

  ctx.font = '500 26px "Cinzel Decorative", serif';
  ctx.fillStyle = 'rgba(110, 74, 42, 0.78)';
  ctx.fillText(`— Álbum ${albumPageIdx + 1} de ${totalAlbumPages} —`, PAGE_W * 0.5, PAGE_H - 92);
  ctx.restore();

  return [canvas, ctx];
}

/**
 * Scrapbook parchment base for Photo Album pages
 */
export function renderAlbumPageBaseTexture(
  albumPageIdx: number,
  totalAlbumPages: number
): THREE.CanvasTexture {
  const [canvas] = drawAlbumPageBase(albumPageIdx, totalAlbumPages);
  return toCanvasTexture(canvas);
}

/**
 * Renders the album page with all 4 Polaroids & washi tape baked onto it
 * so photos stay glued to the curving page during page turns.
 */
export function renderAlbumPageWithPhotosTexture(
  albumPageIdx: number,
  totalAlbumPages: number,
  photos: AlbumPhoto[],
  albumImages: Map<string, HTMLImageElement | null>
): THREE.CanvasTexture {
  const [canvas, ctx] = drawAlbumPageBase(albumPageIdx, totalAlbumPages);

  const slots: Array<{ uFrac: number; zFrac: number }> = [
    { uFrac: 0.30, zFrac: -0.14 },
    { uFrac: 0.72, zFrac: -0.12 },
    { uFrac: 0.31, zFrac: 0.22 },
    { uFrac: 0.71, zFrac: 0.23 },
  ];

  const cardW = (0.54 / 1.48) * PAGE_W;
  const cardH = (0.64 / 2.08) * PAGE_H;

  photos.slice(0, 4).forEach((photo, idx) => {
    const slot = slots[idx];
    const cx = slot.uFrac * PAGE_W;
    const cy = (0.5 + slot.zFrac) * PAGE_H;
    const rotRad = (photo.rotationDeg * Math.PI) / 180;
    const polaroidCanvas = renderPolaroidCanvas(
      photo,
      albumImages.get(photo.id) ?? null
    );

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);

    ctx.shadowColor = 'rgba(38, 18, 10, 0.24)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 8;

    ctx.drawImage(polaroidCanvas, -cardW / 2, -cardH / 2, cardW, cardH);
    ctx.shadowColor = 'transparent';

    const tapeW = (0.15 / 1.48) * PAGE_W;
    const tapeH = (0.046 / 2.08) * PAGE_H;
    ctx.fillStyle = photo.tapeColor;
    ctx.globalAlpha = 0.82;

    ctx.save();
    ctx.translate(-cardW * 0.34, -cardH * 0.46);
    ctx.rotate(-0.55);
    ctx.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    ctx.restore();

    ctx.save();
    ctx.translate(cardW * 0.34, -cardH * 0.46);
    ctx.rotate(0.58);
    ctx.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    ctx.restore();

    ctx.restore();
  });

  return toCanvasTexture(canvas);
}

/**
 * Polaroid card canvas (512x610)
 */
function renderPolaroidCanvas(
  photo: AlbumPhoto,
  loadedImg: HTMLImageElement | null
): HTMLCanvasElement {
  const w = 512;
  const h = 610;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm cream Polaroid paper
  ctx.fillStyle = '#fcf8ef';
  ctx.fillRect(0, 0, w, h);

  // Subtle edge border
  ctx.strokeStyle = 'rgba(120, 95, 70, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

  const pad = 34;
  const imgSize = w - pad * 2; // 444x444 square

  if (loadedImg) {
    // Cover-crop loaded user photo
    const imgRatio = loadedImg.width / loadedImg.height;
    let sw = loadedImg.width;
    let sh = loadedImg.height;
    let sx = 0;
    let sy = 0;
    if (imgRatio > 1) {
      sw = loadedImg.height;
      sx = (loadedImg.width - sw) / 2;
    } else {
      sh = loadedImg.width;
      sy = (loadedImg.height - sh) / 2;
    }
    ctx.drawImage(loadedImg, sx, sy, sw, sh, pad, pad, imgSize, imgSize);
  } else {
    // Charming vintage watercolor placeholder
    const grad = ctx.createLinearGradient(pad, pad, pad + imgSize, pad + imgSize);
    grad.addColorStop(0, '#f3e5ce');
    grad.addColorStop(0.5, '#ebd5b8');
    grad.addColorStop(1, '#e4c7a8');
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, imgSize, imgSize);

    // Delicate inner dashed frame
    ctx.save();
    ctx.strokeStyle = 'rgba(143, 45, 62, 0.28)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.strokeRect(pad + 18, pad + 18, imgSize - 36, imgSize - 36);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8f2d3e';
    ctx.font = '76px serif';
    ctx.fillText('❦', w * 0.5, pad + imgSize * 0.45);

    ctx.fillStyle = '#735042';
    ctx.font = '600 32px "Caveat", cursive';
    ctx.fillText('Espacio para tu foto', w * 0.5, pad + imgSize * 0.64);
  }

  // Handwritten caption & date
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2c1913';
  ctx.font = '600 40px "Caveat", cursive';
  ctx.fillText(photo.caption, w * 0.5, pad + imgSize + 58, w - 44);

  if (photo.date) {
    ctx.fillStyle = '#7d6256';
    ctx.font = 'italic 500 24px "Cormorant Garamond", serif';
    ctx.fillText(photo.date, w * 0.5, pad + imgSize + 96);
  }

  return canvas;
}

/**
 * Polaroid card texture (512x610) for 3D album photos
 */
export function renderPolaroidTexture(
  photo: AlbumPhoto,
  loadedImg: HTMLImageElement | null
): THREE.CanvasTexture {
  return toCanvasTexture(renderPolaroidCanvas(photo, loadedImg));
}

/**
 * Final 9-month romantic dedication page
 */
export function renderDedicationPageTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createParchmentBase('left');
  drawPageBorder(ctx);

  // Soft radial golden-rose watercolor glow behind the message
  const glow = ctx.createRadialGradient(
    PAGE_W * 0.5,
    PAGE_H * 0.46,
    30,
    PAGE_W * 0.5,
    PAGE_H * 0.46,
    420
  );
  glow.addColorStop(0, 'rgba(244, 206, 146, 0.34)');
  glow.addColorStop(0.55, 'rgba(222, 166, 168, 0.16)');
  glow.addColorStop(1, 'rgba(222, 166, 168, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(60, 120, PAGE_W - 120, PAGE_H - 240);

  // Subtle El Principito-style tiny golden stars around the dedication
  ctx.save();
  const starSpots: Array<[number, number, string, number]> = [
    [220, 290, '✦', 22],
    [810, 310, '✦', 20],
    [175, 560, '·', 36],
    [845, 590, '✦', 16],
    [240, 880, '✦', 18],
    [795, 920, '·', 38],
    [512, 230, '✦', 24],
    [320, 1120, '✦', 16],
    [710, 1110, '✦', 18],
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [sx, sy, ch, sz] of starSpots) {
    ctx.fillStyle = 'rgba(186, 138, 58, 0.65)';
    ctx.font = `${sz}px serif`;
    ctx.fillText(ch, sx, sy);
  }

  // Top ornament
  ctx.fillStyle = '#9a7036';
  ctx.font = '400 34px "Cormorant Garamond", serif';
  ctx.fillText('✦   ❦   ✦', PAGE_W * 0.5, 340);

  // Illuminated fairytale heading
  ctx.fillStyle = '#6d1626';
  ctx.font = '700 66px "Cinzel Decorative", Georgia, serif';
  ctx.fillText('Felices 9 meses', PAGE_W * 0.5, 480);
  ctx.font = '700 58px "Cinzel Decorative", Georgia, serif';
  ctx.fillText('mi amor', PAGE_W * 0.5, 564);

  // Poetic storybook body
  ctx.fillStyle = '#2e1d16';
  ctx.font = 'italic 500 48px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Nos esperan muchos más,', PAGE_W * 0.5, 695);
  ctx.fillText('te amo con mi vida.', PAGE_W * 0.5, 764);

  // Delicate golden star/vine divider
  ctx.strokeStyle = 'rgba(154, 112, 54, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(PAGE_W * 0.28, 865);
  ctx.lineTo(PAGE_W * 0.44, 865);
  ctx.moveTo(PAGE_W * 0.56, 865);
  ctx.lineTo(PAGE_W * 0.72, 865);
  ctx.stroke();
  ctx.fillStyle = '#9a7036';
  ctx.font = '400 28px serif';
  ctx.fillText('✦  ♥  ✦', PAGE_W * 0.5, 865);

  // Warm handwritten signature
  ctx.fillStyle = '#5a1623';
  ctx.font = '600 56px "Caveat", cursive';
  ctx.fillText('Con cariño,', PAGE_W * 0.5, 975);
  ctx.font = '600 64px "Caveat", cursive';
  ctx.fillText('tu amorcito', PAGE_W * 0.5, 1052);

  // Bottom golden footer
  ctx.font = '500 28px "Cinzel Decorative", serif';
  ctx.fillStyle = 'rgba(110, 74, 42, 0.8)';
  ctx.fillText('— Por siempre —', PAGE_W * 0.5, PAGE_H - 96);
  ctx.restore();

  return toCanvasTexture(canvas);
}
