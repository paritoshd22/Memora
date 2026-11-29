import { mergeStaticMeshes } from './staticBatching.ts';
import * as THREE from 'three';
import type { IslandMaterialLibrary } from './materials.ts';
import {
  groundHeightAt,
  walkableHeightAt,
  type WorldCollider,
} from './islandData.ts';
import type { InteractableTarget } from './proximitySystem.ts';
import {
  buildWalkInMemoryGallery,
  buildWalkInOutdoorCinema,
  buildWalkInSoundSanctuary,
  type ImmersiveSpaceHandles,
} from './immersiveSpaces.ts';
import {
  buildChildhoodParkLandmarks,
  type ParkAnimationHandles,
} from './parkArchitecture.ts';

export interface CharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  scarfTail: THREE.Mesh;
}

export function addContactShadow(
  parent: THREE.Object3D,
  mats: IslandMaterialLibrary,
  radiusX: number,
  radiusZ = radiusX,
  yOffset = 0.03
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mats.contactShadow);
  mesh.position.y = yOffset;
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}

/**
 * Stylized warm traveler character (11 composite parts, rounded organic silhouette,
 * bottom-center pivot flush on ground, articulated arms & legs for smooth walking/running).
 */
export function createTravelerCharacter(mats: IslandMaterialLibrary): CharacterRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  addContactShadow(group, mats, 0.55, 0.55, 0.03);

  const coatMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3f5561'),
    roughness: 0.85,
    metalness: 0.0,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8764a'),
    roughness: 0.88,
    metalness: 0.0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ecc8a8'),
    roughness: 0.72,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3a2920'),
    roughness: 0.78,
    metalness: 0.04,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a3b28'),
    roughness: 0.58,
    metalness: 0.08,
  });
  const satchelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8c5b37'),
    roughness: 0.62,
    metalness: 0.05,
  });

  // Legs (articulated at hip y = 0.62)
  const makeLeg = (xPos: number) => {
    const hip = new THREE.Group();
    hip.position.set(xPos, 0.62, 0);
    const legMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.36, 6, 12),
      mats.walnutWood
    );
    legMesh.position.y = -0.24;
    legMesh.castShadow = true;
    const boot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.14, 6, 10),
      bootMat
    );
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.52, 0.06);
    boot.castShadow = true;
    hip.add(legMesh, boot);
    return hip;
  };

  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);
  bodyGroup.add(leftLeg, rightLeg);

  // Tapered linen traveler coat torso (LatheGeometry silhouette)
  const coatPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.02),
    new THREE.Vector2(0.31, 0.34),
    new THREE.Vector2(0.25, 0.68),
    new THREE.Vector2(0.17, 0.76),
    new THREE.Vector2(0.0, 0.76),
  ];
  const coat = new THREE.Mesh(new THREE.LatheGeometry(coatPoints, 20), coatMat);
  coat.position.y = 0.52;
  coat.castShadow = true;
  coat.receiveShadow = true;
  bodyGroup.add(coat);

  // Warm scarf collar + trailing tail
  const scarfCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.065, 10, 20),
    scarfMat
  );
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.y = 1.29;
  scarfCollar.castShadow = true;
  bodyGroup.add(scarfCollar);

  const scarfTail = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.24, 6, 8),
    scarfMat
  );
  scarfTail.position.set(0.08, 1.15, -0.22);
  scarfTail.rotation.x = 0.35;
  scarfTail.castShadow = true;
  bodyGroup.add(scarfTail);

  // Leather backpack satchel with brass clasp
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.38, 0.18),
    satchelMat
  );
  pack.position.set(0, 1.0, -0.27);
  pack.castShadow = true;
  const clasp = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.04),
    mats.brushedBrass
  );
  clasp.position.set(0, 1.04, -0.36);
  bodyGroup.add(pack, clasp);

  // Articulated arms
  const makeArm = (xPos: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xPos, 1.2, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.36, 6, 10),
      coatMat
    );
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
    hand.position.y = -0.45;
    shoulder.add(sleeve, hand);
    return shoulder;
  };

  const leftArm = makeArm(-0.32);
  const rightArm = makeArm(0.32);
  bodyGroup.add(leftArm, rightArm);

  // Head & sculpted warm hair cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 16), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  bodyGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.235, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hair.position.set(0, 1.56, -0.02);
  hair.rotation.x = -0.18;
  hair.castShadow = true;
  bodyGroup.add(hair);

  // Subtle brimmed explorer hat accent
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.36, 0.03, 20),
    mats.warmFabric
  );
  brim.position.set(0, 1.71, -0.01);
  brim.rotation.x = -0.08;
  brim.castShadow = true;
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.14, 18),
    mats.warmFabric
  );
  crown.position.set(0, 1.78, -0.01);
  crown.rotation.x = -0.08;
  crown.castShadow = true;
  bodyGroup.add(brim, crown);

  return { group, bodyGroup, leftLeg, rightLeg, leftArm, rightArm, scarfTail };
}

/**
 * Helper to build a warm composite lantern post (5 parts)
 */
export function createLanternPost(
  mats: IslandMaterialLibrary,
  height = 2.6
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.32, 10),
    mats.travertine
  );
  base.position.y = 0.16;
  base.castShadow = true;

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.08, height, 10),
    mats.walnutWood
  );
  pole.position.y = height / 2 + 0.2;
  pole.castShadow = true;

  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.06, 0.06),
    mats.brushedBrass
  );
  arm.position.set(0.18, height + 0.14, 0);

  const globe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.09, 0.24, 10),
    mats.lanternGlow
  );
  globe.position.set(0.35, height - 0.02, 0);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.11, 10),
    mats.brushedBrass
  );
  cap.position.set(0.35, height + 0.13, 0);

  g.add(base, pole, arm, globe, cap);
  return g;
}

