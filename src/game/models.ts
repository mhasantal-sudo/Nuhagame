import * as THREE from 'three';
import type { GameTextureSet } from './textures';
import type { ObstacleKind, PickupKind } from './types';

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfTailL: THREE.Mesh;
  scarfTailR: THREE.Mesh;
  hoverboard: THREE.Group;
  contactShadow: THREE.Mesh;
}

export interface GuardRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  contactShadow: THREE.Mesh;
}

/**
 * Builds the adorable little girl from the user's photo:
 * - Rose-pink knitted beanie with rolled cuff & cute carrot/sprout front clips
 * - Dusty-pink plaid double-breasted winter coat with plush fluffy cuffs & brown buttons
 * - Bright tangerine-orange patterned scarf with fluttering rear tails
 * - Bright orange pants & cute dark-crimson/black winter shoes
 * - Optional wooden sleigh hoverboard underneath her feet!
 */
export function buildHeroCharacter(textures: GameTextureSet): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.62;
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c7a8, roughness: 0.72, metalness: 0.0 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf08c8c, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2419, roughness: 0.78 });
  const beanieMat = new THREE.MeshStandardMaterial({
    map: textures.beanieKnit,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    map: textures.coatPlaid,
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.0,
  });
  const furCuffMat = new THREE.MeshStandardMaterial({ color: 0xdba9a3, roughness: 0.96, metalness: 0.0 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x6e4332, roughness: 0.42, metalness: 0.12 });
  const scarfMat = new THREE.MeshStandardMaterial({
    map: textures.scarfPattern,
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0xef6c16,
    roughness: 0.56,
    metalness: 0.06,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2d181e, roughness: 0.48, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.75 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c120d, roughness: 0.15 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });

  // Contact shadow disc
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 20),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Coat torso (flared A-line silhouette matching the photo!)
  const coatPoints = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.46, -0.22),
    new THREE.Vector2(0.42, -0.02),
    new THREE.Vector2(0.32, 0.22),
    new THREE.Vector2(0.28, 0.46),
    new THREE.Vector2(0.22, 0.58),
    new THREE.Vector2(0.01, 0.58),
  ];
  const coatGeo = new THREE.LatheGeometry(coatPoints, 32);
  const coatMesh = new THREE.Mesh(coatGeo, coatMat);
  coatMesh.scale.set(1.06, 1.0, 0.84);
  coatMesh.castShadow = true;
  coatMesh.receiveShadow = true;
  body.add(coatMesh);

  // Coat front double-breasted brown buttons (on -Z front face to match face & hair clips!)
  for (let i = 0; i < 4; i++) {
    const by = 0.34 - i * 0.14;
    const btnL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 10), buttonMat);
    btnL.rotation.x = Math.PI / 2;
    btnL.position.set(-0.085, by, -0.27 - i * 0.022);
    body.add(btnL);

    const btnR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 10), buttonMat);
    btnR.rotation.x = Math.PI / 2;
    btnR.position.set(0.085, by, -0.27 - i * 0.022);
    body.add(btnR);
  }

  // Coat hem plush trim ridge
  const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.035, 8, 18), furCuffMat);
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.scale.set(1.12, 0.9, 1);
  hemTrim.position.y = -0.2;
  body.add(hemTrim);

  // Tangerine-orange neck scarf collar
  const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.095, 10, 18), scarfMat);
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.y = 0.56;
  scarfCollar.castShadow = true;
  body.add(scarfCollar);

  // Scarf trailing fluttering tails (facing +Z behind her as she runs toward -Z!)
  const tailGeo = new THREE.BoxGeometry(0.16, 0.52, 0.04);
  tailGeo.translate(0, -0.24, 0);
  const scarfTailL = new THREE.Mesh(tailGeo, scarfMat);
  scarfTailL.position.set(-0.09, 0.52, 0.24);
  scarfTailL.rotation.x = 0.45;
  scarfTailL.castShadow = true;
  body.add(scarfTailL);

  const scarfTailR = new THREE.Mesh(tailGeo, scarfMat);
  scarfTailR.position.set(0.09, 0.5, 0.25);
  scarfTailR.rotation.x = 0.35;
  scarfTailR.scale.set(0.92, 0.86, 1);
  scarfTailR.castShadow = true;
  body.add(scarfTailR);

  // Head group
  const head = new THREE.Group();
  head.position.y = 0.82;
  body.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.29, 32, 26), skinMat);
  headMesh.scale.set(1, 0.96, 0.96);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Cute hair tufts peeking behind & on sides beneath beanie
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), hairMat);
  hairBack.position.set(0, -0.04, 0.08);
  hairBack.scale.set(1.06, 0.86, 0.9);
  head.add(hairBack);

  const hairPony = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), hairMat);
  hairPony.position.set(0, -0.14, 0.27);
  hairPony.scale.set(1.25, 0.85, 0.8);
  head.add(hairPony);

  // Eyes & smile on front face (-Z facing forward along the run? No! In third-person chase camera:
  // wait - if player runs toward -Z, camera is at +Z looking toward -Z. So character's FRONT faces -Z
  // when running, OR we flip the character slightly on Title Screen so she smiles right at the camera!)
  // Let's build her face at -Z so running forward faces -Z, and on the Title screen we rotate root.y = Math.PI
  // so her adorable smiling face & pink beanie clips face the player directly!
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeMat);
  eyeL.position.set(-0.095, -0.01, -0.255);
  head.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeMat);
  eyeR.position.set(0.095, -0.01, -0.255);
  head.add(eyeR);

  // Sparkle eye catchlights
  const catchL = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), whiteMat);
  catchL.position.set(-0.105, 0.004, -0.285);
  head.add(catchL);
  const catchR = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), whiteMat);
  catchR.position.set(0.085, 0.004, -0.285);
  head.add(catchR);

  // Rosy cheeks
  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), cheekMat);
  cheekL.position.set(-0.16, -0.065, -0.22);
  cheekL.scale.set(1.2, 0.65, 0.45);
  head.add(cheekL);
  const cheekR = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), cheekMat);
  cheekR.position.set(0.16, -0.065, -0.22);
  cheekR.scale.set(1.2, 0.65, 0.45);
  head.add(cheekR);

  // Big bright toothy smile (matches photo!)
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 12, Math.PI), whiteMat);
  smile.position.set(0, -0.09, -0.245);
  smile.rotation.z = Math.PI;
  head.add(smile);

  // Rose-pink knitted beanie cap! (perched high enough so her joyful smiling eyes shine clearly)
  const beanieDome = new THREE.Mesh(new THREE.SphereGeometry(0.315, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.56), beanieMat);
  beanieDome.position.set(0, 0.13, 0.04);
  beanieDome.scale.set(1.02, 1.05, 1.04);
  beanieDome.castShadow = true;
  head.add(beanieDome);

  // Rolled knitted cuff brim tilted gently back off her forehead
  const beanieBrim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.062, 16, 36), beanieMat);
  beanieBrim.rotation.x = Math.PI / 2 + 0.18;
  beanieBrim.position.set(0, 0.16, 0.03);
  beanieBrim.castShadow = true;
  head.add(beanieBrim);

  // Cute nose + warm expression
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
  nose.position.set(0, -0.04, -0.275);
  head.add(nose);

  // Two cute front hair clips on the beanie (exactly like the photo: mint leaf clip + orange carrot clip!)
  const mintClip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.072, 6, 8),
    new THREE.MeshStandardMaterial({ color: 0x62d99b, roughness: 0.35 })
  );
  mintClip.position.set(0.085, 0.215, -0.27);
  mintClip.rotation.set(0.28, 0, 0.45);
  head.add(mintClip);

  const carrotClip = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.095, 8),
    new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.38 })
  );
  carrotClip.position.set(-0.075, 0.22, -0.275);
  carrotClip.rotation.set(Math.PI - 0.2, 0, -0.25);
  head.add(carrotClip);

  const carrotTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.02, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0x2f9e3a, roughness: 0.6 })
  );
  carrotTop.position.set(-0.082, 0.266, -0.268);
  head.add(carrotTop);

  // Arms with dusty-pink coat sleeves + plush fur cuffs!
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 0.44, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.3, 6, 10), coatMat);
    sleeve.position.set(side * 0.04, -0.18, 0);
    sleeve.rotation.z = side * 0.14;
    sleeve.castShadow = true;
    arm.add(sleeve);

    // Fluffy plush wrist cuff
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.042, 8, 12), furCuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.07, -0.34, 0);
    cuff.castShadow = true;
    arm.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat);
    hand.position.set(side * 0.08, -0.42, 0);
    arm.add(hand);

    body.add(arm);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs with bright orange pants + winter boots
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.155, -0.16, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.26, 6, 10), pantsMat);
    thigh.position.set(0, -0.18, 0);
    thigh.castShadow = true;
    leg.add(thigh);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), shoeMat);
    shoe.position.set(0, -0.39, -0.04);
    shoe.castShadow = true;
    leg.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.036, 0.275), soleMat);
    sole.position.set(0, -0.445, -0.04);
    leg.add(sole);

    body.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Wooden Sleigh Hoverboard (matching screenshots 3 & 4!)
  const hoverboard = buildSleighHoverboard();
  hoverboard.visible = false;
  hoverboard.position.y = 0.16;
  root.add(hoverboard);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfTailL,
    scarfTailR,
    hoverboard,
    contactShadow,
  };
}

