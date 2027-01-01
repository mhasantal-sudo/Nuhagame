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

  // Genuine real photo face of Babu seated flush inside her knitted beanie & head sphere (-Z front)
  const photoFaceMat = new THREE.MeshBasicMaterial({ map: textures.babyFace });
  const photoFace = new THREE.Mesh(new THREE.CircleGeometry(0.246, 36), photoFaceMat);
  photoFace.position.set(0, 0.01, -0.285);
  photoFace.rotation.y = Math.PI;
  head.add(photoFace);
  // Snug flush warm border right along the medallion edge (zero floating gap!)
  const faceRim = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.014, 12, 36), skinMat);
  faceRim.position.set(0, 0.01, -0.284);
  head.add(faceRim);
  void eyeMat;
  void whiteMat;
  void cheekMat;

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

  // Hide separate cartoon nose under real photo face
  head.userData.hasRealPhoto = true;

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

  // Genuine real photo face of Mother seated flush inside her golden hijab (-Z facing Babu)
  const momPhotoMat = new THREE.MeshBasicMaterial({ map: textures.momFace });
  const momPhoto = new THREE.Mesh(new THREE.CircleGeometry(0.236, 36), momPhotoMat);
  momPhoto.position.set(0, 0.0, -0.306);
  momPhoto.rotation.y = Math.PI;
  headGroup.add(momPhoto);
  const momRim = new THREE.Mesh(new THREE.TorusGeometry(0.236, 0.016, 12, 36), hijabMat);
  momRim.position.set(0, 0.0, -0.305);
  headGroup.add(momRim);
  void eyeMat;
  void cheekMat;
  void lipMat;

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
 * Builds Barishal-to-Betagi Bangladesh road, village & river obstacles:
 * - low_barrier: broken mud pothole / crack on dirt road or road hazard to jump over
 * - high_barrier: bamboo village arch banner to slide under
 * - ice_floe: wooden Bangladeshi country boat (নৌকা) floating on the river
 * - train_boxcar: private car / microbus
 * - train_holiday / train_ramp: colorful Bangladeshi passenger bus (বাস) with optional rear ramp
 */
