import * as THREE from 'three';

export interface GameTextureSet {
  coatPlaid: THREE.CanvasTexture;
  scarfPattern: THREE.CanvasTexture;
  beanieKnit: THREE.CanvasTexture;
  trackBed: THREE.CanvasTexture;
  tunnelWall: THREE.CanvasTexture;
  slipperTrack: THREE.CanvasTexture;
  skywayTrack: THREE.CanvasTexture;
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

  // 4. HD Subway Surfers vibrant pink & berry-magenta 3-lane track!
  const [trackC, trackCtx] = makeCanvas(1024, 1024);
  const roadGrad = trackCtx.createLinearGradient(0, 0, 1024, 0);
  roadGrad.addColorStop(0, '#c22974');
  roadGrad.addColorStop(0.08, '#e34e94');
  roadGrad.addColorStop(0.5, '#f26dac');
  roadGrad.addColorStop(0.92, '#e34e94');
  roadGrad.addColorStop(1, '#c22974');
  trackCtx.fillStyle = roadGrad;
  trackCtx.fillRect(0, 0, 1024, 1024);
  // Subtle Subway Surfers cross-track sleeper accents
  for (let y = 0; y < 1024; y += 64) {
    trackCtx.fillStyle = y % 128 === 0 ? 'rgba(255, 232, 244, 0.22)' : 'rgba(130, 16, 74, 0.14)';
    trackCtx.fillRect(88, y, 848, 22);
  }
  // Soft center lane glow stripes
  for (const laneCenter of [232, 512, 792]) {
    const glow = trackCtx.createLinearGradient(laneCenter - 65, 0, laneCenter + 65, 0);
    glow.addColorStop(0, 'rgba(255, 240, 248, 0)');
    glow.addColorStop(0.5, 'rgba(255, 240, 248, 0.18)');
    glow.addColorStop(1, 'rgba(255, 240, 248, 0)');
    trackCtx.fillStyle = glow;
    trackCtx.fillRect(laneCenter - 65, 0, 130, 1024);
  }
  // Crisp white reflective outer edge lines
  trackCtx.fillStyle = 'rgba(255, 250, 253, 0.96)';
  trackCtx.fillRect(84, 0, 22, 1024);
  trackCtx.fillRect(918, 0, 22, 1024);
  // Hot-pink & cream dashed lane dividers
  trackCtx.fillStyle = '#fff08a';
  for (let y = 20; y < 1024; y += 148) {
    trackCtx.fillRect(366, y, 18, 86);
    trackCtx.fillRect(640, y, 18, 86);
  }
  const trackBed = finalizeTexture(trackC, 1, 2, maxAnisotropy);