export function buildSleighHoverboard(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd08c3a, roughness: 0.48, metalness: 0.08 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x8e4c1b, roughness: 0.55, metalness: 0.06 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8f74c9, roughness: 0.42, metalness: 0.1 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfac832, roughness: 0.28, metalness: 0.72 });

  // Main sleigh deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 1.55), deckMat);
  deck.position.y = 0.05;
  deck.castShadow = true;
  g.add(deck);

  // Side wooden curved runners
  for (const side of [-1, 1]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 1.72), woodMat);
    runner.position.set(side * 0.39, 0.04, 0);
    runner.castShadow = true;
    g.add(runner);

    // Front curl prow
    const frontCurl = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.052, 8, 12, Math.PI * 1.4), goldMat);
    frontCurl.rotation.y = Math.PI / 2;
    frontCurl.position.set(side * 0.39, 0.17, -0.82);
    g.add(frontCurl);

    // Rear curl
    const backCurl = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.055, 8, 12, Math.PI * 1.3), darkWoodMat);
    backCurl.rotation.y = Math.PI / 2;
    backCurl.rotation.z = Math.PI;
    backCurl.position.set(side * 0.39, 0.15, 0.82);
    g.add(backCurl);

    // Side golden wheel medallions
    for (const wz of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), goldMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.46, 0.02, wz);
      g.add(wheel);
    }
  }

  // Gold center zigzag stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 1.15), goldMat);
  stripe.position.y = 0.11;
  g.add(stripe);

  return g;
}