export function buildObstacleMesh(
  kind: ObstacleKind,
  length: number,
  textures: GameTextureSet
): THREE.Group {
  const g = new THREE.Group();

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.72, metalness: 0.25 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e0, roughness: 0.3, metalness: 0.72 });

  if (kind === 'low_barrier') {
    // Broken muddy pothole / ditch on road (ভাঙ্গা রাস্তা / গর্ত) with caution cones so 4-year-olds see it clearly!
    const mudRimMat = new THREE.MeshStandardMaterial({ color: 0x6f4a28, roughness: 0.94 });
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x2e2115, roughness: 0.85 });
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x4f7882,
      roughness: 0.18,
      metalness: 0.25,
    });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xc29e4f, roughness: 0.78 });
    const stripeMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      color: 0xffffff,
      roughness: 0.55,
    });

    // Cracked raised mud ridge around the ditch
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.22, 10), mudRimMat);
    rim.scale.set(1.05, 1, 0.62);
    rim.position.y = 0.08;
    rim.receiveShadow = true;
    g.add(rim);

    // Dark broken pit + rainwater glint inside
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.24, 10), pitMat);
    pit.scale.set(1.02, 1, 0.56);
    pit.position.y = 0.09;
    g.add(pit);

    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.76, 12), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(1.02, 0.58, 1);
    puddle.position.y = 0.215;
    g.add(puddle);

    // Low bright caution rail behind the ditch (clearly signals "jump over!")
    const warnBar = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 0.12), stripeMat);
    warnBar.position.set(0, 0.62, -0.32);
    warnBar.castShadow = true;
    g.add(warnBar);
    for (const sx of [-0.95, 0.95]) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.85, 8), bambooMat);
      stake.position.set(sx, 0.42, -0.32);
      g.add(stake);
    }
    return g;
  }

  if (kind === 'broken_pit') {
    // Deep collapsed chasm gap (খাদ) framed with jagged cracked slabs, hazard stripes & glowing beacons
    const hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      color: 0xffffff,
      roughness: 0.48,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x9b3e6e,
      roughness: 0.85,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x240b24,
      emissive: 0x160418,
      emissiveIntensity: 0.6,
      roughness: 0.95,
    });
    const abyssMat = new THREE.MeshBasicMaterial({
      color: 0x0b020f,
    });
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffd23f,
    });
    const redGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff3b6b,
    });

    const pitW = 2.66;
    const pitL = Math.max(4.4, length);

    // Pitch-dark abyss floor deep inside the chasm so the drop-off reads unmistakably!
    const abyssFloor = new THREE.Mesh(new THREE.PlaneGeometry(pitW + 0.1, pitL + 0.1), abyssMat);
    abyssFloor.rotation.x = -Math.PI / 2;
    abyssFloor.position.y = -3.4;
    g.add(abyssFloor);

    // Dark vertical inner chasm walls on all 4 sides descending downward
    const wallH = 3.55;
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(pitW, wallH, 0.16), wallMat);
    frontWall.position.set(0, -wallH * 0.5, pitL * 0.5);
    g.add(frontWall);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(pitW, wallH, 0.16), wallMat);
    backWall.position.set(0, -wallH * 0.5, -pitL * 0.5);
    g.add(backWall);
    for (const sx of [-pitW * 0.5, pitW * 0.5]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, pitL), wallMat);
      sideWall.position.set(sx, -wallH * 0.5, 0);
      g.add(sideWall);
    }

    // Bright yellow-and-black hazard caution lip along front & back drop edges
    for (const sz of [pitL * 0.5 + 0.18, -pitL * 0.5 - 0.18]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(pitW + 0.25, 0.2, 0.42), hazardMat);
      lip.position.set(0, -0.02, sz);
      g.add(lip);
    }

    // Jagged cracked concrete edge teeth overhanging the front & back lip
    for (let j = -2; j <= 2; j++) {
      const toothF = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.22, 0.45 + (Math.abs(j) % 2) * 0.24),
        slabMat
      );
      toothF.position.set(j * 0.5, -0.06, pitL * 0.5 - 0.08);
      toothF.rotation.x = 0.22 + (Math.abs(j) % 2) * 0.12;
      g.add(toothF);

      const toothB = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.22, 0.4 + ((j + 2) % 2) * 0.22),
        slabMat
      );
      toothB.position.set(j * 0.5, -0.06, -pitL * 0.5 + 0.08);
      toothB.rotation.x = -0.22;
      g.add(toothB);
    }

    // Subtle glowing amber/red corner caution beacons on the front rim so kids spot the pit from afar
    for (const sx of [-pitW * 0.48, pitW * 0.48]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.62, 6), hazardMat);
      post.position.set(sx, 0.31, pitL * 0.5 + 0.24);
      g.add(post);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        sx < 0 ? beaconMat : redGlowMat
      );
      bulb.position.set(sx, 0.66, pitL * 0.5 + 0.24);
      g.add(bulb);
    }

    return g;
  }

  if (kind === 'rolling_drum') {
    // Fast spinning Subway Surfers–style hot-pink & gold hazard roller drum
    const drumGroup = new THREE.Group();
    drumGroup.name = 'spinner';
    drumGroup.position.y = 0.56;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff2f8a,
      emissive: 0xa80e56,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.22,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      color: 0xffffff,
      roughness: 0.45,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      roughness: 0.26,
      metalness: 0.55,
    });

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.22, 14), bodyMat);
    core.rotation.z = Math.PI / 2;
    core.castShadow = true;
    drumGroup.add(core);

    // Center & outer hazard stripe rings so rotation reads clearly!
    for (const rx of [-0.72, 0, 0.72]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.36, 14), bandMat);
      band.rotation.z = Math.PI / 2;
      band.position.x = rx;
      drumGroup.add(band);
    }

    // Golden spoked end-caps
    for (const sx of [-1.14, 1.14]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12), capMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx;
      drumGroup.add(cap);
    }

    g.add(drumGroup);
    return g;
  }

  if (kind === 'high_barrier') {
    // Festive Bangladeshi village bamboo arch (বাঁশের তোরণ) with red/green cloth banner
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xb99445, roughness: 0.78 });
    const greenCloth = new THREE.MeshStandardMaterial({ color: 0x0f7a43, roughness: 0.8 });
    const redCloth = new THREE.MeshStandardMaterial({ color: 0xd92b3a, roughness: 0.75 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd038, roughness: 0.4 });

    for (const sx of [-1.22, 1.22]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.7, 10), bambooMat);
      pole.position.set(sx, 1.35, 0);
      pole.castShadow = true;
      g.add(pole);
    }
    // Cross bamboo beam
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.75, 8), bambooMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.y = 2.48;
    g.add(beam);

    // Red-green Bangladesh village welcome banner (leaves generous clear room for sliding underneath!)
    const banner = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.92, 0.12), greenCloth);
    banner.position.y = 1.92;
    banner.castShadow = true;
    g.add(banner);
    const redCircle = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), redCloth);
    redCircle.position.set(0, 1.92, 0.07);
    g.add(redCircle);
    const redCircleBack = redCircle.clone();
    redCircleBack.rotation.y = Math.PI;
    redCircleBack.position.z = -0.07;
    g.add(redCircleBack);
    for (const fx of [-0.9, -0.45, 0.45, 0.9]) {
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 6), goldMat);
      tassel.rotation.x = Math.PI;
      tassel.position.set(fx, 1.38, 0.02);
      g.add(tassel);
    }
    return g;
  }

  if (kind === 'ice_floe') {
    // Traditional wooden Bangladeshi country boat (নৌকা) floating in the river!
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x6e4320, roughness: 0.78 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xa6733c, roughness: 0.72 });
    const redTrim = new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.55 });
    const greenTrim = new THREE.MeshStandardMaterial({ color: 0x168042, roughness: 0.55 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xd4a95a, roughness: 0.85 });

    const boatLen = Math.max(5.8, length * 0.92);
    // Wide stable wooden hull so kids easily jump onto & ride across the river
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.42, boatLen), hullMat);
    hull.position.y = 0.05;
    hull.receiveShadow = true;
    g.add(hull);

    // Flat wooden plank deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.14, boatLen - 0.5), deckMat);
    deck.position.y = 0.24;
    deck.receiveShadow = true;
    g.add(deck);

    // Pointed curved prow & stern
    for (const dir of [-1, 1]) {
      const prow = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.25, 4), hullMat);
      prow.rotation.y = Math.PI / 4;
      prow.rotation.x = dir * (Math.PI / 2 - 0.18);
      prow.scale.set(1.0, 1.0, 0.34);
      prow.position.set(0, 0.28, dir * (boatLen * 0.5 + 0.36));
      g.add(prow);
    }

    // Colorful painted gunwale stripes along both sides
    for (const sx of [-1.2, 1.2]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, boatLen - 0.2), sx < 0 ? redTrim : greenTrim);
      stripe.position.set(sx, 0.22, 0);
      g.add(stripe);
    }

    // Cute low arched bamboo canopy (ছই) at the boat edge leaving deck wide open to stand & jump!
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 1.9, 14, 1, true, 0, Math.PI),
      canopyMat
    );
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.scale.set(1, 0.52, 0.65);
    canopy.position.set(0, 0.3, -boatLen * 0.25);
    g.add(canopy);
    return g;
  }

  if (kind === 'train_boxcar') {
    // Colorful Bangladeshi Private Car / Microbus (গাড়ি)
    const bodyColors = [0xd9383a, 0x1e78b4, 0xf2b02c, 0x268c5b];
    const bodyColor = bodyColors[Math.floor(Math.abs(length * 3)) % bodyColors.length];
    const carMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.34, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x3b8ec4, roughness: 0.14, metalness: 0.45 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff3a8,
      emissive: 0xffd23f,
      emissiveIntensity: 0.55,
    });
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x2d333b, roughness: 0.55, metalness: 0.4 });

    const carLen = Math.min(6.4, Math.max(4.6, length * 0.72));
    // Lower chassis
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.05, carLen), carMat);
    lower.position.y = 0.85;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    // Cabin / greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.92, carLen * 0.68), carMat);
    cabin.position.set(0, 1.78, -0.2);
    cabin.castShadow = true;
    g.add(cabin);

    // Windshield & side windows
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.68, 0.08), glassMat);
    frontGlass.position.set(0, 1.78, carLen * 0.34 - 0.18);
    g.add(frontGlass);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.62, carLen * 0.56), glassMat);
    sideGlass.position.set(0, 1.78, -0.2);
    g.add(sideGlass);

    // Headlights & bumpers
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.24, 0.24), bumperMat);
    bumper.position.set(0, 0.42, carLen * 0.5);
    g.add(bumper);
    for (const hx of [-0.68, 0.68]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.12), lampMat);
      lamp.position.set(hx, 0.86, carLen * 0.52);
      g.add(lamp);
    }

    // 4 rubber tires with silver rims
    for (const wz of [-carLen * 0.32, carLen * 0.32]) {
      for (const wx of [-0.98, 0.98]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.38, wz);
        g.add(w);
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10), rimMat);
        r.rotation.z = Math.PI / 2;
        r.position.set(wx, 0.38, wz);
        g.add(r);
      }
    }
    return g;
  }

  // Authentic colorful Bangladeshi Highway Passenger Bus (বাস - Barishal to Betagi!)
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x0f7e43, roughness: 0.38, metalness: 0.18 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd62d2f, roughness: 0.42, metalness: 0.15 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf7c625, roughness: 0.36, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2c83b8,
    roughness: 0.14,
    metalness: 0.42,
  });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.5, metalness: 0.65 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3a8,
    emissive: 0xffd23f,
    emissiveIntensity: 0.65,
  });

  const mainLen = kind === 'train_ramp' ? length - 3.8 : length;
  const bodyCenterZ = kind === 'train_ramp' ? -1.9 : 0;

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.72, mainLen), greenMat);
  hull.position.set(0, 1.68, bodyCenterZ);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Classic red lower skirt & golden highway speed stripe
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.68, mainLen + 0.08), redMat);
  skirt.position.set(0, 0.64, bodyCenterZ);
  g.add(skirt);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, mainLen + 0.12), yellowMat);
  stripe.position.set(0, 1.06, bodyCenterZ);
  g.add(stripe);

  // Side passenger windows
  const winCount = Math.max(2, Math.floor(mainLen / 2.6));
  for (let i = 0; i < winCount; i++) {
    const wz = bodyCenterZ - mainLen * 0.36 + i * ((mainLen * 0.72) / Math.max(1, winCount - 1));
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.88, 1.38), glassMat);
    win.position.set(0, 1.98, wz);
    g.add(win);
  }

  // Front panoramic windshield (+Z facing Babu!)
  const frontZ = bodyCenterZ + mainLen * 0.5;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.15, 0.12), glassMat);
  windshield.position.set(0, 2.02, frontZ + 0.04);
  g.add(windshield);
  const divider = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.18, 0.15), wheelMat);
  divider.position.set(0, 2.02, frontZ + 0.05);
  g.add(divider);

  // Yellow destination board above windshield
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 0.08), yellowMat);
  board.position.set(0, 2.75, frontZ + 0.06);
  g.add(board);

  // Headlights
  for (const hx of [-0.76, 0.76]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.12), lightMat);
    lamp.position.set(hx, 0.92, frontZ + 0.07);
    g.add(lamp);
  }

  // Roof luggage rack
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, mainLen - 0.1), yellowMat);
  roof.position.set(0, 3.06, bodyCenterZ);
  g.add(roof);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, mainLen * 0.72), rackMat);
  rack.position.set(0, 3.22, bodyCenterZ);
  g.add(rack);

  // Bus tires
  for (const wz of [bodyCenterZ - mainLen * 0.34, bodyCenterZ + mainLen * 0.34]) {
    for (const wx of [-1.02, 1.02]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 14), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.42, wz);
      g.add(w);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), rimMat);
      r.rotation.z = Math.PI / 2;
      r.position.set(wx, 0.42, wz);
      g.add(r);
    }
  }

  // Wooden ramp on front edge for 'train_ramp'
  if (kind === 'train_ramp') {
    const rampLen = 4.2;
    const rampHeight = 3.05;
    const diagLen = Math.hypot(rampLen, rampHeight);
    const angle = Math.atan2(rampHeight, rampLen);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xb67b36, roughness: 0.65 });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, diagLen), rampMat);
    ramp.position.set(0, rampHeight * 0.5 - 0.08, frontZ + rampLen * 0.5 - 0.08);
    ramp.rotation.x = angle;
    ramp.receiveShadow = true;
    g.add(ramp);

    for (const sx of [-1.08, 1.08]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, diagLen), yellowMat);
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
 * Bangladeshi roadside tin-roof shop/house (টিনের ঘর / বাজারের দোকান) along Barishal–Betagi highway.
 */