  // 4a-1. Glowing pink-violet Subway tunnel wall tile texture
  const [tunC, tunCtx] = makeCanvas(512, 512);
  const tunGrad = tunCtx.createLinearGradient(0, 0, 0, 512);
  tunGrad.addColorStop(0, '#5a1f6e');
  tunGrad.addColorStop(0.5, '#8c2d8a');
  tunGrad.addColorStop(1, '#c84b96');
  tunCtx.fillStyle = tunGrad;
  tunCtx.fillRect(0, 0, 512, 512);
  // Glossy ceramic subway tiles
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const off = (row % 2) * 32;
    for (let x = -32; x < 544; x += 64) {
      tunCtx.fillStyle = 'rgba(255, 200, 238, 0.14)';
      tunCtx.fillRect(x + off + 4, y + 4, 56, 56);
    }
    tunCtx.fillStyle = 'rgba(40, 10, 52, 0.28)';
    tunCtx.fillRect(0, y, 512, 4);
  }
  // Bright luminous pink neon speed ribbon along mid-wall
  tunCtx.fillStyle = '#ff9ee8';
  tunCtx.fillRect(0, 224, 512, 24);
  tunCtx.fillStyle = '#fff4c2';
  tunCtx.fillRect(0, 232, 512, 8);
  const tunnelWall = finalizeTexture(tunC, 2, 1, maxAnisotropy);

  // 4a-2. Ultra-glossy pink crystal Slipper slide track with forward chevrons!
  const [slipC, slipCtx] = makeCanvas(1024, 1024);
  const slipGrad = slipCtx.createLinearGradient(0, 0, 1024, 0);
  slipGrad.addColorStop(0, '#ff4d9e');
  slipGrad.addColorStop(0.25, '#ffb3da');
  slipGrad.addColorStop(0.5, '#ffdcf0');
  slipGrad.addColorStop(0.75, '#ffb3da');
  slipGrad.addColorStop(1, '#ff4d9e');
  slipCtx.fillStyle = slipGrad;
  slipCtx.fillRect(0, 0, 1024, 1024);
  // Crisp gleaming icy sheen chevrons pointing forward
  for (let y = 0; y < 1024; y += 256) {
    slipCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    slipCtx.lineWidth = 28;
    for (const laneCenter of [210, 512, 814]) {
      slipCtx.beginPath();
      slipCtx.moveTo(laneCenter - 92, y + 168);
      slipCtx.lineTo(laneCenter, y + 64);
      slipCtx.lineTo(laneCenter + 92, y + 168);
      slipCtx.stroke();
    }
    slipCtx.strokeStyle = 'rgba(255, 77, 158, 0.45)';
    slipCtx.lineWidth = 10;
    for (const laneCenter of [210, 512, 814]) {
      slipCtx.beginPath();
      slipCtx.moveTo(laneCenter - 92, y + 218);
      slipCtx.lineTo(laneCenter, y + 114);
      slipCtx.lineTo(laneCenter + 92, y + 218);
      slipCtx.stroke();
    }
  }
  slipCtx.fillStyle = '#ffffff';
  slipCtx.fillRect(88, 0, 18, 1024);
  slipCtx.fillRect(918, 0, 18, 1024);
  const slipperTrack = finalizeTexture(slipC, 1, 2, maxAnisotropy);

  // 4a-3. Dreamy elevated Skyway glass road high above fluffy pink clouds!
  const [skywC, skywCtx] = makeCanvas(1024, 1024);
  const skywGrad = skywCtx.createLinearGradient(0, 0, 1024, 0);
  skywGrad.addColorStop(0, '#ff85c0');
  skywGrad.addColorStop(0.18, '#ffe6f2');
  skywGrad.addColorStop(0.5, '#fff9fc');
  skywGrad.addColorStop(0.82, '#ffe6f2');
  skywGrad.addColorStop(1, '#ff85c0');
  skywCtx.fillStyle = skywGrad;
  skywCtx.fillRect(0, 0, 1024, 1024);
  // Subtle rainbow-pink glass panel seams
  for (let y = 0; y < 1024; y += 128) {
    skywCtx.fillStyle = 'rgba(255, 117, 182, 0.25)';
    skywCtx.fillRect(88, y, 848, 8);
  }
  // Twinkling gold star lane markers
  skywCtx.fillStyle = '#ff69b4';
  for (let y = 32; y < 1024; y += 160) {
    skywCtx.fillRect(364, y, 16, 92);
    skywCtx.fillRect(644, y, 16, 92);
  }
  skywCtx.fillStyle = '#ffcf40';
  for (let i = 0; i < 24; i++) {
    const sx = 140 + ((i * 197) % 744);
    const sy = 40 + ((i * 233) % 944);
    skywCtx.beginPath();
    skywCtx.arc(sx, sy, 8, 0, Math.PI * 2);
    skywCtx.fill();
  }
  skywCtx.fillStyle = '#ff4da6';
  skywCtx.fillRect(82, 0, 26, 1024);
  skywCtx.fillRect(916, 0, 26, 1024);
  const skywayTrack = finalizeTexture(skywC, 1, 2, maxAnisotropy);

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

  // 10. HD Dreamy pastel cotton-candy pink & sunny peach sky dome with soft fluffy clouds
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#c2529e');
  skyGrad.addColorStop(0.32, '#f584c0');
  skyGrad.addColorStop(0.66, '#ffc2e2');
  skyGrad.addColorStop(1, '#fff1db');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Warm golden-rose sun glow near horizon
  const sunGlow = skyCtx.createRadialGradient(540, 295, 16, 540, 295, 240);
  sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
  sunGlow.addColorStop(0.38, 'rgba(255, 214, 232, 0.42)');
  sunGlow.addColorStop(1, 'rgba(255, 214, 232, 0)');
  skyCtx.fillStyle = sunGlow;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Soft cotton-candy clouds
  for (let i = 0; i < 14; i++) {
    const cx = (i * 107 + 45) % 1024;
    const cy = 92 + (i % 4) * 38;
    const rw = 94 + (i % 3) * 38;
    const rh = 24 + (i % 2) * 12;
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(rw / rh, 1);
    const cGrad = skyCtx.createRadialGradient(0, 0, 2, 0, 0, rh);
    cGrad.addColorStop(0, 'rgba(255, 248, 252, 0.78)');
    cGrad.addColorStop(0.55, 'rgba(255, 224, 240, 0.36)');
    cGrad.addColorStop(1, 'rgba(255, 224, 240, 0)');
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
    '/portraits/noha.jpg',
    0.5,
    0.5,
    1.0,
    '#f4d0b2'
  );
  const juhaFace = makePhotoFaceTexture(
    '/portraits/juha.jpg',
    0.5,
    0.5,
    1.0,
    '#f2cbb0'
  );
  const momFace = makePhotoFaceTexture(
    '/portraits/ammu.jpg',
    0.5,
    0.5,
    1.0,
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
    tunnelWall,
    slipperTrack,
    skywayTrack,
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
      tunnelWall.dispose();
      slipperTrack.dispose();
      skywayTrack.dispose();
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