/**
 * Builds an open-front warm timber cottage (walkable interior!) for Childhood Room.
 */
function buildChildhoodRoom(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = -16;
  const cz = 16;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Raised warm cedar floor platform
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.18, 6.8),
    mats.cedarWood
  );
  floor.position.y = 0.09;
  floor.receiveShadow = true;
  g.add(floor);

  // Woven bedroom rug
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.04, 3.2),
    mats.warmFabric
  );
  rug.position.set(0, 0.2, 0.4);
  rug.receiveShadow = true;
  g.add(rug);

  // Three warm stucco walls (south front left wide open so user walks seamlessly inside)
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 3.2, 0.3),
    mats.creamPlaster
  );
  backWall.position.set(0, 1.7, -3.25);
  backWall.castShadow = true;
  backWall.receiveShadow = true;

  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 3.2, 6.5),
    mats.creamPlaster
  );
  leftWall.position.set(-3.65, 1.7, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 3.2, 6.5),
    mats.creamPlaster
  );
  rightWall.position.set(3.65, 1.7, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;

  g.add(backWall, leftWall, rightWall);

  // Timber corner beams & pitched terracotta roof
  const beamPositions: Array<[number, number]> = [
    [-3.65, 3.25],
    [3.65, 3.25],
    [-3.65, -3.25],
    [3.65, -3.25],
  ];
  for (const [bx, bz] of beamPositions) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 3.4, 0.34),
      mats.walnutWood
    );
    beam.position.set(bx, 1.75, bz);
    beam.castShadow = true;
    g.add(beam);
  }

  // Gabled terracotta roof (2 pitched planes)
  const roofLeft = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.22, 7.6),
    mats.terracotta
  );
  roofLeft.position.set(-2.05, 4.15, 0);
  roofLeft.rotation.z = 0.42;
  roofLeft.castShadow = true;

  const roofRight = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.22, 7.6),
    mats.terracotta
  );
  roofRight.position.set(2.05, 4.15, 0);
  roofRight.rotation.z = -0.42;
  roofRight.castShadow = true;
  g.add(roofLeft, roofRight);

  // Cozy wooden bed on left side
  const bedFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.44, 2.3),
    mats.walnutWood
  );
  bedFrame.position.set(-2.35, 0.4, -1.2);
  bedFrame.castShadow = true;
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.28, 2.15),
    mats.creamPlaster
  );
  mattress.position.set(-2.35, 0.72, -1.2);
  const quilt = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.16, 1.4),
    mats.sageFabric
  );
  quilt.position.set(-2.35, 0.84, -0.82);
  g.add(bedFrame, mattress, quilt);

  // Memory Corner Desk (Back-Right interactive upload point)
  const deskGroup = new THREE.Group();
  deskGroup.position.set(1.9, 0.18, -2.25);
  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.1, 0.95),
    mats.cedarWood
  );
  deskTop.position.y = 0.86;
  deskTop.castShadow = true;
  const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.86, 8);
  for (const [lx, lz] of [
    [-0.82, -0.38],
    [0.82, -0.38],
    [-0.82, 0.38],
    [0.82, 0.38],
  ]) {
    const leg = new THREE.Mesh(legGeo, mats.walnutWood);
    leg.position.set(lx, 0.43, lz);
    deskGroup.add(leg);
  }
  const lampBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.17, 0.08, 12),
    mats.brushedBrass
  );
  lampBase.position.set(0.55, 0.94, -0.15);
  const lampStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.44, 8),
    mats.brushedBrass
  );
  lampStem.position.set(0.55, 1.16, -0.15);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.22, 14),
    mats.lanternGlow
  );
  lampShade.position.set(0.55, 1.38, -0.15);
  const albumBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.08, 0.34),
    mats.warmFabric
  );
  albumBook.position.set(-0.18, 0.94, 0.05);
  albumBook.rotation.y = 0.18;
  deskGroup.add(deskTop, lampBase, lampStem, lampShade, albumBook);
  g.add(deskGroup);

  // Keepsake Cupboard against right wall
  const cupboard = new THREE.Group();
  cupboard.position.set(3.05, 0.18, 0.9);
  const cabinetBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.95, 1.55),
    mats.walnutWood
  );
  cabinetBody.position.y = 0.98;
  cabinetBody.castShadow = true;
  const handle1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    mats.brushedBrass
  );
  handle1.position.set(-0.4, 1.0, -0.18);
  const handle2 = handle1.clone();
  handle2.position.set(-0.4, 1.0, 0.18);
  cupboard.add(cabinetBody, handle1, handle2);
  g.add(cupboard);

  // Entry lantern post
  const entryLantern = createLanternPost(mats, 2.4);
  entryLantern.position.set(4.3, 0, 3.8);
  g.add(entryLantern);

  // Wall colliders (leave front open for walking right inside!)
  colliders.push(
    { type: 'box', cx, cz: cz - 3.25, halfW: 3.9, halfD: 0.45 },
    { type: 'box', cx: cx - 3.65, cz, halfW: 0.45, halfD: 3.4 },
    { type: 'box', cx: cx + 3.65, cz, halfW: 0.45, halfD: 3.4 },
    { type: 'box', cx: cx - 2.35, cz: cz - 1.2, halfW: 0.95, halfD: 1.2 }
  );

  // Proximity targets inside Storybook Cottage
  interactables.push(
    {
      id: 'station_storybook_cottage_desk',
      kind: 'upload_point',
      locationId: 'storybook_cottage',
      title: 'Storybook Cottage Desk',
      promptLine: 'Storybook Cottage — Step into a written story or chat memory',
      primaryAction: { id: 'upload_chat', label: 'Add Story / Chat' },
      secondaryAction: { id: 'open_keepsakes', label: 'Cottage Memories' },
      position: new THREE.Vector3(cx + 1.9, y + 0.18, cz - 1.7),
      radius: 3.1,
      highlightObject: deskGroup,
    },
    {
      id: 'station_storybook_cottage_cupboard',
      kind: 'keepsake_cupboard',
      locationId: 'storybook_cottage',
      title: 'Storybook Keepsake Cupboard',
      promptLine: 'Storybook Cottage — Browse or manage saved cottage memories',
      primaryAction: { id: 'open_keepsakes', label: 'Manage Memories' },
      secondaryAction: { id: 'upload', label: 'Add Memory' },
      position: new THREE.Vector3(cx + 2.6, y + 0.18, cz + 0.9),
      radius: 2.7,
      highlightObject: cupboard,
    }
  );

  return g;
}