export function buildHolidayBuilding(
  seed: number,
  side: -1 | 1,
  textures: GameTextureSet
): THREE.Group {
  const g = new THREE.Group();
  const wallPalette = [0xf2dfc2, 0xe8d0a8, 0xd8ebe2, 0xf5e8d2, 0xdbe6f0];
  const tinPalette = [0x2a6999, 0x9e322e, 0x1b7a4b, 0x5c7080];
  const awningPalette = [0xd63638, 0x157d47, 0x1f6fb8, 0xd9861a];
  const color = wallPalette[seed % wallPalette.length];
  const tinColor = tinPalette[seed % tinPalette.length];
  const awningColor = awningPalette[seed % awningPalette.length];
  const height = 3.8 + (seed % 3) * 1.4;
  const width = 4.8;
  const depth = 6.8;

  const wallMat = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b4322, roughness: 0.82 });
  const tinMat = new THREE.MeshStandardMaterial({ color: tinColor, roughness: 0.45, metalness: 0.45 });
  const awningMat = new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.72 });
  void textures;

  const block = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  block.position.y = height * 0.5;
  block.receiveShadow = true;
  g.add(block);

  // Sloped corrugated tin roof (চালার ঘর!)
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.16, depth + 0.6), tinMat);
  roofL.position.set(-width * 0.24, height + 0.68, 0);
  roofL.rotation.z = 0.42;
  g.add(roofL);
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.16, depth + 0.6), tinMat);
  roofR.position.set(width * 0.24, height + 0.68, 0);
  roofR.rotation.z = -0.42;
  g.add(roofR);

  // Shop awning facing the road
  const faceX = side === -1 ? width * 0.5 : -width * 0.5;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, depth - 0.8), awningMat);
  awning.position.set(faceX + (side === -1 ? 0.5 : -0.5), 2.55, 0);
  awning.rotation.z = side === -1 ? -0.28 : 0.28;
  g.add(awning);

  // Wooden shop shutter doors facing road
  for (const dz of [-1.45, 1.45]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.0, 1.8), doorMat);
    door.position.set(faceX + (side === -1 ? 0.05 : -0.05), 1.0, dz);
    g.add(door);
  }
  return g;
}

