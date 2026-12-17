// The hardware inside a module, modelled closely enough to look at from a hand's length: a bar handle on its two
// posts, a mushroom knob, the handleless (Gola) channels in section, a concealed soft-close hinge (cup, arm, damper,
// mounting plate) and a three-part telescopic drawer runner. Sizes are the catalogue's (DRILL_RULES: a 35 mm cup
// 22.5 mm in from the door's edge, its plate 37 mm back from the carcass front) and typical makers' (an arm about
// 50 mm, a channel 45 mm high and 12.7 mm thick). Metres, as the scene is.

import * as THREE from 'three';

const mm = (v: number) => v / 1000;

/** brushed stainless steel (handles), nickel-plated steel (hinges), zinc-plated steel (runners), anodised aluminium (profiles) */
export const METALS = {
  stainless: () => new THREE.MeshPhysicalMaterial({ color: 0x9da3a9, metalness: 1, roughness: 0.3, anisotropy: 0.7, envMapIntensity: 1 }),
  nickel: () => new THREE.MeshPhysicalMaterial({ color: 0xa9adb3, metalness: 1, roughness: 0.22, envMapIntensity: 1 }),
  zinc: () => new THREE.MeshPhysicalMaterial({ color: 0xa3aab1, metalness: 0.9, roughness: 0.32, envMapIntensity: 1 }),
  plastic: () => new THREE.MeshStandardMaterial({ color: 0x3b3e43, roughness: 0.55, metalness: 0 }),
  anodised: (hex: string) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(hex), metalness: 0.85, roughness: 0.32, clearcoat: 0.3, envMapIntensity: 1.1 }),
};

const shadowed = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

/** A bar handle: a round bar on two posts, `len` mm between hole centres, standing `stand` mm off the face it is on.
 *  Its origin is the middle of the face it is screwed to; the bar runs along y (rotate it for a horizontal handle). */
export function barHandle(len: number, stand = 25): THREE.Group {
  const g = new THREE.Group(), steel = METALS.stainless(), r = 6;
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(mm(r), mm(len + 24 - 2 * r), 8, 24), steel);
  bar.position.z = mm(stand - r);
  g.add(bar);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(mm(4.5), mm(5), mm(stand - r), 20), steel);
    post.rotation.x = Math.PI / 2; post.position.set(0, mm((s * len) / 2), mm((stand - r) / 2));
    g.add(post);
  }
  return shadowed(g);
}

/** A mushroom knob, 30 mm across, 28 mm proud of the face; origin at the face. */
export function knob(): THREE.Group {
  const pts = [[0, 0], [9, 0], [9, 1.5], [5.5, 4], [5, 14], [9, 18], [14.5, 21], [15, 24], [13, 27.5], [6, 28.5], [0, 28.6]].map(([x, y]) => new THREE.Vector2(mm(x), mm(y)));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), METALS.stainless());
  m.rotation.x = Math.PI / 2;
  const g = new THREE.Group(); g.add(m);
  return shadowed(g);
}

/** A handleless channel in section, run along x for `length` mm. 'L': the top channel under the counter (a back
 *  web, a top lip over the doors, a small return at the bottom); 'C': the mid channel between drawers (open to the
 *  front). Origin at the section's back-bottom corner, the run from x = 0. */
export function golaProfile(kind: 'L' | 'C', length: number, h: number, d: number, hex: string): THREE.Mesh {
  const t = 1.8, s = new THREE.Shape();
  // the section in (z, y), mm, drawn round its outline
  const pts: [number, number][] = kind === 'L'
    ? [[0, 0], [14, 0], [14, t], [t, t], [t, h - t - 6], [6, h - t], [d, h - t], [d, h], [0, h]]
    : [[0, 0], [d * 0.62, 0], [d * 0.62, t], [t, t], [t, h - t], [d * 0.62, h - t], [d * 0.62, h], [0, h]];
  s.moveTo(mm(pts[0][0]), mm(pts[0][1]));
  for (const [z, y] of pts.slice(1)) s.lineTo(mm(z), mm(y));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: mm(length), bevelEnabled: false, steps: 1 });
  geo.rotateY(-Math.PI / 2); geo.translate(mm(length), 0, 0);
  return shadowed(new THREE.Mesh(geo, METALS.anodised(hex)));
}

/**
 * A concealed soft-close hinge in three pieces, so a door can swing on it:
 * - `cup`: in the door, origin at the cup's centre on the door's back face (the cup sinks 12 mm into the door);
 * - `plate`: the mounting plate on the carcass side's inner face, origin where it meets the face;
 * - `arm`: from the plate to the cup, stretched each frame between their anchors (`setArm`).
 * `side` +1 when the door's hinge edge is on the left (the arm runs into the cabinet towards +x), -1 on the right.
 */
