// Builds a dollhouse (walls cut for every door and window, floors, room names) from a
// traced SpaceCraft plan exported by scripts/spacecraft-plans.mjs. Pure: plan in, three.js
// group out, in feet (x right, z = plan y, y up). Loaded only when someone opens a 3D view.
import type * as T from 'three';

type Room = { label: string; rtype: string; group: string | null; x: number; y: number; w: number; h: number };
type Opening = { room: number; side: 'T' | 'B' | 'L' | 'R'; off: number; w: number; kind: 'door' | 'slider' | 'passage' | 'open' | 'window'; dh?: number; sill?: number; head?: number; main?: boolean; assumed?: boolean };
export type PlanGeometry = { units: 'ft'; bounds: { x0: number; y0: number; x1: number; y1: number }; rooms: Room[]; openings: Opening[] };
export type Wall = { obj: T.Object3D; nx: number; nz: number; px: number; pz: number };

const H = 9; // wall height
const PARAPET = 3.3; // balcony wall
const THICK = 0.3; // each room's half of a wall, set inside the room
const FLOOR: Record<string, number> = {
  bed: 0xd9bb93, dress: 0xd9bb93, study: 0xd9bb93, living: 0xe8d7b9, room: 0xe8d7b9, pooja: 0xf0dcc0,
  kitchen: 0xd2d6d9, toilet: 0xdbe6ea, stoilet: 0xdbe6ea, balcony: 0xc9906c,
  utility: 0xd8d3c9, service: 0xd8d3c9, store: 0xd8d3c9, passage: 0xebe1d1, vestibule: 0xebe1d1,
};