/**
 * Tall lush tropical Bangladeshi coconut / palm tree (নারকেল গাছ)!
 */
export function buildChristmasTree(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5d3f, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2c8c2e, roughness: 0.78 });
  const darkLeafMat = new THREE.MeshStandardMaterial({ color: 0x1f6b24, roughness: 0.82 });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x78a82e, roughness: 0.62 });

  // Slightly curving segmented coconut trunk
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - i * 0.015, 0.28 - i * 0.015, 1.15, 10),
      trunkMat
    );
    seg.position.set(Math.sin(i * 0.35) * 0.22, 0.55 + i * 1.05, 0);
    seg.rotation.z = -Math.cos(i * 0.35) * 0.07;
    seg.castShadow = true;
    g.add(seg);
  }

  const crownY = 6.7;
  const crownX = Math.sin(5 * 0.35) * 0.22;

  // Cluster of green coconuts right under the fronds
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), nutMat);
    nut.position.set(crownX + Math.cos(a) * 0.26, crownY - 0.18, Math.sin(a) * 0.26);
    g.add(nut);
  }

  // Radiating two-segment arched coconut palm fronds (natural tropical droop!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const frondGroup = new THREE.Group();
    frondGroup.position.set(crownX, crownY + 0.08, 0);
    frondGroup.rotation.y = a;

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.07, 1.55),
      i % 2 === 0 ? leafMat : darkLeafMat
    );
    inner.position.set(0, 0.22, 0.72);
    inner.rotation.x = -0.28;
    frondGroup.add(inner);

    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 1.65, 4),
      i % 2 === 0 ? darkLeafMat : leafMat
    );
    outer.scale.set(1.1, 1.0, 0.16);
    outer.position.set(0, 0.16, 2.02);
    outer.rotation.x = Math.PI / 2 + 0.48;
    frondGroup.add(outer);

    g.add(frondGroup);
  }
  return g;
}