/**
 * Babu's loving Mother (মা) chasing her playfully in a warm golden-yellow hijab,
 * matching ochre dress/tunic, black inner cuffs, and silver watch (from attached photo!).
 */
export function buildGuardCharacter(textures: GameTextureSet): GuardRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.78;
  root.add(body);

  const hijabMat = new THREE.MeshStandardMaterial({ color: 0xf4c77b, roughness: 0.78, metalness: 0.02 });
  const hijabShadowMat = new THREE.MeshStandardMaterial({ color: 0xdfb065, roughness: 0.82 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: 0xd9a156, roughness: 0.74, metalness: 0.04 });
  const blackRuffleMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.82 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c9ab, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.6 });
  const watchMat = new THREE.MeshStandardMaterial({ color: 0xd9e1ea, roughness: 0.2, metalness: 0.88 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1f1916 });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf29f96, transparent: true, opacity: 0.55 });
  const lipMat = new THREE.MeshBasicMaterial({ color: 0xb55956 });

  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 20),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Flowing flared ochre tunic / dress (smooth lathe profile)
  const dressPts = [
    new THREE.Vector2(0.46, -0.34),
    new THREE.Vector2(0.43, -0.08),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.26, 0.62),
    new THREE.Vector2(0.18, 0.74),
  ];
  const dress = new THREE.Mesh(new THREE.LatheGeometry(dressPts, 24), tunicMat);
  dress.castShadow = true;
  dress.receiveShadow = true;
  body.add(dress);

  // Black inner neckline trim visible under open golden scarf
  const innerTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.36, 12), blackRuffleMat);
  innerTrim.position.set(0, 0.48, -0.1);
  body.add(innerTrim);

  // Soft draped golden hijab cape wrapping shoulders & chest (and visibly golden from behind!)
  const hijabDrape = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), hijabMat);
  hijabDrape.position.set(0, 0.56, 0.03);
  hijabDrape.scale.set(1.08, 0.88, 0.96);
  hijabDrape.castShadow = true;
  body.add(hijabDrape);

  // Trailing back hijab fold fluttering as she runs
  const hijabBackTail = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.68, 16), hijabShadowMat);
  hijabBackTail.position.set(0, 0.36, 0.24);
  hijabBackTail.rotation.x = 0.38;
  body.add(hijabBackTail);

  // Front scarf drape fold
  const hijabFrontFold = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.075, 10, 20), hijabMat);
  hijabFrontFold.position.set(0, 0.63, -0.12);
  hijabFrontFold.rotation.x = Math.PI / 2 - 0.35;
  body.add(hijabFrontFold);

  // Head wrapped warmly in golden-yellow hijab
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.96;
  body.add(headGroup);

  const hijabWrap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 24, 20), hijabMat);
  hijabWrap.scale.set(1.03, 1.08, 1.08);
  hijabWrap.position.set(0, 0.02, 0.03);
  hijabWrap.castShadow = true;
  headGroup.add(hijabWrap);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.235, 20, 16), skinMat);
  face.position.set(0, -0.01, -0.08);
  face.scale.set(0.96, 1.0, 0.95);
  headGroup.add(face);

  // Warm eyes, rosy cheeks, tiny nose pin sparkle, gentle smile (facing -Z toward Babu)
  for (const sx of [-0.085, 0.085]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(sx, 0.01, -0.285);
    headGroup.add(eye);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), cheekMat);
    cheek.position.set(sx * 1.65, -0.045, -0.245);
    cheek.scale.set(1.2, 0.6, 0.4);
    headGroup.add(cheek);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 12, Math.PI), lipMat);
  smile.position.set(0, -0.075, -0.27);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  // Ochre sleeves with ruffled black inner cuffs & silver watch on left wrist
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 0.56, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.36, 6, 10), tunicMat);
    upper.position.set(side * 0.04, -0.22, 0);
    upper.rotation.z = side * 0.14;
    upper.castShadow = true;
    arm.add(upper);

    // Black ruffled inner cuff from photo
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.09, 10), blackRuffleMat);
    cuff.position.set(side * 0.075, -0.39, 0);
    arm.add(cuff);

    // Silver wristwatch on left arm
    if (side === -1) {
      const watchBand = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 12), watchMat);
      watchBand.rotation.x = Math.PI / 2;
      watchBand.position.set(side * 0.072, -0.35, 0);
      arm.add(watchBand);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), skinMat);
    hand.position.set(side * 0.08, -0.46, 0);
    arm.add(hand);
    body.add(arm);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs & modest dark shoes
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.18, -0.24, 0);
    const pant = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.3, 6, 8), blackRuffleMat);
    pant.position.y = -0.22;
    pant.castShadow = true;
    leg.add(pant);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.28), shoeMat);
    boot.position.set(0, -0.46, -0.04);
    leg.add(boot);
    body.add(leg);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return { root, body, leftArm, rightArm, leftLeg, rightLeg, contactShadow };
}