/**
 * Central Family House with sunlit stone porch and warm gabled roof.
 */
function buildFamilyHouse(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = 0;
  const cz = 0;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Stone foundation & front porch
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.45, 7.6),
    mats.travertine
  );
  foundation.position.y = 0.22;
  foundation.receiveShadow = true;
  g.add(foundation);

  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(7.8, 4.1, 5.2),
    mats.warmStucco
  );
  mainBody.position.set(0, 2.45, -0.7);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  // Warm recessed door & glowing windows
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 2.4, 0.16),
    mats.walnutWood
  );
  door.position.set(0, 1.65, 1.92);
  const doorArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.72, 0.18, 16, 1, false, 0, Math.PI),
    mats.walnutWood
  );
  doorArch.rotation.z = Math.PI / 2;
  doorArch.rotation.y = Math.PI / 2;
  doorArch.position.set(0, 2.85, 1.92);
  g.add(door, doorArch);

  for (const wx of [-2.35, 2.35]) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 1.35, 0.18),
      mats.walnutWood
    );
    frame.position.set(wx, 2.55, 1.92);
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 1.12, 0.2),
      mats.lanternGlow
    );
    pane.position.set(wx, 2.55, 1.94);
    g.add(frame, pane);
  }

  // Porch pillars & timber beam
  for (const px of [-3.4, -1.35, 1.35, 3.4]) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 3.1, 10),
      mats.cedarWood
    );
    col.position.set(px, 2.0, 3.2);
    col.castShadow = true;
    g.add(col);
  }

  // Pitched terracotta roof + porch awning
  const roofA = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 0.26, 4.4),
    mats.terracotta
  );
  roofA.position.set(0, 5.25, -2.1);
  roofA.rotation.x = -0.44;
  roofA.castShadow = true;

  const roofB = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 0.26, 5.2),
    mats.terracotta
  );
  roofB.position.set(0, 4.95, 1.15);
  roofB.rotation.x = 0.42;
  roofB.castShadow = true;
  g.add(roofA, roofB);

  // Stone chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.2, 0.95),
    mats.travertine
  );
  chimney.position.set(2.5, 5.6, -1.6);
  chimney.castShadow = true;
  g.add(chimney);

  // Porch memory bench
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.48, 0.65),
    mats.cedarWood
  );
  bench.position.set(-2.3, 0.68, 2.5);
  bench.castShadow = true;
  g.add(bench);

  colliders.push({ type: 'box', cx: 0, cz: -0.7, halfW: 4.2, halfD: 2.9 });

  interactables.push({
    id: 'station_family_house_porch',
    kind: 'upload_point',
    locationId: 'central_plaza',
    title: 'Family House Porch',
    promptLine: 'Family House — Add a family memory',
    primaryAction: { id: 'upload', label: 'Upload Memory' },
    secondaryAction: { id: 'open_keepsakes', label: 'View Family Memories' },
    position: new THREE.Vector3(0, y + 0.45, 3.6),
    radius: 3.4,
    highlightObject: door,
  });

  return g;
}

/**
 * Backyard behind Family House: wooden swing frame, stone firepit, warm lanterns.
 */
function buildBackyard(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = 0;
  const cz = -17;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Stone firepit ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.24, 10, 20),
    mats.mossStone
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.22;
  ring.castShadow = true;
  const embers = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.95, 0.2, 14),
    mats.lanternGlow
  );
  embers.position.y = 0.14;
  g.add(ring, embers);

  // Wooden garden swing A-frame
  const swingGroup = new THREE.Group();
  swingGroup.position.set(-4.2, 0, -1.2);
  swingGroup.rotation.y = 0.4;
  const topBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 3.2, 10),
    mats.cedarWood
  );
  topBar.rotation.z = Math.PI / 2;
  topBar.position.y = 2.6;
  topBar.castShadow = true;
  swingGroup.add(topBar);
  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 2.85, 8),
        mats.cedarWood
      );
      leg.position.set(sx, 1.3, sz);
      leg.rotation.x = sz > 0 ? -0.22 : 0.22;
      leg.castShadow = true;
      swingGroup.add(leg);
    }
  }
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.1, 0.55),
    mats.walnutWood
  );
  seat.position.y = 0.72;
  seat.castShadow = true;
  swingGroup.add(seat);
  g.add(swingGroup);

  const lantern = createLanternPost(mats, 2.7);
  lantern.position.set(3.4, 0, 1.6);
  g.add(lantern);

  colliders.push({ type: 'circle', x: cx, z: cz, radius: 1.45 });

  interactables.push({
    id: 'station_backyard_firepit',
    kind: 'upload_point',
    locationId: 'playground_fields',
    title: 'Backyard Firepit',
    promptLine: 'Backyard — Share a backyard memory',
    primaryAction: { id: 'upload', label: 'Upload Memory' },
    position: new THREE.Vector3(cx, y, cz),
    radius: 3.4,
    highlightObject: ring,
  });

  return g;
}