/**
 * Lush green roadside banana plant / bush (কলাগাছ ও সবুজ ঝোপ) along Bangladesh village roads.
 */
export function buildCandyCanePost(): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5d8f34, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b9e2f, roughness: 0.72 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x2f7d2c, roughness: 0.88 });

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.85, 8), stemMat);
  stem.position.y = 0.92;
  g.add(stem);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lg = new THREE.Group();
    lg.position.set(0, 1.78, 0);
    lg.rotation.y = a;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 1.3), leafMat);
    blade.position.set(0, 0.18, 0.62);
    blade.rotation.x = -0.24;
    lg.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.92, 4), bushMat);
    tip.scale.set(1.0, 1.0, 0.14);
    tip.position.set(0, 0.08, 1.56);
    tip.rotation.x = Math.PI / 2 + 0.56;
    lg.add(tip);
    g.add(lg);
  }

  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), bushMat);
  bush.scale.set(1.25, 0.72, 1.2);
  bush.position.set(0.42, 0.35, 0.25);
  g.add(bush);
  return g;
}

export interface JuhaRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  contactShadow: THREE.Mesh;
}

/**
 * Builds Noha's adorable younger sister Juha (জুহা) from the user's photo:
 * - Cream corduroy floral pink jacket with dusty-rose placket & hem trim
 * - Tiny pearl/gold buttons, fluffy dark-brown hair, denim jeans
 * - Genuine real photo face seated flush inside her cute hair frame!
 */
