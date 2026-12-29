import * as THREE from 'three';

export interface GameTextureSet {
  coatPlaid: THREE.CanvasTexture;
  scarfPattern: THREE.CanvasTexture;
  beanieKnit: THREE.CanvasTexture;
  trackBed: THREE.CanvasTexture;
  canalWater: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  arrowSign: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  windowFacadeWarm: THREE.CanvasTexture;
  windowFacadeCool: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 16,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.max(1, Math.min(16, anisotropy));
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createGameTextures(maxAnisotropy = 8): GameTextureSet {
  // 1. HD Dusty-pink plaid winter coat texture (512px with fine wool weave!)
  const [coatC, coatCtx] = makeCanvas(512, 512);
  coatCtx.fillStyle = '#cf928c';
  coatCtx.fillRect(0, 0, 512, 512);
  // Fine twill wool grain
  for (let y = 0; y < 512; y += 4) {
    coatCtx.fillStyle = y % 8 === 0 ? 'rgba(255, 240, 236, 0.08)' : 'rgba(110, 62, 58, 0.06)';
    coatCtx.fillRect(0, y, 512, 2);
  }
  // Double-woven plaid lines matching the photo
  for (let i = 0; i < 512; i += 64) {
    coatCtx.fillStyle = 'rgba(145, 84, 79, 0.3)';
    coatCtx.fillRect(i, 0, 14, 512);
    coatCtx.fillRect(0, i, 512, 12);
    coatCtx.fillStyle = 'rgba(145, 84, 79, 0.14)';
    coatCtx.fillRect(i + 20, 0, 4, 512);
    coatCtx.fillRect(0, i + 18, 512, 4);
  }
  for (let i = 32; i < 512; i += 64) {
    coatCtx.fillStyle = 'rgba(250, 230, 224, 0.28)';
    coatCtx.fillRect(i, 0, 5, 512);
    coatCtx.fillRect(0, i, 512, 5);
  }
  const coatPlaid = finalizeTexture(coatC, 2, 2, maxAnisotropy);

  // 2. HD Tangerine-orange scarf texture with delicate golden embroidery weave
  const [scarfC, scarfCtx] = makeCanvas(512, 256);
  const sGrad = scarfCtx.createLinearGradient(0, 0, 0, 256);
  sGrad.addColorStop(0, '#e5541a');
  sGrad.addColorStop(0.5, '#f66c22');
  sGrad.addColorStop(1, '#e5541a');
  scarfCtx.fillStyle = sGrad;
  scarfCtx.fillRect(0, 0, 512, 256);
  // Subtle silk weave lines
  for (let y = 0; y < 256; y += 6) {
    scarfCtx.fillStyle = 'rgba(255, 220, 150, 0.08)';
    scarfCtx.fillRect(0, y, 512, 2);
  }
  scarfCtx.strokeStyle = 'rgba(255, 218, 108, 0.62)';
  scarfCtx.lineWidth = 5;
  for (let x = 32; x < 512; x += 64) {
    scarfCtx.beginPath();
    scarfCtx.arc(x, 128, 20, 0, Math.PI * 2);
    scarfCtx.stroke();
    scarfCtx.beginPath();
    scarfCtx.arc(x, 128, 8, 0, Math.PI * 2);
    scarfCtx.fillStyle = 'rgba(255, 232, 145, 0.55)';
    scarfCtx.fill();
  }
  scarfCtx.fillStyle = 'rgba(182, 42, 12, 0.45)';
  scarfCtx.fillRect(0, 0, 512, 24);
  scarfCtx.fillRect(0, 232, 512, 24);
  const scarfPattern = finalizeTexture(scarfC, 1, 1, maxAnisotropy);

  // 3. HD Rose-pink knitted beanie rib texture (rich yarn texture!)
  const [knitC, knitCtx] = makeCanvas(512, 512);
  knitCtx.fillStyle = '#e8437f';
  knitCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 24) {
    const rGrad = knitCtx.createLinearGradient(x, 0, x + 24, 0);
    rGrad.addColorStop(0, '#c0235c');
    rGrad.addColorStop(0.35, '#f25b94');
    rGrad.addColorStop(0.65, '#ff80b0');
    rGrad.addColorStop(1, '#b82057');
    knitCtx.fillStyle = rGrad;
    knitCtx.fillRect(x, 0, 24, 512);
    // V-knit stitch dashes
    for (let y = 0; y < 512; y += 22) {
      knitCtx.strokeStyle = 'rgba(130, 14, 58, 0.35)';
      knitCtx.lineWidth = 3;
      knitCtx.beginPath();
      knitCtx.moveTo(x + 4, y + 4);
      knitCtx.lineTo(x + 12, y + 14);
      knitCtx.lineTo(x + 20, y + 4);
      knitCtx.stroke();
    }
  }
  const beanieKnit = finalizeTexture(knitC, 2, 1, maxAnisotropy);

