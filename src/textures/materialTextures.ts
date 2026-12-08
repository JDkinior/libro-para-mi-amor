import * as THREE from 'three';
import { BOOK_META } from '../config/storyData';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rich warm walnut wooden tabletop textures (color, bump, roughness)
 */
export function createWoodTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);

  // Base warm walnut tone
  ctxC.fillStyle = '#3b2116';
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  ctxR.fillStyle = '#8e8e8e';
  ctxR.fillRect(0, 0, size, size);

  const plankCount = 5;
  const plankH = size / plankCount;

  // Deterministic pseudo-random helper
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 18;
    const r = Math.round(62 + toneShift);
    const g = Math.round(35 + toneShift * 0.6);
    const b = Math.round(22 + toneShift * 0.4);

    ctxC.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctxC.fillRect(0, y0, size, plankH);

    // Subtle plank roughness variation
    const roughBase = Math.round(125 + (rand() - 0.5) * 28);
    ctxR.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`;
    ctxR.fillRect(0, y0, size, plankH);

    // Fine wood grain fibers
    for (let i = 0; i < 160; i++) {
      const gy = y0 + rand() * plankH;
      const thickness = 0.6 + rand() * 2.2;
      const dark = rand() > 0.42;
      const alpha = 0.05 + rand() * 0.14;
      ctxC.strokeStyle = dark ? `rgba(22, 10, 5, ${alpha})` : `rgba(112, 68, 42, ${alpha * 0.85})`;
      ctxC.lineWidth = thickness;

      ctxB.strokeStyle = dark ? `rgba(92, 92, 92, ${alpha * 1.4})` : `rgba(165, 165, 165, ${alpha})`;
      ctxB.lineWidth = thickness;

      ctxC.beginPath();
      ctxB.beginPath();
      const waveAmp = 2 + rand() * 6;
      const waveFreq = (Math.PI * 2 * Math.round(1 + rand() * 2)) / size;
      const phase = rand() * Math.PI * 2;
      for (let x = 0; x <= size; x += 16) {
        const yy = gy + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) {
          ctxC.moveTo(x, yy);
          ctxB.moveTo(x, yy);
        } else {
          ctxC.lineTo(x, yy);
          ctxB.lineTo(x, yy);
        }
      }
      ctxC.stroke();
      ctxB.stroke();
    }

    // Occasional organic knot
    if (rand() > 0.45) {
      const kx = 140 + rand() * (size - 280);
      const ky = y0 + 40 + rand() * (plankH - 80);
      const kr = 12 + rand() * 18;
      const grad = ctxC.createRadialGradient(kx, ky, 2, kx, ky, kr * 2.4);
      grad.addColorStop(0, 'rgba(20, 8, 4, 0.55)');
      grad.addColorStop(0.5, 'rgba(38, 18, 10, 0.25)');
      grad.addColorStop(1, 'rgba(38, 18, 10, 0)');
      ctxC.fillStyle = grad;
      ctxC.beginPath();
      ctxC.ellipse(kx, ky, kr * 2.4, kr * 0.9, 0, 0, Math.PI * 2);
      ctxC.fill();
    }

    // Plank seam
    ctxC.fillStyle = 'rgba(14, 6, 3, 0.65)';
    ctxC.fillRect(0, y0, size, 2.5);
    ctxB.fillStyle = '#202020';
    ctxB.fillRect(0, y0, size, 3);
    ctxR.fillStyle = '#dcdcdc';
    ctxR.fillRect(0, y0, size, 3);
  }

  const map = configureTexture(cColor, true);
  const bumpMap = configureTexture(cBump, false);
  const roughnessMap = configureTexture(cRough, false);

  for (const t of [map, bumpMap, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
  }

  return { map, bumpMap, roughnessMap };
}

/**
 * Deep burgundy leather hardcover textures (front cover with embossed gold filigree & title)
 */
export function createLeatherCoverTextures(): {
  frontMap: THREE.CanvasTexture;
  frontBump: THREE.CanvasTexture;
  frontRoughness: THREE.CanvasTexture;
  plainMap: THREE.CanvasTexture;
  plainBump: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 1448;

  const [cPlain, ctxPlain] = makeCanvas(w, h);
  const [cPlainBump, ctxPlainBump] = makeCanvas(w, h);

  // Deep wine-burgundy gradient
  const bgGrad = ctxPlain.createRadialGradient(w * 0.5, h * 0.45, 80, w * 0.5, h * 0.5, h * 0.72);
  bgGrad.addColorStop(0, '#681626');
  bgGrad.addColorStop(0.55, '#51101d');
  bgGrad.addColorStop(1, '#340811');
  ctxPlain.fillStyle = bgGrad;
  ctxPlain.fillRect(0, 0, w, h);

  ctxPlainBump.fillStyle = '#787878';
  ctxPlainBump.fillRect(0, 0, w, h);

  // Pebble-grain leather texture
  let seed = 1337;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 16000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rad = 1.2 + rand() * 3.1;
    const light = rand() > 0.5;
    ctxPlain.fillStyle = light ? 'rgba(135, 38, 56, 0.09)' : 'rgba(26, 4, 8, 0.14)';
    ctxPlain.beginPath();
    ctxPlain.arc(x, y, rad, 0, Math.PI * 2);
    ctxPlain.fill();

    ctxPlainBump.fillStyle = light ? 'rgba(175, 175, 175, 0.22)' : 'rgba(65, 65, 65, 0.24)';
    ctxPlainBump.beginPath();
    ctxPlainBump.arc(x, y, rad, 0, Math.PI * 2);
    ctxPlainBump.fill();
  }

  // Spine crease line on left edge
  const creaseGrad = ctxPlain.createLinearGradient(0, 0, 76, 0);
  creaseGrad.addColorStop(0, 'rgba(15, 2, 5, 0.45)');
  creaseGrad.addColorStop(0.65, 'rgba(15, 2, 5, 0.18)');
  creaseGrad.addColorStop(1, 'rgba(15, 2, 5, 0)');
  ctxPlain.fillStyle = creaseGrad;
  ctxPlain.fillRect(0, 0, 76, h);

  // Clone plain leather for front cover
  const [cFront, ctxF] = makeCanvas(w, h);
  const [cFrontBump, ctxFB] = makeCanvas(w, h);
  const [cFrontRough, ctxFR] = makeCanvas(w, h);

  ctxF.drawImage(cPlain, 0, 0);
  ctxFB.drawImage(cPlainBump, 0, 0);
  ctxFR.fillStyle = '#b4b4b4'; // matte leather (~0.70 roughness)
  ctxFR.fillRect(0, 0, w, h);

  // Gold foil gradient
  const goldGrad = ctxF.createLinearGradient(140, 140, w - 140, h - 140);
  goldGrad.addColorStop(0, '#f3d88e');
  goldGrad.addColorStop(0.35, '#d4a64a');
  goldGrad.addColorStop(0.65, '#ffe5a3');
  goldGrad.addColorStop(1, '#b88532');

  const drawGoldStroke = (drawFn: (ctx: CanvasRenderingContext2D) => void, lineW: number) => {
    // Color
    ctxF.save();
    ctxF.strokeStyle = goldGrad;
    ctxF.lineWidth = lineW;
    drawFn(ctxF);
    ctxF.restore();

    // Raised bump
    ctxFB.save();
    ctxFB.strokeStyle = '#ececec';
    ctxFB.lineWidth = lineW + 2;
    drawFn(ctxFB);
    ctxFB.restore();

    // Shiny metallic-like low roughness on gold
    ctxFR.save();
    ctxFR.strokeStyle = '#363636';
    ctxFR.lineWidth = lineW + 2;
    drawFn(ctxFR);
    ctxFR.restore();
  };

  // Outer & inner ornate rectangular frames
  const pad1 = 88;
  const pad2 = 114;
  drawGoldStroke((c) => c.strokeRect(pad1 + 26, pad1, w - pad1 * 2 - 26, h - pad1 * 2), 6);
  drawGoldStroke((c) => c.strokeRect(pad2 + 26, pad2, w - pad2 * 2 - 26, h - pad2 * 2), 2.5);

  // Corner filigree flourishes
  const corners = [
    [pad2 + 26, pad2, 1, 1],
    [w - pad2, pad2, -1, 1],
    [pad2 + 26, h - pad2, 1, -1],
    [w - pad2, h - pad2, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    drawGoldStroke((c) => {
      c.save();
      c.translate(cx, cy);
      c.scale(sx, sy);
      c.beginPath();
      c.moveTo(0, 56);
      c.quadraticCurveTo(18, 18, 56, 0);
      c.moveTo(10, 82);
      c.bezierCurveTo(18, 42, 42, 18, 82, 10);
      c.stroke();
      c.restore();
    }, 3.5);
  }

  // Central ornamental medallion / laurel oval
  const centerX = w * 0.52;
  const centerY = h * 0.44;
  drawGoldStroke((c) => {
    c.beginPath();
    c.ellipse(centerX, centerY, 275, 225, 0, 0, Math.PI * 2);
    c.stroke();
  }, 3);

  // Title & Subtitle in embossed gold
  const drawGoldText = (text: string, x: number, y: number, font: string) => {
    ctxF.save();
    ctxF.font = font;
    ctxF.textAlign = 'center';
    ctxF.textBaseline = 'middle';
    ctxF.shadowColor = 'rgba(18, 2, 5, 0.7)';
    ctxF.shadowBlur = 8;
    ctxF.shadowOffsetY = 3;
    ctxF.fillStyle = goldGrad;
    ctxF.fillText(text, x, y);
    ctxF.restore();

    ctxFB.save();
    ctxFB.font = font;
    ctxFB.textAlign = 'center';
    ctxFB.textBaseline = 'middle';
    ctxFB.fillStyle = '#f0f0f0';
    ctxFB.fillText(text, x, y);
    ctxFB.restore();

    ctxFR.save();
    ctxFR.font = font;
    ctxFR.textAlign = 'center';
    ctxFR.textBaseline = 'middle';
    ctxFR.fillStyle = '#303030';
    ctxFR.fillText(text, x, y);
    ctxFR.restore();
  };

  drawGoldText('✦  ❦  ✦', centerX, h * 0.24, '42px "Cormorant Garamond", serif');
  drawGoldText('NUESTRA', centerX, h * 0.385, '700 72px "Cinzel Decorative", serif');
  drawGoldText('HISTORIA', centerX, h * 0.465, '700 72px "Cinzel Decorative", serif');
  drawGoldText(BOOK_META.subtitle, centerX, h * 0.56, 'italic 500 50px "Cormorant Garamond", serif');
  drawGoldText(`— ${BOOK_META.dedication} —`, centerX, h * 0.77, '400 34px "Cormorant Garamond", serif');

  return {
    frontMap: configureTexture(cFront, true),
    frontBump: configureTexture(cFrontBump, false),
    frontRoughness: configureTexture(cFrontRough, false),
    plainMap: configureTexture(cPlain, true),
    plainBump: configureTexture(cPlainBump, false),
  };
}

/**
 * Stacked cream paper edges texture for the 3D page block
 */
export function createPageEdgeTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = '#eadcc2';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const shade = 216 + Math.sin(y * 0.43) * 12 + (Math.random() - 0.5) * 14;
    ctx.fillStyle = `rgb(${Math.round(shade + 18)}, ${Math.round(shade + 4)}, ${Math.round(shade - 22)})`;
    ctx.fillRect(0, y, w, 1.6);
  }

  // Subtle top/bottom cover shadow
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(65, 38, 20, 0.25)');
  grad.addColorStop(0.12, 'rgba(65, 38, 20, 0)');
  grad.addColorStop(0.88, 'rgba(65, 38, 20, 0)');
  grad.addColorStop(1, 'rgba(65, 38, 20, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  return configureTexture(canvas, true);
}

/**
 * Soft glowing radial dust mote sprite
 */
export function createDustSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 232, 175, 1)');
  grad.addColorStop(0.3, 'rgba(255, 210, 130, 0.6)');
  grad.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return configureTexture(canvas, true);
}