/**
 * Memory Garden: terraced stone fountain + blooming Memory Tree.
 */
function buildMemoryGarden(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = 18;
  const cz = -8;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Circular travertine terrace
  const terrace = new THREE.Mesh(
    new THREE.CylinderGeometry(6.6, 7.0, 0.2, 28),
    mats.travertine
  );
  terrace.position.y = 0.08;
  terrace.receiveShadow = true;
  g.add(terrace);

  // Blooming Memory Tree (organic multi-part trunk + 5 layered blossom canopies)
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.55, 3.6, 12),
    mats.walnutWood
  );
  trunk.position.y = 1.8;
  trunk.castShadow = true;
  tree.add(trunk);

  const canopyOffsets: Array<[number, number, number, number]> = [
    [0, 4.1, 0, 1.9],
    [-1.25, 3.6, 0.75, 1.35],
    [1.3, 3.55, 0.55, 1.4],
    [0.2, 3.7, -1.25, 1.45],
    [-0.7, 4.65, -0.45, 1.25],
  ];
  for (const [ox, oy, oz, rad] of canopyOffsets) {
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(rad, 1),
      mats.blossomCanopy
    );
    puff.position.set(ox, oy, oz);
    puff.scale.y = 0.76;
    puff.castShadow = true;
    tree.add(puff);
  }
  // Warm hanging lanterns in the Memory Tree
  for (const [lx, ly, lz] of [
    [-1.4, 2.75, 1.0],
    [1.35, 2.7, 0.9],
    [0, 2.85, -1.4],
  ]) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      mats.lanternGlow
    );
    bulb.position.set(lx, ly, lz);
    tree.add(bulb);
  }
  g.add(tree);

  // Stone garden archways
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 2.4, 10),
      mats.travertine
    );
    pillar.position.set(Math.cos(angle) * 5.8, 1.25, Math.sin(angle) * 5.8);
    pillar.castShadow = true;
    g.add(pillar);
  }

  colliders.push({ type: 'circle', x: cx, z: cz, radius: 0.85 });

  interactables.push({
    id: 'station_memory_garden_tree',
    kind: 'memory_garden_tree',
    locationId: 'sound_garden',
    title: 'Memory Tree',
    promptLine: 'Memory Garden — Plant a memory',
    primaryAction: { id: 'upload', label: 'Plant a Memory' },
    secondaryAction: { id: 'open_keepsakes', label: 'Browse Garden' },
    position: new THREE.Vector3(cx, y + 0.2, cz),
    radius: 3.6,
    highlightObject: tree,
  });

  return g;
}

/**
 * Treehouse: ancient oak with walkable wooden ramp leading to an elevated cedar lookout deck.
 */
function buildTreehouse(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = 25;
  const cz = -24;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Ancient oak trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 1.25, 7.6, 14),
    mats.walnutWood
  );
  trunk.position.set(0, 3.8, -0.8);
  trunk.castShadow = true;
  g.add(trunk);

  // Lush high oak canopy
  const canopyParts: Array<[number, number, number, number]> = [
    [0, 8.2, -0.6, 3.6],
    [-2.4, 7.2, 0.4, 2.4],
    [2.5, 7.4, -0.5, 2.5],
    [0.2, 7.5, -2.9, 2.4],
  ];
  for (const [ox, oy, oz, rad] of canopyParts) {
    const c = new THREE.Mesh(
      new THREE.IcosahedronGeometry(rad, 1),
      mats.foliageOak
    );
    c.position.set(ox, oy, oz);
    c.scale.y = 0.72;
    c.castShadow = true;
    g.add(c);
  }

  // Elevated cedar deck platform at y = +2.45
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(3.85, 3.85, 0.26, 12),
    mats.cedarWood
  );
  deck.position.y = 2.35;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Support stilts
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6 + 0.4;
    const stilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 2.5, 8),
      mats.walnutWood
    );
    stilt.position.set(Math.cos(a) * 3.1, 1.2, Math.sin(a) * 3.1);
    stilt.castShadow = true;
    g.add(stilt);
  }

  // Walkable wooden ramp on south side (from z = +7.8 to z = +3.0)
  const rampLen = 5.4;
  const ramp = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.2, rampLen),
    mats.cedarWood
  );
  ramp.position.set(0, 1.22, 5.4);
  ramp.rotation.x = Math.atan2(2.45, 4.8);
  ramp.castShadow = true;
  ramp.receiveShadow = true;
  g.add(ramp);

  // Cozy treehouse cabin shelter on north side of deck
  const shelter = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.2, 2.0),
    mats.cedarWood
  );
  shelter.position.set(0, 3.55, -1.8);
  shelter.castShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 1.35, 4),
    mats.terracotta
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 5.3, -1.8);
  roof.castShadow = true;
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    mats.lanternGlow
  );
  lantern.position.set(1.2, 4.2, -0.7);
  g.add(shelter, roof, lantern);

  colliders.push({ type: 'circle', x: cx, z: cz - 0.8, radius: 1.15 });

  interactables.push({
    id: 'station_treehouse_lookout',
    kind: 'upload_point',
    locationId: 'treehouse',
    title: 'Treehouse Lookout',
    promptLine: 'Treehouse — Keep a childhood or adventure memory',
    primaryAction: { id: 'upload', label: 'Upload Memory' },
    position: new THREE.Vector3(cx, y + 2.45, cz + 1.1),
    radius: 3.1,
    highlightObject: deck,
  });

  return g;
}