  // 4. HD 1024px Railway gravel ballast + frost edge crystals
  const [trackC, trackCtx] = makeCanvas(1024, 1024);
  trackCtx.fillStyle = '#8b816e';
  trackCtx.fillRect(0, 0, 1024, 1024);
  // Three subtle track shadow trenches underneath each rail lane
  for (const laneCenter of [175, 512, 849]) {
    const tGrad = trackCtx.createLinearGradient(laneCenter - 120, 0, laneCenter + 120, 0);
    tGrad.addColorStop(0, 'rgba(60, 50, 38, 0)');
    tGrad.addColorStop(0.5, 'rgba(52, 42, 30, 0.32)');
    tGrad.addColorStop(1, 'rgba(60, 50, 38, 0)');
    trackCtx.fillStyle = tGrad;
    trackCtx.fillRect(laneCenter - 120, 0, 240, 1024);
  }
  // Smooth high-density rounded ballast pebbles (zero boxy pixel look up close)
  for (let i = 0; i < 6500; i++) {
    const px = (i * 173 + (i % 19) * 11) % 1024;
    const py = (i * 397 + Math.floor(i / 13) * 47) % 1024;
    const rx = 1.6 + (i % 5) * 0.72;
    const ry = 1.3 + ((i + 2) % 4) * 0.65;
    const shade =
      i % 5 === 0
        ? 'rgba(184, 176, 154, 0.52)'
        : i % 5 === 1
          ? 'rgba(104, 97, 84, 0.42)'
          : i % 5 === 2
            ? 'rgba(157, 146, 124, 0.48)'
            : i % 5 === 3
              ? 'rgba(205, 224, 238, 0.42)'
              : 'rgba(122, 112, 95, 0.45)';
    trackCtx.fillStyle = shade;
    trackCtx.beginPath();
    trackCtx.ellipse(px, py, rx, ry, (i % 7) * 0.45, 0, Math.PI * 2);
    trackCtx.fill();
  }
  // Soft crisp snow frosting along track curbs
  const gradL = trackCtx.createLinearGradient(0, 0, 150, 0);
  gradL.addColorStop(0, 'rgba(225, 243, 255, 0.88)');
  gradL.addColorStop(0.5, 'rgba(225, 243, 255, 0.38)');
  gradL.addColorStop(1, 'rgba(225, 243, 255, 0)');
  trackCtx.fillStyle = gradL;
  trackCtx.fillRect(0, 0, 150, 1024);
  const gradR = trackCtx.createLinearGradient(874, 0, 1024, 0);
  gradR.addColorStop(0, 'rgba(225, 243, 255, 0)');
  gradR.addColorStop(0.5, 'rgba(225, 243, 255, 0.38)');
  gradR.addColorStop(1, 'rgba(225, 243, 255, 0.88)');
  trackCtx.fillStyle = gradR;
  trackCtx.fillRect(874, 0, 150, 1024);
  const trackBed = finalizeTexture(trackC, 1, 2, maxAnisotropy);