export function buildDollhouse(THREE: typeof T, plan: PlanGeometry) {
  const { x0, y0, x1, y1 } = plan.bounds;
  const cx = (x0 + x1) / 2, cz = (y0 + y1) / 2;
  const size = Math.max(x1 - x0, y1 - y0);
  const root = new THREE.Group();
  const walls: Wall[] = [];

  const mat = {
    wall: new THREE.MeshStandardMaterial({ color: 0xf5f2ec, roughness: 0.92 }),
    parapet: new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fcbe6, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.38, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ color: 0x8a9099, roughness: 0.6 }),
    door: new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.7 }),
    main: new THREE.MeshStandardMaterial({ color: 0x284180, roughness: 0.6 }),
    ground: new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 1 }),
  };
  const floors = new Map<number, T.Material>();
  const floorMat = (c: number) => floors.get(c) ?? (floors.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })), floors.get(c)!);

  // A box along one room side: [a, b] along the side, [y0, y1] up, inset into the room.
  const boxOn = (g: T.Group, room: Room, side: Opening['side'], a: number, b: number, ya: number, yb: number, m: T.Material, depth = THICK, inset = 0) => {
    if (b - a < 0.02 || yb - ya < 0.02) return;
    const horiz = side === 'T' || side === 'B';
    const len = b - a, h = yb - ya;
    const geo = new THREE.BoxGeometry(horiz ? len : depth, h, horiz ? depth : len);
    const mesh = new THREE.Mesh(geo, m);
    const mid = a + len / 2;
    const d = inset + depth / 2; // distance from the edge line into the room
    let px: number, pz: number;
    if (side === 'T') { px = room.x + mid; pz = room.y + d; }
    else if (side === 'B') { px = room.x + mid; pz = room.y + room.h - d; }
    else if (side === 'L') { px = room.x + d; pz = room.y + mid; }
    else { px = room.x + room.w - d; pz = room.y + mid; }
    mesh.position.set(px - cx, ya + h / 2, pz - cz);
    mesh.castShadow = m !== mat.glass;
    mesh.receiveShadow = true;
    g.add(mesh);
  };

  // A room traced as several rectangles gets its name once, on its largest part.
  const named = new Map<string, number>();
  plan.rooms.forEach((r, i) => {
    const k = r.label.toLowerCase().replace(/[^a-z0-9]/g, ''), j = named.get(k);
    if (j === undefined || r.w * r.h > plan.rooms[j].w * plan.rooms[j].h) named.set(k, i);
  });
  const labelled = new Set(named.values());

  plan.rooms.forEach((room, i) => {
    // Floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(room.w, 0.12, room.h), floorMat(FLOOR[room.rtype] ?? 0xe8d7b9));
    floor.position.set(room.x + room.w / 2 - cx, -0.06, room.y + room.h / 2 - cz);
    floor.receiveShadow = true;
    root.add(floor);
    // Name tag
    if (labelled.has(i)) root.add(label(THREE, room.label, room, cx, cz));

    const balcony = room.rtype === 'balcony';
    const top = balcony ? PARAPET : H;
    for (const side of ['T', 'R', 'B', 'L'] as const) {
      const g = new THREE.Group();
      const len = side === 'T' || side === 'B' ? room.w : room.h;
      const cuts = plan.openings
        .filter((o) => o.room === i && o.side === side)
        .map((o) => ({ o, a: Math.max(0, o.off - o.w / 2), b: Math.min(len, o.off + o.w / 2) }))
        .filter((c) => c.b - c.a > 0.1)
        .sort((p, q) => p.a - q.a);
      let at = 0;
      for (const c of cuts) {
        if (c.a < at) c.a = at; // overlapping openings: take the union
        boxOn(g, room, side, at, c.a, 0, top, balcony ? mat.parapet : mat.wall);
        const o = c.o;
        if (o.kind === 'window') {
          if (balcony) { boxOn(g, room, side, c.a, c.b, 0, top, mat.parapet); at = Math.max(at, c.b); continue; }
          const sill = o.sill ?? 3, head = o.head ?? 7;
          boxOn(g, room, side, c.a, c.b, 0, sill, mat.wall);
          boxOn(g, room, side, c.a, c.b, head, top, mat.wall);
          boxOn(g, room, side, c.a, c.b, sill, head, mat.glass, 0.06, THICK / 2 - 0.03);
          // frame
          boxOn(g, room, side, c.a, c.b, sill - 0.08, sill, mat.frame, THICK + 0.04);
          boxOn(g, room, side, c.a, c.b, head, head + 0.08, mat.frame, THICK + 0.04);
          boxOn(g, room, side, c.a, c.a + 0.1, sill, head, mat.frame, THICK + 0.04);
          boxOn(g, room, side, c.b - 0.1, c.b, sill, head, mat.frame, THICK + 0.04);
        } else {
          const dh = Math.min(o.dh ?? 7, top);
          if (dh < top - 0.05) boxOn(g, room, side, c.a, c.b, dh, top, balcony ? mat.parapet : mat.wall);
          if (o.kind === 'door') {
            const m = o.main ? mat.main : mat.door;
            boxOn(g, room, side, c.a, c.a + 0.15, 0, dh, m, THICK + 0.06);
            boxOn(g, room, side, c.b - 0.15, c.b, 0, dh, m, THICK + 0.06);
            boxOn(g, room, side, c.a, c.b, dh - 0.15, dh, m, THICK + 0.06);
          } else if (o.kind === 'slider') {
            boxOn(g, room, side, c.a, c.b, 0, dh, mat.glass, 0.06, THICK / 2 - 0.03);
            boxOn(g, room, side, c.a, c.b, dh - 0.12, dh, mat.frame, THICK + 0.04);
            boxOn(g, room, side, (c.a + c.b) / 2 - 0.06, (c.a + c.b) / 2 + 0.06, 0, dh, mat.frame, 0.12, THICK / 2 - 0.06);
          }
        }
        at = Math.max(at, c.b);
      }
      boxOn(g, room, side, at, len, 0, top, balcony ? mat.parapet : mat.wall);
      root.add(g);
      const n = { T: [0, -1], B: [0, 1], L: [-1, 0], R: [1, 0] }[side];
      const mx = side === 'L' ? room.x : side === 'R' ? room.x + room.w : room.x + room.w / 2;
      const mz = side === 'T' ? room.y : side === 'B' ? room.y + room.h : room.y + room.h / 2;
      if (!balcony) walls.push({ obj: g, nx: n[0], nz: n[1], px: mx - cx, pz: mz - cz });
    }
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size * 4, size * 4), mat.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.13;
  ground.receiveShadow = true;
  root.add(ground);

  /** Dollhouse cutaway: hide each wall the camera is outside of, so every room shows. */
  const cull = (cam: T.Vector3) => {
    for (const w of walls) w.obj.visible = w.nx * (cam.x - w.px) + w.nz * (cam.z - w.pz) <= 0.5;
  };
  return { root, size, cull, height: H };
}

function label(THREE: typeof T, text: string, room: Room, cx: number, cz: number) {
  const c = document.createElement('canvas');
  const px = 64;
  const ctx = c.getContext('2d')!;
  ctx.font = `700 ${px}px Lato, Arial, sans-serif`;
  const tw = Math.ceil(ctx.measureText(text).width) + 24;
  c.width = tw; c.height = px + 28;
  ctx.font = `700 ${px}px Lato, Arial, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.beginPath(); ctx.roundRect(0, 0, c.width, c.height, 18); ctx.fill();
  ctx.fillStyle = 'rgba(31,52,102,0.95)';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 12, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // A name tag that floats just above the floor and always faces the viewer, drawn over
  // walls so no name is ever hidden. About a foot tall, never wider than the room.
  const w = Math.min(room.w * 0.9, (tw / c.height) * 1.5), h = (w * c.height) / tw;
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  m.scale.set(w, h, 1);
  m.renderOrder = 10;
  m.position.set(room.x + room.w / 2 - cx, 1.2, room.y + room.h / 2 - cz);
  return m;
}