/**
 * Study Pavilion: walnut shelves, reading desk, and Memory Book lectern.
 */
function buildStudy(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = -20;
  const cz = -9;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.22, 6.2),
    mats.travertine
  );
  floor.position.y = 0.11;
  floor.receiveShadow = true;
  g.add(floor);

  for (const [px, pz] of [
    [-3.0, -2.7],
    [3.0, -2.7],
    [-3.0, 2.7],
    [3.0, 2.7],
  ]) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 3.4, 12),
      mats.travertine
    );
    col.position.set(px, 1.85, pz);
    col.castShadow = true;
    g.add(col);
  }

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.28, 7.0),
    mats.walnutWood
  );
  roof.position.y = 3.65;
  roof.castShadow = true;
  g.add(roof);

  // Bookshelf along back
  const shelf = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.6, 0.55),
    mats.walnutWood
  );
  shelf.position.set(0, 1.5, -2.45);
  shelf.castShadow = true;
  g.add(shelf);

  // Memory Book Lectern in center
  const lectern = new THREE.Group();
  lectern.position.set(0, 0.22, 0.1);
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.28, 1.1, 10),
    mats.walnutWood
  );
  stand.position.y = 0.55;
  stand.castShadow = true;
  const slope = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.08, 0.65),
    mats.cedarWood
  );
  slope.position.y = 1.12;
  slope.rotation.x = 0.26;
  const openBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.09, 0.48),
    mats.creamPlaster
  );
  openBook.position.set(0, 1.19, 0.02);
  openBook.rotation.x = 0.26;
  lectern.add(stand, slope, openBook);
  g.add(lectern);

  colliders.push(
    { type: 'box', cx, cz: cz - 2.45, halfW: 2.3, halfD: 0.4 },
    { type: 'circle', x: cx, z: cz + 0.1, radius: 0.6 }
  );

  interactables.push({
    id: 'station_study_memory_book',
    kind: 'memory_book',
    locationId: 'school_lane',
    title: 'Memory Book',
    promptLine: 'Study Memory Book — Read or write a story',
    primaryAction: { id: 'read_written', label: 'Read Memories' },
    secondaryAction: { id: 'write_note', label: 'Add a Note' },
    position: new THREE.Vector3(cx, y + 0.22, cz + 0.35),
    radius: 3.1,
    highlightObject: lectern,
  });

  return g;
}

// Keepsake Gallery, Sound Sanctuary (Radio Corner), and Outdoor Memory Cinema
// are now full-scale walk-in architectural spaces built in ./immersiveSpaces.ts.

/**
 * Childhood Village: cluster of warm stone cottages, cobblestone plaza, and stone well.
 */
function buildChildhoodVillage(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = -34;
  const cz = -18;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Village cobblestone square
  const square = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 7.2, 0.16, 20),
    mats.stonePath
  );
  square.position.y = 0.08;
  square.receiveShadow = true;
  g.add(square);

  // Two cozy village cottages framing the plaza
  const cottageSpecs: Array<{ x: number; z: number; rot: number }> = [
    { x: -5.2, z: -3.2, rot: 0.55 },
    { x: 4.8, z: -4.2, rot: -0.65 },
  ];
  for (const spec of cottageSpecs) {
    const cottage = new THREE.Group();
    cottage.position.set(spec.x, 0, spec.z);
    cottage.rotation.y = spec.rot;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 2.8, 3.4),
      mats.warmStucco
    );
    body.position.y = 1.4;
    body.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.2, 1.8, 4),
      mats.terracotta
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.65;
    roof.castShadow = true;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.65, 0.14),
      mats.walnutWood
    );
    door.position.set(0, 0.82, 1.72);
    const windowGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.7, 0.14),
      mats.lanternGlow
    );
    windowGlow.position.set(1.2, 1.6, 1.72);
    cottage.add(body, roof, door, windowGlow);
    g.add(cottage);

    colliders.push({
      type: 'circle',
      x: cx + spec.x,
      z: cz + spec.z,
      radius: 2.6,
    });
  }

  // Central stone village well
  const well = new THREE.Group();
  const wellBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.25, 0.95, 16),
    mats.mossStone
  );
  wellBase.position.y = 0.48;
  wellBase.castShadow = true;
  const wellWater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.88, 0.08, 14),
    mats.water
  );
  wellWater.position.y = 0.75;
  const postL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.09, 1.8, 8),
    mats.walnutWood
  );
  postL.position.set(-0.92, 1.45, 0);
  const postR = postL.clone();
  postR.position.x = 0.92;
  const wellRoof = new THREE.Mesh(
    new THREE.ConeGeometry(1.45, 0.85, 4),
    mats.terracotta
  );
  wellRoof.rotation.y = Math.PI / 4;
  wellRoof.position.y = 2.65;
  wellRoof.castShadow = true;
  well.add(wellBase, wellWater, postL, postR, wellRoof);
  g.add(well);

  colliders.push({ type: 'circle', x: cx, z: cz, radius: 1.35 });

  interactables.push({
    id: 'station_childhood_village_well',
    kind: 'upload_point',
    locationId: 'storybook_cottage',
    title: 'Village Square Well',
    promptLine: 'Childhood Village — Add a hometown memory',
    primaryAction: { id: 'upload', label: 'Upload Memory' },
    position: new THREE.Vector3(cx, y + 0.16, cz),
    radius: 3.3,
    highlightObject: well,
  });

  return g;
}