  // 5. HD Icy blue canal water texture with shimmering caustics
  const [waterC, waterCtx] = makeCanvas(512, 512);
  const wGrad = waterCtx.createLinearGradient(0, 0, 512, 0);
  wGrad.addColorStop(0, '#0a6fb3');
  wGrad.addColorStop(0.5, '#1ca0eb');
  wGrad.addColorStop(1, '#0a6fb3');
  waterCtx.fillStyle = wGrad;
  waterCtx.fillRect(0, 0, 512, 512);
  waterCtx.strokeStyle = 'rgba(180, 242, 255, 0.45)';
  waterCtx.lineWidth = 6;
  for (let i = 0; i < 20; i++) {
    const x = (i * 83 + 20) % 512;
    const y = (i * 113 + 15) % 512;
    waterCtx.beginPath();
    waterCtx.ellipse(x, y, 42, 11, 0, 0, Math.PI * 2);
    waterCtx.stroke();
  }
  waterCtx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  waterCtx.lineWidth = 3;
  for (let i = 0; i < 32; i++) {
    const x = (i * 67) % 512;
    const y = (i * 91) % 512;
    waterCtx.beginPath();
    waterCtx.moveTo(x, y);
    waterCtx.lineTo(x + 18, y + 48);
    waterCtx.stroke();
  }
  const canalWater = finalizeTexture(waterC, 1, 2, maxAnisotropy);

  // 6. HD Razor-sharp yellow & navy hazard barricade stripes
  const [hazC, hazCtx] = makeCanvas(512, 128);
  const hGrad = hazCtx.createLinearGradient(0, 0, 0, 128);
  hGrad.addColorStop(0, '#ffe04a');
  hGrad.addColorStop(1, '#f2b813');
  hazCtx.fillStyle = hGrad;
  hazCtx.fillRect(0, 0, 512, 128);
  hazCtx.fillStyle = '#142f5c';
  for (let x = -128; x < 640; x += 96) {
    hazCtx.beginPath();
    hazCtx.moveTo(x, 128);
    hazCtx.lineTo(x + 48, 128);
    hazCtx.lineTo(x + 96, 0);
    hazCtx.lineTo(x + 48, 0);
    hazCtx.closePath();
    hazCtx.fill();
  }
  hazCtx.strokeStyle = '#996400';
  hazCtx.lineWidth = 8;
  hazCtx.strokeRect(4, 4, 504, 120);
  const hazardStripe = finalizeTexture(hazC, 1, 1, maxAnisotropy);

