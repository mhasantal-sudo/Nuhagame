import * as THREE from 'three';

export interface GameTextureSet {
  coatPlaid: THREE.CanvasTexture;
  scarfPattern: THREE.CanvasTexture;
  beanieKnit: THREE.CanvasTexture;
  trackBed: THREE.CanvasTexture;
  dirtRoad: THREE.CanvasTexture;
  grassBank: THREE.CanvasTexture;
  canalWater: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  arrowSign: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  windowFacadeWarm: THREE.CanvasTexture;
  windowFacadeCool: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  babyFace: THREE.CanvasTexture;
  juhaFace: THREE.CanvasTexture;
  juhaJacket: THREE.CanvasTexture;
  momFace: THREE.CanvasTexture;
  roadSignTextures: THREE.CanvasTexture[];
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

  // 4. HD Barishal–Betagi paved asphalt highway (dark tarmac, white edge lines, yellow lane dashes, grassy shoulders)
  const [trackC, trackCtx] = makeCanvas(1024, 1024);
  trackCtx.fillStyle = '#3c434d';
  trackCtx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 6000; i++) {
    const px = (i * 193 + (i % 17) * 13) % 1024;
    const py = (i * 389 + Math.floor(i / 11) * 43) % 1024;
    const sz = 1.4 + (i % 4) * 0.7;
    trackCtx.fillStyle =
      i % 3 === 0 ? 'rgba(95, 105, 118, 0.34)' : i % 3 === 1 ? 'rgba(34, 40, 48, 0.42)' : 'rgba(130, 138, 148, 0.2)';
    trackCtx.beginPath();
    trackCtx.arc(px, py, sz, 0, Math.PI * 2);
    trackCtx.fill();
  }
  const shL = trackCtx.createLinearGradient(0, 0, 92, 0);
  shL.addColorStop(0, '#5a8f3b');
  shL.addColorStop(0.55, '#8a7a5c');
  shL.addColorStop(1, 'rgba(60, 67, 77, 0)');
  trackCtx.fillStyle = shL;
  trackCtx.fillRect(0, 0, 92, 1024);
  const shR = trackCtx.createLinearGradient(932, 0, 1024, 0);
  shR.addColorStop(0, 'rgba(60, 67, 77, 0)');
  shR.addColorStop(0.45, '#8a7a5c');
  shR.addColorStop(1, '#5a8f3b');
  trackCtx.fillStyle = shR;
  trackCtx.fillRect(932, 0, 92, 1024);
  trackCtx.fillStyle = 'rgba(245, 248, 250, 0.92)';
  trackCtx.fillRect(96, 0, 18, 1024);
  trackCtx.fillRect(910, 0, 18, 1024);
  trackCtx.fillStyle = '#f8cb3a';
  for (let y = 24; y < 1024; y += 160) {
    trackCtx.fillRect(366, y, 16, 86);
    trackCtx.fillRect(642, y, 16, 86);
  }
  const trackBed = finalizeTexture(trackC, 1, 2, maxAnisotropy);

  // 4b. HD Rural Bangladeshi muddy/brick-dust village dirt road (কাঁচা রাস্তা)
  const [dirtC, dirtCtx] = makeCanvas(1024, 1024);
  const dGrad = dirtCtx.createLinearGradient(0, 0, 1024, 0);
  dGrad.addColorStop(0, '#5a8e36');
  dGrad.addColorStop(0.1, '#9d7448');
  dGrad.addColorStop(0.5, '#b68955');
  dGrad.addColorStop(0.9, '#9d7448');
  dGrad.addColorStop(1, '#5a8e36');
  dirtCtx.fillStyle = dGrad;
  dirtCtx.fillRect(0, 0, 1024, 1024);
  for (const laneCenter of [240, 512, 784]) {
    const rut = dirtCtx.createLinearGradient(laneCenter - 110, 0, laneCenter + 110, 0);
    rut.addColorStop(0, 'rgba(92, 62, 34, 0)');
    rut.addColorStop(0.5, 'rgba(92, 62, 34, 0.36)');
    rut.addColorStop(1, 'rgba(92, 62, 34, 0)');
    dirtCtx.fillStyle = rut;
    dirtCtx.fillRect(laneCenter - 110, 0, 220, 1024);
  }
  for (let i = 0; i < 4800; i++) {
    const px = (i * 179 + (i % 23) * 9) % 1024;
    const py = (i * 401 + Math.floor(i / 13) * 37) % 1024;
    const rx = 2.0 + (i % 5) * 1.1;
    const ry = 1.6 + ((i + 3) % 4) * 0.9;
    dirtCtx.fillStyle =
      i % 6 === 0
        ? 'rgba(196, 114, 78, 0.42)'
        : i % 6 === 1
          ? 'rgba(112, 76, 40, 0.38)'
          : i % 6 === 2
            ? 'rgba(218, 184, 134, 0.38)'
            : i % 6 === 3
              ? 'rgba(84, 132, 48, 0.25)'
              : 'rgba(148, 106, 64, 0.36)';
    dirtCtx.beginPath();
    dirtCtx.ellipse(px, py, rx, ry, (i % 7) * 0.45, 0, Math.PI * 2);
    dirtCtx.fill();
  }
  const dirtRoad = finalizeTexture(dirtC, 1, 2, maxAnisotropy);

  // 4c. Lush green Bangladeshi roadside grass bank
  const [grassC, grassCtx] = makeCanvas(512, 512);
  grassCtx.fillStyle = '#4e8f35';
  grassCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const gx = (i * 131 + (i % 13) * 17) % 512;
    const gy = (i * 257 + Math.floor(i / 9) * 29) % 512;
    grassCtx.fillStyle =
      i % 3 === 0 ? 'rgba(112, 178, 62, 0.48)' : i % 3 === 1 ? 'rgba(56, 108, 34, 0.45)' : 'rgba(144, 198, 78, 0.32)';
    grassCtx.fillRect(gx, gy, 3, 7);
  }
  const grassBank = finalizeTexture(grassC, 2, 2, maxAnisotropy);

  // 5. HD Southern Bengal river water texture (Bishkhali / Paira / Kirtonkhola green-blue ripples)
  const [waterC, waterCtx] = makeCanvas(512, 512);
  const wGrad = waterCtx.createLinearGradient(0, 0, 512, 0);
  wGrad.addColorStop(0, '#0f6f78');
  wGrad.addColorStop(0.5, '#1b9aa6');
  wGrad.addColorStop(1, '#0f6f78');
  waterCtx.fillStyle = wGrad;
  waterCtx.fillRect(0, 0, 512, 512);
  waterCtx.strokeStyle = 'rgba(195, 245, 245, 0.38)';
  waterCtx.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const x = (i * 83 + 20) % 512;
    const y = (i * 113 + 15) % 512;
    waterCtx.beginPath();
    waterCtx.ellipse(x, y, 48, 11, 0, 0, Math.PI * 2);
    waterCtx.stroke();
  }
  waterCtx.strokeStyle = 'rgba(255, 250, 210, 0.35)';
  waterCtx.lineWidth = 3;
  for (let i = 0; i < 28; i++) {
    const x = (i * 67) % 512;
    const y = (i * 91) % 512;
    waterCtx.beginPath();
    waterCtx.moveTo(x, y);
    waterCtx.lineTo(x + 28, y + 8);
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

  // 10. HD Warm sunny tropical Bangladesh sky dome with golden horizon & fluffy clouds
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#2c8ae0');
  skyGrad.addColorStop(0.45, '#6ec2fa');
  skyGrad.addColorStop(0.76, '#c7e9ff');
  skyGrad.addColorStop(1, '#fff3cf');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Warm golden Bengal sun glow near horizon
  const sunGlow = skyCtx.createRadialGradient(540, 295, 16, 540, 295, 220);
  sunGlow.addColorStop(0, 'rgba(255, 248, 204, 0.85)');
  sunGlow.addColorStop(0.35, 'rgba(255, 232, 168, 0.34)');
  sunGlow.addColorStop(1, 'rgba(255, 232, 168, 0)');
  skyCtx.fillStyle = sunGlow;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Soft painterly clouds
  for (let i = 0; i < 12; i++) {
    const cx = (i * 107 + 45) % 1024;
    const cy = 98 + (i % 4) * 38;
    const rw = 94 + (i % 3) * 38;
    const rh = 24 + (i % 2) * 12;
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(rw / rh, 1);
    const cGrad = skyCtx.createRadialGradient(0, 0, 2, 0, 0, rh);
    cGrad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    cGrad.addColorStop(0.55, 'rgba(248, 252, 255, 0.28)');
    cGrad.addColorStop(1, 'rgba(248, 252, 255, 0)');
    skyCtx.fillStyle = cGrad;
    skyCtx.beginPath();
    skyCtx.arc(0, 0, rh, 0, Math.PI * 2);
    skyCtx.fill();
    skyCtx.restore();
  }
  const skyDome = finalizeTexture(skyC, 1, 1, maxAnisotropy);
  skyDome.wrapS = THREE.ClampToEdgeWrapping;
  skyDome.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Genuine real photo circular face textures for Babu & Mother (live-loaded with warm fallback!)
  const makePhotoFaceTexture = (
    src: string,
    cropCxFrac: number,
    cropCyFrac: number,
    cropSizeFrac: number,
    fallbackSkin: string
  ) => {
    const [fc, fctx] = makeCanvas(512, 512);
    // Warm painted fallback so frame 1 renders cleanly before image finishes decoding
    fctx.fillStyle = fallbackSkin;
    fctx.beginPath();
    fctx.arc(256, 256, 250, 0, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#241816';
    fctx.beginPath();
    fctx.arc(178, 224, 22, 0, Math.PI * 2);
    fctx.arc(334, 224, 22, 0, Math.PI * 2);
    fctx.fill();
    fctx.strokeStyle = '#c85e68';
    fctx.lineWidth = 14;
    fctx.beginPath();
    fctx.arc(256, 275, 68, 0.15 * Math.PI, 0.85 * Math.PI);
    fctx.stroke();

    const tex = new THREE.CanvasTexture(fc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, Math.min(16, maxAnisotropy));
    tex.needsUpdate = true;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const side = Math.min(iw, ih) * cropSizeFrac;
      const sx = Math.max(0, Math.min(iw - side, iw * cropCxFrac - side * 0.5));
      const sy = Math.max(0, Math.min(ih - side, ih * cropCyFrac - side * 0.5));
      fctx.clearRect(0, 0, 512, 512);
      fctx.save();
      fctx.beginPath();
      fctx.arc(256, 256, 248, 0, Math.PI * 2);
      fctx.clip();
      fctx.drawImage(img, sx, sy, side, side, 0, 0, 512, 512);
      fctx.restore();
      tex.needsUpdate = true;
    };
    img.src = src;
    return tex;
  };

  const babyFace = makePhotoFaceTexture(
    '/assets/aistudio/IMG_20261227_194719_a88a3a17.jpg',
    0.53,
    0.34,
    0.46,
    '#f4d0b2'
  );
  const juhaFace = makePhotoFaceTexture(
    '/assets/aistudio/IMG_20261216_111915_cc2a0326.jpg',
    0.47,
    0.25,
    0.44,
    '#f2cbb0'
  );
  const momFace = makePhotoFaceTexture(
    '/assets/aistudio/IMG_20261227_210133_c141a022.jpg',
    0.5,
    0.34,
    0.62,
    '#f0c9ab'
  );

  // 12. Cute cream corduroy floral pink jacket texture for Juha (from her photo!)
  const [jjC, jjCtx] = makeCanvas(512, 512);
  jjCtx.fillStyle = '#f2e8df';
  jjCtx.fillRect(0, 0, 512, 512);
  // Subtle vertical corduroy ribs
  for (let x = 0; x < 512; x += 6) {
    jjCtx.fillStyle = x % 12 === 0 ? 'rgba(180, 148, 130, 0.14)' : 'rgba(255, 255, 255, 0.12)';
    jjCtx.fillRect(x, 0, 2, 512);
  }
  // Delicate dusty-pink flowers & tiny sage leaves
  for (let i = 0; i < 38; i++) {
    const fx = (i * 97 + (i % 5) * 31) % 512;
    const fy = (i * 139 + Math.floor(i / 4) * 23) % 512;
    jjCtx.fillStyle = '#9aa882';
    jjCtx.beginPath();
    jjCtx.ellipse(fx + 22, fy + 14, 11, 5, 0.5, 0, Math.PI * 2);
    jjCtx.fill();
    jjCtx.fillStyle = '#df9fa3';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      jjCtx.beginPath();
      jjCtx.arc(fx + Math.cos(a) * 14, fy + Math.sin(a) * 14, 10, 0, Math.PI * 2);
      jjCtx.fill();
    }
    jjCtx.fillStyle = '#f5d9aa';
    jjCtx.beginPath();
    jjCtx.arc(fx, fy, 6, 0, Math.PI * 2);
    jjCtx.fill();
  }
  const juhaJacket = finalizeTexture(jjC, 1.5, 1.5, maxAnisotropy);

  // 13. Bold HD Bangladesh Highway Signboards & Nameplates (সাইনবোর্ড) for all 8 places!
  const placeMeta: { num: string; name: string; sub: string; nanaBari?: boolean; dir: string }[] = [
    { num: '১', name: 'বরিশাল', sub: 'বেতাগী · নানাবাড়ি ↑', dir: '↑' },
    { num: '২', name: 'বাকেরগঞ্জ', sub: 'নানাবাড়ির সড়ক ↑', dir: '↑' },
    { num: '৩', name: 'নেয়ামতি', sub: 'বেতাগী · ঝোপখালী ↗', dir: '↗' },
    { num: '৪', name: 'বিবিচিনি', sub: 'সামনে ঝোপখালী ↑', dir: '↑' },
    { num: '৫', name: 'ঝোপখালী', sub: '★ নানাবাড়ি ★', nanaBari: true, dir: '↑' },
    { num: '৬', name: 'বেতাগী', sub: '★ নানাবাড়ি ★', nanaBari: true, dir: '↑' },
    { num: '৭', name: 'ভাগলের পাড়', sub: 'মোল্লাবাড়ি সামনে ↑', dir: '↑' },
    { num: '৮', name: 'মোল্লাবাড়ি', sub: '★ নানাবাড়ি ★', nanaBari: true, dir: '★' },
  ];
  const makeRoadSign = (info: (typeof placeMeta)[number]) => {
    const [sc, sctx] = makeCanvas(768, 384);
    // Authentic Bangladesh highway green (or festive royal red-gold for Nana Bari!)
    const bg = sctx.createLinearGradient(0, 0, 0, 384);
    if (info.nanaBari) {
      bg.addColorStop(0, '#0c7c48');
      bg.addColorStop(1, '#085832');
    } else {
      bg.addColorStop(0, '#0d6e4a');
      bg.addColorStop(1, '#094e35');
    }
    sctx.fillStyle = bg;
    sctx.fillRect(0, 0, 768, 384);

    // Crisp white reflective outer border
    sctx.strokeStyle = info.nanaBari ? '#ffe052' : '#f4faf7';
    sctx.lineWidth = 18;
    sctx.strokeRect(18, 18, 732, 348);

    // Inner thin line for official highway plate look
    sctx.strokeStyle = info.nanaBari ? '#ff8b9e' : 'rgba(255,255,255,0.45)';
    sctx.lineWidth = 5;
    sctx.strokeRect(36, 36, 696, 312);

    // Big yellow place number badge on top-left
    sctx.fillStyle = info.nanaBari ? '#ffcf24' : '#f8d047';
    sctx.beginPath();
    sctx.arc(108, 128, 52, 0, Math.PI * 2);
    sctx.fill();
    sctx.fillStyle = '#0a3a26';
    sctx.font = 'bold 64px "Hind Siliguri", sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(info.num, 108, 134);

    // Huge arrow symbol on right
    sctx.fillStyle = '#ffe159';
    sctx.font = 'bold 92px sans-serif';
    sctx.fillText(info.dir, 666, 132);

    // HUGE bold Bengali place name!
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 104px "Hind Siliguri", sans-serif';
    sctx.shadowColor = 'rgba(0,0,0,0.45)';
    sctx.shadowBlur = 8;
    sctx.shadowOffsetY = 5;
    sctx.fillText(info.name, 392, 138);
    sctx.shadowBlur = 0;
    sctx.shadowOffsetY = 0;

    // Bright bottom ribbon strip
    sctx.fillStyle = info.nanaBari ? '#d92d4f' : '#f5c72c';
    sctx.fillRect(42, 244, 684, 88);
    sctx.fillStyle = info.nanaBari ? '#fff6d1' : '#0b3823';
    sctx.font = 'bold 50px "Hind Siliguri", sans-serif';
    sctx.fillText(info.sub, 384, 292);

    const tex = finalizeTexture(sc, 1, 1, maxAnisotropy);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };
  const roadSignTextures = placeMeta.map(makeRoadSign);

  return {
    coatPlaid,
    scarfPattern,
    beanieKnit,
    trackBed,
    dirtRoad,
    grassBank,
    canalWater,
    hazardStripe,
    arrowSign,
    contactShadow,
    windowFacadeWarm,
    windowFacadeCool,
    skyDome,
    babyFace,
    juhaFace,
    juhaJacket,
    momFace,
    roadSignTextures,
    dispose: () => {
      coatPlaid.dispose();
      scarfPattern.dispose();
      beanieKnit.dispose();
      trackBed.dispose();
      dirtRoad.dispose();
      grassBank.dispose();
      canalWater.dispose();
      hazardStripe.dispose();
      arrowSign.dispose();
      contactShadow.dispose();
      windowFacadeWarm.dispose();
      windowFacadeCool.dispose();
      skyDome.dispose();
      babyFace.dispose();
      juhaFace.dispose();
      juhaJacket.dispose();
      momFace.dispose();
      roadSignTextures.forEach((t) => t.dispose());
    },
  };
}