/**
 * Builds obstacles matching the winter holiday screenshots:
 * - holiday tram (crimson red + forest green trim + glowing blue glass + snow cap)
 * - freight boxcar (ribbed slate-grey steel + snow dust)
 * - ramp train (holiday tram with snowy climbable front ramp)
 * - low striped construction barricade
 * - high overhead gantry sign with hanging icicles
 * - hexagonal icy blue floating ice floe
 */
export function buildObstacleMesh(
  kind: ObstacleKind,
  length: number,
  textures: GameTextureSet
): THREE.Group {
  const g = new THREE.Group();

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6f5ff, roughness: 0.92, metalness: 0.0 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.45, metalness: 0.65 });

  if (kind === 'low_barrier') {
    const stripeMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      color: 0xffffff,
      roughness: 0.55,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2a456e, roughness: 0.48, metalness: 0.2 });

    const board = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.56, 0.16), stripeMat);
    board.position.y = 0.82;
    board.castShadow = true;
    g.add(board);

    const topSnow = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.1, 0.2), snowMat);
    topSnow.position.y = 1.12;
    g.add(topSnow);

    for (const sx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.16), postMat);
      leg.position.set(sx, 0.52, 0);
      leg.castShadow = true;
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.72), postMat);
      foot.position.set(sx, 0.06, 0);
      g.add(foot);
    }
    return g;
  }

  if (kind === 'high_barrier') {
    const stripeMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      color: 0xffffff,
      roughness: 0.5,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xbd533b, roughness: 0.55 });
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x8de0ff,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.86,
    });

    for (const sx of [-1.18, 1.18]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.58, 0.18), postMat);
      post.position.set(sx, 1.29, 0);
      post.castShadow = true;
      g.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.96, 0.24), stripeMat);
    board.position.y = 1.92;
    board.castShadow = true;
    g.add(board);

    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.18, 0.3), snowMat);
    snowCap.position.y = 2.46;
    g.add(snowCap);

    // Cute hanging icicles along the bottom edge (leaves generous clear room for smooth sliding!)
    for (let i = -3; i <= 3; i++) {
      const h = 0.24 + Math.abs(i % 2) * 0.12;
      const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.06, h, 8), iceMat);
      icicle.rotation.x = Math.PI;
      icicle.position.set(i * 0.32, 1.44 - h * 0.5, 0.08);
      g.add(icicle);
    }
    return g;
  }

  if (kind === 'ice_floe') {
    const iceSideMat = new THREE.MeshStandardMaterial({
      color: 0x5cc5f0,
      roughness: 0.2,
      metalness: 0.12,
    });
    const floeBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.24, 0.32, 6), iceSideMat);
    floeBase.scale.set(1.05, 1, Math.max(1.2, length * 0.25));
    floeBase.position.y = -0.02;
    floeBase.receiveShadow = true;
    g.add(floeBase);

    const floeTop = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.12, 0.14, 6), snowMat);
    floeTop.scale.set(1.04, 1, Math.max(1.18, length * 0.24));
    floeTop.position.y = 0.18;
    floeTop.receiveShadow = true;
    g.add(floeTop);
    return g;
  }

  if (kind === 'train_boxcar') {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x677582, roughness: 0.56, metalness: 0.38 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x45505b, roughness: 0.45, metalness: 0.45 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.26, 2.75, length), metalMat);
    body.position.y = 1.68;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Ribbed end door panels (matches screenshots 1 & 2)
    for (const faceZ of [length * 0.5 + 0.04, -length * 0.5 - 0.04]) {
      for (const ry of [0.85, 1.55, 2.25]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.08), trimMat);
        rib.position.set(0, ry, faceZ);
        g.add(rib);
      }
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.8, 0.1), trimMat);
      frame.position.set(0, 1.68, faceZ * 0.99);
      g.add(frame);
    }

    // Side structural posts
    for (const sz of [-length * 0.35, 0, length * 0.35]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.76, 0.22), trimMat);
      post.position.set(0, 1.68, sz);
      g.add(post);
    }

    // Roof snow cap
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.18, length + 0.15), trimMat);
    roof.position.y = 3.06;
    g.add(roof);
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, length * 0.92), snowMat);
    snowCap.position.y = 3.22;
    g.add(snowCap);

    // Undercarriage wheels
    for (const wz of [-length * 0.35, length * 0.35]) {
      for (const wx of [-0.96, 0.96]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.32, wz);
        g.add(w);
      }
    }
    return g;
  }

  // Holiday crimson-and-green tram (used for both 'train_holiday' and 'train_ramp')
  const redMat = new THREE.MeshStandardMaterial({ color: 0xcc2b24, roughness: 0.42, metalness: 0.12 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x168042, roughness: 0.48, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3baae8,
    roughness: 0.16,
    metalness: 0.28,
    emissive: 0x104c80,
    emissiveIntensity: 0.18,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5ab16, roughness: 0.28, metalness: 0.72 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3a8,
    emissive: 0xffd23f,
    emissiveIntensity: 0.65,
  });

  const mainLen = kind === 'train_ramp' ? length - 4.0 : length;
  const bodyCenterZ = kind === 'train_ramp' ? -2.0 : 0;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.7, mainLen), redMat);
  hull.position.set(0, 1.65, bodyCenterZ);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Lower forest-green festive skirt trim
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.56, mainLen + 0.08), greenMat);
  skirt.position.set(0, 0.55, bodyCenterZ);
  g.add(skirt);

  // Gold horizontal stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.12, mainLen + 0.12), goldMat);
  stripe.position.set(0, 0.96, bodyCenterZ);
  g.add(stripe);

  // Side glowing blue windows
  const winCount = Math.max(2, Math.floor(mainLen / 2.8));
  for (let i = 0; i < winCount; i++) {
    const wz = bodyCenterZ - mainLen * 0.36 + i * (mainLen * 0.72 / Math.max(1, winCount - 1));
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.85, 1.4), glassMat);
    win.position.set(0, 1.88, wz);
    g.add(win);
  }

  // Front windshield face (+Z facing player!)
  const frontZ = bodyCenterZ + mainLen * 0.5;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.12, 0.12), glassMat);
  windshield.position.set(0, 1.92, frontZ + 0.04);
  g.add(windshield);
  const divider = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.16, 0.15), wheelMat);
  divider.position.set(0, 1.92, frontZ + 0.05);
  g.add(divider);

  // Crown badge above windshield
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 6), goldMat);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0, 2.66, frontZ + 0.06);
  g.add(badge);

  // Headlights
  for (const hx of [-0.74, 0.74]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.12), lightMat);
    lamp.position.set(hx, 0.96, frontZ + 0.07);
    g.add(lamp);
  }

  // Puffy light-blue-white snow cap on roof (matches screenshot 3!)
  const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.36, mainLen - 0.1), snowMat);
  snowRoof.position.set(0, 3.06, bodyCenterZ);
  g.add(snowRoof);
  const snowMound = new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 8), snowMat);
  snowMound.scale.set(1.02, 0.42, mainLen * 0.44);
  snowMound.position.set(0, 3.12, bodyCenterZ);
  g.add(snowMound);

  // Undercarriage wheels
  for (const wz of [bodyCenterZ - mainLen * 0.34, bodyCenterZ + mainLen * 0.34]) {
    for (const wx of [-0.98, 0.98]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.32, wz);
      g.add(w);
    }
  }

  // Climbable snowy ramp on front edge for 'train_ramp'
  if (kind === 'train_ramp') {
    const rampLen = 4.2;
    const rampHeight = 3.05;
    const diagLen = Math.hypot(rampLen, rampHeight);
    const angle = Math.atan2(rampHeight, rampLen);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xc88a45, roughness: 0.52 });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, diagLen), rampMat);
    ramp.position.set(0, rampHeight * 0.5 - 0.08, frontZ + rampLen * 0.5 - 0.08);
    ramp.rotation.x = angle;
    ramp.receiveShadow = true;
    g.add(ramp);

    // Side rails on ramp
    for (const sx of [-1.08, 1.08]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, diagLen), greenMat);
      rail.position.set(sx, rampHeight * 0.5 + 0.08, frontZ + rampLen * 0.5 - 0.08);
      rail.rotation.x = angle;
      g.add(rail);
    }
  }

  return g;
}