  // 7. HD Wooden directional arrow sign
  const [arrC, arrCtx] = makeCanvas(512, 256);
  arrCtx.fillStyle = '#e8b45c';
  arrCtx.fillRect(0, 0, 512, 256);
  arrCtx.strokeStyle = '#8e5516';
  arrCtx.lineWidth = 14;
  arrCtx.strokeRect(8, 8, 496, 240);
  arrCtx.fillStyle = '#bf2c2c';
  arrCtx.beginPath();
  arrCtx.moveTo(64, 128);
  arrCtx.lineTo(212, 44);
  arrCtx.lineTo(212, 92);
  arrCtx.lineTo(444, 92);
  arrCtx.lineTo(444, 164);
  arrCtx.lineTo(212, 164);
  arrCtx.lineTo(212, 212);
  arrCtx.closePath();
  arrCtx.fill();
  const arrowSign = finalizeTexture(arrC, 1, 1, maxAnisotropy);
  arrowSign.wrapS = THREE.ClampToEdgeWrapping;
  arrowSign.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Soft radial contact shadow
  const [shC, shCtx] = makeCanvas(256, 256);
  const shGrad = shCtx.createRadialGradient(128, 128, 16, 128, 128, 120);
  shGrad.addColorStop(0, 'rgba(8, 22, 44, 0.62)');
  shGrad.addColorStop(0.55, 'rgba(8, 22, 44, 0.28)');
  shGrad.addColorStop(1, 'rgba(8, 22, 44, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = finalizeTexture(shC, 1, 1, maxAnisotropy);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 9. HD 1024px Cozy brick/stone holiday building facades
  const makeWindowTex = (warm: boolean) => {
    const [wc, wctx] = makeCanvas(512, 512);
    wctx.fillStyle = warm ? '#b45a42' : '#4a769c';
    wctx.fillRect(0, 0, 512, 512);
    // Subtle brick / masonry courses
    for (let row = 0; row < 32; row++) {
      const y = row * 16;
      wctx.fillStyle = row % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
      wctx.fillRect(0, y, 512, 2);
      const offset = (row % 2) * 32;
      for (let x = offset; x < 512; x += 64) {
        wctx.fillStyle = 'rgba(0,0,0,0.05)';
        wctx.fillRect(x, y, 2, 16);
      }
    }
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const x = 52 + col * 236;
        const y = 52 + row * 236;
        // Shadow frame bevel
        wctx.fillStyle = 'rgba(15, 25, 45, 0.25)';
        wctx.fillRect(x - 16, y - 10, 206, 208);
        // Cream wood frame
        wctx.fillStyle = '#f8ece0';
        wctx.fillRect(x - 12, y - 12, 196, 196);
        // Glass pane gradient
        const g = wctx.createLinearGradient(x, y, x + 172, y + 172);
        if (warm) {
          g.addColorStop(0, '#ffe484');
          g.addColorStop(0.5, '#f6b33c');
          g.addColorStop(1, '#dc7b1e');
        } else {
          g.addColorStop(0, '#a6e0ff');
          g.addColorStop(0.5, '#59b2eb');
          g.addColorStop(1, '#2b77b5');
        }
        wctx.fillStyle = g;
        wctx.fillRect(x, y, 172, 172);
        // Diagonal glossy glass reflection highlight
        wctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        wctx.beginPath();
        wctx.moveTo(x + 14, y);
        wctx.lineTo(x + 56, y);
        wctx.lineTo(x, y + 84);
        wctx.lineTo(x, y + 36);
        wctx.closePath();
        wctx.fill();
        // Mullions
        wctx.fillStyle = '#f8ece0';
        wctx.fillRect(x + 80, y, 12, 172);
        wctx.fillRect(x, y + 80, 172, 12);
        // Fluffy snow sill with drop shadow
        wctx.fillStyle = '#dcefff';
        wctx.fillRect(x - 20, y + 162, 212, 24);
        wctx.fillStyle = '#f5fbff';
        wctx.fillRect(x - 20, y + 162, 212, 10);
      }
    }
    return finalizeTexture(wc, 1, 2, maxAnisotropy);
  };
  const windowFacadeWarm = makeWindowTex(true);
  const windowFacadeCool = makeWindowTex(false);

  // 10. HD gradient winter sky dome with crisp sun glow & soft drifting clouds
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#2a75d8');
  skyGrad.addColorStop(0.42, '#5caaf5');
  skyGrad.addColorStop(0.75, '#a7d7fc');
  skyGrad.addColorStop(1, '#dcf0ff');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Soft sunlit glow near horizon
  const sunGlow = skyCtx.createRadialGradient(512, 290, 14, 512, 290, 210);
  sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.72)');
  sunGlow.addColorStop(0.35, 'rgba(255, 244, 200, 0.25)');
  sunGlow.addColorStop(1, 'rgba(255, 244, 200, 0)');
  skyCtx.fillStyle = sunGlow;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Soft painterly radial-gradient winter clouds
  for (let i = 0; i < 12; i++) {
    const cx = (i * 107 + 45) % 1024;
    const cy = 105 + (i % 4) * 38;
    const rw = 88 + (i % 3) * 34;
    const rh = 24 + (i % 2) * 12;
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(rw / rh, 1);
    const cGrad = skyCtx.createRadialGradient(0, 0, 2, 0, 0, rh);
    cGrad.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
    cGrad.addColorStop(0.55, 'rgba(240, 249, 255, 0.2)');
    cGrad.addColorStop(1, 'rgba(240, 249, 255, 0)');
    skyCtx.fillStyle = cGrad;
    skyCtx.beginPath();
    skyCtx.arc(0, 0, rh, 0, Math.PI * 2);
    skyCtx.fill();
    skyCtx.restore();
  }
  const skyDome = finalizeTexture(skyC, 1, 1, maxAnisotropy);
  skyDome.wrapS = THREE.ClampToEdgeWrapping;
  skyDome.wrapT = THREE.ClampToEdgeWrapping;

  return {
    coatPlaid,
    scarfPattern,
    beanieKnit,
    trackBed,
    canalWater,
    hazardStripe,
    arrowSign,
    contactShadow,
    windowFacadeWarm,
    windowFacadeCool,
    skyDome,
    dispose: () => {
      coatPlaid.dispose();
      scarfPattern.dispose();
      beanieKnit.dispose();
      trackBed.dispose();
      canalWater.dispose();
      hazardStripe.dispose();
      arrowSign.dispose();
      contactShadow.dispose();
      windowFacadeWarm.dispose();
      windowFacadeCool.dispose();
      skyDome.dispose();
    },
  };
}