/**
 * Friends Park: oak grove, timber picnic table, lantern posts.
 */
function buildFriendsPark(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = 34;
  const cz = 6;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  // Wooden picnic table (composite 5 parts)
  const table = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.12, 1.1),
    mats.cedarWood
  );
  top.position.y = 0.82;
  top.castShadow = true;
  const benchA = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.1, 0.42),
    mats.cedarWood
  );
  benchA.position.set(0, 0.46, 0.92);
  benchA.castShadow = true;
  const benchB = benchA.clone();
  benchB.position.z = -0.92;
  const legA = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.82, 1.85),
    mats.walnutWood
  );
  legA.position.set(-0.92, 0.41, 0);
  const legB = legA.clone();
  legB.position.x = 0.92;
  table.add(top, benchA, benchB, legA, legB);
  g.add(table);

  const lantern = createLanternPost(mats, 2.8);
  lantern.position.set(2.8, 0, -2.0);
  g.add(lantern);

  colliders.push({ type: 'box', cx, cz, halfW: 1.4, halfD: 1.15 });

  interactables.push({
    id: 'station_friends_park_table',
    kind: 'upload_point',
    locationId: 'adventure_zones',
    title: 'Friends Park Table',
    promptLine: 'Friends Park — Add a memory with friends',
    primaryAction: { id: 'upload', label: 'Upload Memory' },
    position: new THREE.Vector3(cx, y, cz),
    radius: 3.3,
    highlightObject: table,
  });

  return g;
}

/**
 * Travel Beach: wooden pier extending over water, curved palm trees, beach umbrella, driftwood bench.
 */
function buildTravelBeach(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = 26;
  const cz = 32;
  const g = new THREE.Group();

  // Wooden pier extending from shore out over turquoise sea
  const pierGroup = new THREE.Group();
  pierGroup.position.set(30.5, 0.55, 37);
  pierGroup.rotation.y = Math.atan2(0.55, 0.835);

  const deckLen = 14.5;
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.18, deckLen),
    mats.cedarWood
  );
  deck.position.set(0, -0.09, 5.2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  pierGroup.add(deck);

  for (let z = -1; z <= 12; z += 3.2) {
    for (const px of [-1.4, 1.4]) {
      const piling = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 2.5, 10),
        mats.walnutWood
      );
      piling.position.set(px, -0.8, z);
      piling.castShadow = true;
      pierGroup.add(piling);
    }
  }
  const pierLantern = createLanternPost(mats, 2.2);
  pierLantern.position.set(-1.35, 0, 11.4);
  pierGroup.add(pierLantern);
  g.add(pierGroup);

  // Palm trees along the beach cove
  const palmSpots: Array<[number, number, number]> = [
    [20, 31, 0.3],
    [33, 27, -0.5],
    [23, 36, 0.9],
  ];
  for (const [px, pz, rot] of palmSpots) {
    const py = groundHeightAt(px, pz);
    const palm = createPalmTree(mats);
    palm.position.set(px, py, pz);
    palm.rotation.y = rot;
    g.add(palm);
    colliders.push({ type: 'circle', x: px, z: pz, radius: 0.45 });
  }

  // Beach shade umbrella & driftwood bench
  const by = groundHeightAt(cx - 2, cz - 1);
  const umbrella = new THREE.Group();
  umbrella.position.set(cx - 2.4, by, cz - 1.2);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 2.7, 8),
    mats.cedarWood
  );
  pole.position.y = 1.35;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 0.65, 10),
    mats.warmFabric
  );
  canopy.position.y = 2.65;
  canopy.castShadow = true;
  umbrella.add(pole, canopy);
  g.add(umbrella);

  interactables.push({
    id: 'station_travel_beach_pier',
    kind: 'travel_pier',
    locationId: 'lakeside_pier',
    title: 'Travel Beach Pier',
    promptLine: 'Travel Beach — Save a vacation or journey memory',
    primaryAction: { id: 'upload', label: 'Upload Travel Memory' },
    secondaryAction: { id: 'open_keepsakes', label: 'Browse Travel Memories' },
    position: new THREE.Vector3(33.2, walkableHeightAt(33.2, 41.2), 41.2),
    radius: 3.8,
    highlightObject: pierLantern,
  });

  return g;
}

export function createPalmTree(mats: IslandMaterialLibrary): THREE.Group {
  const palm = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 1.8, 0.12),
    new THREE.Vector3(0.75, 3.6, 0.25),
    new THREE.Vector3(1.15, 5.1, 0.35),
  ]);
  const trunk = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 12, 0.2, 8, false),
    mats.cedarWood
  );
  trunk.castShadow = true;
  palm.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(1.15, 5.05, 0.35);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const frond = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 2.4, 5),
      mats.foliageOak
    );
    frond.rotation.z = -1.25;
    frond.rotation.y = a;
    frond.position.set(Math.cos(a) * 1.0, -0.15, Math.sin(a) * 1.0);
    frond.scale.set(0.7, 1, 0.22);
    frond.castShadow = true;
    crown.add(frond);
  }
  palm.add(crown);
  return palm;
}

// Living Archive (memory_archive) is built as a full-scale walk-in library conservatory in ./immersiveSpaces.ts.

/**
 * Unsorted Memories Gazebo: serene stone arrival gazebo near the harbor.
 */