export function buildPickupMesh(kind: PickupKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'coin') {
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xf28d00,
      roughness: 0.28,
      metalness: 0.76,
      emissive: 0x663000,
      emissiveIntensity: 0.18,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffcc1a,
      roughness: 0.22,
      metalness: 0.68,
      emissive: 0x804700,
      emissiveIntensity: 0.16,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.15, 28), rimMat);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = false;
    g.add(disc);
    const center = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 24), faceMat);
    center.rotation.x = Math.PI / 2;
    g.add(center);
    // Raised crown emblem on both faces for crisp HD shine!
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xce7600, roughness: 0.3, metalness: 0.8 });
    const crownGeo = new THREE.OctahedronGeometry(0.14);
    for (const cz of [-0.09, 0.09]) {
      const c = new THREE.Mesh(crownGeo, crownMat);
      c.position.z = cz;
      c.scale.set(1.15, 1.15, 0.45);
      g.add(c);
    }
    return g;
  }

  if (kind === 'stocking') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe62e3d, roughness: 0.58 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.85 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x26b857, roughness: 0.55 });

    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.32), whiteMat);
    cuff.position.y = 0.35;
    g.add(cuff);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), redMat);
    leg.position.y = 0;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.28), redMat);
    foot.position.set(0.14, -0.22, 0);
    g.add(foot);
    const holly = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), greenMat);
    holly.position.set(-0.18, 0.28, 0.18);
    g.add(holly);
    return g;
  }

  if (kind === 'power_x2') {
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x1d78f2,
      roughness: 0.28,
      metalness: 0.3,
      emissive: 0x0b439e,
      emissiveIntensity: 0.3,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd026,
      roughness: 0.2,
      metalness: 0.65,
      emissive: 0x7d4c00,
      emissiveIntensity: 0.3,
    });
    const star = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.18, 6), blueMat);
    star.rotation.x = Math.PI / 2;
    g.add(star);
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), goldMat);
    inner.position.z = 0.08;
    g.add(inner);
    return g;
  }

  if (kind === 'power_magnet') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xee3333, roughness: 0.35, metalness: 0.25 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.22, metalness: 0.85 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 10, 16, Math.PI), redMat);
    arch.rotation.z = Math.PI;
    arch.position.y = 0.12;
    g.add(arch);
    for (const sx of [-0.38, 0.38]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.24, 10), tipMat);
      tip.position.set(sx, 0.24, 0);
      g.add(tip);
    }
    return g;
  }

  // power_board mini floating sleigh badge
  const board = buildSleighHoverboard();
  board.scale.setScalar(0.58);
  board.rotation.x = 0.35;
  g.add(board);
  return g;
}