export function buildJuhaCharacter(textures: GameTextureSet): JuhaRig {
  const root = new THREE.Group();
  root.scale.setScalar(0.84); // cute little sister beside Noha!
  const body = new THREE.Group();
  body.position.y = 0.56;
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4ccb0, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x352118, roughness: 0.82 });
  const hairHighlightMat = new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.78 });
  const jacketMat = new THREE.MeshStandardMaterial({
    map: textures.juhaJacket,
    color: 0xffffff,
    roughness: 0.86,
  });
  const roseTrimMat = new THREE.MeshStandardMaterial({ color: 0xc97385, roughness: 0.82 });
  const pearlMat = new THREE.MeshStandardMaterial({ color: 0xfff5d4, roughness: 0.25, metalness: 0.35 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x5b6c7a, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xd15c7a, roughness: 0.52 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.75 });

  // Soft contact shadow
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 20),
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

  // Cute flared corduroy floral jacket
  const coatPts = [
    new THREE.Vector2(0.01, -0.2),
    new THREE.Vector2(0.42, -0.2),
    new THREE.Vector2(0.39, -0.02),
    new THREE.Vector2(0.3, 0.24),
    new THREE.Vector2(0.25, 0.46),
    new THREE.Vector2(0.18, 0.54),
    new THREE.Vector2(0.01, 0.54),
  ];
  const jacket = new THREE.Mesh(new THREE.LatheGeometry(coatPts, 28), jacketMat);
  jacket.scale.set(1.04, 1.0, 0.84);
  jacket.castShadow = true;
  jacket.receiveShadow = true;
  body.add(jacket);

  // Dusty-rose front center placket & lower hem trim (matching photo!)
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.06), roseTrimMat);
  placket.position.set(0, 0.14, -0.28);
  body.add(placket);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.042, 8, 18), roseTrimMat);
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1.08, 0.88, 1);
  hem.position.y = -0.18;
  body.add(hem);

  // Cute pearl/gold buttons on front (-Z)
  for (const by of [0.36, 0.06]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.028, 10), pearlMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, by, -0.31);
    body.add(btn);
  }

  // Collar hood folded softly behind neck
  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.08, 10, 18), jacketMat);
  hood.rotation.x = Math.PI / 2;
  hood.position.y = 0.53;
  body.add(hood);

  // Head group with fluffy dark brown hair & genuine real photo face
  const head = new THREE.Group();
  head.position.y = 0.78;
  body.add(head);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.265, 28, 24), skinMat);
  headSphere.scale.set(1, 0.98, 0.92);
  headSphere.castShadow = true;
  head.add(headSphere);

  // Fluffy dark brown bob hair crowning & backing head (shifted back so face is 100% clear!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.305, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.position.set(0, 0.08, 0.09);
  hairCap.scale.set(1.06, 1.0, 0.94);
  hairCap.castShadow = true;
  head.add(hairCap);

  // Soft wispy side locks & rear bob curls
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), side < 0 ? hairMat : hairHighlightMat);
    lock.position.set(side * 0.255, -0.04, 0.07);
    lock.scale.set(0.7, 1.2, 0.85);
    head.add(lock);
  }
  const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), hairMat);
  backHair.position.set(0, -0.04, 0.14);
  backHair.scale.set(1.12, 0.95, 0.88);
  head.add(backHair);

  // Cute tiny hair highlight tuft on top
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 8), hairHighlightMat);
  tuft.position.set(0.02, 0.34, 0.06);
  tuft.rotation.z = -0.25;
  head.add(tuft);

  // Genuine real photo face of Juha seated cleanly in front (-Z front, zero hair clipping!)
  const juhaPhotoMat = new THREE.MeshBasicMaterial({ map: textures.juhaFace });
  const juhaPhoto = new THREE.Mesh(new THREE.CircleGeometry(0.244, 36), juhaPhotoMat);
  juhaPhoto.position.set(0, 0.01, -0.295);
  juhaPhoto.rotation.y = Math.PI;
  head.add(juhaPhoto);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.244, 0.014, 12, 36), skinMat);
  rim.position.set(0, 0.01, -0.293);
  head.add(rim);

  // Arms with floral sleeves & rose cuffs
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.29, 0.42, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 6, 10), jacketMat);
    sleeve.position.set(side * 0.04, -0.17, 0);
    sleeve.rotation.z = side * 0.15;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.032, 8, 12), roseTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.07, -0.32, 0);
    arm.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
    hand.position.set(side * 0.08, -0.39, 0);
    arm.add(hand);
    body.add(arm);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs with cute denim jeans & dusty-pink shoes
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, -0.15, 0);
    const jean = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.25, 6, 10), jeansMat);
    jean.position.y = -0.16;
    jean.castShadow = true;
    leg.add(jean);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.24), shoeMat);
    shoe.position.set(0, -0.33, -0.04);
    leg.add(shoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.04, 0.25), soleMat);
    sole.position.set(0, -0.38, -0.04);
    leg.add(sole);
    body.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, contactShadow };
}