function buildUnsortedGazebo(
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[],
  interactables: InteractableTarget[]
): THREE.Group {
  const cx = -14;
  const cz = 30;
  const y = groundHeightAt(cx, cz);
  const g = new THREE.Group();
  g.position.set(cx, y, cz);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.22, 12),
    mats.travertine
  );
  floor.position.y = 0.11;
  floor.receiveShadow = true;
  g.add(floor);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 2.9, 10),
      mats.cedarWood
    );
    p.position.set(Math.cos(a) * 3.2, 1.55, Math.sin(a) * 3.2);
    p.castShadow = true;
    g.add(p);
  }

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4.2, 1.5, 6),
    mats.terracotta
  );
  roof.position.y = 3.7;
  roof.castShadow = true;
  g.add(roof);

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    mats.lanternGlow
  );
  lantern.position.y = 2.8;
  g.add(lantern);

  colliders.push({ type: 'circle', x: cx, z: cz, radius: 0.4 });

  interactables.push({
    id: 'station_unsorted_gazebo',
    kind: 'upload_point',
    locationId: 'upload_station',
    title: 'Harbor Arrival Gazebo',
    promptLine: 'Unsorted Memories — Drop a memory here to organize later',
    primaryAction: { id: 'upload', label: 'Upload Memory' },
    secondaryAction: { id: 'open_keepsakes', label: 'Review Unsorted' },
    position: new THREE.Vector3(cx, y + 0.22, cz),
    radius: 3.3,
    highlightObject: floor,
  });

  return g;
}

/**
 * Builds all 14 connected architectural landmarks & static interactive points.
 */
export function buildAllIslandLandmarks(
  scene: THREE.Scene,
  mats: IslandMaterialLibrary
): {
  group: THREE.Group;
  colliders: WorldCollider[];
  interactables: InteractableTarget[];
  immersiveHandles: ImmersiveSpaceHandles;
  parkAnimations: ParkAnimationHandles;
} {
  const group = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const interactables: InteractableTarget[] = [];

  // Core full-scale walk-in architecture (Memory Worlds Pavilion, Memory Cinema, Sound Garden)
  const galleryGroup = buildWalkInMemoryGallery(mats, colliders, interactables);
  const cinema = buildWalkInOutdoorCinema(mats, colliders, interactables);
  const sanctuary = buildWalkInSoundSanctuary(mats, colliders, interactables);

  // Childhood-themed Park Architecture (Entrance Gate, Central Plaza, Upload Station,
  // School Lane, Playground Fields, Memory Train & circular track, Adventure Zones, Lakeside Pier)
  const parkBuilt = buildChildhoodParkLandmarks(mats, colliders, interactables);

  // Dummy placeholder mesh for archiveHalo compatibility
  const archiveHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.12, 8),
    mats.brushedBrass
  );
  archiveHalo.visible = false;
  group.add(archiveHalo);

  group.add(
    parkBuilt.group,
    buildChildhoodRoom(mats, colliders, interactables),
    buildTreehouse(mats, colliders, interactables),
    galleryGroup,
    sanctuary.group,
    cinema.group
  );

  // Warm park lanterns along secondary garden junctions
  const lanternCoords: Array<[number, number]> = [
    [-8, 12],
    [10, 8],
    [11, -5],
    [-12, -5],
    [-8, -22],
    [17, 23],
    [-21, 14],
    [22, -13],
  ];
  for (const [lx, lz] of lanternCoords) {
    const post = createLanternPost(mats, 2.55);
    post.position.set(lx, groundHeightAt(lx, lz), lz);
    group.add(post);
  }

  scene.add(group);

  // Batch static scenery (not animated parts) to cut draw calls. Animated handles are protected.
  const anim = parkBuilt.animations;
  mergeStaticMeshes(
    group,
    [
      anim.carousel,
      anim.swingPivot,
      anim.fountainSpray,
      anim.rowboat,
      anim.trainGroup,
      ...anim.trainWheels,
      ...cinema.reels,
      sanctuary.turntable,
      ...sanctuary.reeds,
      archiveHalo,
    ],
    [cinema.screenMat, ...anim.ownedMaterials]
  );

  const immersiveHandles: ImmersiveSpaceHandles = {
    cinemaScreenMat: cinema.screenMat,
    cinemaScreenWorldPos: cinema.screenWorldPos,
    cinemaReels: cinema.reels,
    sanctuaryWorldPos: sanctuary.sanctuaryWorldPos,
    sanctuaryTurntable: sanctuary.turntable,
    sanctuaryReeds: sanctuary.reeds,
    archiveHalo,
    ownedMaterials: [cinema.screenMat, ...parkBuilt.animations.ownedMaterials],
  };

  return {
    group,
    colliders,
    interactables,
    immersiveHandles,
    parkAnimations: parkBuilt.animations,
  };
}

/**
 * Populates instanced organic pine groves, oak trees, and coastal boulders
 * framing the park perimeter and quiet clearings without obstructing paths,
 * the Entrance Gate sightline, or the Memory Train loop.
 */