export function concealedHinge(side: 1 | -1) {
  const nickel = METALS.nickel(), dark = METALS.plastic();
  const cup = new THREE.Group();
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(mm(23.5), mm(23.5), mm(1.6), 40), nickel);
  flange.rotation.x = Math.PI / 2; flange.position.z = -mm(0.8);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(mm(17.5), mm(16.5), mm(12), 32, 1, true), nickel);
  body.rotation.x = Math.PI / 2; body.position.z = mm(6);
  const boss = new THREE.Mesh(new THREE.BoxGeometry(mm(16), mm(14), mm(9)), nickel);
  boss.position.set(mm(side * 4), 0, -mm(5.5));
  for (const sy of [-1, 1]) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(mm(3.4), mm(3.4), mm(1.2), 16), dark);
    screw.rotation.x = Math.PI / 2; screw.position.set(mm(side * -12), mm(sy * 15), -mm(1.8));
    cup.add(screw);
  }
  cup.add(flange, body, boss);
  // the arm's anchor on the cup: the hinge's knuckle, inside the cabinet behind the door
  const cupAnchor = new THREE.Object3D(); cupAnchor.position.set(mm(side * 8), 0, -mm(9)); cup.add(cupAnchor);

  const plate = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(mm(10), mm(44), mm(52)), nickel);
  base.position.set(mm(side * 5), 0, 0);
  for (const sz of [-1, 1]) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(mm(3.6), mm(3.6), mm(1.4), 16), dark);
    screw.rotation.z = Math.PI / 2; screw.position.set(mm(side * 10.6), mm(sz * 12), mm(sz * 8));
    plate.add(screw);
  }
  plate.add(base);
  // the arm clips onto the plate's front end
  const plateAnchor = new THREE.Object3D(); plateAnchor.position.set(mm(side * 9), 0, mm(18)); plate.add(plateAnchor);

  const arm = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(mm(12), mm(15), 1), nickel);   // length set by setArm (scaled on z)
  const damper = new THREE.Mesh(new THREE.CylinderGeometry(mm(5), mm(5), 1, 18), dark);
  damper.rotation.x = Math.PI / 2;
  arm.add(bar, damper);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3();
  /** stretch the arm between the plate's anchor and the cup's, in the arm's parent's space */
  const setArm = () => {
    plateAnchor.getWorldPosition(a); cupAnchor.getWorldPosition(b);
    if (arm.parent) { arm.parent.worldToLocal(a); arm.parent.worldToLocal(b); }
    const len = a.distanceTo(b);
    mid.addVectors(a, b).multiplyScalar(0.5);
    arm.position.copy(mid); arm.lookAt(arm.parent ? arm.parent.localToWorld(b.clone()) : b);
    bar.scale.z = Math.max(len, mm(8));
    damper.scale.y = Math.max(len * 0.45, mm(6)); damper.position.set(mm(side * 7), mm(2), 0);
  };
  return { cup: shadowed(cup), plate: shadowed(plate), arm: shadowed(arm), setArm };
}

/** A three-part telescopic runner `len` mm long: the cabinet member, the middle and the drawer member. `open(s)` slides
 *  the drawer member s metres out and the middle half as far. Origin at the cabinet member's back-bottom, on the
 *  carcass side's inner face; `side` +1 for the left side (it stands towards +x), -1 for the right. */
export function telescopicRunner(len: number, side: 1 | -1) {
  const zinc = METALS.zinc(), g = new THREE.Group();
  const member = (w: number, h: number, x: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(mm(w), mm(h), mm(len)), zinc); m.position.set(mm(side * x), mm(22.5), mm(len / 2)); return m; };
  const outer = member(4.2, 45, 2.1), middle = member(3.6, 38, 6.3), inner = member(3.6, 31, 10.2);
  // the ball cages: a row of bright beads along the middle member, top and bottom
  const beads = new THREE.Group();
  const ball = new THREE.SphereGeometry(mm(2), 10, 8), steel = METALS.nickel();
  for (let i = 0; i < 8; i++) for (const y of [mm(4.5), mm(40.5)]) { const b = new THREE.Mesh(ball, steel); b.position.set(mm(side * 4.4), y, mm(30 + i * 16)); beads.add(b); }
  g.add(outer, middle, inner, beads);
  const open = (s: number) => { middle.position.z = mm(len / 2) + s / 2; inner.position.z = mm(len / 2) + s; beads.position.z = s / 2; };
  return { group: shadowed(g), open };
}