/**
 * Holiday winter building with snow roof, awning, warm/cool windows & festive trim.
 */
export function buildHolidayBuilding(
  seed: number,
  side: -1 | 1,
  textures: GameTextureSet
): THREE.Group {
  const g = new THREE.Group();
  // Holiday winter building with snow roof, awning, warm/cool windows & festive trim.
  const palette = [0xb85842, 0x3b7f8c, 0x725d8f, 0xa85560, 0xc2773e];
  const color = palette[seed % palette.length];
  const height = 7.5 + (seed % 4) * 2.4;
  const width = 5.4;
  const depth = 7.4;

  const wallMat = new THREE.MeshStandardMaterial({
    map: seed % 2 === 0 ? textures.windowFacadeWarm : textures.windowFacadeCool,
    color: 0xffffff,
    roughness: 0.82,
  });
  const solidMat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd9eeff, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffe8c7, roughness: 0.75 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x15703e, roughness: 0.78 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc42727, roughness: 0.58 });

  // Main building block
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    [
      side === -1 ? wallMat : solidMat, // +X
      side === 1 ? wallMat : solidMat,  // -X
      solidMat,
      solidMat,
      solidMat,
      solidMat,
    ]
  );
  block.position.y = height * 0.5;
  block.receiveShadow = true;
  g.add(block);

  // Storefront awning facing track (tucked cleanly so it never clips trees)
  const awningX = side === -1 ? width * 0.5 + 0.38 : -(width * 0.5 + 0.38);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, depth - 1.1), greenMat);
  awning.position.set(awningX, 3.25, 0);
  awning.rotation.z = side === -1 ? -0.25 : 0.25;
  g.add(awning);

  // Cornice + puffy snow cap on roof
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.48, depth + 0.45), trimMat);
  cornice.position.y = height + 0.2;
  g.add(cornice);
  const snow = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.55, depth + 0.35), roofMat);
  snow.position.y = height + 0.62;
  g.add(snow);

  // Holiday wreath on storefront
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 8, 12), greenMat);
  wreath.rotation.y = Math.PI / 2;
  wreath.position.set(side === -1 ? width * 0.5 + 0.12 : -(width * 0.5 + 0.12), 4.45, 0);
  g.add(wreath);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.28), redMat);
  bow.position.set(side === -1 ? width * 0.5 + 0.22 : -(width * 0.5 + 0.22), 4.9, 0);
  g.add(bow);

  return g;
}