export function buildInstancedNature(
  scene: THREE.Scene,
  mats: IslandMaterialLibrary,
  colliders: WorldCollider[]
): THREE.Group {
  const group = new THREE.Group();

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const occupiedZones: Array<[number, number, number]> = [
    [0, 44.5, 11.5], // Entrance Gate & Entry Plaza
    [0, 6, 13.5], // Central Plaza Clock-Fountain
    [11, 22, 8.2], // Upload Station
    [-12, 27, 8.5], // Memory Train Depot
    [-16, 16, 8.2], // Storybook Cottage
    [0, -19, 10.5], // Playground Fields
    [25, -24, 9.2], // Treehouse of Memories
    [-22, -8, 9.2], // School Lane
    [-28, 4, 13.4], // Memory Worlds Pavilion
    [18, 11, 10.6], // Sound Garden
    [-16, -28, 13.2], // Memory Cinema
    [35, -6, 10.5], // Adventure Zones
    [26.5, 2.5, 6.2], // Adventure Zones Timber Bridge
    [27, 31, 13.5], // Lakeside Pier
    // Expansion terraces kept clear for 13m-radius stylized Memory Worlds
    [47, 22, 15.2],
    [46, -18, 15.2],
    [-46, 16, 15.2],
    [-44, -34, 15.2],
    [9, -43, 15.2],
    [-30, 39, 15.2],
  ];

  const isClear = (x: number, z: number): boolean => {
    const h = groundHeightAt(x, z);
    if (h < 0.45) return false;
    // Keep grand Entry Avenue from Entrance Gate -> Central Plaza wide open
    if (Math.abs(x) < 7.5 && z > 4 && z < 49) return false;
    // Keep scenic Memory Train track loop (radius 37.2m) completely clear
    if (Math.abs(Math.hypot(x, z) - 37.2) < 3.4) return false;
    for (const [ox, oz, r] of occupiedZones) {
      if (Math.hypot(x - ox, z - oz) < r) return false;
    }
    return true;
  };

  const treeSpots: Array<{ x: number; y: number; z: number; scale: number; isPine: boolean }> = [];
  for (let i = 0; i < 240; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 14 + rand() * 38;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (!isClear(x, z)) continue;
    if (treeSpots.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
    const y = groundHeightAt(x, z);
    treeSpots.push({
      x,
      y,
      z,
      scale: 0.85 + rand() * 0.35,
      isPine: z < -8 || rand() > 0.45,
    });
    if (treeSpots.length >= 96) break;
  }

  const pines = treeSpots.filter((t) => t.isPine);
  const oaks = treeSpots.filter((t) => !t.isPine);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // Instanced Pines (trunk + 2 layered tiered cones)
  if (pines.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.8, 7);
    const tier1Geo = new THREE.ConeGeometry(1.35, 2.7, 8);
    const tier2Geo = new THREE.ConeGeometry(0.95, 2.2, 8);

    const trunks = new THREE.InstancedMesh(trunkGeo, mats.walnutWood, pines.length);
    const t1 = new THREE.InstancedMesh(tier1Geo, mats.foliagePine, pines.length);
    const t2 = new THREE.InstancedMesh(tier2Geo, mats.foliagePine, pines.length);
    trunks.castShadow = true;
    t1.castShadow = true;
    t2.castShadow = true;

    pines.forEach((p, idx) => {
      const rot = rand() * Math.PI * 2;
      dummy.position.set(p.x, p.y + 0.9 * p.scale, p.z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 2.5 * p.scale, p.z);
      dummy.updateMatrix();
      t1.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 4.05 * p.scale, p.z);
      dummy.updateMatrix();
      t2.setMatrixAt(idx, dummy.matrix);

      tint.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.24, 0.33 + (rand() - 0.5) * 0.06);
      t1.setColorAt(idx, tint);
      t2.setColorAt(idx, tint);

      colliders.push({ type: 'circle', x: p.x, z: p.z, radius: 0.45 * p.scale });
    });

    [trunks, t1, t2].forEach((im) => {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    });
  }

  // Instanced Broadleaf Oaks (trunk + double rounded foliage crown)
  if (oaks.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.2, 8);
    const crownGeo = new THREE.IcosahedronGeometry(1.55, 1);

    const trunks = new THREE.InstancedMesh(trunkGeo, mats.walnutWood, oaks.length);
    const crowns = new THREE.InstancedMesh(crownGeo, mats.foliageOak, oaks.length);
    trunks.castShadow = true;
    crowns.castShadow = true;

    oaks.forEach((o, idx) => {
      dummy.position.set(o.x, o.y + 1.05 * o.scale, o.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(o.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(o.x, o.y + 3.05 * o.scale, o.z);
      dummy.scale.set(o.scale * 1.15, o.scale * 0.84, o.scale * 1.1);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx, dummy.matrix);

      tint.setHSL(0.25 + (rand() - 0.5) * 0.05, 0.28, 0.4 + (rand() - 0.5) * 0.06);
      crowns.setColorAt(idx, tint);

      colliders.push({ type: 'circle', x: o.x, z: o.z, radius: 0.5 * o.scale });
    });

    [trunks, crowns].forEach((im) => {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      group.add(im);
    });
  }

  // Coastal & hillside moss boulders
  const rockCount = 54;
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rocks = new THREE.InstancedMesh(rockGeo, mats.mossStone, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;

  let placedRocks = 0;
  for (let i = 0; i < 160 && placedRocks < rockCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 44 + rand() * 14;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    // Keep sandy beach cove clear
    if (Math.hypot(x - 28, z - 34) < 16) continue;
    const y = groundHeightAt(x, z);
    if (y < -1.1) continue;
    const sx = 0.9 + rand() * 1.6;
    const sy = 0.65 + rand() * 1.1;
    const sz = 0.9 + rand() * 1.5;
    dummy.position.set(x, y + sy * 0.25, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    tint.setHSL(0.11, 0.06, 0.52 + (rand() - 0.5) * 0.1);
    rocks.setColorAt(placedRocks, tint);
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  scene.add(group);
  return group;
}