/**
 * Giant authentic Bangladesh highway green/gold signboard (সাইনবোর্ড / নেমপ্লেট)
 * placed along the roadside showing place names & Nana Bari direction in bold Bengali letters.
 */
export function buildRoadSignboard(
  placeIndex: number,
  side: -1 | 1,
  textures: GameTextureSet
): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, roughness: 0.42, metalness: 0.65 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b4c32, roughness: 0.6, metalness: 0.18 });
  const tex = textures.roadSignTextures[placeIndex % textures.roadSignTextures.length];
  const boardMat = new THREE.MeshBasicMaterial({ map: tex });

  // Sturdy twin steel posts planted firmly on the grassy roadside shoulder
  for (const px of [-1.45, 1.45]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.9, 10), postMat);
    post.position.set(px, 2.45, 0);
    post.castShadow = true;
    g.add(post);
  }

  // Thick reflective highway signboard panel (front + back)
  const panelBack = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.18), frameMat);
  panelBack.position.set(0, 4.1, 0);
  panelBack.castShadow = true;
  g.add(panelBack);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(4.24, 2.08), boardMat);
  frontFace.position.set(0, 4.1, 0.1);
  g.add(frontFace);

  // Subtle inward angle so runners coming from +Z can easily read the huge Bengali letters!
  g.rotation.y = side === -1 ? 0.22 : -0.22;
  return g;
}