export function buildChristmasTree(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x57331a, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x137a3f, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xdff1ff, roughness: 0.92 });
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffc414,
    emissive: 0xbf7d00,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.72,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 8), trunkMat);
  trunk.position.y = 0.45;
  g.add(trunk);

  const tiers = [
    { y: 1.5, r: 1.25, h: 1.6 },
    { y: 2.55, r: 0.98, h: 1.4 },
    { y: 3.45, r: 0.68, h: 1.15 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 16), leafMat);
    cone.position.y = t.y;
    cone.castShadow = true;
    g.add(cone);

    const snow = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.72, t.h * 0.36, 16), snowMat);
    snow.position.y = t.y + t.h * 0.34;
    g.add(snow);
  }

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), starMat);
  star.position.y = 4.24;
  g.add(star);

  // Colorful glossy ornaments & glowing fairy bulbs
  const ornColors = [0xff3b52, 0xffd226, 0x3dc4ff, 0xff9f1a];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const mat = new THREE.MeshStandardMaterial({
      color: ornColors[i % ornColors.length],
      emissive: ornColors[i % ornColors.length],
      emissiveIntensity: i % 2 === 0 ? 0.32 : 0.08,
      roughness: 0.2,
      metalness: 0.48,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), mat);
    const tierY = i % 3 === 0 ? 1.38 : i % 3 === 1 ? 2.28 : 3.05;
    const rad = i % 3 === 0 ? 0.96 : i % 3 === 1 ? 0.74 : 0.5;
    ball.position.set(Math.cos(a) * rad, tierY, Math.sin(a) * rad);
    g.add(ball);
  }

  // Cute wrapped holiday gift boxes nestled at the tree base!
  const giftSpecs = [
    { x: 0.55, z: 0.62, s: 0.46, color: 0xe83b4c, ribbon: 0xffd23f },
    { x: -0.58, z: 0.52, s: 0.38, color: 0x2d9be8, ribbon: 0xfff5e0 },
  ];
  for (const gs of giftSpecs) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(gs.s, gs.s * 0.85, gs.s),
      new THREE.MeshStandardMaterial({ color: gs.color, roughness: 0.42 })
    );
    box.position.set(gs.x, gs.s * 0.425, gs.z);
    box.castShadow = true;
    g.add(box);
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(gs.s + 0.04, gs.s * 0.89, 0.08),
      new THREE.MeshStandardMaterial({ color: gs.ribbon, roughness: 0.3, metalness: 0.4 })
    );
    rib.position.set(gs.x, gs.s * 0.425, gs.z);
    g.add(rib);
  }

  return g;
}

export function buildCandyCanePost(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe63535, roughness: 0.38 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffce30, roughness: 0.3, metalness: 0.6 });

  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.38, 10),
      i % 2 === 0 ? redMat : whiteMat
    );
    seg.position.y = 0.19 + i * 0.38;
    g.add(seg);
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.125, 8, 12, Math.PI), redMat);
  hook.position.set(0.32, 2.28, 0);
  g.add(hook);

  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.18), goldMat);
  bow.position.set(0, 1.45, 0.12);
  g.add(bow);

  return g;
}
