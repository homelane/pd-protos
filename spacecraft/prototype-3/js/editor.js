/* ===================== SpaceCraft Canvas — 2D editor =====================
   Foundational, playable editable canvas built on Konva.
   Draw rooms, move/resize/rotate, place a few test SKUs, snap to grid,
   pan + zoom, with a live floor-area and BOQ readout. No catalogue, no flow. */

const FT = 26;             // pixels per foot at 100% zoom
const GRID_FT = 1;         // grid spacing (ft)
const SNAP_FT = 0.5;       // drag/draw snap (ft)
const MIN_FT = 2;          // minimum room side (ft)
const FT_PER_UNIT = 3.28084;   // Poly Haven models are metric; 1 model unit (m) -> feet

// The brand SpaceCraft wears (js/brand.js, 26 Oct 2026): its name, tagline and logo on the quotation and the presentation;
// HomeLane where the brand setting is not loaded
function scBrand(){ return window.SC_BRAND || { id:'homelane', name:'HomeLane', tagline:'Interiors Made Easy', mark:'assets/hl_gem.svg', logo:'assets/hl_logo.svg', hostedLogo:'https://super.homelane.com/hlrebrand6.png' }; }

// Furniture catalogue (SKU_META, CAT_ORDER) → data/catalogue.js (loaded before this file).
const SKUS = {};           // id -> {id,name,cat,price, w,d,h (ft), topImg, perspURL}

/* ---------------- state ---------------- */
let tool = 'select';       // 'select' | 'room' | 'pan'
let selected = null;
let drawing = null, tempRect = null, tempLabel = null;
let panning = false, spacePan = false, prevTool = 'select';

/* ---------------- stage ---------------- */
const wrap = document.getElementById('stageWrap');
const stage = new Konva.Stage({container:'cvstage', width:wrap.clientWidth, height:wrap.clientHeight});
const gridLayer = new Konva.Layer({listening:false});
const layer = new Konva.Layer();
const uiLayer = new Konva.Layer();
stage.add(gridLayer, layer, uiLayer);

// selection transformer
const tr = new Konva.Transformer({
  rotationSnaps:[0,15,30,45,60,75,90,105,120,135,150,165,180,195,210,225,240,255,270,285,300,315,330,345],
  rotationSnapTolerance:8,
  borderStroke:'#284180', borderStrokeWidth:1.5,
  anchorStroke:'#284180', anchorFill:'#ffffff', anchorSize:9, anchorCornerRadius:5,
  padding:2,
});
uiLayer.add(tr);

// live dimension label for the selected node
const selLabel = new Konva.Label({visible:false, listening:false});
selLabel.add(new Konva.Tag({fill:'#1b1d22', cornerRadius:4}));
selLabel.add(new Konva.Text({text:'', fontFamily:'Lato', fontSize:12, fontStyle:'700', fill:'#fff', padding:5}));
uiLayer.add(selLabel);

// magnetic snap guides (shown while a room's edge aligns with another)
const guideV = new Konva.Line({stroke:'#E71C24', strokeWidth:1, dash:[6,4], visible:false, listening:false});
const guideH = new Konva.Line({stroke:'#E71C24', strokeWidth:1, dash:[6,4], visible:false, listening:false});
uiLayer.add(guideV, guideH);

// editable per-edge dimension labels for the selected room (click to type a number)
function mkDimLabel(which){
  const lb = new Konva.Label({visible:false, listening:true, name:'dimlabel'});
  lb.add(new Konva.Tag({fill:'#284180', cornerRadius:4}));
  lb.add(new Konva.Text({text:'', fontFamily:'Lato', fontSize:12, fontStyle:'700', fill:'#fff', padding:5}));
  lb.on('mouseenter', ()=>{ stage.container().style.cursor='text'; });
  lb.on('mouseleave', ()=>{ if(!panning) stage.container().style.cursor = tool==='room'?'crosshair':'default'; });
  lb.on('click tap', e=>{ e.cancelBubble=true; openRoomDimEditor(which); });
  uiLayer.add(lb);
  return lb;
}
const dimW = mkDimLabel('w'), dimH = mkDimLabel('h');

/* ---------------- helpers ---------------- */
const snap = v => Math.round(v/(FT*SNAP_FT))*(FT*SNAP_FT);
const ftStr = px => {
  const f = px/FT, whole = Math.floor(f), inch = Math.round((f-whole)*12);
  return inch===0 ? `${whole}'` : (inch===12 ? `${whole+1}'` : `${whole}'${inch}"`);
};
// parse a typed dimension into feet: accepts 12, 12.5, 12', 12'6", 8"
function parseFt(str){
  if(str==null) return NaN;
  const s = String(str).trim().replace(/[′’]/g,"'").replace(/[″”]/g,'"');
  if(!s) return NaN;
  let m = s.match(/^(\d*\.?\d+)\s*'\s*(\d*\.?\d+)?\s*"?$/);   // 12'  or 12'6"
  if(m) return parseFloat(m[1]) + (m[2]?parseFloat(m[2])/12:0);
  m = s.match(/^(\d*\.?\d+)\s*"$/);                          // 8"
  if(m) return parseFloat(m[1])/12;
  const n = parseFloat(s);                                    // 12 or 12.5
  return isNaN(n)?NaN:n;
}
function worldPointer(){
  const p = stage.getPointerPosition(); const s = stage.scaleX();
  return {x:(p.x-stage.x())/s, y:(p.y-stage.y())/s};
}
function viewCenterWorld(){
  const s = stage.scaleX();
  return {x:(-stage.x()+stage.width()/2)/s, y:(-stage.y()+stage.height()/2)/s};
}

/* ---------------- grid (infinite feel; redrawn on pan/zoom) ---------------- */
function drawGrid(){
  gridLayer.destroyChildren();
  const s = stage.scaleX(), pos = stage.position();
  const x1=-pos.x/s, y1=-pos.y/s, x2=(-pos.x+stage.width())/s, y2=(-pos.y+stage.height())/s;
  const step = FT*GRID_FT;
  const sx = Math.floor(x1/step)*step, sy = Math.floor(y1/step)*step;
  for(let x=sx; x<x2; x+=step){
    const strong = Math.round(x/FT)%5===0;
    gridLayer.add(new Konva.Line({points:[x,y1,x,y2], stroke:strong?'#d5dbe3':'#e9edf2', strokeWidth:(strong?1.2:1)/s}));
  }
  for(let y=sy; y<y2; y+=step){
    const strong = Math.round(y/FT)%5===0;
    gridLayer.add(new Konva.Line({points:[x1,y,x2,y], stroke:strong?'#d5dbe3':'#e9edf2', strokeWidth:(strong?1.2:1)/s}));
  }
  gridLayer.batchDraw();
}

/* ---------------- zoom ---------------- */
function applyZoom(ns, center){
  ns = Math.max(0.35, Math.min(3, ns));
  const old = stage.scaleX();
  const c = center || {x:stage.width()/2, y:stage.height()/2};
  const wp = {x:(c.x-stage.x())/old, y:(c.y-stage.y())/old};
  stage.scale({x:ns,y:ns});
  stage.position({x:c.x-wp.x*ns, y:c.y-wp.y*ns});
  drawGrid(); updateZoomLabel();
  hideFloatInput(); if(selected) updateSelLabel();
}
function zoomBy(f){ applyZoom(stage.scaleX()*f); }
function updateZoomLabel(){ document.getElementById('zval').textContent = Math.round(stage.scaleX()*100)+'%'; }
stage.on('wheel', e=>{
  e.evt.preventDefault();
  const dir = e.evt.deltaY>0 ? 1/1.08 : 1.08;
  applyZoom(stage.scaleX()*dir, stage.getPointerPosition());
});
function zoomFit(){
  const items = layer.getChildren();
  if(!items.length){ stage.scale({x:1,y:1}); stage.position({x:90,y:90}); drawGrid(); updateZoomLabel(); return; }
  const b = layer.getClientRect();            // absolute (screen) coords, includes stage transform
  const s0 = stage.scaleX();
  const world = {x:(b.x-stage.x())/s0, y:(b.y-stage.y())/s0, w:b.width/s0, h:b.height/s0};
  const pad = 80;
  const ns = Math.max(0.35, Math.min(2.2, Math.min((stage.width()-pad*2)/world.w, (stage.height()-pad*2)/world.h)));
  const cx = world.x + world.w/2, cy = world.y + world.h/2;
  stage.scale({x:ns,y:ns});
  stage.position({x:stage.width()/2 - cx*ns, y:stage.height()/2 - cy*ns});
  drawGrid(); updateZoomLabel();
  hideFloatInput(); if(selected) updateSelLabel();
}

/* ---------------- wall snapping (rooms sit flush; furniture snaps to walls) ---------------- */
// After grid-snapping, pull a dragged node's edges onto nearby room edges so
// walls meet snugly. Returns the guide lines to show. `node` may be a room
// (rect) or a sku (group); we snap its bounding box edges either way.
function nodeBox(n){
  if(n.hasName('room')) return {L:n.x(), R:n.x()+n.width(), T:n.y(), B:n.y()+n.height()};
  // sku groups can be rotated; use the true axis-aligned bounds (incl. rotation + offset)
  const b=n.getClientRect({relativeTo:layer});
  return {L:b.x, R:b.x+b.width, T:b.y, B:b.y+b.height};
}
// delta-based so it works for both top-left (rooms) and centred (skus) origins.
// Rooms snap to each other's wall CENTRELINE (shared wall). Furniture snaps to
// the wall's INNER FACE, so every unit tucks to the same consistent line.
const WALL_HALF = 3;                              // half of the 6px wall stroke
const WALL_PX = WALL_HALF*2;                      // wall thickness in px (2D)
function snapEdges(node, thrScreen){
  // a move made in 3D goes exactly where it was dragged (PD, 15 Dec 2026: "the base unit just wouldn't move"): a piece whose whole
  // reach was inside the snap was pulled back where it started every time (js/face3d.js sets _exact for its move)
  if(node && node._exact) return [];
  // screen-distance threshold, capped in WORLD units so low zoom can't yank a piece far (was the "drifts down" bug)
  const thr = Math.min((thrScreen||14)/stage.scaleX(), 0.6*FT);
  const isRoom = node.hasName('room');
  const box = nodeBox(node);
  const xc=[], yc=[];
  if(isRoom){
    layer.find('.room').filter(r=>r!==node).forEach(o=>{ xc.push(o.x(), o.x()+o.width()); yc.push(o.y(), o.y()+o.height()); });
  } else {
    const room = roomOf(node);   // furniture snaps ONLY to the walls of the room it's actually in
    if(room){ xc.push(room.x()+WALL_HALF, room.x()+room.width()-WALL_HALF); yc.push(room.y()+WALL_HALF, room.y()+room.height()-WALL_HALF); }
  }
  if(!xc.length && !yc.length) return {gx:null, gy:null};
  let dx=0,bxd=thr,gx=null, dy=0,byd=thr,gy=null;
  [box.L,box.R].forEach(v=>xc.forEach(c=>{const d=Math.abs(v-c); if(d<bxd){bxd=d; dx=c-v; gx=c;}}));
  [box.T,box.B].forEach(v=>yc.forEach(c=>{const d=Math.abs(v-c); if(d<byd){byd=d; dy=c-v; gy=c;}}));
  if(gx!=null) node.x(node.x()+dx);
  if(gy!=null) node.y(node.y()+dy);
  return {gx, gy};
}
function drawSnapGuides(g){
  const s=stage.scaleX(), p=stage.position();
  const x1=-p.x/s, y1=-p.y/s, x2=(-p.x+stage.width())/s, y2=(-p.y+stage.height())/s;
  if(g.gx!=null){ guideV.points([g.gx,y1,g.gx,y2]); guideV.strokeWidth(1/s); guideV.dash([6/s,4/s]); guideV.visible(true);} else guideV.visible(false);
  if(g.gy!=null){ guideH.points([x1,g.gy,x2,g.gy]); guideH.strokeWidth(1/s); guideH.dash([6/s,4/s]); guideH.visible(true);} else guideH.visible(false);
  guideV.moveToTop(); guideH.moveToTop(); uiLayer.batchDraw();
}
function clearSnapGuides(){ guideV.visible(false); guideH.visible(false); uiLayer.batchDraw(); }

/* ---------------- pan ---------------- */
function setPan(on){
  panning = on;
  stage.draggable(on);
  layer.listening(!on);
  uiLayer.listening(!on);
  stage.container().style.cursor = on ? 'grab' : (tool==='room'?'crosshair':'default');
}
stage.on('dragmove', ()=>{ drawGrid(); hideFloatInput(); if(selected) updateSelLabel(); });

/* ---------------- selection ---------------- */
function selectNode(node){
  selected = node;
  hideFloatInput();
  if(!node){ tr.nodes([]); selLabel.visible(false); updateRoomDims(); uiLayer.batchDraw(); renderProps(); return; }
  const isRoom = node.hasName('room'), isOpening = node.hasName('opening');
  tr.rotateEnabled(!isRoom && !isOpening);
  tr.resizeEnabled(isRoom);
  tr.enabledAnchors(isRoom ? ['top-left','top-right','bottom-left','bottom-right','middle-left','middle-right','top-center','bottom-center'] : []);
  tr.nodes(isOpening ? [] : [node]);      // openings are edited via panel + wall-drag, no transformer
  tr.moveToTop(); selLabel.moveToTop();
  updateSelLabel(); renderProps();
  uiLayer.batchDraw();
}
function nodeSize(node){
  if(node.hasName('room')) return {w:node.width(), d:node.height()};
  return {w:node.getAttr('wft')*FT, d:node.getAttr('dft')*FT};
}
function updateSelLabel(){
  if(!selected || selected.hasName('room') || selected.hasName('opening')){
    selLabel.visible(false);           // rooms use editable edge labels; openings use the panel
    updateRoomDims();
    uiLayer.batchDraw();
    return;
  }
  // furniture: floating "W × D" label above the piece
  const sz = nodeSize(selected);
  selLabel.getText().text(`${ftStr(sz.w)} × ${ftStr(sz.d)}`);
  const box = selected.getClientRect({relativeTo:stage});
  const s = stage.scaleX();
  const world = { x:(box.x-stage.x())/s, y:(box.y-stage.y())/s };
  selLabel.scale({x:1/s,y:1/s});
  selLabel.position({ x:world.x + (box.width/s)/2 - selLabel.width()/(2*s), y:world.y - 26/s });
  selLabel.visible(true);
  selLabel.moveToTop();
  updateRoomDims();                    // hides the edge labels (not a room)
  uiLayer.batchDraw();
}
// position + label the two editable room-edge dimensions (constant screen size)
function updateRoomDims(){
  if(!selected || !selected.hasName('room')){ dimW.visible(false); dimH.visible(false); return; }
  const r = selected, s = stage.scaleX();
  dimW.getText().text(ftStr(r.width()));
  dimH.getText().text(ftStr(r.height()));
  dimW.scale({x:1/s,y:1/s}); dimH.scale({x:1/s,y:1/s});
  dimW.position({ x:r.x()+r.width()/2 - dimW.width()/(2*s), y:r.y() - 26/s });                 // above top edge
  dimH.position({ x:r.x() - dimH.width()/s - 12/s,          y:r.y()+r.height()/2 - dimH.height()/(2*s) }); // left of left edge
  dimW.visible(true); dimH.visible(true);
  dimW.moveToTop(); dimH.moveToTop();
}
// a small HTML input floated over the canvas (reused for room dims; later doors/windows)
let _floatInput = null;
function hideFloatInput(){ if(_floatInput){ _floatInput.remove(); _floatInput=null; } }
function showFloatInput(sx, sy, val, commit){
  hideFloatInput();
  const inp = document.createElement('input');
  inp.type='text'; inp.value=val; inp.className='dim-input';
  inp.style.left=sx+'px'; inp.style.top=sy+'px';
  document.getElementById('stageWrap').appendChild(inp);
  _floatInput = inp;
  const done = save => { if(_floatInput!==inp) return; const v=inp.value; _floatInput=null; inp.remove(); if(save) commit(v); };
  inp.addEventListener('keydown', e=>{ e.stopPropagation(); if(e.key==='Enter') done(true); else if(e.key==='Escape') done(false); });
  inp.addEventListener('blur', ()=>done(true));
  setTimeout(()=>{ inp.focus(); inp.select(); }, 0);
}
function openRoomDimEditor(which){
  if(!selected || !selected.hasName('room')) return;
  const r = selected, s = stage.scaleX();
  const label = which==='w' ? dimW : dimH;
  const sx = stage.x() + label.x()*s, sy = stage.y() + label.y()*s;
  showFloatInput(sx, sy, ftStr(which==='w' ? r.width() : r.height()), v=>applyRoomDim(which, v));
}
// resize the selected room to a typed dimension, keeping its top-left corner fixed
function applyRoomDim(which, val){
  if(!selected || !selected.hasName('room')) return;
  const ft = parseFt(val);
  if(!isNaN(ft)){
    const px = Math.max(MIN_FT*FT, ft*FT);
    if(which==='w') selected.width(px); else selected.height(px);
    clampOpenings(selected); layoutOpenings(selected); renderWalls(selected);
    tr.forceUpdate();
    layer.batchDraw();
  }
  updateSelLabel(); updateSummary();
}

/* ---------------- walls (derived segments) + openings (doors / windows) ---------------- */
const WALL_FILL = '#1b1d22';
const DOOR_W = 3*FT, DOOR_H = 7;               // default door: 3' wide, 7' tall (ft height)
const WIN_W = 4*FT, WIN_SILL = 3, WIN_HEAD = 7; // default window: 4' wide, sill 3', head 7'

// length of a wall side in px (T/B run along width, L/R along height)
function sideAxisLen(room, side){ return (side==='T'||side==='B') ? room.width() : room.height(); }
// world position of an opening's centre point on its wall, from its offset along the wall
function openingPos(room, side, off){
  const x=room.x(), y=room.y(), w=room.width(), h=room.height();
  if(side==='T') return {x:x+off, y:y};
  if(side==='B') return {x:x+off, y:y+h};
  if(side==='L') return {x:x,     y:y+off};
  return {x:x+w, y:y+off};                       // 'R'
}
// keep every opening within its wall after a move/resize
function clampOpenings(room){
  (room.openings||[]).forEach(op=>{
    const L=sideAxisLen(room, op.getAttr('side')), w=op.getAttr('wpx');
    op.setAttr('off', Math.max(w/2, Math.min(L-w/2, op.getAttr('off'))));
  });
}
// re-place opening groups onto their (possibly moved) walls
function layoutOpenings(room){
  (room.openings||[]).forEach(op=> op.position(openingPos(room, op.getAttr('side'), op.getAttr('off'))));
}
// solid [a,b] intervals of a wall of length L after subtracting openings [{c,w}]
function wallIntervals(L, cuts){
  const gaps = cuts.map(o=>[Math.max(0,o.c-o.w/2), Math.min(L,o.c+o.w/2)]).sort((p,q)=>p[0]-q[0]);
  const solid=[]; let cur=0;
  for(const [a,b] of gaps){ if(a>cur) solid.push([cur,a]); cur=Math.max(cur,b); }
  if(cur<L) solid.push([cur,L]);
  return solid;
}
function ensureWalls(room){
  if(!room.wallsGroup){ room.wallsGroup=new Konva.Group({listening:false, name:'walls'}); layer.add(room.wallsGroup); }
  return room.wallsGroup;
}
// redraw a room's wall segments, cutting gaps where doors/windows sit
function renderWalls(room){
  const g=ensureWalls(room); g.destroyChildren();
  const x=room.x(), y=room.y(), w=room.width(), h=room.height(), t=WALL_PX, hh=t/2;
  const ops=room.openings||[];
  const on=s=> ops.filter(o=>o.getAttr('side')===s).map(o=>({c:o.getAttr('off'), w:o.getAttr('wpx')}));
  const rect=(px,py,pw,ph)=> g.add(new Konva.Rect({x:px,y:py,width:pw,height:ph,fill:WALL_FILL}));
  [[x,y],[x+w,y],[x,y+h],[x+w,y+h]].forEach(([cx,cy])=> rect(cx-hh,cy-hh,t,t));     // corner posts
  wallIntervals(w, on('T')).forEach(([a,b])=> rect(x+a, y-hh,     b-a, t));           // top
  wallIntervals(w, on('B')).forEach(([a,b])=> rect(x+a, y+h-hh,   b-a, t));           // bottom
  wallIntervals(h, on('L')).forEach(([a,b])=> rect(x-hh,   y+a, t, b-a));             // left
  wallIntervals(h, on('R')).forEach(([a,b])=> rect(x+w-hh, y+a, t, b-a));             // right
  layer.batchDraw();
}

/* ---------------- rooms ---------------- */
// centre a room's name label (if any); kept glued through moves/resizes
function positionRoomLabel(room){
  const t=room.labelNode; if(!t) return;
  t.offsetX(t.width()/2); t.offsetY(t.height()/2);
  t.position({x:room.x()+room.width()/2, y:room.y()+room.height()/2});
  t.moveToTop();
}
// a stable id for a unit or a room, kept through saves, undo and options, so a quote line, a BOM part or another app
// can name the same unit later (PD's consolidation, 16 Oct 2026). Unique within a design; an option copied from
// another keeps its units' ids
const scUid=p=>p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
function makeRoom(x,y,w,h,label){
  const room = new Konva.Rect({
    x, y, width:w, height:h,
    fill:'#ffffff', strokeWidth:0,
    name:'room selectable', draggable:true,
  });
  room.setAttr('openings', []); room.setAttr('rid', scUid('r'));
  const refresh = ()=>{ clampOpenings(room); layoutOpenings(room); renderWalls(room); positionRoomLabel(room); };
  room.on('mouseenter', ()=>{ if(tool==='select'&&!panning) stage.container().style.cursor='move'; });
  room.on('mouseleave', ()=>{ if(!panning) stage.container().style.cursor = tool==='room'?'crosshair':'default'; });
  room.on('dragmove', ()=>{ room.position({x:snap(room.x()), y:snap(room.y())}); drawSnapGuides(snapEdges(room)); refresh(); updateSelLabel(); });
  room.on('dragend', ()=>{ snapEdges(room, 24); clearSnapGuides(); refresh(); updateSelLabel(); updateSummary(); });
  room.on('transform', ()=>{
    room.setAttrs({ width:Math.max(FT*MIN_FT, room.width()*room.scaleX()), height:Math.max(FT*MIN_FT, room.height()*room.scaleY()), scaleX:1, scaleY:1 });
    refresh(); updateSelLabel();
  });
  room.on('transformend', ()=>{
    room.setAttrs({ width:snap(room.width()), height:snap(room.height()) });
    refresh(); updateSelLabel(); updateSummary();
  });
  layer.add(room);
  ensureWalls(room); renderWalls(room);
  if(label){
    room.setAttr('roomLabel', label);
    room.labelNode = new Konva.Text({ text:label, fontFamily:'Lato', fontSize:11.5, fontStyle:'700', fill:'#8a8f96', listening:false });
    layer.add(room.labelNode); positionRoomLabel(room);
  }
  return room;
}
// trace of the shared 3 BHK as a GAP-FREE tessellation: interior tiles x0..52 y0..34
// with no free space; balconies attach outside. rtype drives doors/windows.
function buildPlan3BHK(){
  const P=60, OX=5, OY=5;   // shift so balconies (negative coords) land positive
  // [label, x, y, w, h, rtype]  (feet)
  const R=[
    ["M. Bedroom",       0,   0,   12,  16,   'bed'],
    ["Toilet 1",         12,  0,   6,   8,    'toilet'],
    ["Dress",            12,  8,   6,   8,    'dress'],
    ["Bedroom 3",        18,  0,   11,  16,   'bed'],
    ["Living cum dining",29,  0,   23,  24,   'living'],
    ["Passage",          0,   16,  29,  3.5,  'passage'],
    ["Bedroom 2",        0,   19.5,12,  14.5, 'bed'],
    ["Powder",           12,  19.5,6,   8,    'toilet'],   // opens to the passage (common)
    ["Toilet 2",         12,  27.5,6,   6.5,  'toilet'],   // opens into Bedroom 2 (ensuite)
    ["Kitchen",          18,  19.5,11,  14.5, 'kitchen'],
    ["Utility",          29,  24,  5,   10,   'utility'],
    ["Service",          34,  24,  7.5, 10,   'service'],
    ["S. Toilet",        41.5,24,  4,   10,   'stoilet'],
    ["Vestibule",        45.5,24,  6.5, 10,   'vestibule'],
    ["Sit out",          0,  -5,   17,  5,    'balcony'],
    ["Sit out",         -5,   0,   5,   6.5,  'balcony'],
    ["Sit out",          29, -5,   23,  5,    'balcony'],
    ["Sit out",         -3.6, 19.5,3.6, 10.2, 'balcony'],
  ];
  R.forEach(([n,x,y,w,h,t])=>{ const rm=makeRoom(P+(x+OX)*FT, P+(y+OY)*FT, w*FT, h*FT, n); rm.setAttr('rtype', t); });
}
function roomByLabel(name){ return layer.find('.room').find(r=>r.getAttr('roomLabel')===name); }
/* ---- adjacency + auto doors/windows ---- */
// all rooms sharing an edge with `room`, with the overlap interval (world coords) along that edge
function neighborsAll(room){
  const rx=room.x(),ry=room.y(),rw=room.width(),rh=room.height(),eps=2,out=[];
  layer.find('.room').forEach(o=>{ if(o===room) return;
    const ox=o.x(),oy=o.y(),ow=o.width(),oh=o.height(), rt=o.getAttr('rtype');
    if(Math.abs((oy+oh)-ry)<eps){ const a=Math.max(rx,ox),b=Math.min(rx+rw,ox+ow); if(b-a>eps) out.push({side:'T',node:o,rtype:rt,a,b}); }
    if(Math.abs(oy-(ry+rh))<eps){ const a=Math.max(rx,ox),b=Math.min(rx+rw,ox+ow); if(b-a>eps) out.push({side:'B',node:o,rtype:rt,a,b}); }
    if(Math.abs((ox+ow)-rx)<eps){ const a=Math.max(ry,oy),b=Math.min(ry+rh,oy+oh); if(b-a>eps) out.push({side:'L',node:o,rtype:rt,a,b}); }
    if(Math.abs(ox-(rx+rw))<eps){ const a=Math.max(ry,oy),b=Math.min(ry+rh,oy+oh); if(b-a>eps) out.push({side:'R',node:o,rtype:rt,a,b}); }
  });
  return out;
}
function oppSide(s){ return s==='T'?'B':s==='B'?'T':s==='L'?'R':'L'; }
function pairKey(a,b){ return [a._id,b._id].sort((x,y)=>x-y).join('-'); }
function addWindowSide(room, side){
  const wl=(side==='T'||side==='B')?room.width()/FT:room.height()/FT;
  if(wl<2.5) return;
  const off=((side==='T'||side==='B')?room.width():room.height())/2;
  const og=createOpening(room, side, off, 'window');
  og.setAttr('wpx', Math.max(2,Math.min(4.5, wl-1.4))*FT); og.setAttr('sill',3); og.setAttr('head',7);
  buildOpeningVisual(og); renderWalls(room);
}
// a door cuts BOTH rooms' coincident wall faces so it is a real opening (sized per rule)
function addDoorPair(A, sideA, nb, sizeFt, slide, endHint){
  const B=nb.node, horiz=(sideA==='T'||sideA==='B');
  const seg=(nb.b-nb.a)/FT;
  if(seg<2.0) return;
  const dw=Math.min(sizeFt||2.9, seg-0.6)*FT;
  // sliders sit centred; a swing door with an endHint tucks to that end of the shared wall ('a'=lower/N or W,
  // 'b'=higher/S or E); otherwise it tucks toward the nearer corner (leaves a usable wall run).
  let centerW; const margin=dw/2+0.5*FT;
  if(slide){ centerW=(nb.a+nb.b)/2; }
  else if(endHint){ centerW = (endHint==='b') ? nb.b-margin : nb.a+margin; }
  else {
    const wS=horiz?A.x():A.y(), wE=horiz?A.x()+A.width():A.y()+A.height();
    const nearA=Math.min(Math.abs(nb.a-wS),Math.abs(nb.a-wE)), nearB=Math.min(Math.abs(nb.b-wS),Math.abs(nb.b-wE));
    centerW = (nearA<=nearB) ? nb.a+margin : nb.b-margin;
  }
  centerW = Math.max(nb.a+dw/2, Math.min(nb.b-dw/2, centerW));   // keep the leaf inside the shared segment
  const offA=horiz?centerW-A.x():centerW-A.y();
  const offB=horiz?centerW-B.x():centerW-B.y();
  const oa=createOpening(A, sideA, offA, 'door');        oa.setAttr('wpx',dw); oa.setAttr('slide',!!slide); buildOpeningVisual(oa); renderWalls(A);
  const ob=createOpening(B, oppSide(sideA), offB,'door'); ob.setAttr('wpx',dw); ob.setAttr('slide',!!slide); buildOpeningVisual(ob); renderWalls(B);
}
// wide balcony frontage -> a RUN of sliding panels (up to 3) spread evenly across the shared wall
function addBalconySliders(A, nb){
  if(!nb) return;
  const seg=(nb.b-nb.a)/FT, n = seg>=17 ? 3 : seg>=10 ? 2 : 1;
  for(let i=0;i<n;i++){
    const a=nb.a+(nb.b-nb.a)*(i/n), b=nb.a+(nb.b-nb.a)*((i+1)/n);
    addDoorPair(A, nb.side, {node:nb.node, side:nb.side, a, b, rtype:nb.rtype}, DOOR_SLIDE, true);
  }
}
/* =================== circulation ruleset (credible residential planning) ===================
   Door sizes (ft): main entry widest, room doors medium, balcony wide, washroom smallest.
   Adjacency rules for this plan:
   - Vestibule opens ONLY into the living room, plus the main entry door to outside.
   - Kitchen -> Utility -> Service -> Service toilet (the service chain).
   - A toilet has exactly ONE door and never opens to a balcony/outside:
       master toilet only via the dress; others via the passage; else the bedroom it serves.
   - The dress connects only to its master bedroom (+ that master toilet), leaving walls free for wardrobes.
   - Bedrooms open to the passage and to their own balcony; living opens to passage, kitchen and balconies.
   ============================================================================================ */
// Balcony access = SLIDING glass doors (full-height glass, no swing arc → no floor space eaten in front),
// wider than a swing door. Depicted as a door-height sliding window in 2D + 3D.
const DOOR_MAIN=3.6, DOOR_STD=2.9, DOOR_BAL=3.2, DOOR_WC=2.2, DOOR_SLIDE=5.0;
function autoOpenings(){
  const rooms=layer.find('.room'), done=new Set();
  const has=(a,b)=>done.has(pairKey(a,b)), mark=(a,b)=>done.add(pairKey(a,b));
  const link=(A, nb, size, slide, endHint)=>{ if(!nb || has(A,nb.node)) return; addDoorPair(A, nb.side, nb, size, slide, endHint); mark(A,nb.node); };
  const find=(list,...types)=>{ for(const t of types){ const f=list.find(n=>n.rtype===t); if(f) return f; } return null; };
  const of=r=>neighborsAll(r);

  // windows: exterior walls of habitable + wet rooms (never dress / circulation / balcony); honour per-room dropWindows
  rooms.forEach(r=>{ const t=r.getAttr('rtype'); if(['balcony','passage','vestibule','dress'].includes(t)) return;
    const drop=((typeof ROOM_LAYOUT!=='undefined'&&ROOM_LAYOUT[r.getAttr('roomLabel')])||{}).dropWindows||[];
    const by={T:0,B:0,L:0,R:0}; of(r).forEach(n=>by[n.side]++); ['T','B','L','R'].forEach(s=>{ if(!by[s] && !drop.includes(s)) addWindowSide(r,s); });
  });
  // toilets: exactly one door — master via dress, others via passage, else the serving bedroom
  rooms.filter(r=>r.getAttr('rtype')==='toilet').forEach(r=> link(r, find(of(r),'dress','passage','bed'), DOOR_WC));
  rooms.filter(r=>r.getAttr('rtype')==='stoilet').forEach(r=> link(r, find(of(r),'service'), DOOR_WC));
  // dress -> its master bedroom only (honour a per-room dress-door end hint: 'S'/'B' -> south/higher, 'N'/'T' -> north/lower)
  rooms.filter(r=>r.getAttr('rtype')==='dress').forEach(r=>{ const beds=of(r).filter(n=>n.rtype==='bed');
    const m=beds.find(n=>n.node.getAttr('roomLabel')==='M. Bedroom')||beds.sort((a,b)=>(b.b-b.a)-(a.b-a.a))[0];
    const dd=((m&&typeof ROOM_LAYOUT!=='undefined'&&ROOM_LAYOUT[m.node.getAttr('roomLabel')])||{}).dressDoor;
    const hint = (dd==='S'||dd==='B') ? 'b' : (dd==='N'||dd==='T') ? 'a' : null;
    link(r, m, DOOR_STD, false, hint); });
  // service chain
  rooms.filter(r=>r.getAttr('rtype')==='utility').forEach(r=>{ link(r, find(of(r),'kitchen'), DOOR_STD); link(r, find(of(r),'service'), DOOR_STD); });
  // vestibule -> living only, + main entry door on its exterior wall
  rooms.filter(r=>r.getAttr('rtype')==='vestibule').forEach(r=>{ link(r, find(of(r),'living'), DOOR_STD);
    const by={T:0,B:0,L:0,R:0}; of(r).forEach(n=>by[n.side]++); const ext=['R','B','T','L'].find(s=>!by[s]);
    if(ext){ const og=createOpening(r, ext, ((ext==='T'||ext==='B')?r.width():r.height())/2, 'door'); og.setAttr('wpx',DOOR_MAIN*FT); buildOpeningVisual(og); renderWalls(r); }
  });
  // living -> passage, kitchen (open), balconies
  rooms.filter(r=>r.getAttr('rtype')==='living').forEach(r=>{ const list=of(r);
    link(r, find(list,'passage'), DOOR_STD); link(r, find(list,'kitchen'), DOOR_STD);
    list.filter(n=>n.rtype==='balcony').forEach(b=>{ if(has(r,b.node)) return; addBalconySliders(r,b); mark(r,b.node); }); });   // wide balcony frontage = multiple sliders
  // bedrooms -> passage + their balconies (master<->dress already linked)
  rooms.filter(r=>r.getAttr('rtype')==='bed').forEach(r=>{ const list=of(r);
    link(r, find(list,'passage'), DOOR_STD); list.filter(n=>n.rtype==='balcony').forEach(b=>{ if(has(r,b.node)) return; addBalconySliders(r,b); mark(r,b.node); }); });
  reachEveryRoom();
}
// a way into every room from the main door (21 Oct 2026). Many flats have no passage: their bedrooms open off the
// living, and the rules above gave them no door. A room still shut gets one door, into the reachable room it is most
// likely entered from (ENTER_FROM, in order), one room at a time until every room is reached. Never a toilet onto a
// kitchen, balcony or foyer.
const ENTER_FROM={ bed:['passage','living','dress'], study:['passage','living','bed'], pooja:['living','passage','vestibule'], store:['passage','kitchen','utility','living'],
  toilet:['passage','bed','dress','living'], stoilet:['service','utility','kitchen'], powder:['passage','living'], dress:['bed'], utility:['kitchen','service','passage'],
  service:['utility','kitchen'], kitchen:['living','passage','vestibule'], passage:['living','vestibule'], balcony:['living','bed','kitchen','utility'],
  living:['vestibule','passage'], room:['passage','living','vestibule'] };
const NO_DOOR={ toilet:['kitchen','balcony','vestibule'], stoilet:['balcony','vestibule'], powder:['kitchen','balcony'] };
function reachEveryRoom(){
  const R=layer.find('.room'); if(R.length<2) return;
  const H=s=>s==='T'||s==='B';
  const leadsTo=r=>(r.openings||[]).filter(o=>o.getAttr('openType')==='door' || o.getAttr('open')).map(o=>{ const s=o.getAttr('side'), at=(H(s)?r.x():r.y())+o.getAttr('off');
    const n=neighborsAll(r).find(x=>x.side===s && at>=x.a-2 && at<=x.b+2); return { o, to:n?n.node:null }; });
  const entry=r=>leadsTo(r).some(d=>!d.to && d.o.getAttr('openType')==='door' && !d.o.getAttr('slide') && (!d.o.getAttr('open') || d.o.getAttr('passage')));   // an opening counts as a way in, as a door does
  for(let pass=0; pass<R.length; pass++){
    const seen=new Set(R.filter(entry)); if(!seen.size) return;              // no main door yet: the plan check asks for one
    const q=[...seen];
    while(q.length){ const r=q.pop(), g=r.getAttr('group');
      const next=leadsTo(r).map(d=>d.to).filter(Boolean).concat(g ? R.filter(x=>x!==r && x.getAttr('group')===g) : []);   // the parts of one room are one room
      next.forEach(n=>{ if(!seen.has(n)){ seen.add(n); q.push(n); } }); }
    let best=null;
    R.filter(r=>!seen.has(r)).forEach(r=>{ const t=r.getAttr('rtype'), pref=ENTER_FROM[t]||ENTER_FROM.room, no=NO_DOOR[t]||[];
      neighborsAll(r).filter(n=>seen.has(n.node) && (n.b-n.a)/FT>=2.6 && !no.includes(n.rtype) && !(NO_DOOR[n.rtype]||[]).includes(t)).forEach(n=>{
        const k=pref.indexOf(n.rtype), score=k<0 ? pref.length+1 : k; if(!best || score<best.score) best={ r, n, score }; }); });
    if(!best) return;
    const t=best.r.getAttr('rtype');
    if(t==='balcony' || best.n.rtype==='balcony') addBalconySliders(best.r, best.n);
    else addDoorPair(best.r, best.n.side, best.n, ['toilet','stoilet','powder'].includes(t) ? DOOR_WC : DOOR_STD);
  }
}
// place a modular unit against a wall of a room; runs auto-fill the wall length
function placeMod(id, room, side, opts){
  opts=opts||{}; if(!room) return null;
  const def=MODULES[id];
  const rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), horiz=(side==='T'||side==='B');
  addModule(id);
  const g=layer.find('.modular').slice(-1)[0];
  if(def.kind==='run'){
    let lenFt=(horiz?rw:rh)/FT - 0.6;
    if(opts.maxLen) lenFt=Math.min(lenFt, opts.maxLen);
    lenFt=Math.max(def.minLenFt||2, lenFt);
    g.setAttr('wft', lenFt); g.offsetX(lenFt*FT/2);
  }
  const dpx=def.depthFt*FT, frac=(opts.frac!=null?opts.frac:0.5);
  let cx,cy,rot;
  if(side==='T'){ rot=0;   cx=rx+rw*frac; cy=ry+WALL_HALF+dpx/2; }
  else if(side==='B'){ rot=180; cx=rx+rw*frac; cy=ry+rh-WALL_HALF-dpx/2; }
  else if(side==='L'){ rot=270; cy=ry+rh*frac; cx=rx+WALL_HALF+dpx/2; }   // front (+y) turned to face +x, into the room
  else { rot=90; cy=ry+rh*frac; cx=rx+rw-WALL_HALF-dpx/2; }
  g.rotation(rot); g.position({x:cx,y:cy});
  redrawModule(g); repriceModule(g);
  return g;
}
// place a loose styling SKU inside a room at fractional coords + rotation
function placeSkuIn(id, room, fx, fy, rot){
  if(!SKUS[id] || !room) return null;
  addSku(id); const g=layer.find('.sku').slice(-1)[0];
  g.rotation(rot||0); g.position({x:room.x()+room.width()*fx, y:room.y()+room.height()*fy});
  return g;
}
/* ---- carpets / rugs (flat decor surfaces, under furniture) ---- */
function drawRug(g){
  const w=g.getAttr('wft')*FT, d=g.getAttr('dft')*FT, c=g.getAttr('rugCol');
  g.destroyChildren();
  g.add(new Konva.Rect({x:0,y:0,width:w,height:d,fill:c,cornerRadius:5,stroke:'rgba(0,0,0,0.16)',strokeWidth:1.5}));
  g.add(new Konva.Rect({x:8,y:8,width:w-16,height:d-16,stroke:'rgba(255,255,255,0.4)',strokeWidth:1,cornerRadius:4}));
}
function addRugIn(room, fx, fy, wFt, dFt, col, rot){
  if(!room) return null;
  const w=wFt*FT, d=dFt*FT;
  const g=new Konva.Group({x:room.x()+room.width()*fx, y:room.y()+room.height()*fy, offsetX:w/2, offsetY:d/2, draggable:true, name:'rug selectable'});
  g.setAttrs({isRug:true, wft:wFt, dft:dFt, rugCol:col}); drawRug(g); if(rot) g.rotation(rot);
  g.on('dragmove', ()=>{ g.position({x:snap(g.x()), y:snap(g.y())}); updateSelLabel(); });
  g.on('mouseenter', ()=>{ if(tool==='select'&&!panning) stage.container().style.cursor='move'; });
  g.on('mouseleave', ()=>{ if(!panning) stage.container().style.cursor = tool==='room'?'crosshair':'default'; });
  layer.add(g);
  return g;
}
// a bedroom's rug lies at the foot of its bed (PD, 13 Oct 2026: one lay by the door, in a part of the room the bed isn't
// in): under the bed's lower part and 2 ft past its foot, a little wider than the bed, kept inside its room. Laid once
// the beds are where they end up (after the bedroom rules and what the plan learned); a rug the designer laid stays
const BED_RUG_COLS=['#c8b7a0','#bfb0be','#c8b7a0','#bfb0be'];
function rugsAtBeds(){
  layer.find('.rug').filter(g=>g.getAttr('bedRug')).forEach(g=>g.destroy());
  layer.find('.sku').filter(n=>/^(w_bed|hlf_bed)/.test(n.getAttr('skuId')||'') && !n.getAttr('prop')).forEach((bed, i)=>{
    const room=roomOf(bed); if(!room) return;
    const b=bed.getClientRect({ relativeTo:layer }), t=(bed.rotation()||0)*Math.PI/180;
    const fx=Math.round(-Math.sin(t)), fy=Math.round(Math.cos(t));                         // the foot: furniture faces its local +y
    const len=(fy ? b.height : b.width)/FT, wid=(fy ? b.width : b.height)/FT, R=room.getClientRect({ relativeTo:layer }), pad=0.3*FT;
    let across=Math.min(wid+2.5, (fy ? R.width : R.height)/FT-0.6), deep=5;
    const off=(len/2+2-deep/2)*FT;
    let cx=b.x+b.width/2+fx*off, cy=b.y+b.height/2+fy*off;
    const W=(fy ? across : deep)*FT, D=(fy ? deep : across)*FT;
    cx=Math.max(R.x+pad+W/2, Math.min(R.x+R.width-pad-W/2, cx)); cy=Math.max(R.y+pad+D/2, Math.min(R.y+R.height-pad-D/2, cy));   // inside its room
    const g=addRugIn(room, (cx-room.x())/room.width(), (cy-room.y())/room.height(), W/FT, D/FT, BED_RUG_COLS[i%BED_RUG_COLS.length]);
    if(g) g.setAttr('bedRug', true);
  });
  if(typeof restackFloor==='function') restackFloor();
}
/* ---- opening-aware placement rules ---- */
// opening spans (local, along a wall) on a side
function openingSpans(room, side, opts){
  return (room.openings||[]).filter(o=>o.getAttr('side')===side && !(opts&&opts.ignoreWindows&&o.getAttr('openType')==='window'))   // kitchens may sit cabinetry in front of windows
    .map(o=>{ const c=o.getAttr('off'),w=o.getAttr('wpx'); return [c-w/2, c+w/2]; })
    .concat(window.SCStructure ? SCStructure.spans(room, side) : []);   // a column or a wall that steps out (js/structure.js, PD 14 Dec 2026)
}
// spans along `side` that a door SWING blocks — including doors on OTHER walls whose swing
// arc reaches into this wall's near-wall band (so a run never protrudes into a door's swing).
function swingSpansOnSide(room, side, depthPx){
  const rx=room.x(),ry=room.y(),rw=room.width(),rh=room.height();
  let band;   // the run's footprint band along this whole wall
  if(side==='T')      band={x:rx,y:ry,w:rw,h:depthPx};
  else if(side==='B') band={x:rx,y:ry+rh-depthPx,w:rw,h:depthPx};
  else if(side==='L') band={x:rx,y:ry,w:depthPx,h:rh};
  else                band={x:rx+rw-depthPx,y:ry,w:depthPx,h:rh};
  const spans=[];
  (room.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door' || o.getAttr('slide')) return;   // sliding doors have no swing
    const s=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=w+8; let R;
    if(s==='T')      R={x:rx+c-w/2,y:ry,w:w,h:d};
    else if(s==='B') R={x:rx+c-w/2,y:ry+rh-d,w:w,h:d};
    else if(s==='L') R={x:rx,y:ry+c-w/2,w:d,h:w};
    else             R={x:rx+rw-d,y:ry+c-w/2,w:d,h:w};
    if(!overlapsRect(band,R)) return;
    if(side==='T'||side==='B') spans.push([R.x-rx, R.x+R.w-rx]);
    else                       spans.push([R.y-ry, R.y+R.h-ry]);
  });
  return spans;
}
// longest wall stretch on a side that is clear of openings, door swings, and corners
// (opts.ignoreWindows lets kitchen cabinetry run in front of windows)
function longestClearOnSide(room, side, opts){
  const L=(side==='T'||side==='B')?room.width():room.height(), inset=WALL_PX+2, m=8;
  const occ=openingSpans(room,side,opts).concat(swingSpansOnSide(room,side,2.3*FT))
    .map(([a,b])=>[a-m,b+m]).sort((p,q)=>p[0]-q[0]);
  let cur=inset, best=[inset,inset];
  const push=(a,b)=>{ if(b-a>best[1]-best[0]) best=[a,b]; };
  occ.forEach(([a,b])=>{ if(a>cur) push(cur, Math.min(a,L-inset)); cur=Math.max(cur,b); });
  if(cur<L-inset) push(cur, L-inset);
  return best;
}
function bestClearWall(room, minFt, sides){
  sides=sides||['T','B','L','R']; let best=null;
  sides.forEach(s=>{ const [a,b]=longestClearOnSide(room,s), len=(b-a)/FT; if(len>=(minFt||2)&&(!best||len>best.len)) best={side:s,len}; });
  return best;
}
// place a module centered at a local wall position (px along the wall)
function placeModAt(id, room, side, centerLocal, lenFt){
  const def=MODULES[id];
  addModule(id); const g=layer.find('.modular').slice(-1)[0];
  if(def.kind==='run'){ g.setAttr('wft',lenFt); g.offsetX(lenFt*FT/2); }
  const dpx=def.depthFt*FT, rx=room.x(),ry=room.y(),rw=room.width(),rh=room.height();
  let cx,cy,rot;
  if(side==='T'){ rot=0;   cx=rx+centerLocal; cy=ry+WALL_HALF+dpx/2; }
  else if(side==='B'){ rot=180; cx=rx+centerLocal; cy=ry+rh-WALL_HALF-dpx/2; }
  else if(side==='L'){ rot=270; cy=ry+centerLocal; cx=rx+WALL_HALF+dpx/2; }   // front (+y) faces into the room
  else { rot=90; cy=ry+centerLocal; cx=rx+rw-WALL_HALF-dpx/2; }
  g.rotation(rot); g.position({x:cx,y:cy}); redrawModule(g); repriceModule(g);
  return g;
}
// the free stretches (px along the wall, from the room's corner) of one wall of a unit's room at the unit's height
function freeAlong(g, room, side){
  const def=MODULES[g.getAttr('modType')]||{}, rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), H=side==='T'||side==='B';
  const dpx=g.getAttr('dft')*FT, L=H ? rw : rh, inset=WALL_HALF;   // from the side walls' inner faces, as the units on the back wall stand off it
  const lo=def.mountFt||def.baseFt||0, hi=lo+(def.heightFt||g.getAttr('hft')||0);
  const strip=side==='T' ? { x:rx, y:ry, w:rw, h:dpx+WALL_HALF } : side==='B' ? { x:rx, y:ry+rh-dpx-WALL_HALF, w:rw, h:dpx+WALL_HALF }
    : side==='L' ? { x:rx, y:ry, w:dpx+WALL_HALF, h:rh } : { x:rx+rw-dpx-WALL_HALF, y:ry, w:dpx+WALL_HALF, h:rh };
  const occ=openingSpans(room, side, { ignoreWindows:hi<3.2 }).concat(def.mountFt ? [] : swingSpansOnSide(room, side, dpx));
  // a wall panel is cladding on the wall (PD, 14 Dec 2026, the TV wall's pieces): a shelf, a console or a unit stands in front
  // of it, so a panel takes the wall only from another panel (unless one is laid on the other), a unit only from a unit
  const clad=(x, d)=>((d.hl||{}).group==='Wall panelling') || /^(wallPanel|flutedPanel)$/.test((d.hl||{}).role||''), mine=clad(g, def);
  layer.find('.modular').forEach(u=>{ if(u===g || roomOf(u)!==room) return; const d=MODULES[u.getAttr('modType')]||{}, a=d.mountFt||d.baseFt||0, b=a+(d.heightFt||u.getAttr('hft')||0);
    if(!(a<hi-0.05 && b>lo+0.05)) return;
    if(clad(u, d)!==mine || (mine && (u.getAttr('onPanel') || g.getAttr('onPanel')))) return;
    const t=(((Math.round(u.rotation())%180)+180)%180)!==0, uw=u.getAttr('wft')*FT, ud=u.getAttr('dft')*FT;   // its own footprint, not its outline
    const B={ x:u.x()-(t ? ud : uw)/2, y:u.y()-(t ? uw : ud)/2, w:t ? ud : uw, h:t ? uw : ud }; if(!overlapsRect(strip, { x:B.x+0.5, y:B.y+0.5, w:B.w-1, h:B.h-1 })) return;
    occ.push(H ? [B.x-rx, B.x+B.w-rx] : [B.y-ry, B.y+B.h-ry]); });
  occ.sort((p,q)=>p[0]-q[0]);
  const free=[]; let cur=inset; occ.forEach(([a,b])=>{ if(a>cur) free.push([cur, Math.min(a, L-inset)]); cur=Math.max(cur, b); }); if(cur<L-inset) free.push([cur, L-inset]);
  return { free, L, inset };
}
// the unit on that wall, its back to it and its front into the room, centred `c` px along it
function putOnWall(g, room, side, c){
  const rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), dpx=g.getAttr('dft')*FT;
  g.rotation({ T:0, B:180, L:270, R:90 }[side]);
  g.position(side==='T' ? { x:rx+c, y:ry+WALL_HALF+dpx/2 } : side==='B' ? { x:rx+c, y:ry+rh-WALL_HALF-dpx/2 }
    : side==='L' ? { x:rx+WALL_HALF+dpx/2, y:ry+c } : { x:rx+rw-WALL_HALF-dpx/2, y:ry+c });
  redrawModule(g); repriceModule(g);
}
// a corner unit: an L corner takes either end of a run, a blind corner the end on its blind side (left or right as
// you face it); null for any other unit
function cornerEnd(g){
  const m=MODULES[g.getAttr('modType')]||{}, KK=window.SC_KITCHEN_KIT, it=KK && KK.items && KK.items[(m.v3 && m.v3.of) || (m.hl && m.hl.id) || g.getAttr('modType')];
  const job=it ? it[0] : '', t=((m.hl && (m.hl.code+' '+m.hl.name+' '+(m.hl.role||''))) || '').toUpperCase();
  if(/^(corner-l|wall-corner)$/.test(job) || (!job && /\b(BLC|WLC)/.test(t))) return 'either';
  if(/blind-left|corner-left/.test(job) || (!job && /(BBC|WBC|TBC)\S*LEFT/.test(t))) return 'left';
  if(/blind-right|corner-right/.test(job) || (!job && /(BBC|WBC|TBC)\S*RIGHT/.test(t))) return 'right';
  return null;
}
// a unit let go by hand: on the wall nearest where it was dropped, turned to face the room, in the free stretch of that
// wall nearest the drop at its own height (other units on the wall or in its corners, doors and their swings, and
// windows for a unit that rises past the sill kept clear); a corner unit goes into a free corner, the drop's wall first;
// with no room it goes back where it was (PD, 12 Dec 2026: "We need to test what the manual journey of placing volumes
// and resizing them is": a unit dragged to another wall stayed side-on, one dropped on the run sat on the unit there,
// and "for the corner, L corner, it's just about placing that piece and then figuring it out afterwards")
function seatModule(g, from){
  if(window.SC_WR_DROP){ const w=SC_WR_DROP(g, from); if(w) return w; }   // a wardrobe dragged whole (js/wardrobe_extend.js, PD 14 Dec 2026)
  const room=roomOf(g), def=MODULES[g.getAttr('modType')]; if(!room || !def || /island/i.test(((def.hl||{}).group||'')+' '+(def.n||''))) return null;
  const at={ x:g.x(), y:g.y() }, rx=room.x(), ry=room.y(), rw=room.width(), rh=room.height(), wpx=g.getAttr('wft')*FT;
  const dist={ T:at.y-ry, B:ry+rh-at.y, L:at.x-rx, R:rx+rw-at.x }, sides=Object.keys(dist).sort((a,b)=>dist[a]-dist[b]), corner=cornerEnd(g);
  const fitIn=(free, want)=>free.filter(([a,b])=>b-a>=wpx-1).map(([a,b])=>{ const c=Math.max(a+wpx/2, Math.min(b-wpx/2, want)); return { c, d:Math.abs(c-want) }; }).sort((p,q)=>p.d-q.d)[0];
  if(corner){
    // facing the unit, its left is the wall's start on the top and right walls and its end on the bottom and left ones
    for(const side of sides){ const { free, L, inset }=freeAlong(g, room, side), startIsLeft=side==='T'||side==='R';
      const ends=corner==='either' ? [inset, L-inset] : [((corner==='left')===startIsLeft) ? inset : L-inset];
      const along=(side==='T'||side==='B') ? at.x-rx : at.y-ry; ends.sort((p,q)=>Math.abs(p-along)-Math.abs(q-along));
      for(const e of ends){ const f=fitIn(free, e); if(f && f.d<=wpx/2+2){ putOnWall(g, room, side, f.c); return { side, put:true, corner:true }; } } }
  }
  const side=sides[0], { free }=freeAlong(g, room, side), along=(side==='T'||side==='B') ? at.x-rx : at.y-ry, fits=fitIn(free, along);
  if(!fits){ if(from){ g.position({ x:from.x, y:from.y }); g.rotation(from.rot); } return { side, put:false }; }
  putOnWall(g, room, side, fits.c);
  return { side, put:true, moved:fits.d>FT*0.25 };
}
// place a module on the longest CLEAR stretch of a wall (never across a door/swing; windows too unless opts.ignoreWindows)
function placeModClear(id, room, side, opts){
  opts=opts||{}; const def=MODULES[id];
  const [a,b]=longestClearOnSide(room,side,opts), availFt=(b-a)/FT, center=(a+b)/2;
  if(def.kind==='run'){
    let lenFt=availFt-0.3; if(opts.maxLen) lenFt=Math.min(lenFt,opts.maxLen);
    if(lenFt<(def.minLenFt||2)) return null;
    return placeModAt(id, room, side, center, lenFt);
  }
  if(availFt < def.wFt*0.7) return null;
  return placeModAt(id, room, side, center, def.wFt);
}
// place a fixed-footprint unit at the END of a wall nearest `nearSide` (e.g. sink in the corner by the door)
function placeModCorner(id, room, side, nearSide){
  const def=MODULES[id], rw=room.width(), rh=room.height(), halfPx=(def.wFt/2+0.35)*FT;
  let centerLocal;
  if(side==='T'||side==='B') centerLocal = (nearSide==='R') ? rw-halfPx : halfPx;   // along x
  else                       centerLocal = (nearSide==='B') ? rh-halfPx : halfPx;   // along y
  return placeModAt(id, room, side, centerLocal, def.wFt);
}
// keep-out rectangles: door swing zones + placed modular footprints (world coords)
function boxOf(g){ const b=g.getClientRect({relativeTo:layer}); return {x:b.x,y:b.y,w:b.width,h:b.height}; }
function overlapsRect(A,B){ return A.x<B.x+B.w && A.x+A.w>B.x && A.y<B.y+B.h && A.y+A.h>B.y; }
function insideRoom(g, room){ const b=boxOf(g); return b.x>=room.x()-3 && b.y>=room.y()-3 && b.x+b.w<=room.x()+room.width()+3 && b.y+b.h<=room.y()+room.height()+3; }
function furnitureKeepouts(){
  const rects=[];
  layer.find('.room').forEach(room=>{ (room.openings||[]).forEach(o=>{ if(o.getAttr('openType')!=='door' || o.getAttr('slide')) return;   // sliding doors eat no floor space
    const side=o.getAttr('side'), c=o.getAttr('off'), w=o.getAttr('wpx'), d=w+8, rx=room.x(),ry=room.y(),rw=room.width(),rh=room.height();
    if(side==='T') rects.push({x:rx+c-w/2,y:ry,w:w,h:d});
    else if(side==='B') rects.push({x:rx+c-w/2,y:ry+rh-d,w:w,h:d});
    else if(side==='L') rects.push({x:rx,y:ry+c-w/2,w:d,h:w});
    else rects.push({x:rx+rw-d,y:ry+c-w/2,w:d,h:w});
  }); });
  layer.find('.modular').forEach(g=> rects.push(boxOf(g)));   // don't stack loose props on modular units
  if(window.SC_STAIR_KEEPOUTS) SC_STAIR_KEEPOUTS().forEach(r=>rects.push(r));   // a staircase, and the opening over the stairs below (js/floors.js)
  return rects;
}
// place a loose SKU, then nudge it out of any keep-out zone; omit (unless keep) if none clears
function placeSkuSafe(id, room, fx, fy, rot, rects, keep){
  const g=placeSkuIn(id, room, fx, fy, rot); if(!g) return null;
  const clear=()=>{ const b=boxOf(g); return !rects.some(r=>overlapsRect(b,r)) && insideRoom(g,room); };
  if(clear()) return g;
  const rw=room.width(), rh=room.height(), tries=[];
  for(let dx=-0.3;dx<=0.3;dx+=0.1) for(let dy=-0.3;dy<=0.3;dy+=0.1){ if(!dx&&!dy) continue; tries.push([fx+dx,fy+dy]); }
  tries.sort((p,q)=>Math.hypot(p[0]-fx,p[1]-fy)-Math.hypot(q[0]-fx,q[1]-fy));
  for(const [nfx,nfy] of tries){ g.position({x:room.x()+rw*nfx, y:room.y()+rh*nfy}); if(clear()) return g; }
  if(keep){ g.position({x:room.x()+rw*fx, y:room.y()+rh*fy}); return g; }
  g.destroy(); return null;
}
// Per-bedroom layout plan (cached on the room), so the modular pass (wardrobe) and the loose pass (bed)
// agree on walls and never fight over one:
//  - a bedroom needs a wardrobe ONLY if it has no attached dress room (else the dress holds it);
//  - the bed's headboard goes on the longest clear wall; the wardrobe goes on the FOOT wall (opposite
//    the headboard) when that's clear, else another clear wall — never the bed's wall.
// the bedroom a dress actually serves (mirrors autoOpenings: the master, else the largest adjacent bed)
function dressBedroom(dress){
  const beds=neighborsAll(dress).filter(n=>n.rtype==='bed');
  return (beds.find(n=>n.node.getAttr('roomLabel')==='M. Bedroom')||beds.sort((a,b)=>(b.b-b.a)-(a.b-a.a))[0]||{}).node||null;
}
// One-time, per-room layout overrides — design decisions that aren't general rules (by room label):
//  bedSide: force the headboard wall · dropWindows: don't generate a window on these walls.
const ROOM_LAYOUT = {
  'Bedroom 2':  { bedSide:'B', dropWindows:['B'] },   // user: bed on the south wall (window removed)
  'M. Bedroom': { bedSide:'R', dresserSide:'B', dressDoor:'S' },   // user: bed on east wall (centred), dresser south, dress door to the south end
};
// pick the wardrobe wall for a given bed wall S: a clean FOOT wall first, else the best clear side wall,
// never a balcony wall; avoids putting the wardrobe on the room's entry/door wall when it can.
// a small bedroom's wardrobe slides, so its wall is first one a sliding wardrobe fits (the narrowest slider, made to the
// wall, and its filler), where the bed still stands clear; only where none does is it hinged
function pickWardrobeWall(room, S){
  const sl=slidingMinFt(room); if(sl){ const w=wardrobeWallFor(room, S, sl, true); if(w) return w; }
  return wardrobeWallFor(room, S, WARD_MIN_FT, false);
}
function slidingMinFt(room){
  if(!wardrobeSlides(room)) return 0; const ids=(window.HL_ROLE||{}).wardrobeSliding||[]; if(!ids.length) return 0;
  const mm=Math.min(...ids.map(id=>{ const s=window.HL_SIZES && MODULES[id] && HL_SIZES(MODULES[id]); return s ? s.min : ((MODULES[id]||{}).wFt||99)*304.8; }));
  return Math.max(WARD_MIN_FT, (mm+100)/304.8);
}
function wardrobeWallFor(room, S, minFt, strict){
  const rw=room.width()/FT, rh=room.height()/FT;
  const alongClear=s=>{ const sp=longestClearOnSide(room,s); return (sp[1]-sp[0])/FT; };
  const depthOf=s=> (s==='T'||s==='B') ? rh : rw;
  const isBalcony=s=> (room.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('slide'));
  const hasDoor =s=> (room.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='door' && !o.getAttr('slide'));
  const foot=oppSide(S), bd=bedDims(room), clr=wardrobeClearFt(room), across=(S==='T'||S==='B') ? rw : rh;   // the room along the headboard wall
  // the bed first (PD, 21 Oct 2026: "the bed must be placed first, and the detailing should be done around it"): a foot
  // wall only where the room is deep enough for this bed, the floor its wardrobe opens into and the wardrobe; a side
  // wall only where the bed can stand clear of that floor
  if(!isBalcony(foot)&&!hasDoor(foot)&&depthOf(S)>=bd.L+clr+WARD_D_FT&&alongClear(foot)>=minFt) return foot;   // clean foot wall
  const sideCands=['T','B','L','R'].filter(s=>s!==S&&s!==foot&&!isBalcony(s)&&alongClear(s)>=minFt&&across-bd.W>=WARD_D_FT+clr)
    .sort((a,b)=> (hasDoor(a)-hasDoor(b)) || (alongClear(b)-alongClear(a)));                                                    // prefer door-free, then longest
  if(sideCands.length) return sideCands[0];
  if(strict) return null;                                                                                                       // a slider's wall only where the bed stands clear
  if(!isBalcony(foot)&&alongClear(foot)>=minFt) return foot;                                                             // foot even with a door
  const any=['T','B','L','R'].filter(s=>s!==S&&!isBalcony(s)&&alongClear(s)>=minFt).sort((a,b)=>alongClear(b)-alongClear(a));
  return any[0]||null;
}
// BEDROOM LAYOUT — decide the BED wall first, choosing the orientation that best fits the bed AND leaves a
// good wall for the wardrobe; everything else (wardrobe, nightstands) follows. Bed: headboard against S;
// WIDTH (5') runs along S, LENGTH (6.5') into the room.
const BED_W_FT=5.0, BED_L_FT=6.5, BED_CLR_FT=2.0, WARD_D_FT=2.0, WARD_MIN_FT=4.0;
// the bed planned for a bedroom (js/hl_reveal.js bedIdFor, one line a room), its width and length in ft
function bedDims(room){ const id=window.bedIdFor ? bedIdFor(room) : 'w_bed', b=SKUS[id]||{}, x=b.w||BED_W_FT, y=b.d||BED_L_FT; return { W:Math.min(x,y), L:Math.max(x,y) }; }
// a bedroom's wardrobes slide where the brief asks or the room is small (PD, 21 Oct 2026: "in rooms below a certain size,
// we must do the wardrobe as a sliding wardrobe instead of a hinged wardrobe. The sliding wardrobes require less space"):
// small is js/space_rules.js SMALL.bedroom (under 120 sq ft, or under 10.5 ft wide); the floor in front either needs
function wardrobeSlides(room){ return !!((window.HL_BRIEF_SLIDING ? HL_BRIEF_SLIDING() : (window.HL_PLAN||{}).sliding) || (room && room.getAttr('rtype')==='bed' && window.SpaceRules && SpaceRules.small && SpaceRules.small.bedroom(room))); }
function wardrobeClearFt(room){ const SM=(window.SPACE_RULES||{}).small||{}; return wardrobeSlides(room) ? (SM.slidingFrontFt||2) : (SM.hingedFrontFt||2.5); }
function planBedroom(room){
  if(!room) return null;
  const cached=room.getAttr('bedPlan'); if(cached) return cached;
  const hasDress=neighborsAll(room).some(n=>n.rtype==='dress' && dressBedroom(n.node)===room);   // served-by-dress, not just adjacent
  // a layout chosen for this room (js/room_layouts.js): its bed wall and wardrobe wall, while the room still takes them
  const ch=window.SCLayouts ? SCLayouts.choice(room) : null;
  if(ch && ch.bed){ const o=bedroomOptions(room).find(x=>x.side===ch.bed && (hasDress || !ch.ward || x.wardrobeSide===ch.ward));
    if(o){ const plan={ hasDress, bedSide:o.side, wardrobeSide:hasDress ? null : o.wardrobeSide, underWindow:!!o.underWindow, chosen:true }; room.setAttr('bedPlan', plan); return plan; } }
  const ov=ROOM_LAYOUT[room.getAttr('roomLabel')];
  if(ov && ov.bedSide){   // per-room override: force the headboard wall, wardrobe follows
    const plan={hasDress, bedSide:ov.bedSide, wardrobeSide: hasDress?null:pickWardrobeWall(room, ov.bedSide)};
    room.setAttr('bedPlan', plan); return plan;
  }
  const rw=room.width()/FT, rh=room.height()/FT, sides=['T','B','L','R'];
  const alongClear=s=>{ const sp=longestClearOnSide(room,s); return (sp[1]-sp[0])/FT; };   // clear run along the wall
  const depthOf=s=> (s==='T'||s==='B') ? rh : rw;                                            // room depth from that wall
  const hasWindow=s=> (room.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='window');
  const hasDoor  =s=> (room.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='door' && !o.getAttr('slide'));
  const isBalcony=s=> (room.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('slide'));   // balcony slider wall — keep clear
  // the floor round the bed (PD, 22 Oct 2026: "Beds need walking space all around", 2 ft): along both sides to the walls
  // across, a wardrobe on a side wall standing back by the floor its shutters open into, and at the foot to the wall or
  // the wardrobe there (js/space_rules.js keeps it as the bed is laid; here the bed's wall is chosen for it)
  // (a small bedroom: one long side may stand at the wall, PD 22 Oct 2026)
  const oneSide=!!(window.SpaceRules && SpaceRules.small && SpaceRules.small.bedroom && SpaceRules.small.bedroom(room));
  const keepsFloor=(S, wSide)=>{ const bd=bedDims(room), A=BED_CLR_FT, clr=wardrobeClearFt(room), across=((S==='T'||S==='B') ? rw : rh)-0.25, deep=depthOf(S)-0.25;
    const foot=wSide===oppSide(S), side=!!wSide && !foot;
    return deep >= bd.L+(foot ? WARD_D_FT+Math.max(A, clr) : A) && across >= bd.W+(oneSide ? 1 : 2)*A+(side ? WARD_D_FT+Math.max(0, clr-A) : 0); };
  let best=null; const all=[];                            // every bed wall and wardrobe wall that works, for the room's layouts
  const scoreOf=(S, wSide, floor, clearS)=>{ let score = wSide===oppSide(S) ? 6 : (wSide?3:0);     // bonus if the wardrobe lands on the foot wall (classic)
    if(floor) score+=10;                                   // the bed keeps its floor (a must-have, bed.around)
    if(!hasWindow(S)) score+=1.5;                          // headboard on a solid wall
    if(!hasDoor(S))   score+=1.5;                          // headboard not on the door wall
    if(clearS >= BED_W_FT+3) score+=1;                     // room for two nightstands
    return score + Math.min(depthOf(S),20)*0.04; };        // a bit of breathing room in front of the bed
  // a headboard under a window only where no solid stretch of wall keeps the floor round the bed
  [false, true].forEach(underWindow=>{ if(best && best.floor) return;
  const clearOf=s=>{ const sp=longestClearOnSide(room, s, underWindow ? { ignoreWindows:true } : undefined); return (sp[1]-sp[0])/FT; };
  sides.forEach(S=>{
    if(isBalcony(S)) return;                              // never a headboard on the balcony wall
    if(clearOf(S) < bedDims(room).W+0.2) return;          // this bed won't fit along this wall
    if(depthOf(S)  < bedDims(room).L+BED_CLR_FT) return;   // room too shallow to lie this bed here
    if(underWindow && alongClear(S) >= bedDims(room).W+0.2) return;   // tried already, on its solid stretch
    let wSide = hasDress ? null : pickWardrobeWall(room, S);
    if(!hasDress && !wSide) return;                       // needs a wardrobe wall but none available -> invalid bed wall
    // the wardrobe wall picked costs the bed its floor: another wall a wardrobe takes that keeps it (22 Oct 2026: the 2 BHK
    // test plan's slider went on the foot wall, 1.6 ft from the bed, where the side wall kept 2 ft both sides)
    if(!hasDress && !keepsFloor(S, wSide)){ const alt=['T','B','L','R'].filter(x=>x!==S && x!==wSide && !isBalcony(x) && alongClear(x)>=WARD_MIN_FT && !(x===oppSide(S) && hasDoor(x))).find(x=>keepsFloor(S, x)); if(alt) wSide=alt; }
    const floor=keepsFloor(S, wSide);
    if(underWindow && !floor) return;
    const score=scoreOf(S, wSide, floor, clearOf(S));
    if(!best || score>best.score) best={side:S, wardrobeSide:wSide, score, floor, underWindow};
    all.push({ side:S, wardrobeSide:wSide, score, floor, underWindow });
    // the same bed wall with the wardrobe on another wall that keeps the bed its floor
    if(!hasDress) ['T','B','L','R'].filter(x=>x!==S && x!==wSide && !isBalcony(x) && alongClear(x)>=WARD_MIN_FT && !(x===oppSide(S) && hasDoor(x)) && keepsFloor(S, x))
      .forEach(x=>all.push({ side:S, wardrobeSide:x, score:scoreOf(S, x, true, clearOf(S))-0.5, floor:true, underWindow }));
  }); });
  // no wall takes both the bed and a wardrobe (the compact 2 BHK's master: four doors and two windows): the bed on the wall
  // that keeps its floor, a solid one first, and no wardrobe
  if(!best && !hasDress) [false, true].forEach(underWindow=>{ if(best) return; sides.forEach(S=>{
    if(isBalcony(S) || depthOf(S) < bedDims(room).L+BED_CLR_FT) return;
    const sp=longestClearOnSide(room, S, underWindow ? { ignoreWindows:true } : undefined); if((sp[1]-sp[0])/FT < bedDims(room).W+0.2 || !keepsFloor(S, null)) return;
    const score=(hasWindow(S) ? 0 : 1.5)+(hasDoor(S) ? 0 : 1.5); if(!best || score>best.score) best={ side:S, wardrobeSide:null, score, floor:true, underWindow }; }); });
  if(!best){ const s=(bestClearWall(room,4)||{side:'T'}).side; best={side:s, wardrobeSide: hasDress?null:pickWardrobeWall(room,s)}; }
  const plan={hasDress, bedSide:best.side, wardrobeSide:best.wardrobeSide, underWindow:!!best.underWindow};
  room.setAttr('bedPlan', plan); room.setAttr('bedPlans', all.sort((a,b)=>(b.floor-a.floor) || (b.score-a.score))); return plan;
}
// the bed and wardrobe walls a bedroom takes, best first, each keeping the bed its floor where it can (js/room_layouts.js)
function bedroomOptions(room){
  if(!room) return [];
  let all=room.getAttr('bedPlans');
  if(!all){ const was=room.getAttr('bedPlan'); room.setAttr('bedPlan', null); const ch=window.SCLayouts && SCLayouts.choice(room); if(ch) SCLayouts.hold(true);
    try{ planBedroom(room); } finally { if(ch) SCLayouts.hold(false); }
    all=room.getAttr('bedPlans') || []; room.setAttr('bedPlan', was); }
  const seen=new Set(); return all.filter(o=>{ const k=o.side+'|'+(o.wardrobeSide||''); if(seen.has(k)) return false; seen.add(k); return true; });
}
window.bedroomOptions=bedroomOptions;
/* ---- refined modular core (opening-aware): units sit only on clear wall stretches ---- */
function plotModularCore(K,M,B2,B3,LV){
  if(K){
    // L-SHAPED KITCHEN, geometry-driven (cabinetry may sit in front of windows, never in front of a door):
    //  long wall -> base+wall runs + hob + chimney · sink leg (under the window) -> base + sink at the door-side corner
    //  · tall unit on the remaining wall · the door wall stays clear.
    const kw={ignoreWindows:true};
    const kHasDoor=s=>(K.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='door' && !o.getAttr('slide'));
    const kHasWindow=s=>(K.openings||[]).some(o=>o.getAttr('side')===s && o.getAttr('openType')==='window');
    const kClr=s=>{ const sp=longestClearOnSide(K,s,kw); return sp[1]-sp[0]; };
    const doorWall=['T','B','L','R'].find(kHasDoor);
    const nonDoor=['T','B','L','R'].filter(s=>!kHasDoor(s));
    const mainWall=nonDoor.slice().sort((a,b)=>kClr(b)-kClr(a))[0] || 'L';        // the long run
    const arms=['T','B','L','R'].filter(s=>!kHasDoor(s) && s!==mainWall && s!==oppSide(mainWall));  // walls perpendicular to the long run
    const sinkWall=arms.find(kHasWindow) || arms[0] || oppSide(mainWall);          // sink under the window (classic)
    const tallWall=arms.find(s=>s!==sinkWall) || oppSide(sinkWall);
    placeModClear('kBaseRun', K, mainWall, kw); placeModClear('kWallRun', K, mainWall, kw);   // long wall: runs + hob + chimney
    placeModClear('hob',      K, mainWall, kw); placeModClear('chimney', K, mainWall, kw);
    placeModClear('kBaseRun', K, sinkWall, kw);                                     // second leg (under window)
    placeModCorner('sink',    K, sinkWall, doorWall||'R');                          // sink at the corner nearest the door
    if(tallWall) placeModClear('tallOven', K, tallWall, kw);                        // tall unit on the remaining wall
  }
  [M,B2,B3].forEach(bd=>{ if(!bd) return; const p=planBedroom(bd); if(p.wardrobeSide) placeModClear('wardrobeRun', bd, p.wardrobeSide, {maxLen:8}); });  // wardrobe only where there's no dress, on the foot wall
  // every walk-in, not only the one named "Dress" (js/hl_reveal.js plotModularCore, 6 Nov 2026)
  layer.find('.room').filter(r=>r.getAttr('rtype')==='dress' && !/\(\d+\)$/.test(r.getAttr('roomLabel')||'')).forEach(DR=>{ const w=bestClearWall(DR,3); if(w) placeModClear('wardrobeRun', DR, w.side, {maxLen:7}); });   // dress holds the WARDROBE only (dresser goes to the bedroom — the tiny dress can't fit both)
  // the DRESSER lives in the bedroom the dress serves, on its override wall (or a free wall) — never crammed into the dress
  [M,B2,B3].forEach(bd=>{ if(!bd) return; const p=planBedroom(bd); if(!p.hasDress) return;
    const ov=ROOM_LAYOUT[bd.getAttr('roomLabel')]||{}; let ds=ov.dresserSide;
    if(!ds){ const w=bestClearWall(bd,3,['T','B','R','L'].filter(s=>s!==p.bedSide)); ds=w&&w.side; }
    if(ds) placeModClear('dresser', bd, ds); });
  if(LV){ const tw=bestClearWall(LV,5,['L','B','R']); const used=[]; if(tw){ placeModClear('tvCabinet', LV, tw.side); used.push(tw.side); }
          used.push('R');                                                                              // reserve the east wall for the glass display
          const cw=bestClearWall(LV,3,['T','B','L'].filter(s=>!used.includes(s))); if(cw) placeModClear('crockery', LV, cw.side);   // crockery on a free wall (not the east)
          const vest=neighborsAll(LV).filter(n=>n.rtype==='vestibule')[0];                            // glass display on the east wall, at the corner nearest the vestibule
          placeModCorner('glassDisplay', LV, 'R', (vest&&vest.side)||'B'); }
  // added scope (raises the home toward a full fit-out): vanities in wet rooms, a study, a foyer shoe cabinet
  layer.find('.room').forEach(r=>{ const t=r.getAttr('rtype'); if(t==='toilet'||t==='stoilet'){ const w=bestClearWall(r,2); if(w) placeModClear('vanity', r, w.side); } });
  const SB=B3||B2; if(SB){ const p=planBedroom(SB), free=['T','B','R','L'].filter(s=>s!==p.bedSide&&s!==p.wardrobeSide); const w=bestClearWall(SB,3,free); if(w) placeModClear('studyDesk', SB, w.side); }
  const VB=roomByLabel('Vestibule'); if(VB){ const w=bestClearWall(VB,2); if(w) placeModClear('shoeCabinet', VB, w.side); }
}
/* ---- anchor helpers for rule-based furnishing ---- */
// which wall a modular unit sits on, from its rotation (0=T,180=B,90=L,270=R)
function modSide(g){ const r=((Math.round(g.rotation())%360)+360)%360; return r===0?'T':r===180?'B':r===270?'L':r===90?'R':'T'; }
function findMod(room, type){ return layer.find('.modular').find(g=> g.getAttr('modType')===type && roomOf(g)===room); }
// place a SKU at absolute world coords (used to align a piece to an anchor); mountFt lifts it in 3D
function placeSkuAt(id, x, y, rot, mountFt){
  if(!SKUS[id]) return null; addSku(id); const g=layer.find('.sku').slice(-1)[0];
  g.rotation(rot||0); g.position({x:snap(x), y:snap(y)}); if(mountFt) g.setAttr('mountFt', mountFt);
  return g;
}
// facing conventions (top-view sprite / GLB front), tuned against the 3D view
const TV_ROT     = {T:0, B:180, L:90, R:270};   // TV faces off its wall into the room
const SOFA_ROT   = {L:270, R:90, T:180, B:0};   // sofa faces back toward the TV wall
const DCHAIR_ROT = {top:180, bottom:0, left:270, right:90};  // a dining chair faces INWARD toward its table
const BED_ROT    = {T:0, B:180, L:270, R:90};   // headboard tucked against the wall (bed model's head points up at rot 0)

// how far along the inward normal a piece can sit while staying clear of keep-outs (door swings / modular)
function fitDist(id, ax, ay, nx, ny, startFt, minFt, KO){
  const s=SKUS[id]; if(!s) return startFt;
  const half=Math.max(s.w,s.d,1)*FT/2;
  for(let f=startFt; f>=minFt; f-=0.5){
    const cx=ax+nx*f*FT, cy=ay+ny*f*FT, R={x:cx-half,y:cy-half,w:half*2,h:half*2};
    if(!KO.some(k=>overlapsRect(R,k))) return f;
  }
  return minFt;
}
// tuck dining chairs neatly around a placed table (2 per longer side); a blocked chair is nudged
// toward the table / along the edge before it's dropped, so we don't lose seats to a tight corner
function arrangeDining(dt, KO){
  const bb=dt.getClientRect({relativeTo:layer});                 // true world footprint (handles table rotation)
  const tx=bb.x+bb.width/2, ty=bb.y+bb.height/2, tw=bb.width, td=bb.height, gap=0.7*FT;
  const clear=g=> !(KO && KO.some(r=>overlapsRect(boxOf(g),r)));
  // seat at edge point (ex,ey); (nx,ny)=inward pull toward table, (ax,ay)=along-edge axis for lateral shift
  const seat=(ex,ey,nx,ny,ax,ay,rot)=>{
    const g=placeSkuAt('diningChair', ex, ey, rot); if(!g) return;
    if(clear(g)) return;
    for(const pull of [0.35,0.7,1.0]) for(const s of [0,0.6,-0.6,1.1,-1.1]){
      g.position({x:ex+nx*pull*gap+ax*s*FT, y:ey+ny*pull*gap+ay*s*FT}); if(clear(g)) return;
    }
    g.destroy();
  };
  if(tw>=td){ const xs=[tx-tw*0.24, tx+tw*0.24];
    xs.forEach(x=> seat(x, ty-td/2-gap, 0,+1, 1,0, DCHAIR_ROT.top));     // top edge, pull down toward table
    xs.forEach(x=> seat(x, ty+td/2+gap, 0,-1, 1,0, DCHAIR_ROT.bottom));  // bottom edge, pull up
  } else { const ys=[ty-td*0.24, ty+td*0.24];
    ys.forEach(y=> seat(tx-tw/2-gap, y, +1,0, 0,1, DCHAIR_ROT.left));    // left edge, pull right
    ys.forEach(y=> seat(tx+tw/2+gap, y, -1,0, 0,1, DCHAIR_ROT.right));   // right edge, pull left
  }
}
// a coherent LIVING zone anchored to the TV cabinet + a DINING zone on the far side of the room
function furnishLivingDining(LV, KO){
  const rx=LV.x(), ry=LV.y(), rw=LV.width(), rh=LV.height();
  const tvCab=findMod(LV,'tvCabinet'), tvSide=tvCab?modSide(tvCab):'L', vertical=(tvSide==='L'||tvSide==='R');
  if(tvCab) placeSkuAt('tv', tvCab.x(), tvCab.y(), TV_ROT[tvSide], (tvCab.getAttr('hft')||1.6)*0.9);  // TV on the unit
  // anchor point on the TV wall (cabinet centre) + inward normal
  let ax,ay,nx,ny;
  if(tvSide==='L'){      ax=rx;    ay=tvCab?tvCab.y():ry+rh*0.34; nx=1;  ny=0; }
  else if(tvSide==='R'){ ax=rx+rw; ay=tvCab?tvCab.y():ry+rh*0.34; nx=-1; ny=0; }
  else if(tvSide==='T'){ ax=tvCab?tvCab.x():rx+rw*0.34; ay=ry;    nx=0;  ny=1; }
  else {                 ax=tvCab?tvCab.x():rx+rw*0.34; ay=ry+rh; nx=0;  ny=-1; }
  // sofa faces the TV across a comfortable viewing distance (pulled in if a keep-out is in the way)
  const perpFt=vertical?rw/FT:rh/FT;
  const viewFt=fitDist('w_sofa3', ax,ay,nx,ny, Math.min(11,Math.max(7,perpFt*0.42)), 6, KO);
  const cbx=ax+nx*viewFt*FT*0.5, cby=ay+ny*viewFt*FT*0.5;                 // coffee-table point (midway)
  addRugIn(LV, (cbx-rx)/rw, (cby-ry)/rh, vertical?8:11, vertical?11:8, '#b9c2cc');   // rug under the group
  placeSkuAt('w_sofa3', ax+nx*viewFt*FT, ay+ny*viewFt*FT, SOFA_ROT[tvSide]);
  const ct=SKUS.coffeeRound;                                                // its long side along the sofa, facing it
  placeSkuAt('coffeeRound', cbx, cby, ct && (ct.w>=ct.d)===vertical ? 90 : 0);
  const px=vertical?0:1, py=vertical?1:0, toward=((rx+rw/2-cbx)*px+(ry+rh/2-cby)*py)>=0?1:-1;  // sits toward the room centre
  // ...and faces back toward the group. accentChair's front is opposite the dining-chair convention (+180).
  const acRot = vertical ? (toward>0?180:0) : (toward>0?270:90);
  placeSkuAt('accentChair', cbx+px*toward*4.5*FT, cby+py*toward*4.5*FT, acRot);
  placeSkuSafe('plantTall', LV, tvSide==='R'?0.06:0.94, 0.08, 0, KO, false);
  // DINING: table on the far side, PARALLEL to the TV cabinet and IN LINE with it (same centre line across the room)
  let dfx,dfy;
  if(tvSide==='L'){ dfx=0.74; dfy=0.55; } else if(tvSide==='R'){ dfx=0.26; dfy=0.55; }
  else if(tvSide==='T'){ dfx=0.5; dfy=0.74; } else { dfx=0.5; dfy=0.26; }
  if(tvCab){ if(vertical) dfy=(tvCab.y()-ry)/rh; else dfx=(tvCab.x()-rx)/rw; }   // in line with the TV cabinet
  const longHoriz=SKUS['w_dining'] && SKUS['w_dining'].w>=SKUS['w_dining'].d;   // table's long axis horizontal at rot 0?
  const wantHoriz=!vertical;                                                    // TV on a vertical wall -> table long axis vertical (parallel)
  const dtRot=(longHoriz===wantHoriz)?0:90;
  const dt=placeSkuSafe('w_dining', LV, dfx, dfy, dtRot, KO, true);
  if(dt) arrangeDining(dt, KO);
}
// a bed is the queen (w_bed) or, in a premium home's bigger bedrooms, the king (hlf_bed_king): js/hl_reveal.js bedIdFor
function isBedSku(id){ if(/^(w_bed|hlf_bed|hlf_hl_bed)/.test(id||'')) return true;                 // the HomeLane bed lines (HL-BED-*) too
  // and a store bed (a child's single, a bed swapped in from Replace): the bedroom rules find it as they find ours (21 Oct 2026)
  const m=(typeof SKU_META!=='undefined' && SKU_META[id]) || null, h=(m&&m.hl)||{}, n=(typeof SKUS!=='undefined' && SKUS[id] && SKUS[id].name) || (m&&m.n) || '';
  // (SKU Creator V2's HomeLane beds by their line, hl.params.design: Stella's and Gemma's names don't say "bed", 16 Nov 2026)
  if(/furniture\.beds/.test(h.category||'') && h.params && h.params.design) return true;
  return /furniture\.(beds|kids)/.test(h.category||'') && /\bbeds?\b|bunk/i.test(n) && !/bedside|bed ?sheet|mattress$/i.test(n); }
window.isBedSku=isBedSku;
// place the bed with its HEADBOARD tucked flush against the best (longest-clear) wall, foot into the room
function placeBed(room){
  if(!room) return null;
  const P=planBedroom(room)||{}, side=P.bedSide||'T', sp=longestClearOnSide(room, side, P.underWindow ? { ignoreWindows:true } : undefined), bid=window.bedIdFor ? bedIdFor(room) : 'w_bed';   // under a window: its whole wall
  const rx=room.x(),ry=room.y(),rw=room.width(),rh=room.height();
  // centre the bed on the WALL MIDDLE when it fits there clear (headboard reads centred); else centre of the clear run
  const wallLen=(side==='T'||side==='B')?rw:rh, bedHalf=(SKUS[bid]?SKUS[bid].w:5)*FT/2, mid=wallLen/2;
  let center = (mid-bedHalf>=sp[0]+2 && mid+bedHalf<=sp[1]-2) ? mid : (sp[0]+sp[1])/2;
  // a wardrobe on a side wall keeps its floor: the bed stands that far from it (the bed first, the rest round it: 21 Oct 2026)
  const ws=(planBedroom(room)||{}).wardrobeSide, need=(WARD_D_FT+wardrobeClearFt(room))*FT;
  if(ws && ws!==side && ws!==oppSide(side)){ const low=(side==='T'||side==='B') ? ws==='L' : ws==='T';
    center = low ? Math.max(center, need+bedHalf) : Math.min(center, wallLen-need-bedHalf); center=Math.max(sp[0]+bedHalf, Math.min(sp[1]-bedHalf, center)); }
  let x,y;
  if(side==='T'||side==='B'){ x=rx+center; y=(side==='T')?ry+150:ry+rh-150; }
  else { y=ry+center; x=(side==='L')?rx+150:rx+rw-150; }
  const g=placeSkuAt(bid, x, y, BED_ROT[side]); if(!g) return null;
  g.setAttr('bedSide', side);
  const bb=g.getClientRect({relativeTo:layer}), inset=WALL_HALF+2;   // push flush using the true rotated bbox
  if(side==='T')      g.y(g.y() + (ry+inset - bb.y));
  else if(side==='B') g.y(g.y() + (ry+rh-inset - (bb.y+bb.height)));
  else if(side==='L') g.x(g.x() + (rx+inset - bb.x));
  else                g.x(g.x() + (rx+rw-inset - (bb.x+bb.width)));
  return g;
}
// flank the head of a placed bed with two nightstands (against the same wall)
function placeNightstands(room, bed){
  if(!bed) return; const side=bed.getAttr('bedSide');
  const bb=bed.getClientRect({relativeTo:layer});
  const ns=(SKUS['nightstand']?Math.max(SKUS['nightstand'].w,1.2):1.4)*FT, h=ns/2, gap=2;
  if(side==='T'||side==='B'){ const y=(side==='T')?bb.y+h:bb.y+bb.height-h;
    placeSkuAt('nightstand', bb.x-h-gap, y, 0); placeSkuAt('nightstand', bb.x+bb.width+h+gap, y, 0);
  } else { const x=(side==='L')?bb.x+h:bb.x+bb.width-h;
    placeSkuAt('nightstand', x, bb.y-h-gap, 0); placeSkuAt('nightstand', x, bb.y+bb.height+h+gap, 0);
  }
}
// the three bedrooms by role, each room once. A plan's printed names needn't follow our numbering: a 2 BHK whose second
// bedroom is printed "Bedroom 3" was Bedroom 2 by its role and Bedroom 3 by its name, and got two beds (21 Oct 2026)
// the home's bedrooms, by type and size, not by name (PD, 24 Oct 2026: a trace with a 5.5 x 4.1 ft strip named "Bedroom 2"
// beside the real 13.4 x 12.6 ft "Bedroom-2" furnished the strip and left the room empty): every room typed bed big enough
// for the queen with 2 ft beside it and at its foot (the design check's plan.bedroom-size), one to a name (a room drawn in
// parts is its largest part); the master first (named for it, else the largest), then by the number in the name (Bedroom
// 2 before Bedroom 3, as before), then the rest by size
function homeBedrooms(){
  const q=(typeof SKUS!=='undefined' && SKUS.w_bed) || {}, need=[(q.w||BED_W_FT)+2, (q.d||BED_L_FT)+2].sort((x,y)=>x-y), area=r=>r.width()*r.height(), seen=new Set(), out=[];
  layer.find('.room').filter(r=>r.getAttr('rtype')==='bed').sort((a,c)=>area(c)-area(a)).forEach(r=>{ const name=String(r.getAttr('roomLabel')||'').trim().toLowerCase().replace(/\s*\(\d+\)$/, '');   // (a part v4 numbers, "M. Bedroom (2)", is the room's: one bed, in its largest part; 15 Nov 2026, Pine Forest B1 had two)
    if(name && seen.has(name)) return; if(name) seen.add(name);
    const has=[r.width()/FT, r.height()/FT].sort((x,y)=>x-y); if(has[0]>=need[0] && has[1]>=need[1]) out.push(r); });
  const master=r=>/^m\.?\.?\s*bed|master/i.test(r.getAttr('roomLabel')||''), num=r=>{ const m=String(r.getAttr('roomLabel')||'').match(/(\d+)/); return m ? +m[1] : Infinity; };
  const M=out.find(master) || out[0];
  return M ? [M].concat(out.filter(r=>r!==M).sort((a,c)=>(num(a)-num(c)) || (area(c)-area(a)))) : [];
}
window.homeBedrooms=homeBedrooms;
function bedroomTrio(){ const all=homeBedrooms(); return [all[0]||null, all[1]||null, all[2]||null]; }
function furnishBedroom(room, KO, plant){
  if(!room) return; const bed=placeBed(room); placeNightstands(room, bed);
  if(plant) placeSkuSafe('plantTall', room, plant[0], plant[1], 0, KO, false);
}
/* ---- loose styling props (rule-based + opening-aware): pieces align to anchors and face right ---- */
function plotStyling(){
  const [M, B2, B3]=bedroomTrio(), LV=roomByLabel('Living cum dining');
  const KO=furnitureKeepouts();
  if(LV) furnishLivingDining(LV, KO);
  furnishBedroom(M, KO, [0.88,0.12]); furnishBedroom(B2, KO, null); furnishBedroom(B3, KO, null);
  homeBedrooms().slice(3).forEach(r=>furnishBedroom(r, KO, null));                             // a fourth bedroom and on
}
// z-order: floors at the very bottom, rugs just above them, everything else on top
function restackFloor(){
  layer.find('.rug').forEach(g=>g.moveToBottom());
  layer.find('.room').forEach(r=>r.moveToBottom());
}
// Build the WHOLE design onto the (empty) shell at the current customer's grade/finish:
// modular core + accent walls + rugs + loose furniture. Loose needs the SKU catalogue loaded.
function buildDesign(){
  window.SC_BUILD_RUN=(window.SC_BUILD_RUN||0)+1;                                    // one design: each bedroom a different bed line (js/hl_reveal.js bedIdFor)
  const K=roomByLabel('Kitchen'), [M, B2, B3]=bedroomTrio(), LV=roomByLabel('Living cum dining');
  setRoomDecor();                                   // wall paint + wallpaper accents + services, persona-aware
  plotModularCore(K,M,B2,B3,LV);
  if(typeof currentParams!=='undefined' && currentParams){ setAllGrade(currentParams.startGrade); setAllFinish(currentParams.finish); }
  if(Object.keys(SKUS).length) plotStyling();                // loose props (skip gracefully if catalogue not yet loaded)
  rugsAtBeds();                                              // bedroom rugs at the foot of each bed (the living rug goes with the seating group)
  restackFloor();                                            // rugs beneath furniture, floors beneath rugs
  selectNode(null);
}
// resolve a decor scope ('all' | 'bedrooms' | ['living','kitchen','master', or room labels]) to room nodes
function roomsForScope(scope){   // the scope rule is the engine's (engine/quote.js): the canvas's rooms go through it
  return SCEngine.roomsForScope(plainRooms(), scope).map(p=>p.ref);
}
function featureWallSide(r){ if(r.getAttr('rtype')==='bed'){ const p=planBedroom(r); return (p&&p.bedSide)||'L'; }
  const w=bestClearWall(r,4)||bestClearWall(r,3); return (w&&w.side)||'L'; }
// SERVICES ARE OPT-IN. The base "frame" is an uncharged builder pale paint on every wall; false ceiling,
// designer painting, wallpaper, lighting, electrical are added ONLY where the customer's brief features them
// (signals.decor) — or later, per-room by the designer. Wallpaper is the standard bedroom default.
function setRoomDecor(){
  const d=(currentCustomer&&currentCustomer.signals&&currentCustomer.signals.decor)||{};
  const finish=(currentParams&&currentParams.finish)||'oak';                        // never white (PD, 15 Oct 2026)
  const accentCol=({graphite:'#3a3d44', walnut:'#6e4a30', blue:'#3f5772', sage:'#8a9a86', white:'#b7a794', oak:'#b7a794', acrylic:'#c9b9a6'})[finish]||'#b7a794';
  layer.find('.room').forEach(r=>{ if(r.getAttr('rtype')==='balcony') return;   // base frame: builder paint, no paid services
    r.setAttr('paint', '#f2efe6'); r.setAttr('services', {}); r.setAttr('accent', null); r.setAttr('accent2', null); });
  const turnOn=(rooms,key)=>rooms.forEach(r=>{ const s=r.getAttr('services')||{}; s[key]=true; s.electrical=true; r.setAttr('services', s); });
  // a false ceiling covers every part of a room drawn in parts (js/hl_complete.js HL_FC_PARTS, PD 26 Oct 2026)
  turnOn([...new Set(roomsForScope(d.falseCeiling).flatMap(r=>window.HL_FC_PARTS ? HL_FC_PARTS(r) : [r]))], 'falseCeiling');
  turnOn(roomsForScope(d.lighting),     'lighting');
  turnOn([...new Set(roomsForScope(d.painting).flatMap(r=>window.SCSpace && SCSpace.paint ? SCSpace.paint(r) : [r]))], 'painting');   // designer painting (beyond builder base), on every part of a room's space (js/space_rules.js SCSpace.paint)
  roomsForScope(d.wallpaper).forEach(r=>{ r.setAttr('accent', {side:featureWallSide(r), col:accentCol, wallpaper:true});
    const s=r.getAttr('services')||{}; s.wallpaper=true; s.electrical=true; r.setAttr('services', s); });   // wallpaper on the feature wall
}
// Services cost (5th quote category), off the areas the plan already knows. Returns total + breakdown.
// the canvas's rooms as the single engine reads them (engine/quote.js, PD 15 Oct 2026)
function plainRooms(){ return layer.find('.room').map(r=>({ ref:r, label:r.getAttr('roomLabel'), rtype:r.getAttr('rtype'), wft:r.width()/FT, hft:r.height()/FT,
  services:r.getAttr('services'), optServices:r.getAttr('optServices')||null, accent:r.getAttr('accent'), accent2:r.getAttr('accent2')||null, hlPaint:r.getAttr('hlPaint'), glassPanel:r.getAttr('glassPanel')||null, ceilingSku:r.getAttr('ceilingSku')||null,
  fc:window.HL_FC_SHARE ? HL_FC_SHARE(r) : null })); }   // a part's share of the one false ceiling over a room drawn in parts (js/hl_complete.js)
// ACCEPTED home decor services, priced by the engine at each room's rates (its paint and wallpaper SKUs, else the rate card)
function computeServices(){ return SCEngine.services(plainRooms(), window); }
// RECOMMENDED (optional) home-decor services: costed from signals.decorRecommend, but only in rooms that
// don't already have that service ACCEPTED. These sit outside the quote total as suggestions.
function computeRecServices(){
  return SCEngine.recServices(plainRooms(), (currentCustomer&&currentCustomer.signals&&currentCustomer.signals.decorRecommend)||null, window);
}
// Strip the design back to the empty shell (walls/doors/windows), so a reveal can rebuild it fresh.
function clearDesign(){
  layer.find('.modular').forEach(g=>g.destroy());
  layer.find('.sku').forEach(g=>g.destroy());
  layer.find('.rug').forEach(g=>g.destroy());
  layer.find('.room').forEach(r=>{ r.setAttr('accent', null); r.setAttr('accent2', null); r.setAttr('paint', null); r.setAttr('services', null); });
  selectNode(null); layer.batchDraw();
}

/* ---------------- openings: create, draw symbol, drag along wall ---------------- */
// unit vectors: A = along the wall, N = into the room
function openingVecs(side){
  if(side==='T') return {A:{x:1,y:0}, N:{x:0,y:1}};
  if(side==='B') return {A:{x:1,y:0}, N:{x:0,y:-1}};
  if(side==='L') return {A:{x:0,y:1}, N:{x:1,y:0}};
  return {A:{x:0,y:1}, N:{x:-1,y:0}};             // 'R'
}
function buildOpeningVisual(og){
  og.destroyChildren();
  const type=og.getAttr('openType'), side=og.getAttr('side'), w=og.getAttr('wpx');
  const horiz=(side==='T'||side==='B'), t=WALL_PX;
  // invisible grab area
  og.add(horiz ? new Konva.Rect({x:-w/2,y:-(t/2+8),width:w,height:t+16,fill:'#000',opacity:0.001})
               : new Konva.Rect({x:-(t/2+8),y:-w/2,width:t+16,height:w,fill:'#000',opacity:0.001}));
  if(type==='window'){
    og.add(horiz ? new Konva.Rect({x:-w/2,y:-t/2,width:w,height:t,fill:'#cfe6f5',stroke:'#284180',strokeWidth:1})
                 : new Konva.Rect({x:-t/2,y:-w/2,width:t,height:w,fill:'#cfe6f5',stroke:'#284180',strokeWidth:1}));
    og.add(horiz ? new Konva.Line({points:[-w/2,0,w/2,0],stroke:'#284180',strokeWidth:1})
                 : new Konva.Line({points:[0,-w/2,0,w/2],stroke:'#284180',strokeWidth:1}));
  } else if(type==='door' && og.getAttr('slide')){
    // SLIDING glass door: a glass strip in the opening with two overlapping panels — no swing arc
    const gt=t+2;
    if(horiz){
      og.add(new Konva.Rect({x:-w/2,y:-gt/2,width:w,height:gt,fill:'#cfe6f5',stroke:'#284180',strokeWidth:1}));
      og.add(new Konva.Line({points:[-w/2,-1.5, 2,-1.5], stroke:'#284180', strokeWidth:2}));   // panel 1 (front track)
      og.add(new Konva.Line({points:[-2,1.5,  w/2,1.5], stroke:'#284180', strokeWidth:2}));    // panel 2 (back track)
    } else {
      og.add(new Konva.Rect({x:-gt/2,y:-w/2,width:gt,height:w,fill:'#cfe6f5',stroke:'#284180',strokeWidth:1}));
      og.add(new Konva.Line({points:[-1.5,-w/2, -1.5,2], stroke:'#284180', strokeWidth:2}));
      og.add(new Konva.Line({points:[1.5,-2,  1.5,w/2], stroke:'#284180', strokeWidth:2}));
    }
  } else {
    // door: hide the wall under the opening (white notch), then leaf + swing arc
    og.add(horiz ? new Konva.Rect({x:-w/2,y:-t/2-0.5,width:w,height:t+1,fill:'#ffffff'})
                 : new Konva.Rect({x:-t/2-0.5,y:-w/2,width:t+1,height:w,fill:'#ffffff'}));
    const {A,N}=openingVecs(side);
    const swing=og.getAttr('swing')||'in', hinge=og.getAttr('hinge')||'start';
    const hs=(hinge==='start')?-1:1;
    const hx=A.x*(hs*w/2), hy=A.y*(hs*w/2);                 // hinge point
    const closed={x:-A.x*hs, y:-A.y*hs};                    // hinge -> far jamb (door shut)
    const openD=(swing==='in')?N:{x:-N.x,y:-N.y};           // door open 90° into/out of room
    const tipX=hx+openD.x*w, tipY=hy+openD.y*w;
    og.add(new Konva.Line({points:[hx,hy,tipX,tipY], stroke:'#284180', strokeWidth:2}));   // leaf
    const start=Math.atan2(closed.y,closed.x), end=Math.atan2(openD.y,openD.x);
    let d=end-start; while(d<=-Math.PI)d+=2*Math.PI; while(d>Math.PI)d-=2*Math.PI;
    const rotDeg=((d<0?end:start)*180/Math.PI);
    og.add(new Konva.Arc({x:hx,y:hy,innerRadius:w-1.4,outerRadius:w,angle:90,rotation:rotDeg,fill:'#9fb0d0'})); // swing
  }
}
function onOpeningDrag(og){
  const room=og.room, side=og.getAttr('side');
  let off;
  if(side==='T'||side==='B'){ off=og.x()-room.x(); }
  else { off=og.y()-room.y(); }
  const L=sideAxisLen(room,side), w=og.getAttr('wpx');
  off=Math.max(w/2, Math.min(L-w/2, off));
  og.setAttr('off', off);
  og.position(openingPos(room, side, off));
  renderWalls(room);
  layer.batchDraw();
}
function createOpening(room, side, off, type){
  const L=sideAxisLen(room,side), wpx=(type==='door'?DOOR_W:WIN_W);
  off=Math.max(wpx/2, Math.min(L-wpx/2, off));
  const og=new Konva.Group({name:'opening selectable', draggable:true});
  og.setAttrs({ openType:type, side, off, wpx });
  if(type==='door') og.setAttrs({ dh:DOOR_H, hinge:'start', swing:'in' });
  else og.setAttrs({ sill:WIN_SILL, head:WIN_HEAD });
  og.room=room;
  buildOpeningVisual(og);
  og.position(openingPos(room, side, off));
  og.on('mousedown', ()=>{ if(tool==='select') selectNode(og); });
  og.on('mouseenter', ()=>{ if(tool==='select'&&!panning) stage.container().style.cursor='move'; });
  og.on('mouseleave', ()=>{ if(!panning) stage.container().style.cursor = (tool==='door'||tool==='window'||tool==='room')?'crosshair':'default'; });
  og.on('dragmove', ()=> onOpeningDrag(og));
  og.on('dragend', ()=>{ onOpeningDrag(og); updateSummary(); });
  (room.openings||(room.openings=[])).push(og);
  layer.add(og);
  renderWalls(room);
  layer.batchDraw();
  return og;
}
// find the nearest room wall to a world point (for placement)
function pickWall(pt){
  let best=null;
  layer.find('.room').forEach(room=>{
    const x=room.x(),y=room.y(),w=room.width(),h=room.height();
    [ {side:'T', dist:Math.abs(pt.y-y),     within:pt.x>=x&&pt.x<=x+w, off:pt.x-x},
      {side:'B', dist:Math.abs(pt.y-(y+h)), within:pt.x>=x&&pt.x<=x+w, off:pt.x-x},
      {side:'L', dist:Math.abs(pt.x-x),     within:pt.y>=y&&pt.y<=y+h, off:pt.y-y},
      {side:'R', dist:Math.abs(pt.x-(x+w)), within:pt.y>=y&&pt.y<=y+h, off:pt.y-y},
    ].forEach(e=>{ if(e.within && (!best||e.dist<best.dist)) best={room,side:e.side,off:e.off,dist:e.dist}; });
  });
  return (best && best.dist<=30/stage.scaleX()) ? best : null;
}

/* ---------------- SKUs: render real CC0 models to top-view + 3/4 thumbnails ---------------- */
// A neutral procedural studio environment (no external HDRI file) drives the PBR
// materials so the models read as photoreal, both in thumbnails and the 3D view.
function makeStudioEnv(renderer){
  const pmrem=new THREE.PMREMGenerator(renderer);
  const env=pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return env;
}
let _rend=null, _rendCanvas=null, _env=null;
function offscreenRenderer(){
  if(_rend) return _rend;
  _rendCanvas=document.createElement('canvas');
  _rend=new THREE.WebGLRenderer({canvas:_rendCanvas, alpha:true, antialias:true, preserveDrawingBuffer:true});
  _rend.setPixelRatio(2); _rend.setClearColor(0x000000,0);
  if('outputEncoding' in _rend) _rend.outputEncoding=THREE.sRGBEncoding;
  _rend.toneMapping=THREE.ACESFilmicToneMapping; _rend.toneMappingExposure=1.05;
  _env=makeStudioEnv(_rend);
  return _rend;
}
function renderThumb(obj, size, mode){
  const r=offscreenRenderer();
  let cw=256, ch=256;
  if(mode==='top'){ const a=size.x/size.z; if(a>=1){ cw=256; ch=Math.max(40,Math.round(256/a)); } else { ch=256; cw=Math.max(40,Math.round(256*a)); } }
  r.setSize(cw,ch,false);
  const scene=new THREE.Scene();
  scene.environment=_env;                                   // image-based lighting (PBR)
  scene.add(new THREE.AmbientLight(0xffffff,0.28));
  const d1=new THREE.DirectionalLight(0xffffff,0.85); d1.position.set(3,7,4); scene.add(d1);
  const d2=new THREE.DirectionalLight(0xffffff,0.25); d2.position.set(-4,3,-3); scene.add(d2);
  const holder=obj.clone(true);
  const c=new THREE.Box3().setFromObject(holder).getCenter(new THREE.Vector3());
  holder.position.sub(c); scene.add(holder);
  const rad=Math.max(size.x,size.y,size.z);
  let cam;
  if(mode==='top'){
    const hx=size.x/2*1.012, hz=size.z/2*1.012;
    cam=new THREE.OrthographicCamera(-hx,hx,hz,-hz,0.01,1000);
    cam.position.set(0, rad*5, 0.0001); cam.up.set(0,0,-1); cam.lookAt(0,0,0);
  } else {
    cam=new THREE.PerspectiveCamera(30,1,0.1,1000);
    const dd=rad*2.6; cam.position.set(dd*0.9,dd*0.85,dd); cam.lookAt(0,0,0);
  }
  r.render(scene,cam);
  return _rendCanvas.toDataURL('image/png');   // keep geometry intact (shared with the 3D view)
}
function b64buf(b64){ const bin=atob(b64), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return u.buffer; }
function urlToImage(url){ return new Promise(res=>{ const im=new Image(); im.onload=()=>res(im); im.src=url; }); }
// Loose furniture from SKU Creator comes as a file per piece (data/models, with its picture in data/thumbs), not inside the
// catalogue: a piece is ready at once from its stated size, drawn on the plan as its footprint and shown in the catalogue
// by its picture, and its model is loaded when it is placed (addSku), then drawn from above for the plan and put in the
// 3D view. The headless engine keeps the old path (engine/canvas.cjs sizes every piece itself).
const LAZY={};                      // id -> Promise of its model
function footprintImg(w, d){        // a piece's plan symbol until its model is in: its footprint, softly
  const k=Math.min(256/Math.max(w,d,0.5), 96), c=document.createElement('canvas'); c.width=Math.max(8,Math.round(w*k)); c.height=Math.max(8,Math.round(d*k));
  const x=c.getContext('2d'), r=Math.min(c.width,c.height)*0.12;
  x.fillStyle='#e6e1d8'; x.strokeStyle='#9a958c'; x.lineWidth=2; x.beginPath();
  if(x.roundRect) x.roundRect(1,1,c.width-2,c.height-2,r); else x.rect(1,1,c.width-2,c.height-2); x.fill(); x.stroke();
  return c;
}
function lazySku(id, def){
  const h=def.hl, w=+(h.w_mm/304.8).toFixed(2), d=+(h.d_mm/304.8).toFixed(2), ht=+(h.h_mm/304.8).toFixed(2);
  const top=footprintImg(w, d);
  SKUS[id]={ id, name:def.n, cat:def.c, price:def.p, unit:FT_PER_UNIT, unitX:FT_PER_UNIT, unitY:FT_PER_UNIT, unitZ:FT_PER_UNIT, w, d, h:ht,
    topImg:top, perspURL:h.thumb_url || top.toDataURL('image/png'), proto:null, lazy:h.glb_url };
}
// A model stored compact (KHR_mesh_quantization: its points as 16-bit whole numbers, scaled back on the screen) draws
// right, but this three.js (r137) reads those numbers raw when it tests a click against its triangles, so the click
// missed: a sofa, a bed, a fridge could not be clicked in 3D (PD, 17 Oct 2026). Its points are made plain numbers once,
// as it loads; its size and look are the same.
function plainPoints(root){
  if(!root || !THREE.BufferAttribute) return root;
  root.traverse(o=>{ const g=o.isMesh && o.geometry, a=g && g.attributes && g.attributes.position; if(!a || !a.normalized) return;
    const src=a.isInterleavedBufferAttribute ? a.data.array : a.array, step=a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, at=a.offset||0;
    const k=src instanceof Int16Array ? 32767 : src instanceof Uint16Array ? 65535 : src instanceof Int8Array ? 127 : src instanceof Uint8Array ? 255 : 0; if(!k) return;
    const out=new Float32Array(a.count*3);
    for(let i=0;i<a.count;i++) for(let c=0;c<3;c++) out[i*3+c]=Math.max(src[i*step+at+c]/k, -1);
    g.setAttribute('position', new THREE.BufferAttribute(out, 3)); });
  return root;
}
// load placed pieces' models (once each); the plan's symbols and an open 3D view follow
let _lazyRefresh=null;
function needModels(ids){
  const loader=new THREE.GLTFLoader();
  return Promise.all([...new Set(ids)].map(id=>{
    const S=SKUS[id], def=SKU_META[id]; if(!S || !S.lazy || S.proto) return null;
    // cached by the model file, not the id: an id the reveal points at another piece (w_sofa3 at the sectional, coffeeRound
    // at the round table) once got the first piece's finished load back, so the second was never fetched and its sofa
    // and coffee table were missing in 3D (21 Oct 2026)
    const key=S.lazy;
    // two ids on one model file (coffeeRound and hlf_coffee_round): the second takes the first's model once it is in
    // (10 Dec 2026: it waited on the first's load and was never given one, so it stayed out of 3D)
    if(LAZY[key]) return LAZY[key].then(()=>{ const o=Object.values(SKUS).find(x=>x!==S && x.lazy===key && x.proto); if(!o || S.proto) return;
      Object.assign(S, { unit:o.unit, unitX:o.unitX, unitY:o.unitY, unitZ:o.unitZ, proto:o.proto, topImg:o.topImg });
      clearTimeout(_lazyRefresh); _lazyRefresh=setTimeout(()=>{ if(window.refresh3DIfActive) refresh3DIfActive(); }, 120); });
    return (LAZY[key]=fetch(S.lazy).then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(buf=>new Promise((res,rej)=>loader.parse(buf,'',res,rej))).then(gltf=>{ plainPoints(gltf.scene);
        if(def.rotX||def.rotY){ gltf.scene.rotation.set(THREE.MathUtils.degToRad(def.rotX||0), THREE.MathUtils.degToRad(def.rotY||0), 0); gltf.scene.updateMatrixWorld(true); }
        const size=new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
        let u=FT_PER_UNIT; const hw=Math.max(def.hl.w_mm||0, def.hl.d_mm||0)/304.8, k=hw ? Math.max(size.x,size.z)*u/hw : 1;   // drawn in other units: to its stated size
        if(hw && (k>2 || k<0.5)) u=hw/Math.max(size.x,size.z,1e-4);
        Object.assign(S, { unit:u, unitX:u, unitY:u, unitZ:u, proto:gltf.scene }); if(window.SC_MODEL_FAILS) delete SC_MODEL_FAILS[id];
        if(!def.hl.thumb_url) S.perspURL=renderThumb(gltf.scene,size,'persp');
        return urlToImage(renderThumb(gltf.scene,size,'top'));
      }).then(img=>{
        S.topImg=img;
        layer.find('.sku').filter(n=>SKUS[n.getAttr('skuId')]===S).forEach(n=>{ const im=n.findOne('Image'); if(im) im.image(img); });
        layer.batchDraw();
        clearTimeout(_lazyRefresh); _lazyRefresh=setTimeout(()=>{ if(window.refresh3DIfActive) refresh3DIfActive(); }, 120);
      }).catch(e=>{ delete LAZY[key]; (window.SC_MODEL_FAILS=window.SC_MODEL_FAILS||{})[id]=String(e && e.message || e); console.warn('[sku] model', id, e); }));   // the design check names it (js/rules.js model.3d)
  }).filter(Boolean));
}
window.SCModels={ need:needModels, pending:()=>Object.keys(SKUS).filter(k=>SKUS[k].lazy && !SKUS[k].proto) };
async function loadSKUs(onProgress){
  if(window.SC_DEPLOY && SC_DEPLOY.models) await SC_DEPLOY.models;   // deployed: the 3D models come after the tools (deploy/build.mjs)
  const loader=new THREE.GLTFLoader();
  const ids=Object.keys(SKU_META); let done=0;
  for(const id of ids){
    const def=SKU_META[id];
    if(!window.SC_HEADLESS && def.hl && def.hl.glb_url && !window.SKU_GLB[id]){ lazySku(id, def); done++; if(onProgress) onProgress(done, ids.length); continue; }
    // no inline model (a piece whose model is a file, read headless): an empty one, which the headless engine's loader
    // stands in for by its size; a model that will not read is left out rather than stopping the rest
    let gltf;
    try{ gltf=await new Promise((res,rej)=> loader.parse(b64buf(window.SKU_GLB[id] || ''),'',res,rej)); }
    catch(e){ console.warn('[sku] no model for', id, e && e.message); done++; if(onProgress) onProgress(done, ids.length); continue; }
    plainPoints(gltf.scene);
    if(def.rotX||def.rotY){   // per-model orientation fix (Z-up correction / facing), baked into the proto
      gltf.scene.rotation.set(THREE.MathUtils.degToRad(def.rotX||0), THREE.MathUtils.degToRad(def.rotY||0), 0);
      gltf.scene.updateMatrixWorld(true);
    }
    const size=new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
    // Poly Haven models are metric (FT_PER_UNIT); 3DW models have arbitrary units, so `fit` scales the
    // larger footprint dim to a real size. `fitW`+`fitD` force an EXACT footprint (non-uniform) — e.g. an
    // Indian queen bed at 5' × 6.5' — with height scaled by the average so it doesn't distort.
    let unitX, unitY, unitZ, w, d, h;
    if(def.fitW && def.fitD){ unitX=def.fitW/(size.x||1e-4); unitZ=def.fitD/(size.z||1e-4); unitY=(unitX+unitZ)/2;
      w=def.fitW; d=def.fitD; h=+(size.y*unitY).toFixed(2); }
    else { let u=def.fit ? def.fit/Math.max(size.x,size.z,1e-4) : FT_PER_UNIT;
      // a SKU Creator model drawn in other units (cm, mm, inches) reads 2x to 1000x off the size its SKU states: scaled to that size
      const hw=def.hl && Math.max(def.hl.w_mm||0, def.hl.d_mm||0)/304.8, k=hw ? Math.max(size.x,size.z)*u/hw : 1;
      if(!def.fit && hw && (k>2 || k<0.5)) u=hw/Math.max(size.x,size.z,1e-4);
      unitX=unitY=unitZ=u;
      w=+(size.x*u).toFixed(2); d=+(size.z*u).toFixed(2); h=+(size.y*u).toFixed(2); }
    // (its picture: the product's photo where SKU Creator sends one, a store appliance's; else its model's)
    const topURL=renderThumb(gltf.scene,size,'top'), perspURL=(def.hl && def.hl.thumb_url) || renderThumb(gltf.scene,size,'persp');
    SKUS[id]={ id, name:def.n, cat:def.c, price:def.p, unit:unitX, unitX, unitY, unitZ, w, d, h,
      topImg: await urlToImage(topURL), perspURL, proto: gltf.scene };
    done++; if(onProgress) onProgress(done, ids.length);
  }
}
// place a SKU: a group centred on its origin (so it rotates about its middle),
// holding the top-view sprite sized to the model's real footprint.
function addSku(id, accepted){
  const def=SKUS[id]; if(!def) return;
  // accepted = the customer asked for it (in signals.wants) -> in the quote. Auto-placed styling that
  // isn't requested is a RECOMMENDATION (optional). A manual palette add is a deliberate designer choice (accepted).
  let acc = (accepted!==undefined) ? !!accepted : !!(currentCustomer && currentCustomer.signals && (currentCustomer.signals.wants||[]).includes(id));
  // auto-placed: the customer requested ONE (e.g. "a bed" = the master). Only the first instance is accepted;
  // further copies in other rooms are recommendations. (Manual palette adds pass accepted=true and skip this.)
  if(acc && accepted===undefined && layer.find('.sku').some(n=>n.getAttr('skuId')===id && n.getAttr('accepted'))) acc=false;
  const c=viewCenterWorld(); const w=Math.max(def.w,0.5)*FT, d=Math.max(def.d,0.5)*FT;
  const g=new Konva.Group({ x:snap(c.x), y:snap(c.y), offsetX:w/2, offsetY:d/2, draggable:true, name:'sku selectable' });
  g.setAttrs({ wft:def.w, dft:def.d, price:def.price, skuName:def.name, skuId:id, accepted:acc });
  g.add(new Konva.Image({ image:def.topImg, width:w, height:d }));
  if(def.lazy && !def.proto) needModels([id]);                    // a piece from SKU Creator: its model, now it is placed
  g.on('dragmove', ()=>{ g.position({x:snap(g.x()), y:snap(g.y())}); drawSnapGuides(snapEdges(g)); updateSelLabel(); });
  g.on('dragend', ()=>{ snapEdges(g, 28); clearSnapGuides(); updateSelLabel(); });
  g.on('transformend', ()=>{ clearSnapGuides(); updateSelLabel(); });
  g.on('mouseenter', ()=>{ if(tool==='select'&&!panning) stage.container().style.cursor='move'; });
  g.on('mouseleave', ()=>{ if(!panning) stage.container().style.cursor = tool==='room'?'crosshair':'default'; });
  layer.add(g);
  selectNode(g); updateSummary();
  layer.batchDraw();
}

/* ---------------- stage interactions ---------------- */
stage.on('mousedown touchstart', e=>{
  if(panning) return;
  if(tool==='door' || tool==='window'){
    const hit = pickWall(worldPointer());
    if(hit){ const og=createOpening(hit.room, hit.side, hit.off, tool); setTool('select'); selectNode(og); updateSummary(); }
    else showHint('Click on a wall to place a '+tool, 1600);
    return;
  }
  if(tool==='room' && (e.target===stage || e.target.getLayer()===gridLayer)){
    const p = worldPointer();
    drawing = {x0:snap(p.x), y0:snap(p.y)};
    tempRect = new Konva.Rect({x:drawing.x0, y:drawing.y0, width:0, height:0, fill:'#284180', opacity:0.08, stroke:'#284180', strokeWidth:2/stage.scaleX(), dash:[6/stage.scaleX(),4/stage.scaleX()]});
    layer.add(tempRect);
    showHint('Drag to size the room, release to place');
  }
});
stage.on('mousemove touchmove', ()=>{
  if(!drawing) return;
  const p = worldPointer();
  tempRect.setAttrs({ x:Math.min(drawing.x0,snap(p.x)), y:Math.min(drawing.y0,snap(p.y)), width:Math.abs(snap(p.x)-drawing.x0), height:Math.abs(snap(p.y)-drawing.y0) });
  showHint(`${ftStr(tempRect.width())} × ${ftStr(tempRect.height())}`);
  layer.batchDraw();
});
stage.on('mouseup touchend', ()=>{
  if(!drawing) return;
  const w = tempRect.width(), h = tempRect.height(), x = tempRect.x(), y = tempRect.y();
  tempRect.destroy(); tempRect=null; drawing=null; hideHint();
  if(w>=FT*MIN_FT && h>=FT*MIN_FT){
    const room = makeRoom(x,y,w,h);
    setTool('select'); selectNode(room); updateSummary();
  }
  layer.batchDraw();
});
stage.on('click tap', e=>{
  if(tool!=='select' || panning) return;
  if(e.target===stage || e.target.getLayer()===gridLayer){ selectNode(null); return; }
  const t = e.target.findAncestor('.selectable', true);
  if(t) selectNode(t);
});

/* ---------------- properties + summary ---------------- */
function renderProps(){
  const el = document.getElementById('prop');
  if(!selected){ el.innerHTML = '<div class="empty">Nothing selected. Click a room or a piece on the canvas.</div>'; return; }
  if(selected.hasName('opening')){ el.innerHTML = openingProps(selected); return; }
  if(selected.getAttr('isRug')){
    el.innerHTML = `<div class="pn">Carpet</div><div class="prop-row"><span class="k">Size</span><span class="v">${ftStr(selected.getAttr('wft')*FT)} × ${ftStr(selected.getAttr('dft')*FT)}</span></div>`
      + `<button class="btn danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete</button>`;
    return;
  }
  if(selected.getAttr('isModular')){ el.innerHTML = modularProps(selected); return; }
  if(selected.hasName('room')){ el.innerHTML = roomProps(selected); return; }
  const sz = nodeSize(selected);
  const name = selected.getAttr('skuName');
  let rows = `<div class="pn">${name}</div>
      <div class="prop-row"><span class="k">Width</span><span class="v">${ftStr(sz.w)}</span></div>
      <div class="prop-row"><span class="k">Depth</span><span class="v">${ftStr(sz.d)}</span></div>
      <div class="prop-row"><span class="k">Rotation</span><span class="v">${Math.round(selected.rotation())}°</span></div>
      <div class="prop-row"><span class="k">Price</span><span class="v">₹${selected.getAttr('price').toLocaleString('en-IN')}</span></div>`;
  rows += inQuoteRow(selected);
  rows += `<button class="btn danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete</button>`;
  el.innerHTML = rows;
}
// per-room cost of one service (used by the room editor chips)
function roomServiceCost(room, key){
  const S=window.SERVICES||{}, HT=window.WALL_HT_FT||10, svc=room.getAttr('services')||{};
  const wft=room.width()/FT, hft=room.height()/FT, floor=wft*hft, wall=2*(wft+hft)*HT*0.88;
  const ac=room.getAttr('accent'), accentArea=ac?(((ac.side==='T'||ac.side==='B')?wft:hft)*Math.min(HT,7)):(Math.min(wft,hft)*Math.min(HT,7));
  if(key==='falseCeiling') return Math.round(floor*S.falseCeiling.rate);
  if(key==='lighting')     return Math.round(floor*S.lighting.rate);
  if(key==='electrical')   return Math.round(floor*S.electrical.rate);
  if(key==='painting')     return Math.round((wall-(svc.wallpaper?accentArea:0))*S.painting.rate);
  if(key==='wallpaper')    return Math.round(accentArea*S.wallpaper.rate);
  return 0;
}
// ROOM EDITOR: click a room -> the panel becomes that room's editor (dims + home decor services + paint + contents)
function roomProps(room){
  const sz=nodeSize(room), lbl=room.getAttr('roomLabel')||'Room', svc=room.getAttr('services')||{};
  const wv=ftStr(sz.w).replace(/"/g,'&quot;'), dv=ftStr(sz.d).replace(/"/g,'&quot;');
  const chips=[['falseCeiling','False ceiling'],['lighting','Lighting'],['wallpaper','Wallpaper'],['painting','Designer paint'],['electrical','Electrical']]
    .map(([k,n])=>{ const on=!!svc[k], opt=!on && !!(room.getAttr('optServices')||{})[k], cost=roomServiceCost(room,k);
      // three states (PD, 17 Oct 2026): Off; Option (with the additional options, not in the price); In quote. A click on the
      // name still switches it on and off; the row keeps its onclick, which js/room_finish.js finds the false ceiling by
      const b=(st, lbl)=>`<span class="sb ${(st==='quote'&&on)||(st==='option'&&opt)||(st==='off'&&!on&&!opt)?'on':''}" data-st="${st}" style="padding:3px 7px" onclick="event.stopPropagation();setRoomService('${k}','${st}')">${lbl}</span>`;
      return `<div class="prop-row" data-svc="${k}" style="cursor:pointer" onclick="toggleRoomService('${k}')">
        <span class="k">${n}${on||opt?` <span style="color:#b6bac0;font-weight:400">· ${inr(cost)}${opt?' option':''}</span>`:''}</span>
        <span class="seg">${b('off','Off')}${b('option','Option')}${b('quote','In quote')}</span></div>`; }).join('');
  const swatches=['#f2efe6','#e7e1d6','#e6ddcf','#dfe3e0','#d9dee6'].map(c=>`<span onclick="setRoomPaint('${c}')" title="${c}" style="display:inline-block;width:22px;height:22px;border-radius:5px;background:${c};border:2px solid ${room.getAttr('paint')===c?'#284180':'#d8dade'};cursor:pointer;margin-left:6px"></span>`).join('');
  const mods=layer.find('.modular').filter(g=>roomOf(g)===room), skus=layer.find('.sku').filter(g=>roomOf(g)===room);
  let contents='';
  // folded to one line until wanted (PD, 12 Dec 2026: the right side "only has the elements that are required"): what is
  // in the room is on the canvas and in the quote; services are said on their line. Each fold remembers if left open.
  const roomTot=mods.reduce((s,g)=>s+(+g.getAttr('price')||0),0)+skus.reduce((s,g)=>s+(+g.getAttr('price')||0),0);
  if(mods.length||skus.length){ contents=`<details class="fold" data-fold="room-items" ${scFoldOpen('room-items')?'open':''} ontoggle="scFold(this)"><summary>In this room<span class="fold-n">${mods.length+skus.length} item${mods.length+skus.length>1?'s':''} · ${inr(roomTot)}</span></summary>`
    + mods.map(g=>`<div class="prop-row"><span class="k">${MODULES[g.getAttr('modType')].n}</span><span class="v">${inr(g.getAttr('price'))}</span></div>`).join('')
    + skus.map(g=>`<div class="prop-row"><span class="k" style="font-weight:400;color:#8a8f96">${g.getAttr('skuName')} · loose</span><span class="v" style="color:#8a8f96">${inr(g.getAttr('price'))}</span></div>`).join('') + `</details>`; }
  const svcTotal=['falseCeiling','lighting','wallpaper','painting','electrical'].reduce((s,k)=>s+(svc[k]?roomServiceCost(room,k):0),0);
  return `<div class="pn">${lbl}</div>
    <div class="prop-row"><span class="k">Width</span><input class="pf" value="${wv}" onkeydown="if(event.key==='Enter')this.blur()" onchange="applyRoomDim('w',this.value)"></div>
    <div class="prop-row"><span class="k">Depth</span><input class="pf" value="${dv}" onkeydown="if(event.key==='Enter')this.blur()" onchange="applyRoomDim('h',this.value)"></div>
    <div class="prop-row"><span class="k">Area</span><span class="v">${((sz.w/FT)*(sz.d/FT)).toFixed(1)} sq.ft</span></div>
    <details class="fold" data-fold="room-svc" ${scFoldOpen('room-svc')?'open':''} ontoggle="scFold(this)"><summary>Home decor services<span class="fold-n">${(()=>{ const n=['falseCeiling','lighting','wallpaper','painting','electrical'].filter(k=>svc[k]).length; return n ? `${n} in quote · ${inr(svcTotal)}` : 'none in quote'; })()}</span></summary>
    ${chips}
    <div class="prop-row"><span class="k">Wall paint</span><span>${swatches}</span></div></details>
    ${contents}
    <button class="btn danger" style="margin-top:12px" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete room</button>`;
}
// a fold in the right panel, open or shut as it was left (localStorage, this browser)
function scFoldOpen(k){ try{ return localStorage.getItem('spacecraft.fold.'+k)==='1'; }catch(e){ return false; } }
function scFold(el){ try{ localStorage.setItem('spacecraft.fold.'+el.dataset.fold, el.open ? '1' : '0'); }catch(e){} }
window.scFoldOpen=scFoldOpen; window.scFold=scFold;
// toggle a home-decor service on the selected room (live re-price + 3D refresh)
function toggleRoomService(key){
  if(!selected||!selected.hasName('room')) return;
  const s=Object.assign({}, selected.getAttr('services')||{}); s[key]=!s[key];
  if(key==='wallpaper'){
    if(s.wallpaper){ let a=selected.getAttr('accent');
      if(!a){ const finish=(currentParams&&currentParams.finish)||'white'; const col=({graphite:'#3a3d44',walnut:'#6e4a30',blue:'#3f5772',sage:'#8a9a86',white:'#b7a794',oak:'#b7a794',acrylic:'#c9b9a6'})[finish]||'#b7a794'; a={side:featureWallSide(selected),col,wallpaper:true}; }
      else a.wallpaper=true; selected.setAttr('accent',a);
    } else { selected.setAttr('accent', null); }
  }
  selected.setAttr('services', s);
  updateSummary(); renderProps(); refresh3DIfActive();
}
// a room's service as Off, an Option (listed with the additional options, priced as it would be, not in the payable) or
// In quote (PD, 17 Oct 2026). Switching on and off goes through toggleRoomService, so its wallpaper and paint hooks run.
function setRoomService(key, state, room){
  if(window.SCLock && SCLock.locked()){ if(window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change what is in the quote.', 5000); return; }
  const r=room || selected; if(!r || !r.hasName('room')) return;
  const was=selected; if(r!==selected) selected=r;
  const on=!!(r.getAttr('services')||{})[key];
  if((state==='quote') !== on) toggleRoomService(key);
  const o=Object.assign({}, r.getAttr('optServices')||{}); if(state==='option') o[key]=true; else delete o[key];
  r.setAttr('optServices', Object.keys(o).length ? o : null);
  if(r!==was) selected=was;
  updateSummary(); if(selected===r) renderProps();
}
// a piece of furniture, an appliance, a fixture or a styling piece: in the quote (in the price) or an option (listed with
// the additional options, outside the price). Its wiring point goes with a fixture (js/room_finish.js reads accepted).
function setInQuote(node, on){
  if(window.SCLock && SCLock.locked()){ if(window.SCHomes && SCHomes.toast) SCHomes.toast('The quotation is locked: unlock it to change what is in the quote.', 5000); return; }
  const n=node || selected; if(!n || !n.hasName || !n.hasName('sku')) return;
  n.setAttr('accepted', !!on); updateSummary(); if(selected===n) renderProps();
}
function inQuoteRow(n){
  const on=!!n.getAttr('accepted'), b=(v, lbl)=>`<span class="sb ${on===v?'on':''}" style="padding:3px 9px" onclick="setInQuote(null, ${v})">${lbl}</span>`;
  return `<div class="prop-row"><span class="k">In the quote<br><span style="font-weight:400;color:#8a8f96">${on ? 'in the price of the home' : 'with the additional options'}</span></span><span class="seg">${b(true,'In quote')}${b(false,'Option')}</span></div>`;
}
function setRoomPaint(col){ if(!selected||!selected.hasName('room'))return; (window.SCSpace && SCSpace.paint ? SCSpace.paint(selected) : [selected]).forEach(r=>r.setAttr('paint',col)); renderProps(); refresh3DIfActive(); }   // every part of the room's space (js/space_rules.js SCSpace.paint)
function refresh3DIfActive(){ const b=document.getElementById('v3d'); if(b&&b.classList.contains('on')&&typeof enter3D==='function') enter3D(); }
// panel for a selected modular unit (length for runs, finish + material tier, live price)
function modularProps(g){
  const def=MODULES[g.getAttr('modType')], isRun=def.kind==='run', d2=def.d2;
  const fk=g.getAttr('finish'), grade=g.getAttr('grade'), br=g.getAttr('brands')||{};
  const appCat = d2==='hob'?'hob':d2==='sink'?'sink':d2==='chimney'?'chimney':null;
  let rows = `<div class="pn">${def.n}</div>`;
  if(isRun){
    const lv=ftStr(g.getAttr('wft')*FT).replace(/"/g,'&quot;');
    rows += `<div class="prop-row"><span class="k">Length</span><input class="pf" value="${lv}" onkeydown="if(event.key==='Enter')this.blur()" onchange="applyModuleLen(this.value)"></div>`;
  } else {
    rows += `<div class="prop-row"><span class="k">Width</span><span class="v">${ftStr(g.getAttr('wft')*FT)}</span></div>`;
  }
  rows += `<div class="prop-row"><span class="k">Depth</span><span class="v">${ftStr(g.getAttr('dft')*FT)}</span></div>`;
  if(appCat){
    rows += `<div class="prop-row"><span class="k">Brand</span><span class="v"><select class="pf" onchange="setModuleBrand('${appCat}',this.value)">`
      + MATERIALS.appliances[appCat].map(o=>`<option value="${o.k}" ${br[appCat]===o.k?'selected':''}>${o.n.replace(/ (hob|chimney|sink)$/,'')}</option>`).join('') + `</select></span></div>`;
  } else {
    rows += `<div class="prop-row"><span class="k">Finish</span><span class="seg">`
      + FINISH_ORDER.map(k=>`<button class="sb ${k===fk?'on':''}" onclick="setModuleFinish('${k}')">${FINISHES[k].n.split(' ')[0]}</button>`).join('') + `</span></div>`;
    rows += `<div class="prop-row"><span class="k">Grade</span><span class="v"><select class="pf" onchange="setModuleGrade(this.value)">`
      + GRADE_ORDER.map(k=>`<option value="${k}" ${k===grade?'selected':''}>${GRADES[k].n}</option>`).join('') + `</select></span></div>`;
    if(d2==='tower') rows += `<div class="prop-row"><span class="k">Oven</span><span class="v"><select class="pf" onchange="setModuleBrand('oven',this.value)">`
      + MATERIALS.appliances.oven.map(o=>`<option value="${o.k}" ${br.oven===o.k?'selected':''}>${o.n.replace(' oven + microwave','')}</option>`).join('') + `</select></span></div>`;
  }
  rows += `<div class="prop-row" style="border-bottom:none"><span class="k">Materials</span></div><div style="font-size:11px;color:var(--grey);line-height:1.45;margin:-3px 0 8px">${unitMaterials(def,grade,br)}</div>`;
  rows += `<div class="prop-row"><span class="k">Price</span><span class="v">₹${g.getAttr('price').toLocaleString('en-IN')}</span></div>`;
  rows += `<button class="btn danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete</button>`;
  return rows;
}
function repriceModule(g){ const def=MODULES[g.getAttr('modType')], base=unitPrice(def, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), g.getAttr('grade'), g.getAttr('brands')||{}, g.getAttr('finish')); g.setAttr('price', base+(window.HL_BACK_PRICE ? HL_BACK_PRICE(g, base) : 0)+(window.HL_SWAP_PRICE ? HL_SWAP_PRICE(g) : 0)+((window.HL_SIDE_PANELS && HL_SIDE_PANELS(g))||{ price:0 }).price); if(window.HL_MARK) HL_MARK(g); }   // (and a wardrobe's bays swapped from SKU Creator's, its side panels at open ends: js/hl_complete.js)   // a catalogue unit: its size and finish (and which sizes are made to measure)
function redrawModule(g){ const def=MODULES[g.getAttr('modType')]; drawModule2D(g, def, g.getAttr('wft')*FT, g.getAttr('dft')*FT, g.getAttr('finish')); }
function applyModuleLen(val){
  if(!selected || !selected.getAttr('isModular')) return;
  const def=MODULES[selected.getAttr('modType')], ft=parseFt(val);
  if(!isNaN(ft)){ const lf=Math.max(def.minLenFt||2, ft); selected.setAttr('wft', lf); selected.offsetX(lf*FT/2); redrawModule(selected); repriceModule(selected); }
  updateSelLabel(); updateSummary(); layer.batchDraw();
}
function setModuleFinish(k){ if(!selected||!selected.getAttr('isModular'))return; selected.setAttr('finish',k); redrawModule(selected); repriceModule(selected); updateSummary(); renderProps(); layer.batchDraw(); }
function setModuleGrade(k){ if(!selected||!selected.getAttr('isModular'))return; selected.setAttr('grade',k); repriceModule(selected); redrawModule(selected); updateSummary(); layer.batchDraw(); }
function setModuleBrand(cat,k){ if(!selected||!selected.getAttr('isModular'))return; const b=Object.assign({}, selected.getAttr('brands')||{}); b[cat]=k; selected.setAttr('brands',b); repriceModule(selected); updateSummary(); layer.batchDraw(); }
// place a modular unit (parametric group; runs are length-parametric, priced per ft)
function addModule(id){
  const def=MODULES[id]; if(!def) return;
  const lf=(def.kind==='run'?def.lenFt:def.wFt), L=lf*FT, D=def.depthFt*FT;
  const c=viewCenterWorld();
  const g=new Konva.Group({ x:snap(c.x), y:snap(c.y), offsetX:L/2, offsetY:D/2, draggable:true, name:'modular selectable' });
  g.setAttrs({ isModular:true, uid:scUid('u'), modType:id, wft:lf, dft:def.depthFt, hft:def.heightFt, finish:(def.d2==='hl' || !def.finish ? (currentParams&&currentParams.finish) : def.finish)||'oak', grade:'premium', brands:{}, label:def.n });   // a cabinet added later takes the home's finish, never white ('asis' draws white); a counter top keeps its stone
  g.setAttr('price', unitPrice(def, lf, def.heightFt, def.depthFt, 'premium', {}));
  drawModule2D(g, def, L, D, g.getAttr('finish'));
  // the move is snapped, in 10 mm steps, not the place (PD, 14 Dec 2026, of a wardrobe slid along its wall: "The runthrough isn't very smooth
  // ... even if it's jumpy"): a unit seated against a wall is rarely on the grid, and rounding its place jumped it off the wall
  g.on('dragmove', ()=>{ const f=g._from; const st=FT*10/304.8, q=v=>Math.round(v/st)*st; g.position(f ? { x:f.x+q(g.x()-f.x), y:f.y+q(g.y()-f.y) } : { x:snap(g.x()), y:snap(g.y()) }); drawSnapGuides(snapEdges(g)); updateSelLabel(); });
  g.on('dragstart', ()=>{ g._from={ x:g.x(), y:g.y(), rot:g.rotation() }; });
  g.on('dragend', ()=>{ clearSnapGuides(); const r=seatModule(g, g._from); if(!r) snapEdges(g, 28);
    else if(!r.put && window.SCHomes && SCHomes.toast) SCHomes.toast(`No room for ${g.getAttr('label')||'it'} on that wall: it went back where it was.`, 4000);
    if(g.getLayer()) selectNode(g); updateSelLabel(); updateSummary(); layer.batchDraw(); if(typeof refresh3DIfActive==='function') refresh3DIfActive(); });   // a wardrobe laid again on its drop is new pieces
  g.on('transformend', ()=>{ clearSnapGuides(); updateSelLabel(); });
  g.on('mouseenter', ()=>{ if(tool==='select'&&!panning) stage.container().style.cursor='move'; });
  g.on('mouseleave', ()=>{ if(!panning) stage.container().style.cursor = tool==='room'?'crosshair':'default'; });
  layer.add(g);
  selectNode(g); updateSummary(); layer.batchDraw();
}
// panel for a selected door / window (numeric fields + toggles)
function openingProps(op){
  const type=op.getAttr('openType');
  const esc=s=>String(s).replace(/"/g,'&quot;');
  const fld=(label,val,handler)=>`<div class="prop-row"><span class="k">${label}</span><input class="pf" value="${esc(val)}" onkeydown="if(event.key==='Enter')this.blur()" onchange="${handler}"></div>`;
  const slide=!!op.getAttr('slide');
  let rows = `<div class="pn">${type==='door'?(slide?'Sliding door':'Door'):'Window'}</div>`;
  rows += fld('Width', ftStr(op.getAttr('wpx')), "applyOpeningDim('w',this.value)");
  if(type==='door' && slide){
    rows += fld('Height', ftStr(op.getAttr('dh')*FT), "applyOpeningDim('dh',this.value)");
    rows += `<div class="prop-row"><span class="k">Type</span><span class="v" style="color:var(--royal)">Sliding glass · no swing</span></div>`;
  } else if(type==='door'){
    rows += fld('Height', ftStr(op.getAttr('dh')*FT), "applyOpeningDim('dh',this.value)");
    const hinge=op.getAttr('hinge'), swing=op.getAttr('swing');
    rows += `<div class="prop-row"><span class="k">Hinge</span><span class="seg">
      <button class="sb ${hinge==='start'?'on':''}" onclick="setOpeningOpt('hinge','start')">Left</button>
      <button class="sb ${hinge==='end'?'on':''}" onclick="setOpeningOpt('hinge','end')">Right</button></span></div>`;
    rows += `<div class="prop-row"><span class="k">Swing</span><span class="seg">
      <button class="sb ${swing==='in'?'on':''}" onclick="setOpeningOpt('swing','in')">In</button>
      <button class="sb ${swing==='out'?'on':''}" onclick="setOpeningOpt('swing','out')">Out</button></span></div>`;
  } else {
    rows += fld('Sill height', ftStr(op.getAttr('sill')*FT), "applyOpeningDim('sill',this.value)");
    rows += fld('Head height', ftStr(op.getAttr('head')*FT), "applyOpeningDim('head',this.value)");
  }
  rows += `<button class="btn danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Delete</button>`;
  return rows;
}
function applyOpeningDim(field, val){
  if(!selected || !selected.hasName('opening')) return;
  const op=selected, room=op.room, ft=parseFt(val);
  if(!isNaN(ft)){
    if(field==='w'){
      const L=sideAxisLen(room, op.getAttr('side'));
      op.setAttr('wpx', Math.max(1.5*FT, Math.min(ft*FT, L-2)));
      clampOpenings(room);
    } else if(field==='head'){ op.setAttr('head', Math.max((op.getAttr('sill')||0)+0.5, ft)); }
    else if(field==='sill'){ op.setAttr('sill', Math.max(0, Math.min(ft, (op.getAttr('head')||9)-0.5))); }
    else op.setAttr(field, Math.max(1, ft));      // door height
  }
  buildOpeningVisual(op); layoutOpenings(room); renderWalls(room);
  updateSummary(); layer.batchDraw();
}
function setOpeningOpt(field, value){
  if(!selected || !selected.hasName('opening')) return;
  selected.setAttr(field, value);
  buildOpeningVisual(selected); renderWalls(selected.room); renderProps(); layer.batchDraw();
}
function deleteSelected(){
  if(!selected) return;
  if(selected.hasName('opening')){
    const room=selected.room; selected.destroy();
    if(room){ room.openings=(room.openings||[]).filter(o=>o!==selected); renderWalls(room); }
    selectNode(null); updateSummary(); layer.batchDraw(); return;
  }
  if(selected.hasName('room')){
    (selected.openings||[]).forEach(o=>o.destroy());
    if(selected.wallsGroup) selected.wallsGroup.destroy();
    if(selected.labelNode) selected.labelNode.destroy();
  }
  selected.destroy(); selectNode(null); updateSummary(); layer.batchDraw();
}
function updateSummary(){
  const rooms = layer.find('.room'), skus = layer.find('.sku'), openings = layer.find('.opening'), mods = layer.find('.modular');
  let area = 0; rooms.forEach(r=> area += (r.width()/FT)*(r.height()/FT));
  let modVal = 0; mods.forEach(g=> modVal += g.getAttr('price'));
  let boq = modVal; skus.forEach(g=> boq += g.getAttr('price'));
  let doors=0, wins=0; openings.forEach(o=> o.getAttr('openType')==='door'?doors++:wins++);
  document.getElementById('sumRooms').textContent = rooms.length;
  document.getElementById('sumArea').textContent = area.toFixed(0)+' sq.ft';
  document.getElementById('sumItems').textContent = skus.length;
  const so=document.getElementById('sumOpenings'); if(so) so.textContent = doors+' / '+wins;
  const sm=document.getElementById('sumModular'); if(sm) sm.textContent = mods.length;
  const q=quoteTotals();
  const sf=document.getElementById('sumFurn'); if(sf) sf.textContent = '₹'+q.furn.toLocaleString('en-IN');   // loose furnishing (shown, not quoted)
  document.getElementById('sumBoq').textContent = '₹'+q.payable.toLocaleString('en-IN');   // customer-facing payable (incl GST, after discount)
  const sr=document.getElementById('sumRel'); if(sr) sr.textContent = window.SCKeep ? 'Prices: '+SCKeep.label() : '';   // the release its prices come from (PD, 22 Oct 2026)
  const sd=document.getElementById('sumDesign'); if(sd) sd.textContent = '₹'+q.designFee.toLocaleString('en-IN');
  const ss=document.getElementById('sumServices'); if(ss) ss.textContent = '₹'+q.services.toLocaleString('en-IN');
  const sl=document.getElementById('sumList'); if(sl) sl.textContent = '₹'+q.listCore.toLocaleString('en-IN');
  renderProps();
}
/* ---- budget reconciliation: re-grade modular materials to hit a target (no items removed) ---- */
function priceAtGrade(g, gk){ const def=MODULES[g.getAttr('modType')], base=unitPrice(def, g.getAttr('wft'), g.getAttr('hft'), g.getAttr('dft'), gk, g.getAttr('brands')||{}, g.getAttr('finish')); return base+(window.HL_BACK_PRICE ? HL_BACK_PRICE(g, base) : 0)+(window.HL_SWAP_PRICE ? HL_SWAP_PRICE(g) : 0)+((window.HL_SIDE_PANELS && HL_SIDE_PANELS(g))||{ price:0 }).price; }
function setAllGrade(gk){ layer.find('.modular').forEach(g=>{ g.setAttr('grade',gk); repriceModule(g); redrawModule(g); }); }   // redraw: alu-glass fronts appear at premium/luxe
function modTotals(){ let hi=0, lo=0; layer.find('.modular').forEach(g=>{ hi+=priceAtGrade(g,'premium'); lo+=priceAtGrade(g,'economy'); }); return {hi, lo}; }
function gradeName(gk){ return (window.GRADES[gk]||{}).n||gk; }
function _unitLabel(g){ const def=MODULES[g.getAttr('modType')]; const r=roomOf(g); return {name:window.HL_NAME ? HL_NAME(def, g.getAttr('wft')) : def.n, room:r?r.getAttr('roomLabel'):'—'}; }   // a unit made to measure: its made width
// what the customer would pay (quote payable, after the budget-solved discount) with every unit at one grade
function payableAtGrade(gk){
  const mods=layer.find('.modular'), keep=mods.map(g=>g.getAttr('price'));
  mods.forEach(g=>g.setAttr('price', priceAtGrade(g, gk)));
  const p=quoteTotals().payable; mods.forEach((g,i)=>g.setAttr('price', keep[i])); return p;
}
const _inr = n=>'₹'+Math.round(n).toLocaleString('en-IN');
// Reset every unit to Premium, and show, unit by unit, what was upgraded and the uplift each carried.
function resetPremium(){
  setAllGrade('premium'); updateSummary(); layer.batchDraw();
  const r=document.getElementById('fitResult'); if(r) r.innerHTML='All units at Premium: customer pays '+_inr(quoteTotals().payable)+'.';
  openReconcile('Reset to Premium', {});
}
// Fit to the customer's budget: what they pay (the quote's payable, incl. GST, after discount) against the
// target. From Premium, step units down a grade, biggest saving first, only until the payable fits; no items
// removed. Then show every re-grade and the ₹ delta it carried.
function fitToBudget(){
  const inp=document.getElementById('budgetInput');
  const target=parseInt(String(inp&&inp.value||'').replace(/[^\d]/g,''),10);
  if(!target){ reconcileModal('Fit to budget', [], null, 'Enter the budget (what the customer pays) in the field above first.'); return; }
  const mods=layer.find('.modular');
  setAllGrade('premium');
  const premiumPays=quoteTotals().payable;
  let pays=premiumPays, guard=0;
  while(pays>target && guard++<800){                                    // greedy: biggest single-step saving first
    let best=null;
    mods.forEach(g=>{ const i=GRADE_ORDER.indexOf(g.getAttr('grade')); if(i>0){ const save=priceAtGrade(g,GRADE_ORDER[i])-priceAtGrade(g,GRADE_ORDER[i-1]); if(save>0&&(!best||save>best.save)) best={g,save,i}; } });
    if(!best) break;
    best.g.setAttr('grade', GRADE_ORDER[best.i-1]); repriceModule(best.g);
    pays=quoteTotals().payable;
  }
  mods.forEach(g=>redrawModule(g));
  updateSummary(); layer.batchDraw();
  const qf=quoteTotals(), most=qf.held ? ' The modules take at most '+Math.round(qf.dMod*100)+'% off on this design.' : '';   // the margin we hold stopped the discount
  const r=document.getElementById('fitResult'); if(r) r.innerHTML='Customer pays '+_inr(pays)+(pays<=target?', within the budget':', '+_inr(pays-target)+' over')+'. Saved '+_inr(premiumPays-pays)+' against all Premium.'+most;
  openReconcile('Fit to budget', {target, met:pays<=target});
}
const RECON_CSS = `
#reconModal .rc-card{ font-family:'Inter','Helvetica Neue',Arial,sans-serif; background:#fff; max-width:600px; width:100%; border-radius:14px; box-shadow:0 18px 60px rgba(0,0,0,.4); padding:22px 24px; color:#1c1e24; }
#reconModal .rc-top{ display:flex; justify-content:space-between; align-items:flex-start; border-bottom:1px solid #eceef1; padding-bottom:12px; margin-bottom:14px; }
#reconModal .rc-title{ font-weight:800; font-size:18px; color:#284180; }
#reconModal .rc-sub{ font-size:12px; color:#8a8f96; margin-top:2px; }
#reconModal .rc-x{ border:none; background:#f0f0f0; color:#33363d; border-radius:8px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; }
#reconModal .rc-kpis{ display:flex; flex-wrap:wrap; gap:10px; margin-bottom:12px; }
#reconModal .rc-k{ flex:1 1 110px; background:#f6f7f9; border-radius:10px; padding:10px 12px; }
#reconModal .rc-k span{ display:block; font-size:10.5px; color:#8a8f96; text-transform:uppercase; letter-spacing:.04em; margin-bottom:3px; }
#reconModal .rc-k b{ font-size:16px; font-variant-numeric:tabular-nums; color:#1c1e24; }
#reconModal .rc-k.hi{ background:#EAF4FB; } #reconModal .rc-k.hi b{ color:#284180; }
#reconModal .rc-k.save b{ color:#1a7a4d; }
#reconModal .rc-note{ font-size:12px; color:#646363; line-height:1.5; margin-bottom:12px; }
#reconModal .rc-scroll{ max-height:52vh; overflow:auto; margin:0 -4px; padding:0 4px; }
#reconModal .rc-tbl{ width:100%; border-collapse:collapse; }
#reconModal .rc-tbl th{ text-align:left; font-size:10.5px; text-transform:uppercase; letter-spacing:.05em; color:#a0a4aa; padding:6px 0; border-bottom:1px solid #eceef1; position:sticky; top:0; background:#fff; }
#reconModal .rc-tbl td{ padding:8px 0; font-size:13px; border-bottom:1px solid #f2f3f5; vertical-align:middle; }
#reconModal .rc-n{ font-weight:600; } #reconModal .rc-r{ font-size:10.5px; color:#a0a4aa; margin-top:1px; }
#reconModal .rc-sel{ border:1px solid #d8dade; border-radius:7px; padding:5px 8px; font:600 12px 'Inter',Arial; color:#284180; background:#fff; cursor:pointer; }
#reconModal .rc-d{ text-align:right; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; }
#reconModal .rc-d.neg{ color:#1a7a4d; } #reconModal .rc-d.pos{ color:#E71C24; }
`;
// live per-unit calculator: every modular unit gets a grade selector; changing one re-prices that unit
// and the KPIs in place (the design updates too), so the designer can hand-tune the reconciliation.
function reconcileState(){
  const rows=layer.find('.modular').map(g=>{ const L=_unitLabel(g), gk=g.getAttr('grade')||'premium', def=MODULES[g.getAttr('modType')];
    return {id:g._id, node:g, name:L.name, room:L.room, grade:gk, price:priceAtGrade(g,gk), premium:priceAtGrade(g,'premium'),
      appliance:['hob','sink','chimney'].includes(def&&def.d2)}; });
  return {rows, total:rows.reduce((s,r)=>s+r.price,0), premium:rows.reduce((s,r)=>s+r.premium,0)};
}
function openReconcile(title, opts){
  opts=opts||{}; window.__reconTarget=opts.target||null;
  const S=reconcileState(); window.__reconUnits={}; S.rows.forEach(r=>window.__reconUnits[r.id]=r.node);
  const F=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  // the KPIs are what the customer pays (quote payable, incl. GST, after discount); the rows are unit list prices
  const pays=quoteTotals().payable, premPays=payableAtGrade('premium');
  window.__reconPremPays=premPays;
  let kpis=`<div class="rc-k"><span>All Premium</span><b>${F(premPays)}</b></div>`
    +`<div class="rc-k hi"><span>Customer pays</span><b id="rc-current">${F(pays)}</b></div>`
    +(opts.target?`<div class="rc-k"><span>Budget</span><b>${F(opts.target)}</b></div><div class="rc-k"><span>vs budget</span><b id="rc-vstarget"></b></div>`:'')
    +`<div class="rc-k save"><span>Saved</span><b id="rc-saved">&minus;${F(premPays-pays)}</b></div>`;
  const note = (opts.met===false)
    ? `<div class="rc-note" style="color:#E71C24">Even at Pre-lam throughout, the customer pays ${F(payableAtGrade('economy'))}. To go lower, swap or remove units (Design chat can do it), or move pieces to Phase 2 in the quote.</div>`
    : `<div class="rc-note">What the customer pays, incl. GST, after the discount in the quote. Push any unit to a different material: its list price and the totals update live. No items are removed.</div>`;
  const gradeSel=r=> r.appliance
    ? `<span style="font-size:12px;color:#a0a4aa">Appliance · fixed</span>`
    : `<select class="rc-sel" onchange="overrideGrade('${r.id}', this.value)">`+GRADE_ORDER.map(gk=>`<option value="${gk}" ${gk===r.grade?'selected':''}>${gradeName(gk)}</option>`).join('')+`</select>`;
  const body=S.rows.map(r=>{ const d=r.price-r.premium;
    return `<tr><td class="rc-n">${r.name}<div class="rc-r">${r.room}</div></td><td>${gradeSel(r)}</td>`
      +`<td class="rc-d" id="px-${r.id}">${F(r.price)}</td>`
      +`<td class="rc-d ${d<0?'neg':d>0?'pos':''}" id="dx-${r.id}">${d===0?'—':(d<0?'&minus;':'+')+F(Math.abs(d))}</td></tr>`; }).join('');
  let m=document.getElementById('reconModal'); if(!m){ m=document.createElement('div'); m.id='reconModal'; document.body.appendChild(m); }
  m.style.cssText='position:fixed;inset:0;z-index:100002;background:rgba(20,22,26,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 20px';
  m.innerHTML=`<div class="rc-card"><style>${RECON_CSS}</style>
    <div class="rc-top"><div><div class="rc-title">${title}</div><div class="rc-sub">Materials calculator · adjust any unit</div></div>
      <button class="rc-x" onclick="document.getElementById('reconModal').remove()">Done</button></div>
    <div class="rc-kpis">${kpis}</div>${note}
    <div class="rc-scroll"><table class="rc-tbl"><thead><tr><th>Unit</th><th>Material grade</th><th style="text-align:right">Price</th><th style="text-align:right">&Delta; vs Premium</th></tr></thead><tbody>${body}</tbody></table></div>
  </div>`;
  if(opts.target){ const vt=document.getElementById('rc-vstarget'); const diff=opts.target-pays;
    if(vt){ vt.textContent=(diff>=0?F(diff)+' under':F(-diff)+' over'); vt.style.color=diff>=0?'#1a7a4d':'#E71C24'; } }
}
// change ONE unit's grade, re-price it + the design, and update the row + KPIs in place
function overrideGrade(id, gk){
  const node=(window.__reconUnits||{})[id]; if(!node) return;
  node.setAttr('grade', gk); repriceModule(node); redrawModule(node); updateSummary(); layer.batchDraw();
  const F=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const price=priceAtGrade(node,gk), prem=priceAtGrade(node,'premium'), d=price-prem;
  const px=document.getElementById('px-'+id), dx=document.getElementById('dx-'+id);
  if(px) px.textContent=F(price);
  if(dx){ dx.className='rc-d '+(d<0?'neg':d>0?'pos':''); dx.innerHTML=d===0?'—':(d<0?'&minus;':'+')+F(Math.abs(d)); }
  const pays=quoteTotals().payable, premPays=window.__reconPremPays!=null ? window.__reconPremPays : payableAtGrade('premium');
  const cur=document.getElementById('rc-current'), sav=document.getElementById('rc-saved'), vt=document.getElementById('rc-vstarget');
  if(cur) cur.textContent=F(pays);
  if(sav) sav.innerHTML='&minus;'+F(premPays-pays);
  if(vt && window.__reconTarget){ const diff=window.__reconTarget-pays; vt.textContent=(diff>=0?F(diff)+' under':F(-diff)+' over'); vt.style.color=diff>=0?'#1a7a4d':'#E71C24'; }
  const fr=document.getElementById('fitResult'); if(fr) fr.innerHTML='Customer pays '+F(pays)+' (hand-tuned).';
}
window.openReconcile=openReconcile; window.overrideGrade=overrideGrade;
/* ---- customer quotation (per room -> per unit + materials), viewable + emailable ---- */
// the room a piece's centre is in; within 3 px of a room only where no room holds it outright (a thin TV panel on the
// living room's side of a shared wall read as the bedroom's beyond it, Lakeside, 21 Oct 2026)
function roomOf(node){ const b=node.getClientRect({relativeTo:layer}); const cx=b.x+b.width/2, cy=b.y+b.height/2;
  const R=layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony'), inR=(r, t)=>cx>=r.x()-t && cx<=r.x()+r.width()+t && cy>=r.y()-t && cy<=r.y()+r.height()+t;
  const hit=R.find(r=>inR(r, 0)) || R.find(r=>inR(r, 3)); if(hit) return hit;
  // its middle in no room (a unit pushed through a wall into a balcony, or past a room's edge): the room it overlaps most,
  // so it is still that room's (PD, 15 Dec 2026: the master's wardrobe half in Balcony 1 belonged to no room, and the chat
  // changed only half the run)
  const ov=r=>Math.max(0, Math.min(b.x+b.width, r.x()+r.width())-Math.max(b.x, r.x()))*Math.max(0, Math.min(b.y+b.height, r.y()+r.height())-Math.max(b.y, r.y()));
  let best=null, area=0; R.forEach(r=>{ const a=ov(r); if(a>area){ area=a; best=r; } }); return best || undefined; }
function inr(n){ return '₹'+Math.round(n).toLocaleString('en-IN'); }
// the release the quote's prices come from, as the customer's papers say it: 'release 48 (21 Oct 2026)' (js/kept_prices.js)
function priceVersion(){ return window.SCKeep ? SCKeep.label(null, { older:false }) : ''; }
// Group line items by TYPE within each room, so the customer reads one understandable line per unit
// ("Kitchen base + counter", "Wall cabinets") instead of every L-shape segment priced separately.
// Grouping is display-only; quoteTotals() still prices off the raw nodes, so the number is unchanged.
function buildQuoteData(){
  const byRoom={}, groups={};
  const rk=room=>room?room.getAttr('roomLabel'):'Other';
  const addGroup=(room, gkey, item)=>{ const k=rk(room), id=k+'|'+gkey;
    if(groups[id]){ groups[id].price+=item.price; groups[id].parts++; }
    else { item.parts=1; groups[id]=item; (byRoom[k]=byRoom[k]||[]).push(item); } };
  layer.find('.modular').forEach(g=>{ const mt=g.getAttr('modType'), def=MODULES[mt];
    const cat=(['hob','sink','chimney'].includes(def.d2))?'appliance':'modular';
    addGroup(roomOf(g), 'mod:'+mt, {name:def.n, mat:unitMaterials(def,g.getAttr('grade'),g.getAttr('brands')||{}), price:g.getAttr('price'), kind:'mod', cat}); });
  layer.find('.sku').forEach(g=>{ const id=g.getAttr('skuId'), acc=!!g.getAttr('accepted');
    addGroup(roomOf(g), 'sku:'+id+(acc?':a':':r'), {name:g.getAttr('skuName'), mat:(LOOSE_MATERIAL[id]||'—'), price:g.getAttr('price'), kind:'furn', cat:'furn', accepted:acc}); });
  return byRoom;
}
// commercial totals, calibrated to real quotes: list -> design fee -> BLENDED discount -> payable (incl GST).
// Blended = a big credible cut on modular (30-40%) + a token cut on appliances+design (~9%). The modular %
// is steered to land the payable at the customer's budget, then clamped to the band, so the blend (~25-35%)
// never looks random and every customer still gets a real discount.
function quoteTotals(){   // the maths is the engine's (engine/quote.js): the canvas's units, pieces, services and budget go into it
  // an appliance made optional (the customer may have one: js/chat.js, PD 13 Dec 2026) stays on the plan as a suggestion, outside the quote
  const optional=g=>{ const d2=(MODULES[g.getAttr('modType')]||{}).d2; return !!g.getAttr('optional') && (d2==='hob'||d2==='sink'||d2==='chimney'); };
  const units=layer.find('.modular').filter(g=>!optional(g)).map(g=>{ const def=MODULES[g.getAttr('modType')], d2=def.d2, appliance=d2==='hob'||d2==='sink'||d2==='chimney', furnishing=d2==='hlcurtain';   // curtains and blinds: furnishings, not woodwork
    // work done on site that stands as a unit (a glass partition, trim panelling): SKU Creator prices it as a service
    // (its price_class), so it takes the services' discount, not the woodwork's (SKU Creator price rule, 21 Oct 2026)
    const service=!appliance && !furnishing && ((def.hl||{}).price_class==='services');
    const c=!appliance && !furnishing && !service && window.moduleCost ? moduleCost(g) : null; return { price:g.getAttr('price'), appliance, furnishing, service, cost:c ? c.full : null }; })
    .concat(window.SCPanels ? SCPanels.units() : []);   // wall panels drawn by hand: woodwork made to order, estimated (js/panel_draw.js)
  const pieces=layer.find('.sku').map(g=>({ price:g.getAttr('price')||0, accepted:!!g.getAttr('accepted') }))
    .concat(layer.find('.modular').filter(optional).map(g=>({ price:g.getAttr('price')||0, accepted:false })));
  // the budget in the panel (pre-filled with the customer's; a designer may set another), else the customer's
  const bi=document.getElementById('budgetInput'), typed=bi ? parseInt(String(bi.value||'').replace(/[^\d]/g,''),10) : 0;
  return SCEngine.totals({ units, pieces, svc:computeServices(), recSvc:computeRecServices(), budgetTyped:typed,
    budgetPeak:(currentCustomer&&currentCustomer.signals&&currentCustomer.signals.budgetPeak)||0,
    strictness:(currentParams&&currentParams.budgetStrictness!=null) ? currentParams.budgetStrictness : 0.5,
    policy:(window.SCKeep && SCKeep.policy()) || window.HL_POLICY }, window);   // the design's own price policy: the release it was first priced on (js/kept_prices.js)
}
const QUOTE_CSS = `
#scq{ --royal:#284180; --crimson:#E71C24; --grey:#646363; --warm:#FAF9F5; --tint:#EAF4FB; --line:#eceef1; --ink:#1c1e24;
  font-family:'Lato',Arial,Helvetica,sans-serif; color:var(--ink); max-width:840px; margin:0 auto; font-size:14px; line-height:1.55; }
#scq *{ box-sizing:border-box; }
#scq .disp{ font-family:'Lato',Arial,sans-serif; font-weight:900; letter-spacing:-.01em; }
#scq .num{ font-variant-numeric:tabular-nums; font-feature-settings:"tnum" 1; }
#scq .eyebrow{ font-size:11px; font-weight:700; letter-spacing:.16em; text-transform:uppercase; color:var(--grey); margin-bottom:10px; }
#scq .sec{ margin-top:34px; }
#scq .sec-note{ color:var(--grey); font-size:12.5px; margin:-4px 0 12px; }
#scq .mast{ display:flex; justify-content:space-between; align-items:flex-start; gap:16px; padding-bottom:18px; border-bottom:2px solid var(--royal); }
#scq .mast-logo{ width:190px; max-width:52%; height:auto; }
#scq .mast-meta{ text-align:right; font-size:11.5px; color:var(--grey); line-height:1.7; }
#scq .hero{ margin-top:26px; }
#scq .hero-img{ width:100%; height:auto; aspect-ratio:16/8; object-fit:cover; border-radius:14px; display:block; box-shadow:0 10px 30px rgba(28,30,36,.12); }
#scq .hero-body{ margin-top:22px; }
#scq .hero-h{ font-size:31px; line-height:1.12; color:var(--royal); margin:6px 0 0; max-width:22ch; }
#scq .hero-lead{ font-size:16px; line-height:1.6; color:#33363d; margin:14px 0 0; max-width:64ch; }
#scq .pts{ list-style:none; margin:0; padding:0; display:grid; grid-template-columns:1fr 1fr; gap:12px 26px; }
#scq .pts li{ position:relative; padding-left:26px; font-size:14.5px; line-height:1.5; }
#scq .pts li:before{ content:""; position:absolute; left:0; top:2px; width:17px; height:17px; border-radius:50%;
  background:var(--tint) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M6.5 10.6 3.9 8l-1 1 3.6 3.6 7-7-1-1z' fill='%23284180'/%3E%3C/svg%3E") center/13px no-repeat; }
#scq .invest{ margin-top:34px; border-radius:16px; overflow:hidden; box-shadow:0 10px 30px rgba(40,65,128,.14); }
#scq .invest-num{ background:var(--royal); color:#fff; padding:26px 28px; }
#scq .pay{ font-size:44px; line-height:1; margin-top:8px; }
#scq .pay-sub{ font-size:12.5px; color:rgba(255,255,255,.82); margin-top:10px; }
#scq .promise{ display:grid; grid-template-columns:repeat(4,1fr); gap:1px; background:var(--line); }
#scq .pr{ background:var(--warm); padding:16px 14px; }
#scq .pr-b{ font-weight:800; color:var(--royal); font-size:15px; }
#scq .pr-s{ color:var(--grey); font-size:11.5px; margin-top:3px; line-height:1.4; }
#scq .gal{ display:grid; grid-template-columns:1fr 1fr; gap:14px; }
#scq .g-fig{ margin:0; }
#scq .g-fig img{ width:100%; height:auto; aspect-ratio:16/10; object-fit:cover; border-radius:11px; display:block; box-shadow:0 6px 18px rgba(28,30,36,.10); }
#scq .g-fig figcaption{ font-size:12px; color:var(--grey); margin-top:7px; font-weight:600; }
#scq .rm{ border-bottom:1px solid var(--line); }
#scq .rm-hd{ display:flex; justify-content:space-between; align-items:center; cursor:pointer; padding:13px 2px; font-weight:700; font-size:14.5px; color:var(--royal); list-style:none; }
#scq .rm-hd::-webkit-details-marker{ display:none; }
#scq .rm-t{ display:flex; align-items:baseline; gap:8px; flex-wrap:wrap; }
#scq .rm-c{ font-weight:500; color:#b3b7be; font-size:12px; }
#scq .u-tbl{ width:100%; border-collapse:collapse; margin:0 0 12px 6px; }
#scq .u-n{ padding:6px 0; font-size:13px; color:#33363d; }
#scq .u-m{ font-size:10.5px; color:#a3a7ad; margin-top:1px; }
#scq .u-p{ text-align:right; font-size:13px; white-space:nowrap; vertical-align:top; padding-top:6px; }
#scq .totals{ background:var(--tint); border-radius:14px; padding:18px 20px; }
#scq .t-row{ display:flex; justify-content:space-between; font-size:13.5px; padding:5px 0; }
#scq .t-sub{ border-top:1px solid #d6e2f2; margin-top:6px; padding-top:9px; font-weight:700; }
#scq .t-disc{ color:var(--crimson); font-weight:700; align-items:center; }
#scq .t-disc-x{ display:inline-block; font-weight:600; font-size:10px; color:#fff; background:var(--crimson); border-radius:20px; padding:2px 8px; margin-left:6px; vertical-align:middle; letter-spacing:.02em; }
#scq .t-pay{ font-family:'Lato',Arial,sans-serif; font-weight:900; font-size:22px; color:var(--royal); border-top:2px solid var(--royal); margin-top:9px; padding-top:11px; }
#scq .t-gst{ text-align:right; font-size:11px; color:var(--grey); margin-top:4px; }
#scq .phase{ margin-top:16px; background:#fff; border:1px solid var(--line); border-radius:14px; padding:16px 18px; }
#scq .ph-opt{ display:flex; align-items:center; gap:9px; font-size:13px; color:#33363d; margin:8px 0; cursor:pointer; }
#scq .ph-opt input{ width:16px; height:16px; accent-color:var(--royal); }
#scq .ph-out{ margin-top:11px; border-top:1px solid var(--line); padding-top:11px; }
#scq .ph-row{ display:flex; justify-content:space-between; font-size:14px; padding:5px 0; font-weight:700; color:var(--royal); }
#scq .ph-row.ph-2{ color:var(--grey); font-weight:600; }
#scq .ph-row em{ font-style:normal; color:#a3a7ad; font-weight:400; font-size:11.5px; }
#scq .furn{ margin-top:16px; background:var(--warm); border:1px dashed #d8d5cf; border-radius:12px; padding:14px 16px; }
#scq .furn-hd{ display:flex; justify-content:space-between; cursor:pointer; list-style:none; color:var(--grey); font-weight:700; font-size:13.5px; }
#scq .furn-hd::-webkit-details-marker{ display:none; }
#scq .furn-x{ font-weight:400; color:#a0a4aa; }
#scq .rec-tot{ display:flex; justify-content:space-between; margin-top:8px; padding-top:9px; border-top:1px dashed #d8d5cf; font-weight:700; color:#646363; font-size:13px; }
#scq .next{ margin-top:34px; background:var(--warm); border-radius:14px; padding:20px 22px; }
#scq .next-grid{ display:grid; grid-template-columns:1fr 1fr 1fr; gap:18px; font-size:12.5px; line-height:1.55; color:#33363d; }
#scq .next-grid b{ color:var(--royal); }
#scq .foot{ display:flex; align-items:center; gap:12px; margin-top:24px; padding-top:16px; border-top:1px solid var(--line); font-size:12px; color:var(--grey); }
#scq .foot-gem{ width:26px; height:26px; }
#scq .foot-x{ font-size:11px; color:#a3a7ad; }
@media (max-width:640px){ #scq .pts,#scq .gal,#scq .next-grid{ grid-template-columns:1fr; } #scq .promise{ grid-template-columns:1fr 1fr; } #scq .hero-h{ font-size:25px; } #scq .pay{ font-size:36px; } }
@media print{ #scq details:not([open]) .u-tbl{ display:table !important; } }
`;
// the rooms captured for the quotation, the email and the presentation, in order (view3d.js quoteRooms: by what each
// room is, so a traced plan's "Kitchen-1" or "M.. Bedroom" is found); else the sample home's names (photoreal images)
const SAMPLE_ROOMS=[['Living cum dining','Living & dining'],['Kitchen','The kitchen'],['M. Bedroom','The master bedroom'],['Bedroom 2','Bedroom 2']];
const shotRooms=R=>(R.__rooms || SAMPLE_ROOMS.map(([key,cap])=>({ key, cap }))).filter(r=>R[r.key]);
// the home the quotation is for, as its project knows it: its configuration, the area of its rooms, the society and city
// (it said "3 BHK · 2037 sq.ft · Prestige Lakeside Habitat" on every home until 18 Oct 2026)
function quoteHomeLine(){
  const c=currentCustomer||{}, sf=c.salesforce||{}, ro=c.roster||{}, site=ro.site||{}, P=window.SC_PROJECT||{};
  const ins=(window.PlanEdit && PlanEdit.insideFt) ? r=>{ const [w,h]=PlanEdit.insideFt(r); return Math.max(0,w)*Math.max(0,h); } : r=>Math.max(0,r.width()/FT-0.4)*Math.max(0,r.height()/FT-0.4);
  const sq=Math.round(layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony').reduce((t,r)=>t+ins(r), 0));
  return [sf.config||site.config||null, sq ? `${sq.toLocaleString('en-IN')} sq ft of rooms` : null, sf.project||site.project||(window.SC_HOME||{}).name||null, sf.city||ro.city||null].filter(Boolean).join(' · ');
}
function buildQuoteHTML(customer, renders){
  const data=buildQuoteData(), q=quoteTotals();
  const R=renders||{};
  const order=['Kitchen','Living cum dining','M. Bedroom','Dress','Bedroom 2','Bedroom 3','Toilet 1','Toilet 2','Powder','Utility','Service','S. Toilet','Vestibule'];
  const keys=Object.keys(data).sort((a,b)=>{ const ia=order.indexOf(a),ib=order.indexOf(b); return (ia<0?99:ia)-(ib<0?99:ib); });
  const c=currentCustomer;
  const cust=customer||(c&&c.name)||'valued customer';
  const P=(c&&c.purpose)||{ head:'A home designed around the way you live.', lead:'Everything in this quote is here to serve how you actually live, day to day.', points:[] };
  const dateStr=new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
  const qno='SC-'+((Date.now()+'').slice(-6));
  const designer=(c&&c.designer)||`your ${scBrand().name} designer`;
  const rm=(c&&c.rm)||null;
  // ---- the build, room by room (core = modular + appliances) ----
  let rooms='';
  keys.forEach(k=>{ const items=data[k].filter(i=>i.cat!=='furn' || i.accepted); if(!items.length) return;   // accepted loose is part of the build
    let sum=0, unitRows='';
    items.forEach(it=>{ sum+=it.price;
      unitRows+=`<tr><td class="u-n">${it.name}<div class="u-m">${it.mat}${it.parts>1?` · ${it.parts} sections`:''}</div></td><td class="u-p num">${inr(it.price)}</td></tr>`; });
    rooms+=`<details class="rm"><summary class="rm-hd"><span class="rm-t">${k} <span class="rm-c">${items.length} unit${items.length>1?'s':''}</span></span><span class="rm-s num">${inr(sum)}</span></summary><table class="u-tbl">${unitRows}</table></details>`;
  });
  // the quotation at two levels (js/quote_summary.js): what you pay for, then every item
  const QS=(window.SCQuote && SCQuote.build) ? SCQuote.build() : null;
  // ---- purpose outcomes ----
  const pts=(P.points||[]).map(p=>`<li>${p}</li>`).join('');
  // ---- 3D render gallery (hero + every room we captured) ----
  const galItems=shotRooms(R).map(r=>`<figure class="g-fig"><img src="${R[r.key]}" alt="${r.cap}"><figcaption>${r.cap.replace(/&/g,'&amp;')}</figcaption></figure>`);
  const gallery = galItems.length ? `<section class="sec"><div class="eyebrow">Your home, in 3D</div><div class="gal">${galItems.join('')}</div></section>` : '';
  const heroImg = R.hero ? `<img class="hero-img" src="${R.hero}" alt="Your home">` : '';
  // ---- totals: full breakdown (transparency), list -> saving -> payable incl GST ----
  const row=(l,v,cls)=>`<div class="t-row ${cls||''}"><span>${l}</span><span class="num">${v}</span></div>`;
  const totals=`<div class="totals">
    ${row('Modular cabinetry &amp; storage', inr(q.modules))}
    ${row('Appliances', inr(q.appliances))}
    ${q.services?row('Home decor services', inr(q.services)):''}
    ${q.acceptedFurn?row('Furniture &amp; furnishings', inr(q.acceptedFurn)):''}
    ${row('Design &amp; project management', inr(q.designFee))}
    ${row('List price', inr(q.listCore), 't-sub')}
    ${q.discountAmt?`<div class="t-row t-disc"><span>Your ${scBrand().name} saving<span class="t-disc-x">${Math.round(q.disc*100)}% blended</span></span><span class="num">&minus; ${inr(q.discountAmt)}</span></div>`:''}
    ${row('You pay, all in', inr(q.payable), 't-pay')}
    <div class="t-gst">inclusive of GST @18% (${inr(q.gst)})</div>
  </div>`;
  // ---- home decor services ----
  const svcCats=['falseCeiling','painting','wallpaper','lighting','electrical','glassPanel','wiring'].filter(k=>q.servicesBreakdown.cats[k]);
  // each kind, then the rooms it is in (PD, 14 Dec 2026: "the complete quote for people"): a false ceiling with its design
  let svcRows=''; svcCats.forEach(k=>{ svcRows+=`<tr><td class="u-n">${window.SERVICES[k].n}</td><td class="u-p num">${inr(q.servicesBreakdown.cats[k])}</td></tr>`;
    (q.servicesBreakdown.items||[]).filter(x=>x.cat===k && x.lbl).forEach(x=>{ svcRows+=`<tr><td class="u-n" style="color:#646363;padding-left:18px;font-size:12px">${x.lbl}${x.name ? ` · ${String(x.name).replace(/</g,'&lt;')}` : ''}${x.qty!=null ? ` · ${x.qty} ${x.unit||''}` : ''}</td><td class="u-p num" style="color:#646363;font-size:12px">${inr(x.v)}</td></tr>`; }); });
  const svcBlock = q.services ? `<details class="rm" open><summary class="rm-hd"><span class="rm-t">Home decor services <span class="rm-c">ceiling · paint · wallpaper · lighting · electrical</span></span><span class="rm-s num">${inr(q.services)}</span></summary><table class="u-tbl">${svcRows}</table></details>` : '';
  // ---- Zone B: RECOMMENDED for you (optional) — recommended loose furniture + recommended services ----
  let recRows='';
  keys.forEach(k=>{ data[k].filter(i=>i.cat==='furn' && !i.accepted).forEach(it=>{
    recRows+=`<tr><td class="u-n" style="color:#646363">${it.name}${it.parts>1?` &times;${it.parts}`:''} <span style="color:#c2c0ba">· ${k}</span></td><td class="u-p num">${inr(it.price)}</td></tr>`; }); });
  (q.recServicesBreakdown.items||[]).forEach(it=>{ const nm=(window.SERVICES[it.cat]||{}).n||it.cat;
    recRows+=`<tr><td class="u-n" style="color:#646363">${nm} <span style="color:#c2c0ba">· ${it.lbl}</span></td><td class="u-p num">${inr(it.v)}</td></tr>`; });
  const recBlock = (q.recTotal>0) ? `<section class="sec"><div class="eyebrow">Recommended for you</div>
      <div class="sec-note" style="margin-top:0">Optional ideas ${designer} suggests to complete the home. These are not in the price above; add any of them whenever you like.</div>
      <div class="furn"><table class="u-tbl">${recRows}</table>
      <div class="rec-tot"><span>Add everything suggested</span><span class="num">${inr(q.recTotal)}</span></div></div>
    </section>` : '';
  const savePct=Math.round(q.disc*100);
  // ---- live Phase 1 / Phase 2 staging: core is Phase 1; services + furnishing are the deferrable buckets ----
  const phase1_0=q.payable, phase2_0=0;   // default: the whole accepted quote is Phase 1
  const canPhase = (q.services>0 || q.acceptedFurn>0);
  const phaseBlock = canPhase ? `<div class="phase">
      <div class="eyebrow" style="margin-bottom:6px">Phase it, if you'd like</div>
      <div class="sec-note" style="margin-top:0">Keep the core now and move anything below to Phase 2. Your rates are held for six months.</div>
      ${q.services>0?`<label class="ph-opt"><input type="checkbox" id="phSvc" checked onchange="applyPhase()"><span>Home decor services in Phase 1</span></label>`:''}
      ${q.acceptedFurn>0?`<label class="ph-opt"><input type="checkbox" id="phFurn" checked onchange="applyPhase()"><span>Furniture &amp; furnishings in Phase 1</span></label>`:''}
      <div class="ph-out">
        <div class="ph-row"><span>Pay now &middot; Phase 1</span><span id="phase1Val" class="num">${inr(phase1_0)}</span></div>
        <div class="ph-row ph-2"><span>Phase 2, when you are ready <em>&middot; rates held 6 months</em></span><span id="phase2Val" class="num">${phase2_0>0?inr(phase2_0):'Nothing yet'}</span></div>
      </div>
    </div>` : '';
  return `<div id="scq"><style>${QUOTE_CSS}${QS ? SCQuote.css() : ''}</style>
    <header class="mast">
      <img class="mast-logo" src="${window.HL_LOGO_URI || scBrand().logo}" alt="${scBrand().name}">
      <div class="mast-meta num">Quote ${qno} · ${dateStr}${quoteHomeLine() ? `<br>${quoteHomeLine()}` : ''}<br>Prepared for ${cust} by ${designer}${rm?`, with ${rm}`:''}${priceVersion() ? `<br>Price version: ${priceVersion()}` : ''}</div>
    </header>
    <section class="hero">
      ${heroImg}
      <div class="hero-body">
        <div class="eyebrow">Your home, designed</div>
        <h1 class="disp hero-h">${P.head}</h1>
        <p class="hero-lead">${P.lead}</p>
      </div>
    </section>
    ${pts?`<section class="sec"><div class="eyebrow">Everything you asked for</div><ul class="pts">${pts}</ul></section>`:''}
    <section class="invest">
      <div class="invest-num">
        <div class="eyebrow" style="color:rgba(255,255,255,.7)">Your investment, all in</div>
        <div class="pay disp num">${inr(q.payable)}</div>
        <div class="pay-sub num">inclusive of GST${q.discountAmt?` · you save ${inr(q.discountAmt)} (${savePct}%) on the list price of ${inr(q.listCore)}`:''}</div>
      </div>
      <div class="promise">
        <div class="pr"><div class="pr-b">10-year</div><div class="pr-s">warranty on the modular build</div></div>
        <div class="pr"><div class="pr-b">8-10 weeks</div><div class="pr-s">from design sign-off</div></div>
        <div class="pr"><div class="pr-b">One manager</div><div class="pr-s">start to finish, no chasing</div></div>
        <div class="pr"><div class="pr-b">Every item</div><div class="pr-s">${QS ? 'in the detailed quotation, nothing hidden' : 'itemised below, nothing hidden'}</div></div>
      </div>
    </section>
    ${gallery}
    <section class="sec">
      <div class="eyebrow">${QS ? 'What you are paying for' : 'The build, room by room'}</div>
      <div class="sec-note">${QS ? 'Room by room, each thing you get, its size and its price, and under it what that price is made of. Every item is in the detailed quotation at the end.' : 'Tap any room for the unit-level detail and materials.'}</div>
      ${QS ? QS.summary : rooms}
      ${svcBlock}
    </section>
    <section class="sec">
      <div class="eyebrow">The numbers</div>
      ${totals}
      ${phaseBlock}
    </section>
    ${recBlock}
    <section class="next">
      <div class="eyebrow">What happens next</div>
      <div class="next-grid">
        <div><b>Staged payments.</b> A booking amount to start, a payment at design sign-off, then production and delivery milestones. You never pay far ahead of what is actually built.</div>
        <div><b>Your rates are held.</b> If you phase any of it, we hold these rates for six months, so waiting never costs you more.</div>
        <div><b>Fully configurable.</b> Every material, brand and finish drives the price. Change anything and the number moves with it, transparently.</div>
      </div>
    </section>
    ${QS ? QS.detail : ''}
    <footer class="foot">
      <img class="foot-gem" src="${scBrand().mark}" alt="">
      <div>Designed for you by ${designer} · ${scBrand().name} · ${scBrand().tagline}<br><span class="foot-x">Loose furniture is optional and sits outside this price. Every material, brand and finish is configurable and drives the price.</span></div>
    </footer>
  </div>`;
}
function openQuote(){
  let m=document.getElementById('quoteModal'); if(!m){ m=document.createElement('div'); m.id='quoteModal'; document.body.appendChild(m); }
  m.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(20,22,26,.6);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:0';
  const renders = (typeof captureQuoteRenders==='function') ? captureQuoteRenders() : {};
  const btn='border:none;border-radius:8px;padding:9px 15px;font:800 12.5px Inter,Arial;cursor:pointer';
  m.innerHTML=`<style>@media print{ body>*:not(#quoteModal){display:none!important} #quoteModal{position:static!important;background:#fff!important;overflow:visible!important;padding:0!important} #quoteModal .scq-controls,#quoteModal #quoteSendStatus:empty{display:none!important} #quoteModal .scq-shell{box-shadow:none!important;max-width:none!important} }</style>
  <div class="scq-shell" style="background:#fff;max-width:920px;width:100%;min-height:100%;box-shadow:0 12px 44px rgba(0,0,0,.35)">
    <div class="scq-controls" style="position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border-bottom:1px solid #eceef1;padding:12px 26px">
      <div style="display:flex;align-items:center;gap:6px">
        <input id="quoteEmail" type="email" placeholder="customer@email.com" style="border:1px solid #d8dade;border-radius:8px;padding:8px 11px;font:600 12.5px Inter,Arial;width:210px" onkeydown="if(event.key==='Enter')sendQuote()">
        <button onclick="sendQuote()" style="${btn};background:#E71C24;color:#fff">Send to customer</button>
      </div>
      <div style="display:flex;gap:8px">
        <button onclick="presentDeck()" style="${btn};background:#284180;color:#fff">Present ▶</button>
        <button onclick="previewEmail()" style="${btn};background:#eef3fb;color:#284180">Email presentation</button>
        <button onclick="printQuote()" style="${btn};background:#eef3fb;color:#284180">Print / Save PDF</button>
        <button onclick="document.getElementById('quoteModal').remove()" style="${btn};background:#f0f0f0;color:#33363d">Close</button></div>
    </div>
    <div id="quoteSendStatus" style="font:700 12px Inter,Arial;color:#284180"></div>
    <div style="padding:8px 26px 40px">${buildQuoteHTML(null, renders)}</div>
  </div>`;
}
// open every room panel, then print (so the PDF carries the full unit-level detail, not just headers)
function printQuote(){ document.querySelectorAll('#scq details').forEach(d=>d.open=true); setTimeout(()=>window.print(),80); }
// live Phase 1 / Phase 2 recompute: core stays Phase 1; services + furnishing move between phases.
function applyPhase(){
  const q=quoteTotals();
  const sN=(document.getElementById('phSvc')||{checked:true}).checked;   // accepted services in Phase 1?
  const fN=(document.getElementById('phFurn')||{checked:true}).checked;  // accepted furniture in Phase 1?
  const servicesAfter=Math.round(q.services*(1-q.dHDS));
  const furnAfter=Math.round(q.acceptedFurn*(1-q.dLoose));
  const defer=(sN?0:servicesAfter) + (fN?0:furnAfter);
  const phase1=q.payable - defer, phase2=defer;
  const e1=document.getElementById('phase1Val'), e2=document.getElementById('phase2Val');
  if(e1) e1.textContent=inr(phase1);
  if(e2) e2.textContent= phase2>0?inr(phase2):'—';
}
window.applyPhase=applyPhase;
// email the quotation to the customer — composes a summary and hands off to the user's mail client
function sendQuote(){
  const inp=document.getElementById('quoteEmail'), st=document.getElementById('quoteSendStatus');
  const email=((inp&&inp.value)||'').trim();
  const show=(col,html)=>{ if(!st)return; st.style.color=col; st.style.padding='8px 26px'; st.innerHTML=html; };
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ show('#E71C24','Please enter a valid email address.'); return; }
  const c=currentCustomer, q=quoteTotals(), data=buildQuoteData();
  const P=(c&&c.purpose)||{head:''};
  const designer=(c&&c.designer)||`Your ${scBrand().name} designer`;
  const order=['Kitchen','Living cum dining','M. Bedroom','Dress','Bedroom 2','Bedroom 3','Toilet 1','Toilet 2','Powder','Utility','Service','S. Toilet','Vestibule'];
  const keys=Object.keys(data).sort((a,b)=>{ const ia=order.indexOf(a),ib=order.indexOf(b); return (ia<0?99:ia)-(ib<0?99:ib); });
  const roomLines=[]; keys.forEach(k=>{ const items=data[k].filter(i=>i.cat!=='furn'); if(!items.length) return;
    roomLines.push('• '+k+': '+inr(items.reduce((s,i)=>s+i.price,0))); });
  const firstName=(c&&c.name)?c.name.split(' ')[0]:'there';
  const body=`Hi ${firstName},\n\n`
    + (P.head?P.head+'\n\n':'')
    + `Here is your ${scBrand().name} quotation. The full room-by-room detail, along with the 3D views of your home, is in the quotation itself (use Print / Save PDF in the tool to attach it).\n\n`
    + `THE BUILD, ROOM BY ROOM\n` + roomLines.join('\n')
    + `\n\nDesign & project management: ${inr(q.designFee)}`
    + `\nList price: ${inr(q.listCore)}`
    + `\nYour ${scBrand().name} saving (${Math.round(q.disc*100)}%): -${inr(q.discountAmt)}`
    + `\nYou pay, all in (incl. GST): ${inr(q.payable)}`
    + (priceVersion() ? `\nPrice version: ${priceVersion()}` : '')
    + `\n\nEvery material, brand and finish is configurable and drives the price. Happy to walk you through any part of it.\n\nWarm regards,\n${designer}\n${scBrand().name} · ${scBrand().tagline}`;
  const subject=`Your ${scBrand().name} quotation${c?(', '+c.name):''} (${inr(q.payable)})`;
  window.location.href='mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  show('#284180','&#10003; Quotation for <b>'+inr(q.payable)+'</b> prepared for <b>'+email+'</b>. Your mail app is opening to send it.');
}

// ============ ZeptoMail take-home email ============
// One builder used two ways: the live PREVIEW (real values, inlined hero) and the reusable
// {{token}} template HomeLane drops into ZeptoMail. Outlook-safe: 600px, table layout, MSO attrs,
// bulletproof CTA, brand strip (per the hl-zeptomail-email spec). Signed by the human designer.
function emailHTML(V){
  const bullets=[V.highlight_1,V.highlight_2,V.highlight_3,V.highlight_4].filter(Boolean).map(b=>
    `<li style="mso-line-height-rule:exactly;margin:8px 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#1b1d22">${b}</li>`).join('');
  return `<!doctype html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
<meta charset="UTF-8"><meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your HomeLane quotation</title>
<style type="text/css">
 body{margin:0;padding:0;background-color:#f4f4f2;}
 table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
 img{-ms-interpolation-mode:bicubic;border:0;height:auto;outline:none;text-decoration:none;}
 @media only screen and (min-width:768px){ .templateContainer{width:600px !important;} }
 @media only screen and (max-width:480px){ body,table,td,p,a{ -webkit-text-size-adjust:none !important; } body{width:100% !important;} }
</style>
</head>
<body>
<center>
<table align="center" border="0" cellpadding="0" cellspacing="0" class="templateContainer" width="100%" style="max-width:600px;background:#ffffff;">
<tbody><tr><td>
<table border="0" cellpadding="0" cellspacing="0" width="100%"><tbody><tr><td valign="top" align="center" style="padding:30px;text-align:center;background:#FFF;">
<img align="center" alt="HomeLane" src="https://super.homelane.com/hlrebrand6.png" width="220" style="border:0;height:auto;outline:none;text-decoration:none;display:inline;"></td></tr></tbody></table>
<hr style="border:none;background-color:#ccc;height:1px;width:94%;margin-bottom:0;">
<table border="0" cellpadding="0" cellspacing="0" width="100%"><tbody><tr><td style="padding:24px 30px 6px 30px;">
<img src="${V.hero_image_url}" alt="Your home in 3D" width="540" style="display:block;width:100%;max-width:540px;height:auto;border-radius:8px;"></td></tr></tbody></table>
<div style="padding:12px 30px 4px 30px;text-align:left;">
 <p style="margin:6px 0 14px;line-height:26px;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:14px;">Dear <b>${V.Customer_Name}</b>,</span></p>
 <p style="margin:0 0 14px;line-height:30px;"><span style="font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#284180;font-weight:bold;">${V.purpose_headline}</span></p>
 <p style="margin:0 0 18px;line-height:24px;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#33363d;">${V.purpose_line}</span></p>
 <p style="margin:0 0 4px;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:bold;letter-spacing:.08em;color:#8a8f96;">EVERYTHING YOU ASKED FOR</span></p>
 <ul style="margin:6px 0 20px 0;padding-left:20px;">${bullets}</ul>
</div>
${V.galleryHTML||''}
<div style="padding:0 30px;">
<table bgcolor="#EAF4FB" width="100%" style="background-color:#EAF4FB;border-radius:8px;width:100%;margin-bottom:8px;"><tbody>
 <tr><td style="padding:15px 20px 5px 20px;font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#33363d;">List price</td>
     <td style="padding:15px 20px 5px 20px;font-family:Helvetica,Arial,sans-serif;font-size:14px;text-align:right;color:#33363d;">${V.list_price}</td></tr>
 <tr><td style="padding:5px 20px;font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#EB2629;">Your HomeLane saving (${V.save_percent})</td>
     <td style="padding:5px 20px;font-family:Helvetica,Arial,sans-serif;font-size:14px;text-align:right;color:#EB2629;">&minus; ${V.save_amount}</td></tr>
 <tr><td style="padding:5px 20px 15px 20px;font-family:Georgia,serif;font-size:18px;color:#284180;"><b>You pay, all in</b></td>
     <td style="padding:5px 20px 15px 20px;font-family:Georgia,serif;font-size:18px;text-align:right;color:#284180;"><b>${V.amount_payable}</b></td></tr>
</tbody></table>
<p style="margin:0 0 4px;text-align:right;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#888888;">inclusive of GST @18% (${V.gst_amount})${V.price_version ? ` · price version: ${V.price_version}` : ''}</span></p>
</div>
<table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin:14px 0 6px 0;"><tbody><tr><td align="center" style="padding:0 30px;">
<table border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="#EB2629" style="background-color:#EB2629;border-radius:4px;width:100%;"><tbody><tr>
<td align="center" valign="middle" style="padding:14px 25px;font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:bold;">
<a href="${V.quote_link}" target="_blank" style="color:#FFFFFF;text-decoration:none;display:block;">View your full quotation &amp; 3D views</a>
</td></tr></tbody></table></td></tr></tbody></table>
<div style="padding:0 30px;"><p style="margin:6px 0 0;line-height:18px;"><span style="color:#888888;"><i><span style="font-family:Helvetica,Arial,sans-serif;font-size:12px;">Your full room-by-room quotation, with the 3D views of your home, is one click away. Every material, brand and finish is configurable and drives the price.</span></i></span></p></div>
<div style="padding:22px 30px 6px 30px;text-align:left;">
 <p style="margin:0;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:14px;">Warm regards,</span></p>
 <p style="margin:2px 0 0;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:14px;"><b>${V.designer_name}</b>, your design expert</span></p>
 <p style="margin:0;"><span style="font-family:Helvetica,Arial,sans-serif;font-size:14px;"><span style="color:rgb(235,38,41)"><b>HomeLane</b></span> &middot; Interiors Made Easy</span></p>
</div>
<table border="0" cellpadding="0" cellspacing="0" width="100%"><tbody><tr><td align="center" style="padding:34px 30px 30px;text-align:center;">
<p style="margin:0 0 16px;line-height:26px;"><span style="color:rgb(235,38,41);font-size:15px;">Download the HomeLane app for real-time updates</span></p>
<table cellpadding="0" cellspacing="0" border="0" align="center"><tbody><tr>
<td align="center" style="padding:0 10px;"><a href="https://apps.apple.com/in/app/homelane-interiors-made-easy/id1609907300" target="_blank"><img src="https://super.homelane.com/App_store.png" width="170" alt="Download on App Store" style="display:block;border:0;height:auto;"></a></td>
<td align="center" style="padding:0 10px;"><a href="https://play.google.com/store/apps/details?id=com.homelane.customerapp" target="_blank"><img src="https://super.homelane.com/Play_store.png" width="170" alt="Get it on Google Play" style="display:block;border:0;height:auto;"></a></td>
</tr></tbody></table></td></tr></tbody></table>
<table border="0" cellpadding="0" cellspacing="0" width="100%"><tbody><tr><td valign="top">
<table align="center" border="0" cellpadding="0" cellspacing="0" width="100%"><tbody>
<tr><td valign="top" align="center" style="padding-bottom:5px;padding-top:10px;text-align:center;font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#333333;">
Write us at <a href="mailto:care@homelane.com" style="color:#000000;text-decoration:none;font-weight:bold;">care@homelane.com</a><br>Call us on <b style="font-size:16px;">1800-102-4663</b></td></tr>
<tr><td align="right" style="padding-right:30px;padding-top:10px;text-align:right;font-size:10px;color:#888888;font-family:Helvetica,Arial,sans-serif;"><a href="#" style="color:#888888;text-decoration:none;">*T&amp;C Apply.</a></td></tr>
</tbody></table>
<table border="0" cellpadding="0" cellspacing="0" width="100%" style="height:10px;" height="10"><tbody><tr>
<td width="20%" bgcolor="#8bbce5" style="background-color:#8bbce5;height:10px;font-size:1px;line-height:1px;" height="10">&nbsp;</td>
<td width="20%" bgcolor="#2b4378" style="background-color:#2b4378;height:10px;font-size:1px;line-height:1px;" height="10">&nbsp;</td>
<td width="20%" bgcolor="#f7c569" style="background-color:#f7c569;height:10px;font-size:1px;line-height:1px;" height="10">&nbsp;</td>
<td width="20%" bgcolor="#ea7a45" style="background-color:#ea7a45;height:10px;font-size:1px;line-height:1px;" height="10">&nbsp;</td>
<td width="20%" bgcolor="#eb2629" style="background-color:#eb2629;height:10px;font-size:1px;line-height:1px;" height="10">&nbsp;</td>
</tr></tbody></table>
</td></tr></tbody></table>
</td></tr></tbody></table>
</center>
</body></html>`;
}
function buildEmailHTML(customer, renders){
  const c=currentCustomer, q=quoteTotals(), R=renders||{};
  const P=(c&&c.purpose)||{head:'',lead:'',points:[]}, pts=P.points||[];
  // room renders as an email-safe 2-up gallery -> the email carries the presentation, not just the summary
  const roomsArr=shotRooms(R).slice(0,6).map(r=>({url:R[r.key],label:r.cap.replace(/&/g,'&amp;')}));
  const cells=roomsArr.map(r=>`<td width="50%" valign="top" style="padding:6px"><img src="${r.url}" width="262" alt="${r.label}" style="display:block;width:100%;max-width:262px;height:auto;border-radius:8px"><div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;color:#646363;margin-top:5px">${r.label}</div></td>`);
  let grows=''; for(let k=0;k<cells.length;k+=2){ grows+=`<tr>${cells[k]||''}${cells[k+1]||'<td width="50%"></td>'}</tr>`; }
  const galleryHTML = roomsArr.length ? `<div style="padding:6px 24px 0 24px;"><p style="margin:8px 6px 4px;font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:bold;letter-spacing:.08em;color:#8a8f96">YOUR HOME, IN 3D</p><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tbody>${grows}</tbody></table></div>` : '';
  return emailHTML({
    galleryHTML,
    Customer_Name:(customer||(c&&c.name)||'there'), Customer_ID:(c&&c.id)||'',
    designer_name:(c&&c.designer)||'Your HomeLane designer',
    purpose_headline:P.head||'A home designed around you.', purpose_line:P.lead||'',
    hero_image_url:R.hero||'https://super.homelane.com/hlrebrand6.png',
    highlight_1:pts[0]||'', highlight_2:pts[1]||'', highlight_3:pts[2]||'', highlight_4:pts[3]||'',
    list_price:inr(q.listCore), save_amount:inr(q.discountAmt), save_percent:Math.round(q.disc*100)+'%',
    amount_payable:inr(q.payable), gst_amount:inr(q.gst), price_version:priceVersion(), quote_link:'#'
  });
}
// the reusable ZeptoMail asset: same layout, {{token}} merge fields
function emailTemplateHTML(){
  return emailHTML({ galleryHTML:'{{rooms_gallery_html}}', Customer_Name:'{{Customer_Name}}', Customer_ID:'{{Customer_ID}}', designer_name:'{{designer_name}}',
    purpose_headline:'{{purpose_headline}}', purpose_line:'{{purpose_line}}', hero_image_url:'{{hero_image_url}}',
    highlight_1:'{{highlight_1}}', highlight_2:'{{highlight_2}}', highlight_3:'{{highlight_3}}', highlight_4:'{{highlight_4}}',
    list_price:'{{list_price}}', save_amount:'{{save_amount}}', save_percent:'{{save_percent}}',
    amount_payable:'{{amount_payable}}', gst_amount:'{{gst_amount}}', price_version:'{{price_version}}', quote_link:'{{quote_link}}' });
}
window.emailTemplateHTML=emailTemplateHTML;
// open the take-home email exactly as the customer will receive it (rendered in an isolated iframe)
function previewEmail(){
  const renders=(typeof captureQuoteRenders==='function')?captureQuoteRenders():{};
  let m=document.getElementById('emailModal'); if(!m){ m=document.createElement('div'); m.id='emailModal'; document.body.appendChild(m); }
  m.style.cssText='position:fixed;inset:0;z-index:100000;background:rgba(20,22,26,.62);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px';
  const btn='border:none;border-radius:8px;padding:9px 14px;font:800 12px Inter,Arial;cursor:pointer';
  const html=buildEmailHTML(null, renders); window.__emailFilled=html;
  m.innerHTML=`<div style="width:100%;max-width:680px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border-radius:12px 12px 0 0;padding:12px 16px">
      <div style="display:flex;align-items:center;gap:6px">
        <input id="emailTo" type="email" placeholder="customer@email.com" style="border:1px solid #d8dade;border-radius:8px;padding:8px 11px;font:600 12.5px Inter,Arial;width:190px" onkeydown="if(event.key==='Enter')sendViaZepto()">
        <button onclick="sendViaZepto()" style="${btn};background:#EB2629;color:#fff">Send via ZeptoMail</button>
      </div>
      <div style="display:flex;gap:8px">
        <button onclick="printDeck()" style="${btn};background:#284180;color:#fff">Save PDF</button>
        <button onclick="copyEmail('filled')" style="${btn};background:#eef3fb;color:#284180">Copy HTML</button>
        <button onclick="copyEmail('template')" style="${btn};background:#eef3fb;color:#284180">Copy template</button>
        <button onclick="document.getElementById('emailModal').remove()" style="${btn};background:#f0f0f0;color:#33363d">Close</button>
      </div>
    </div>
    <div id="emailStatus" style="background:#fff;font:600 11.5px Inter,Arial;color:#8a8f96;padding:8px 16px">This presentation goes to the customer as the email content, with a PDF of it attached. <b style="color:#284180">📎 HomeLane-Presentation.pdf</b></div>
    <iframe title="Email preview" style="width:100%;height:76vh;border:0;background:#f4f4f2;border-radius:0 0 12px 12px;display:block"></iframe>
  </div>`;
  m.querySelector('iframe').srcdoc=html;
}
function copyEmail(which){
  const html = which==='template' ? emailTemplateHTML() : (window.__emailFilled||buildEmailHTML(null,{}));
  const st=document.getElementById('emailStatus');
  const done=()=>{ if(st){ st.style.color='#284180'; st.style.padding='6px 16px'; st.textContent=(which==='template'?'ZeptoMail token template':'Populated email HTML')+' copied to clipboard.'; } };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(html).then(done,done); else done();
}
// the "proper loop": in production this POSTs to ZeptoMail's template API. Here it composes the exact
// payload (template key + merge_info) and confirms the send; the payload is logged for wiring to a backend.
function sendViaZepto(){
  const inp=document.getElementById('emailTo'), st=document.getElementById('emailStatus');
  const email=((inp&&inp.value)||'').trim();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ if(st){ st.style.color='#EB2629'; st.style.padding='6px 16px'; st.textContent='Please enter a valid email address.'; } return; }
  const c=currentCustomer, q=quoteTotals(), P=(c&&c.purpose)||{head:'',points:[]}, pts=P.points||[];
  const payload={ endpoint:'POST https://api.zeptomail.in/v1.1/email/template',
    template_key:'quotation_takehome',
    from:{ address:'design@homelane.com', name:(c&&c.designer)?c.designer+' · HomeLane':'HomeLane' },
    to:[{ email_address:{ address:email, name:(c&&c.name)||'' } }],
    merge_info:{ Customer_Name:(c&&c.name)||'', Customer_ID:(c&&c.id)||'', designer_name:(c&&c.designer)||'',
      purpose_headline:P.head||'', purpose_line:P.lead||'',
      highlight_1:pts[0]||'', highlight_2:pts[1]||'', highlight_3:pts[2]||'', highlight_4:pts[3]||'',
      hero_image_url:'https://cdn.homelane.com/renders/'+((c&&c.id)||'quote')+'-hero.jpg',
      list_price:inr(q.listCore), save_amount:inr(q.discountAmt), save_percent:Math.round(q.disc*100)+'%',
      amount_payable:inr(q.payable), gst_amount:inr(q.gst), quote_link:'https://quote.homelane.com/'+((c&&c.id)||'') },
    // the presentation is the email content; a PDF of the same deck rides along as an attachment (backend renders deck -> PDF)
    attachments:[{ name:'HomeLane-Presentation-'+((c&&c.id)||'quote')+'.pdf', mime_type:'application/pdf', content:'<base64: deck rendered to PDF server-side>' }] };
  console.log('ZeptoMail send →', payload);
  if(st){ st.style.color='#284180'; st.style.padding='8px 16px';
    st.innerHTML='&#10003; Sent to <b>'+email+'</b> via ZeptoMail — the presentation as the email, with <b>HomeLane-Presentation.pdf</b> attached. Payload logged for backend wiring.'; }
}

// ============ Presentation deck ============
// One self-contained deck the designer presents live, downloads as a complete HTML page (emailable),
// or saves as PDF (same document, print-paginated). Renders inlined, brand-styled client-pitch slides.
function buildDeckHTML(renders){
  const c=currentCustomer, q=quoteTotals(), data=buildQuoteData(), R=renders||{};
  const P=(c&&c.purpose)||{head:'A home designed around you.',lead:'',points:[]};
  const cust=(c&&c.name)||'valued customer', designer=(c&&c.designer)||`your ${scBrand().name} designer`, rm=(c&&c.rm)||'';
  const dateStr=new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
  const f=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const B=scBrand(), HL=B.hostedLogo || window.HL_LOGO_URI || B.logo;        // a brand without a hosted logo travels with its own, embedded (js/brand.js)
  const L=`<img class="hl" src="${HL}" alt="${B.name}">`, chip=`<div class="chip">${L}</div>`;
  const slides=[];
  // cover
  slides.push(`<section class="slide cover">${R.hero?`<img class="bg" src="${R.hero}" alt="">`:''}<div class="scrim"></div>${chip}
    <div class="cover-txt"><div class="ey">Interiors, designed for</div><h1 class="disp">${cust}</h1><div class="sub">Prepared by ${designer}${rm?`, with ${rm}`:''} · ${dateStr}${priceVersion() ? ` · Price version: ${priceVersion()}` : ''}</div></div></section>`);
  // purpose
  const pts=(P.points||[]).map(p=>`<li>${p}</li>`).join('');
  slides.push(`<section class="slide pad">${L}<div class="ey">What you told us</div><h2 class="disp big">${P.head}</h2><p class="lead">${P.lead}</p><ul class="pts">${pts}</ul></section>`);
  // room-by-room (every room we captured a render for), its picture whole (16:10, not cropped) and what is in it, priced:
  // the quotation's lines (js/quote_summary.js), each with its size and what its price is made of
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const QR=(window.SCQuote && SCQuote.rooms) ? SCQuote.rooms() : null, byKey={}, shown=new Set();
  (QR||[]).forEach(r=>{ byKey[r.key]=r; });
  shotRooms(R).forEach(({ key:k, cap })=>{
    let rows='', sum=0;
    if(QR){ const r=byKey[k]; shown.add(k);
      if(r){ sum=r.total;
        rows=r.lines.map(ln=>`<tr><td><b>${esc(ln.title)}</b>${ln.size ? `<small>${esc(ln.size)}</small>` : ''}${ln.parts.length>1 ? `<small class="pt">${ln.parts.map(p=>`${esc(p.n)}${p.count>1 && p.counted ? ` × ${p.count}` : ''} ${f(p.price)}`).join(' · ')}</small>` : ''}</td><td class="r">${f(ln.price)}</td></tr>`).join(''); } }
    else { const items=(data[k]||[]).filter(i=>i.cat!=='furn'||i.accepted); if(!items.length) return;
      rows=items.slice(0,11).map(it=>`<tr><td>${it.name}</td><td class="r">${f(it.price)}</td></tr>`).join(''); items.forEach(it=>{ sum+=it.price; });
      if(items.length>11) rows+=`<tr><td class="more">and ${items.length-11} more, in the detailed quotation</td><td></td></tr>`; }
    slides.push(`<section class="slide room">${chip}<div class="room-img"><img src="${R[k]}" alt="${esc(cap)}"></div>
      <div class="room-body"><div class="ey">${esc(cap)}</div>${rows ? `<table class="rtbl">${rows}</table>
      <div class="rtot"><span>Room total</span><span>${f(sum)}</span></div>` : `<p class="lead" style="font-size:min(1.7vw,16px)">Styled with pieces you can add whenever you like: they are under Recommended for you.</p>`}</div></section>`);
  });
  // every other room in the quote (a foyer's shoe rack, the vanities, the utility), a card each, eight to a slide;
  // rooms with the same things in them share a card (five bathrooms, each with the same vanity)
  const rest=[], KIND={ toilet:'bathrooms', stoilet:'bathrooms', powder:'bathrooms', bed:'bedrooms' };
  (QR||[]).filter(r=>!shown.has(r.key)).forEach(r=>{ const sig=r.lines.map(ln=>ln.title+'|'+Math.round(ln.price)).join('/'), g=rest.find(x=>x.sig===sig);
    if(g) g.rooms.push(r); else rest.push({ sig, rooms:[r] }); });
  for(let i=0; i<rest.length; i+=8){
    const cards=rest.slice(i, i+8).map(({ rooms:rs })=>{ const r=rs[0], n=rs.length, kinds=[...new Set(rs.map(x=>KIND[x.type]||'rooms'))];
      return `<div class="acard"><h3>${n>1 ? `${n} ${kinds.length===1 ? kinds[0] : 'rooms'}` : esc(r.key)}</h3>${n>1 ? `<div class="an">${rs.map(x=>esc(x.key)).join(' · ')}</div>` : ''}
      ${r.lines.map(ln=>`<div class="al"><span>${esc(ln.title)}${ln.size ? `<small>${esc(ln.size)}</small>` : ''}</span><span>${f(ln.price)}${n>1 ? ' each' : ''}</span></div>`).join('')}
      <div class="at"><span>${n>1 ? 'Together' : 'Room total'}</span><span>${f(r.total*n)}</span></div></div>`; }).join('');
    slides.push(`<section class="slide also">${L}<div class="ey">Also in your home</div><h2 class="disp">${i ? 'And the rest' : 'The other rooms'}</h2><div class="agrid">${cards}</div></section>`);
  }
  // the home decor services, room by room, as the quotation lists them (engine/quote.js items), twelve to a slide
  const svcItems=(q.servicesBreakdown && q.servicesBreakdown.items) || [], SVN=k=>((window.SERVICES||{})[k]||{}).n || k;
  for(let i=0; q.services>0 && i<Math.max(1, svcItems.length); i+=12){
    const rows=svcItems.slice(i, i+12).map(x=>`<tr><td><b>${esc(SVN(x.cat))}</b><small>${esc(x.lbl)}${x.name ? ` · ${esc(x.name)}` : ''}${x.qty!=null ? ` · ${x.qty} ${esc(x.unit||'')}` : ''}</small></td><td class="r">${f(x.v)}</td></tr>`).join('')
      || ['falseCeiling','painting','wallpaper','lighting','electrical','glassPanel','wiring'].filter(k=>q.servicesBreakdown.cats[k]).map(k=>`<tr><td><b>${esc(SVN(k))}</b></td><td class="r">${f(q.servicesBreakdown.cats[k])}</td></tr>`).join('');
    slides.push(`<section class="slide pad">${L}<div class="ey">Home decor services</div><h2 class="disp">${i ? 'And the rest of the services' : 'Ceilings, walls and lighting'}</h2>
      <table class="rtbl wide">${rows}</table>${i+12>=svcItems.length ? `<div class="rtot"><span>Home decor services</span><span>${f(q.services)}</span></div>` : ''}</section>`);
  }
  // how the price adds up: the quotation's totals, line for line, and phasing it
  const nrow=(l,v,cls)=>`<tr class="${cls||''}"><td>${l}</td><td class="r">${v}</td></tr>`;
  const svcLater=Math.round(q.services*(1-q.dHDS)), furnLater=Math.round(q.acceptedFurn*(1-q.dLoose));
  slides.push(`<section class="slide pad">${L}<div class="ey">The numbers</div><h2 class="disp">How your price adds up</h2>
    <table class="rtbl wide ntbl">${nrow('Modular cabinetry &amp; storage', f(q.modules))}${nrow('Appliances', f(q.appliances))}${q.services ? nrow('Home decor services', f(q.services)) : ''}${q.acceptedFurn ? nrow('Furniture &amp; furnishings', f(q.acceptedFurn)) : ''}${nrow('Design &amp; project management', f(q.designFee))}
      ${nrow('<b>List price</b>', `<b>${f(q.listCore)}</b>`, 'sub')}${q.discountAmt ? nrow(`Your ${B.name} saving, ${Math.round(q.disc*100)}% blended`, `&minus; ${f(q.discountAmt)}`, 'save') : ''}</table>
    <div class="rtot"><span>You pay, all in</span><span>${f(q.payable)}</span></div><div class="gst">inclusive of GST @18% (${f(q.gst)})</div>
    ${(q.services>0 || q.acceptedFurn>0) ? `<p class="lead phase">Prefer to phase it? Keep the core now, ${f(q.payable-svcLater-furnLater)}, and add ${[q.services>0 ? 'the decor services' : '', q.acceptedFurn>0 ? 'the furniture' : ''].filter(Boolean).join(' and ')} later, ${f(svcLater+furnLater)}. Your rates are held for six months.</p>` : ''}</section>`);
  // investment
  const savePct=Math.round(q.disc*100);
  slides.push(`<section class="slide invest">${chip}<div class="ey" style="color:rgba(255,255,255,.7)">Your investment, all in</div>
    <div class="pay disp">${f(q.payable)}</div>
    <div class="paysub">inclusive of GST${q.discountAmt?` · you save ${f(q.discountAmt)} (${savePct}%) on the list price of ${f(q.listCore)}`:''}${priceVersion() ? ` · price version: ${priceVersion()}` : ''}</div>
    <div class="tiles"><div class="tile"><b>10-year</b><span>warranty on the build</span></div><div class="tile"><b>8-10 weeks</b><span>from sign-off</span></div><div class="tile"><b>One manager</b><span>start to finish</span></div><div class="tile"><b>Every line</b><span>itemised, nothing hidden</span></div></div></section>`);
  // the timeline: how the home comes together and what is paid at each step, priced from this quote. The schedule is
  // PD's (12 Oct 2026), as Homebook bills it: 10% to book and measure, to 20% at the final design, half the modular and
  // all the services by production start, the balance before dispatch
  const svcPay=Math.round(q.services*(1-q.dHDS)), modPay=q.payable-svcPay;
  const cum=[0.10*q.payable, 0.20*q.payable, 0.5*modPay+svcPay].map(Math.round).concat(q.payable);   // the steps add up to the quote exactly
  const steps=[['Booking and measurement','You book, and we measure your home.','10% of the quote'],
    ['Design final','The 3D design and this quotation, signed off with you.','to 20%'],
    ['Production','Made in our factory to your sizes.','half the modular, all the services'],
    ['Delivery and installation','Delivered, fitted and handed over, 8-10 weeks from sign-off.','the balance, before dispatch']];
  const tl=steps.map(([h,p,when],i)=>`<li><div class="tl-n">${i+1}</div><div class="tl-b"><b>${h}</b><span>${p}</span></div><div class="tl-p"><b>${f(cum[i]-(i?cum[i-1]:0))}</b><span>${when}</span></div></li>`).join('');
  slides.push(`<section class="slide tline">${chip}<div class="tl-l"><div class="ey">Your timeline</div><h2 class="disp">From booking to your keys</h2>
    <ol class="tl">${tl}</ol><div class="tl-tot"><span>All in, inclusive of GST</span><span>${f(q.payable)}</span></div></div>
    ${R.hero?`<div class="tl-img"><img src="${R.hero}" alt="Your home"></div>`:''}</section>`);
  // recommended (optional): every suggestion the quotation lists, twelve to a slide
  if(q.recTotal>0){ const recItems=[];
    Object.keys(data).forEach(k=>{ (data[k]||[]).filter(i=>i.cat==='furn'&&!i.accepted).forEach(it=>recItems.push({n:it.name, r:k, p:it.price})); });
    (q.recServicesBreakdown.items||[]).forEach(it=>recItems.push({n:((window.SERVICES[it.cat]||{}).n||it.cat), r:it.lbl, p:it.v}));
    for(let i=0; i<recItems.length; i+=12){
      const rows=recItems.slice(i, i+12).map(it=>`<tr><td><b>${esc(it.n)}</b><small>${esc(it.r)}</small></td><td class="r">${f(it.p)}</td></tr>`).join('');
      slides.push(`<section class="slide pad">${L}<div class="ey">Recommended for you</div><h2 class="disp">${i ? 'More ideas' : 'Ideas to complete the home'}</h2>
        ${i ? '' : '<p class="lead" style="margin:4px 0 6px">Optional, not in the price above. Add any whenever you like.</p>'}
        <table class="rtbl wide">${rows}</table>${i+12>=recItems.length ? `<div class="rtot"><span>Add everything suggested</span><span>${f(q.recTotal)}</span></div>` : ''}</section>`);
    }
  }
  // what happens next, as the quotation says it
  slides.push(`<section class="slide pad">${L}<div class="ey">What happens next</div><h2 class="disp">Three things to know</h2><div class="ngrid">
    <div class="ncard"><b>Staged payments</b><span>A booking amount to start, a payment at design sign-off, then production and delivery milestones. You never pay far ahead of what is actually built.</span></div>
    <div class="ncard"><b>Your rates are held</b><span>If you phase any of it, we hold these rates for six months, so waiting never costs you more.</span></div>
    <div class="ncard"><b>Fully configurable</b><span>Every material, brand and finish drives the price. Change anything and the number moves with it, transparently.</span></div></div>
    <p class="foot-note">Loose furniture is optional and sits outside this price unless it is listed in it.</p></section>`);
  // the detailed quotation, as the quotation has it (js/quote_summary.js): every item, its code, size, quantity, rate and
  // amount, room by room, fourteen lines to a slide
  const QD=(window.SCQuote && SCQuote.build) ? SCQuote.build() : null, dq=[];
  ((QD && QD.rows) || []).forEach(rm=>{ dq.push({ head:rm.room, total:rm.total }); rm.rows.forEach(r=>dq.push(r)); });
  for(let i=0, n=1; i<dq.length; n++){
    let take=dq.slice(i, i+14); if(take.length && take[take.length-1].head && i+14<dq.length) take=take.slice(0, -1);   // a room's header stays with its lines
    i+=take.length;
    const rows=take.map(r=>r.head ? `<tr class="dh"><td colspan="4">${esc(r.head)}</td><td class="r">${f(r.total)}</td></tr>`
      : `<tr><td>${esc(r.name)}<small>${r.code ? `<b>${esc(r.code)}</b>${r.spec ? ' · ' : ''}` : ''}${esc(r.spec||'')}</small></td><td class="r">${esc(r.size||'')}</td><td class="r">${esc(String(r.qty))}</td><td class="r">${r.rate!=null ? f(r.rate) : ''}</td><td class="r">${f(r.amount)}</td></tr>`).join('');
    slides.push(`<section class="slide dq">${L}<div class="ey">Detailed quotation${n>1 ? `, continued` : ''}</div>
      <table class="dtbl"><tr><th>Item and code</th><th class="r">Size, mm (W × D × H)</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>${rows}</table>
      ${i>=dq.length ? `<div class="dnote">At list price, before your saving of ${f(q.discountAmt)}. You pay ${f(q.payable)}, inclusive of GST.</div>` : ''}</section>`);
  }
  // close
  slides.push(`<section class="slide close">${chip}<h2 class="disp">Let's build your home.</h2>
    <p class="clead">Staged payments, rates held for six months, and one project manager start to finish. Your designer ${designer} is ready when you are.</p>
    <div class="csub">${B.name} · ${B.tagline}</div></section>`);

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${B.name} · ${cust}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700;900&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
:root{--royal:#284180;--crimson:#E71C24;--warm:#FAF9F5;--grey:#646363;--ink:#1c1e24}
html,body{height:100%}
body{font-family:'Lato',Arial,Helvetica,sans-serif;color:var(--ink);background:#0e1013;overflow:hidden}
.disp{font-family:'Lato',Arial,sans-serif;font-weight:900;letter-spacing:-.01em}
.ey{font-size:13px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--grey)}
.slide{display:none;position:absolute;inset:0;width:100%;height:100%;background:var(--warm);align-items:center;justify-content:center;flex-direction:column}
.slide.active{display:flex}
.hl{position:absolute;top:34px;left:46px;height:26px;width:auto;z-index:3}
.chip{position:absolute;top:28px;left:40px;background:#fff;border-radius:12px;padding:11px 15px;z-index:3;box-shadow:0 4px 16px rgba(0,0,0,.18)}
.chip .hl{position:static;height:26px}
.pad{padding:9vh 10vw;align-items:flex-start;justify-content:center}
.big{font-size:min(5vw,54px)}
.slide h2.disp{font-size:min(4.4vw,46px);color:var(--royal);line-height:1.1;margin:10px 0}
.lead{font-size:min(2.2vw,21px);color:#33363d;line-height:1.55;max-width:62ch;margin-top:6px}
.pts{list-style:none;margin-top:26px;display:grid;grid-template-columns:1fr 1fr;gap:14px 40px;max-width:74ch}
.pts li{position:relative;padding-left:30px;font-size:min(2vw,18px);line-height:1.45}
.pts li:before{content:"\\2713";position:absolute;left:0;top:0;color:var(--royal);font-weight:800}
.cover{padding:0}
.cover .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cover .scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,16,19,.12),rgba(14,16,19,0) 32%,rgba(14,16,19,.74))}
.cover-txt{position:absolute;left:56px;bottom:66px;right:56px;z-index:3;color:#fff}
.cover-txt .ey{color:rgba(255,255,255,.82)}
.cover-txt h1{font-size:min(6vw,64px);color:#fff;line-height:1.05;margin:8px 0}
.cover-txt .sub{font-size:min(2vw,18px);color:rgba(255,255,255,.9)}
.room{flex-direction:row;padding:0}
.room-img{width:60%;height:100%;display:flex;align-items:center;justify-content:center;background:#e9e6df}
.room-img img{width:100%;height:auto;max-height:100%;aspect-ratio:16/10;object-fit:cover;display:block}
.room-body{width:40%;padding:7vh 3.4vw;display:flex;flex-direction:column;justify-content:center;overflow:hidden}
.rtbl td small.pt{color:#8a8f96;font-size:min(1.15vw,11.5px);line-height:1.45}
.ntbl tr.sub td{border-top:2px solid #d6dbe6}
.ntbl tr.save td{color:var(--crimson);font-weight:700}
.gst{text-align:right;font-size:13px;color:var(--grey);margin-top:6px;width:100%}
.phase{font-size:min(1.7vw,16px);margin-top:22px;max-width:70ch}
.ngrid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:22px;width:100%}
.ncard{background:#fff;border-radius:12px;padding:20px 22px;box-shadow:0 2px 10px rgba(28,30,36,.06)}
.ncard b{display:block;color:var(--royal);font-size:min(1.9vw,19px);margin-bottom:8px}
.ncard span{font-size:min(1.5vw,14.5px);line-height:1.55;color:#33363d}
.foot-note{margin-top:22px;font-size:13px;color:var(--grey)}
.dq{padding:11vh 5vw 8vh;align-items:stretch;justify-content:flex-start}
.dtbl{width:100%;border-collapse:collapse;margin-top:14px;font-size:min(1.25vw,13px)}
.dtbl th{text-align:left;font-size:min(1vw,11px);text-transform:uppercase;letter-spacing:.06em;color:var(--grey);font-weight:700;padding:6px 8px;border-bottom:1px solid #d6dbe6}
.dtbl td{padding:6px 8px;border-bottom:1px solid #eceef1;vertical-align:top}
.dtbl td small{display:block;color:#8a8f96;font-size:min(1vw,11px);margin-top:2px}
.dtbl td small b{color:#4a4f59}
.dtbl .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.dtbl tr.dh td{background:#eef2f9;color:var(--royal);font-weight:900;padding:8px}
.dnote{margin-top:12px;font-size:13px;color:var(--grey)}
.acard .al small{display:block;color:#8a8f96;font-size:min(1vw,10.5px)}
.rtbl{width:100%;border-collapse:collapse;margin-top:16px}
.rtbl td{padding:9px 0;font-size:min(1.7vw,16px);border-bottom:1px solid #e9ebee}
.rtbl td.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.rtbl.wide td{font-size:15px;padding:7px 0}
.rtot{display:flex;justify-content:space-between;gap:24px;width:100%;margin-top:16px;font-weight:900;font-size:min(2.4vw,24px);color:var(--royal);border-top:2px solid var(--royal);padding-top:12px}
.rtbl td.more{color:var(--grey);font-style:italic}
.rtbl td b{display:block;font-weight:700}
.rtbl td small{display:block;font-size:min(1.3vw,13px);color:var(--grey);margin-top:3px}
.rtbl td.r{vertical-align:top}
.also{padding:12vh 6vw 9vh;align-items:stretch;justify-content:flex-start}
.agrid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:18px;width:100%}
.acard{background:#fff;border-radius:12px;padding:14px 16px;box-shadow:0 2px 10px rgba(28,30,36,.06);display:flex;flex-direction:column}
.acard h3{font-size:min(1.6vw,16px);font-weight:900;color:var(--royal);margin-bottom:6px}
.acard .an{font-size:min(1.15vw,11.5px);color:var(--grey);margin:-3px 0 6px}
.acard .al{display:flex;justify-content:space-between;gap:10px;font-size:min(1.3vw,13px);padding:5px 0;border-bottom:1px solid #eef0f2}
.acard .al span:last-child,.acard .at span:last-child{white-space:nowrap;font-variant-numeric:tabular-nums}
.acard .at{display:flex;justify-content:space-between;margin-top:auto;padding-top:9px;font-weight:900;color:var(--royal);font-size:min(1.4vw,14px)}
.tline{flex-direction:row;padding:0}
.tl-l{width:56%;padding:9vh 3vw 6vh 6vw;display:flex;flex-direction:column;justify-content:center}
.tl-img{width:44%;height:100%}
.tl-img img{width:100%;height:100%;object-fit:cover}
.tl{list-style:none;margin-top:18px;display:flex;flex-direction:column;gap:12px}
.tl li{display:grid;grid-template-columns:40px 1fr auto;gap:14px;align-items:center;background:#fff;border-radius:12px;padding:12px 16px;box-shadow:0 2px 10px rgba(28,30,36,.06)}
.tl-n{width:32px;height:32px;border-radius:50%;background:var(--royal);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center}
.tl-b b{display:block;font-size:min(1.8vw,17px);color:var(--royal)}
.tl-b span{font-size:min(1.4vw,13.5px);color:#4a4f59}
.tl-p{text-align:right}
.tl-p b{display:block;font-size:min(1.9vw,18px);font-variant-numeric:tabular-nums}
.tl-p span{font-size:min(1.2vw,12px);color:var(--grey)}
.tl-tot{display:flex;justify-content:space-between;margin-top:16px;font-weight:900;font-size:min(2.2vw,22px);color:var(--royal);border-top:2px solid var(--royal);padding-top:10px}
.invest{background:var(--royal);color:#fff;align-items:flex-start;padding:9vh 10vw}
.pay{font-size:min(9vw,96px);line-height:1;margin-top:10px}
.paysub{font-size:min(2vw,18px);color:rgba(255,255,255,.85);margin-top:14px}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:46px;width:100%}
.tile{background:rgba(255,255,255,.10);border-radius:12px;padding:18px}
.tile b{display:block;font-size:min(2.2vw,22px)}
.tile span{font-size:min(1.4vw,13px);color:rgba(255,255,255,.8)}
.close{background:var(--crimson);color:#fff;text-align:center;padding:0 12vw}
.close h2{font-size:min(6vw,60px);color:#fff}
.close .clead{font-size:min(2.2vw,20px);max-width:56ch;margin:20px auto 0;line-height:1.6;color:rgba(255,255,255,.94)}
.close .csub{margin-top:34px;font-weight:800;letter-spacing:.02em}
.close .chip{left:50%;transform:translateX(-50%)}
.nav{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;background:rgba(20,22,26,.72);border-radius:100px;padding:8px 16px;z-index:20}
.nav button{border:none;background:transparent;color:#fff;font-size:20px;cursor:pointer;padding:0 8px;line-height:1}
.nav #pg{color:#fff;font:700 12px Lato,Arial;font-variant-numeric:tabular-nums}
@media print{ @page{size:landscape;margin:0} html,body{overflow:visible;background:#fff}
  .slide{display:flex !important;position:relative;height:100vh;page-break-after:always;break-after:page}
  .nav{display:none !important} }
</style></head><body>
${slides.join('\n')}
<div class="nav"><button onclick="mv(-1)">&#8249;</button><span id="pg"></span><button onclick="mv(1)">&#8250;</button></div>
<script>
var i=0,s=[].slice.call(document.querySelectorAll('.slide'));
function show(n){i=Math.max(0,Math.min(s.length-1,n));s.forEach(function(el,k){el.classList.toggle('active',k===i)});document.getElementById('pg').textContent=(i+1)+' / '+s.length;}
function mv(d){show(i+d);}
document.addEventListener('keydown',function(e){if(e.key==='ArrowRight'||e.key===' '||e.key==='PageDown'){mv(1);e.preventDefault();}else if(e.key==='ArrowLeft'||e.key==='PageUp'){mv(-1);e.preventDefault();}});
show(0);
</script></body></html>`;
}
// present live (full-screen iframe); Download HTML = self-contained emailable page; Download PDF = print the deck.
function presentDeck(){
  const renders=(typeof captureQuoteRenders==='function')?captureQuoteRenders():{};
  window.__deckHTML=buildDeckHTML(renders);
  let m=document.getElementById('deckModal'); if(!m){ m=document.createElement('div'); m.id='deckModal'; document.body.appendChild(m); }
  m.style.cssText='position:fixed;inset:0;z-index:100001;background:#0e1013;display:flex;flex-direction:column';
  const btn='border:none;border-radius:8px;padding:8px 14px;font:800 12px Inter,Arial;cursor:pointer';
  m.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#16181c;padding:8px 14px">
      <div style="color:#cdd2da;font:700 12px Inter,Arial">Presenting to ${(currentCustomer&&currentCustomer.name)||'customer'} <span style="color:#7f8794;font-weight:400">· use ← → to move</span></div>
      <div style="display:flex;gap:8px">
        <button onclick="emailFromDeck()" style="${btn};background:#EB2629;color:#fff">Email presentation</button>
        <button onclick="document.getElementById('deckModal').remove()" style="${btn};background:#3a3f47;color:#fff">Close</button>
      </div></div>
    <iframe id="deckFrame" style="flex:1;width:100%;border:0;background:#0e1013"></iframe>`;
  const fr=document.getElementById('deckFrame'); fr.srcdoc=window.__deckHTML; fr.onload=()=>{ try{ fr.contentWindow.focus(); }catch(e){} };
}
// from the live deck, hand off to the email: the presentation goes out AS the email (deck in the body) + PDF attached
function emailFromDeck(){ const m=document.getElementById('deckModal'); if(m) m.remove(); previewEmail(); }
// render the deck to PDF for the attachment (print the paginated deck in a hidden iframe -> Save as PDF)
function printDeck(){
  const renders=(typeof captureQuoteRenders==='function')?captureQuoteRenders():{};
  let f=document.getElementById('deckPrintFrame');
  if(!f){ f=document.createElement('iframe'); f.id='deckPrintFrame'; f.style.cssText='position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;z-index:-1'; document.body.appendChild(f); }
  f.onload=()=>{ try{ f.contentWindow.focus(); f.contentWindow.print(); }catch(e){} };
  f.srcdoc=buildDeckHTML(renders);
}
window.presentDeck=presentDeck; window.emailFromDeck=emailFromDeck; window.printDeck=printDeck;

/* ---- the brain: customer persona -> design parameters, applied to the plan ---- */
let currentCustomer=null, currentParams=null;
function setAllFinish(fk){ layer.find('.modular').forEach(g=>{ g.setAttr('finish',fk); redrawModule(g); repriceModule(g); }); }   // a finish prices a catalogue unit
// pipeline stage of a customer (explicit `stage`, else inferred): isa → sales → visit(design-ready)
const STAGE_META={ isa:{label:'New lead',sub:'ISA call',col:'#646363'}, sales:{label:'Qualified',sub:'Sales call',col:'#F18E48'}, visit:{label:'Store visit',sub:'Ready to design',col:'#284180'} };
function custStage(c){ return (c&&c.stage) || (c&&(c.transcript||c.brief)?'visit':(c&&c.salesCall?'sales':'isa')); }
// a persona that stands for a Homebook test home is shown by its customer ID; the persona name stays as design context
function rosterIdOf(c){ const key=c && (c.__key || CUSTOMER_ORDER.find(k=>CUSTOMERS[k]===c)); return (c && c.rosterId) || (key && window.ROSTER_IDS && window.ROSTER_IDS[key]) || null; }
function syncCustBtn(c){ const b=document.getElementById('custBtn'); if(!b||!c) return; const st=STAGE_META[custStage(c)];
  b.innerHTML=`<span class="cust-nm">${rosterIdOf(c) || c.name || 'No name yet'}</span><span class="cust-stage" style="background:${st.col}1f;color:${st.col}">${st.label}</span>`; }
function selectCustomer(id){
  const c=CUSTOMERS[id]; if(!c) return;
  currentCustomer=c; syncCustBtn(c);
  // a Homebook test journey opens on its own floor plan (data/roster_ids.js), unless that plan is already on the canvas
  const rid=rosterIdOf(c) || (c.roster && c.roster.id) || null, planId=rid && window.ROSTER_PLANS && window.ROSTER_PLANS[rid];
  if(planId && window.SCTemplates && window.SC_PLAN_ID!==planId)
    SCTemplates.loadPlan(planId, { design:false, keepHome:!!(window.SC_PROJECT && SC_PROJECT.source==='roster') });
  const sel=document.getElementById('custSelect'); if(sel) sel.value=id;
  // no brief yet: the baseline, never an emptied canvas (js/brain.js); and again each time a customer still on it is
  // picked, so its assumed budget follows the plan now on the canvas (21 Oct 2026: a sample customer designed on a 3 BHK
  // kept the 3 BHK's ₹12L on a 2 BHK, found by the release gate); a budget the designer typed is kept
  if(window.HL_BASELINE_BRIEF && (!(c.signals && c.persona) || (window.HL_ON_BASELINE && HL_ON_BASELINE(c)))) HL_BASELINE_BRIEF(c);
  if(c.signals && c.persona){   // design-ready (store visit done)
    currentParams=deriveParams(c);
    setAllGrade(currentParams.startGrade); setAllFinish(currentParams.finish);
    const bi=document.getElementById('budgetInput'); if(bi) bi.value=currentParams.budgetPeak.toLocaleString('en-IN');
    updateSummary(); layer.batchDraw();
    const fr=document.getElementById('fitResult'); if(fr) fr.innerHTML='';   // was the first prototype's brief summary: the name (undefined with no project), persona jargon, an old colour (PD, 14 Dec 2026)
  } else {                      // earlier-stage lead — nothing to design yet
    currentParams=null;
    if(typeof clearDesign==='function') clearDesign();
    const bi=document.getElementById('budgetInput'); if(bi) bi.value='';
    updateSummary(); layer.batchDraw();
    const st=STAGE_META[custStage(c)];
    const fr=document.getElementById('fitResult'); if(fr) fr.innerHTML=`<b>${c.name}</b> is a <b>${st.label.toLowerCase()}</b> (${st.sub}) — no store visit yet, so there's nothing to design. Open <b>Brief</b> to see the lead so far.`;
  }
}
// ---- searchable customer picker (by name / ID / project) ----
const CUSTPICK_CSS = `
#custPicker .cp-card{ font-family:'Inter','Helvetica Neue',Arial,sans-serif; background:#fff; max-width:560px; width:100%; border-radius:15px; box-shadow:0 22px 70px rgba(0,0,0,.4); overflow:hidden; }
#custPicker .cp-top{ display:flex; gap:8px; align-items:center; padding:14px 16px; border-bottom:1px solid #eceef1; }
#custPicker #cpSearch{ flex:1; border:1px solid #d8dade; border-radius:10px; padding:10px 12px; font:600 13px Inter,Arial; color:#1c1e24; }
#custPicker #cpSearch:focus{ outline:none; border-color:#284180; box-shadow:0 0 0 3px rgba(40,65,128,.14); }
#custPicker .cp-x{ border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:9px 12px; font:800 11px Inter,Arial; cursor:pointer; }
#custPicker .cp-list{ max-height:60vh; overflow:auto; padding:8px; }
#custPicker .cp-row{ display:flex; align-items:center; gap:12px; width:100%; text-align:left; border:1px solid transparent; background:none; border-radius:12px; padding:11px 12px; cursor:pointer; }
#custPicker .cp-row:hover{ background:#f5f7fb; }
#custPicker .cp-row.cur{ background:#EAF4FB; border-color:#d8e6f5; }
#custPicker .cp-main{ flex:1; min-width:0; }
#custPicker .cp-nm{ font-weight:700; font-size:14px; color:#1c1e24; }
#custPicker .cp-sub{ font-size:11.5px; color:#8a8f96; margin-top:1px; }
#custPicker .cp-intent{ font-size:12px; color:#4a4e57; margin-top:3px; }
#custPicker .cp-badge{ flex-shrink:0; text-align:center; font-size:10px; font-weight:800; letter-spacing:.03em; text-transform:uppercase; border-radius:9px; padding:6px 9px; line-height:1.25; }
#custPicker .cp-badge small{ display:block; font-weight:600; font-size:8.5px; opacity:.85; letter-spacing:.02em; text-transform:none; }
#custPicker .cp-empty{ padding:22px; text-align:center; color:#a0a4aa; font-size:13px; }
`;
function openCustomerPicker(){
  let m=document.getElementById('custPicker'); if(!m){ m=document.createElement('div'); m.id='custPicker'; document.body.appendChild(m); }
  m.style.cssText='position:fixed;inset:0;z-index:100003;background:rgba(20,22,26,.5);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:64px 18px';
  m.innerHTML=`<div class="cp-card"><style>${CUSTPICK_CSS}</style>
    <div class="cp-top"><input id="cpSearch" placeholder="Search by name, customer ID or project…" oninput="renderCustList(this.value)"><button class="cp-x" onclick="closeCustPicker()">Esc</button></div>
    <div id="cpList" class="cp-list"></div></div>`;
  renderCustList('');
  setTimeout(()=>{ const s=document.getElementById('cpSearch'); if(s) s.focus(); },30);
  document.addEventListener('keydown', _cpEsc);
}
function closeCustPicker(){ const m=document.getElementById('custPicker'); if(m) m.remove(); document.removeEventListener('keydown', _cpEsc); }
function _cpEsc(e){ if(e.key==='Escape') closeCustPicker(); }
function renderCustList(q){
  q=(q||'').toLowerCase().trim(); const rank={visit:0,sales:1,isa:2};
  const ids=CUSTOMER_ORDER.filter(id=>{ const c=CUSTOMERS[id]; if(!c) return false;
    const hay=(c.name+' '+c.id+' '+(rosterIdOf(c)||'')+' '+((c.salesforce||{}).project||'')+' '+((c.salesforce||{}).intent||'')).toLowerCase(); return !q||hay.includes(q); })
    .sort((a,b)=> rank[custStage(CUSTOMERS[a])]-rank[custStage(CUSTOMERS[b])]);
  const el=document.getElementById('cpList'); if(!el) return;
  if(!ids.length){ el.innerHTML=`<div class="cp-empty">No customers match “${q}”.</div>`; return; }
  el.innerHTML=ids.map(id=>{ const c=CUSTOMERS[id], st=STAGE_META[custStage(c)], cur=(currentCustomer&&currentCustomer.id===c.id);
    return `<button class="cp-row${cur?' cur':''}" onclick="pickCustomer('${id}')">
      <div class="cp-main"><div class="cp-nm">${rosterIdOf(c) || c.name}</div><div class="cp-sub">${rosterIdOf(c) ? `Homebook test home · persona ${c.name}` : `${c.id} · ${c.salesforce.project}`} · ${c.salesforce.config}</div><div class="cp-intent">${c.salesforce.intent}</div></div>
      <span class="cp-badge" style="background:${st.col}1f;color:${st.col}">${st.label}<small>${st.sub}</small></span></button>`; }).join('');
}
function pickCustomer(id){ selectCustomer(id); closeCustPicker(); }
window.openCustomerPicker=openCustomerPicker; window.renderCustList=renderCustList; window.pickCustomer=pickCustomer; window.closeCustPicker=closeCustPicker;
function _uni(v){ return v<0.34?'Low':v<0.67?'Medium':'High'; }
const BRIEF_CSS = `
#briefModal .b-card{ font-family:'Inter','Helvetica Neue',Arial,sans-serif; background:#fff; max-width:760px; width:100%; border-radius:16px; box-shadow:0 22px 70px rgba(0,0,0,.4); color:#1c1e24; overflow:hidden; }
#briefModal .b-hd{ display:flex; justify-content:space-between; align-items:flex-start; gap:14px; padding:22px 26px 18px; background:linear-gradient(180deg,#f7f9fd,#fff); border-bottom:1px solid #eceef1; }
#briefModal .b-name{ font-family:'Fraunces',Georgia,serif; font-weight:600; font-size:24px; color:#284180; letter-spacing:-.01em; }
#briefModal .b-meta{ font-size:12px; color:#8a8f96; margin-top:4px; }
#briefModal .b-x{ border:none; background:#eef0f3; color:#33363d; border-radius:9px; padding:8px 14px; font:800 12px Inter,Arial; cursor:pointer; }
#briefModal .b-x:hover{ background:#e2e5ea; }
#briefModal .b-body{ padding:20px 26px 26px; max-height:calc(100vh - 130px); overflow:auto; }
#briefModal .b-tiles{ display:flex; flex-wrap:wrap; gap:10px; }
#briefModal .b-tile{ flex:1 1 150px; background:#f6f7f9; border-radius:11px; padding:11px 13px; }
#briefModal .b-tile span{ display:block; font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:#8a8f96; margin-bottom:3px; }
#briefModal .b-tile b{ font-size:13px; font-weight:700; color:#1c1e24; line-height:1.35; }
#briefModal .b-sec{ margin-top:26px; }
#briefModal .b-eye{ font-size:11px; font-weight:800; letter-spacing:.14em; text-transform:uppercase; color:#E71C24; margin-bottom:8px; }
#briefModal .b-eye.blue{ color:#284180; }
#briefModal .b-h{ font-family:'Fraunces',Georgia,serif; font-weight:600; font-size:20px; color:#284180; line-height:1.2; margin-bottom:6px; }
#briefModal .b-lead{ font-size:15px; line-height:1.6; color:#33363d; max-width:64ch; }
#briefModal .b-list{ list-style:none; margin:12px 0 0; padding:0; }
#briefModal .b-list li{ position:relative; padding-left:22px; font-size:13.5px; line-height:1.5; color:#2a2d34; margin:7px 0; }
#briefModal .b-list li:before{ content:""; position:absolute; left:0; top:7px; width:8px; height:8px; border-radius:50%; background:#cdd8ee; }
#briefModal .b-chips{ display:flex; flex-wrap:wrap; gap:7px; margin-top:12px; }
#briefModal .b-chip{ font-size:12px; font-weight:600; color:#284180; background:#EAF4FB; border:1px solid #d8e6f5; border-radius:100px; padding:5px 12px; }
#briefModal .b-chip.must{ color:#E71C24; background:#fdecec; border-color:#f6d3d3; font-weight:700; }
#briefModal .b-chip.soft{ color:#646363; background:#f4f4f2; border-color:#e7e5e0; }
#briefModal .b-persona{ display:flex; gap:18px; align-items:center; margin-top:14px; background:#f7f9fd; border:1px solid #eaeef5; border-radius:13px; padding:14px 16px; flex-wrap:wrap; }
#briefModal .b-persona .read{ flex:1 1 220px; }
#briefModal .b-persona .dom{ font-weight:800; color:#284180; font-size:14px; }
#briefModal .b-persona .dsc{ font-size:12.5px; color:#646363; line-height:1.5; margin-top:3px; }
#briefModal .b-bars{ flex:1 1 230px; min-width:220px; }
#briefModal .b-bar{ display:flex; align-items:center; gap:9px; margin:5px 0; }
#briefModal .b-bar span{ width:64px; font-size:11px; color:#646363; }
#briefModal .b-bar .tk{ flex:1; background:#e7ebf2; border-radius:5px; height:8px; overflow:hidden; }
#briefModal .b-bar .tk i{ display:block; height:8px; border-radius:5px; background:linear-gradient(90deg,#3a5aa8,#284180); }
#briefModal .b-bar b{ width:32px; text-align:right; font-size:11px; font-weight:700; color:#1c1e24; }
#briefModal .b-grid{ display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }
#briefModal .b-grp{ background:#fff; border:1px solid #eceef1; border-radius:13px; padding:14px 15px; box-shadow:0 1px 2px rgba(20,30,60,.04); }
#briefModal .b-grp.full{ grid-column:1/-1; }
#briefModal .b-grp-h{ font-size:11px; font-weight:800; letter-spacing:.05em; text-transform:uppercase; color:#284180; margin-bottom:9px; }
#briefModal .b-grp .b-list{ margin-top:0; }
#briefModal .b-grp .b-list li{ font-size:13px; margin:6px 0; }
#briefModal .b-conv{ margin-top:24px; border-top:1px solid #eceef1; padding-top:14px; }
#briefModal .b-conv > summary{ cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center; font-weight:700; font-size:13.5px; color:#284180; }
#briefModal .b-conv > summary::-webkit-details-marker{ display:none; }
#briefModal .b-conv > summary .who{ font-weight:500; color:#a0a4aa; font-size:11.5px; }
#briefModal .b-conv > summary:after{ content:"Show ▾"; font-size:11px; font-weight:700; color:#8a8f96; background:#f0f2f5; border-radius:7px; padding:4px 10px; }
#briefModal .b-conv[open] > summary:after{ content:"Hide ▴"; }
#briefModal .b-tx{ margin-top:12px; background:#faf9f5; border:1px solid #eef0f2; border-radius:10px; padding:14px; white-space:pre-wrap; font-size:12px; line-height:1.6; color:#444; max-height:360px; overflow:auto; }
#briefModal .b-stage{ display:flex; align-items:center; gap:9px; margin-top:16px; background:#f7f9fd; border:1px solid #eaeef5; border-left:4px solid var(--sc,#284180); border-radius:11px; padding:11px 14px; font-size:13px; line-height:1.5; color:#33363d; }
#briefModal .b-stage b{ color:var(--sc,#284180); }
#briefModal .b-note{ font-size:12.5px; line-height:1.65; color:#3a3d44; white-space:pre-line; }
@media (max-width:640px){ #briefModal .b-grid{ grid-template-columns:1fr; } }
`;
function openBrief(){
  const c=currentCustomer||CUSTOMERS[CUSTOMER_ORDER[0]];
  const ready=!!(c.signals&&c.persona), p=ready?deriveParams(c):null, st=STAGE_META[custStage(c)], sc=c.salesCall||{}, B=c.brief||{};
  const scopeTxt=s=> Array.isArray(s)?s.join(', ') : (s==='all'?'every room':s==='dry'?'the dry rooms':s==='bedrooms'?'all bedrooms':s);
  const gname=k=>(window.GRADES[k]||{}).n||k, fname=k=>(FINISHES[k]||{}).n||k;
  const grp=(title,items,full)=> `<div class="b-grp${full?' full':''}"><div class="b-grp-h">${title}</div><ul class="b-list">${items.map(i=>`<li>${i}</li>`).join('')}</ul></div>`;

  let main='';
  if(ready){
    const lifestyle = B.Lifestyle || [sc.occupants, sc.notes].filter(Boolean);
    const styleChips = ((c.signals&&c.signals.stylePrefs)||[]).map(s=>`<span class="b-chip soft">${s}</span>`).join('');
    const reads={ visionary:'Bold and statement-led — wants a home with real presence.', saver:'Value-conscious — spends where it counts and phases the rest.', analyst:'Detail-driven — wants the reasoning behind every spec.', sprinter:'Time-driven — reliable and fast over bespoke.' };
    const bars=['visionary','analyst','saver','sprinter'].filter(k=>c.persona[k]).sort((a,b)=>c.persona[b]-c.persona[a])
      .map(k=>{ const w=Math.round(c.persona[k]*100); return `<div class="b-bar"><span>${PERSONAS[k].n}</span><div class="tk"><i style="width:${w}%"></i></div><b>${w}%</b></div>`; }).join('');
    const mustHaves = B.NonNegotiables || (c.signals&&c.signals.mustHaves) || [];
    const build = B.Modular || [c.narrate&&c.narrate.kitchen, c.narrate&&c.narrate.bedrooms, c.narrate&&c.narrate.living].filter(Boolean);
    const materials = B.Materials || [ fname(p.finish)+' finish', (p.counter||'quartz')+' counter', gname(p.startGrade)+' grade to start' ];
    let services = B.Services;
    if(!services){ const d=(c.signals&&c.signals.decor)||{}, lab={falseCeiling:'False ceiling + cove light',lighting:'Layered lighting',wallpaper:'Wallpaper feature wall',painting:'Designer paint'}; services=[];
      ['falseCeiling','lighting','wallpaper','painting'].forEach(k=>{ if(d[k]) services.push(lab[k]+' — '+scopeTxt(d[k])); });
      if(!services.length) services.push('Builder base paint only — decor deferred');
      const r=(c.signals&&c.signals.decorRecommend)||{}; Object.keys(r).forEach(k=>services.push('Recommended: '+lab[k].toLowerCase()+' — '+scopeTxt(r[k]))); }
    let loose = B.Loose;
    if(!loose){ const req=((c.signals&&c.signals.wants)||[]).map(w=>SKU_META[w]?SKU_META[w].n:w); loose=[ req.length?('Requested now: '+req.join(', ')):'No specific furniture requested up front', 'Recommended later: sofa, rugs and styling (optional)' ]; }
    const commercials = [ 'Budget (all-in): '+(sc.budget||'—'), 'Modular target: ₹'+p.budgetPeak.toLocaleString('en-IN'), 'Budget discipline: '+_uni(p.budgetStrictness)+' · Pace: '+_uni(p.speed) ];
    main=`
      <div class="b-sec">
        <div class="b-eye blue">Who they are</div>
        <div class="b-h">${(c.purpose&&c.purpose.head)||'A home designed around the way they live.'}</div>
        <div class="b-lead">${(c.purpose&&c.purpose.lead)||''}</div>
        <ul class="b-list">${lifestyle.map(l=>`<li>${l}</li>`).join('')}</ul>
        ${styleChips?`<div class="b-chips">${styleChips}</div>`:''}
        <div class="b-persona">
          <div class="read"><div class="dom">${(PERSONAS[p.top]||{}).n||'—'}-led</div><div class="dsc">${reads[p.top]||''}</div></div>
          <div class="b-bars">${bars}</div>
        </div>
      </div>
      <div class="b-sec">
        <div class="b-eye">What this means for us to deliver</div>
        <div class="b-grid">
          <div class="b-grp full"><div class="b-grp-h">Non-negotiables</div><div class="b-chips">${mustHaves.map(x=>`<span class="b-chip must">${x}</span>`).join('')}</div></div>
          ${grp('The build, room by room', build, true)}
          ${grp('Materials &amp; finish', materials)}
          ${grp('Home decor services', services)}
          ${grp('Furniture', loose)}
          ${grp('Commercials', commercials)}
        </div>
      </div>
      ${c.transcript ? `<details class="b-conv">
        <summary><span>${c.transcript.title || 'The store-visit conversation'} <span class="who">${c.transcript.by || ''}</span></span></summary>
        <div class="b-tx">${c.transcript.text || ''}</div>
      </details>` : ''}`;   // a home started in SpaceCraft has no conversation yet: the Brief opened on nothing (21 Oct 2026)
  } else {
    const isa=c.isa||{};
    main=`
      <div class="b-sec">
        <div class="b-eye blue">What we know so far</div>
        <div class="b-lead">${c.salesforce.intent}</div>
        <div class="b-grid">
          <div class="b-grp full"><div class="b-grp-h">Inside-sales (ISA) call${isa.by?' · '+isa.by:''}</div><div class="b-note">${(isa.text||'—').replace(/\n/g,'<br>')}</div></div>
          ${c.salesCall?`<div class="b-grp full"><div class="b-grp-h">Sales call · ${sc.by}</div><ul class="b-list"><li>Budget: ${sc.budget}</li><li>Home: ${sc.occupants}</li><li>Visit: ${sc.visit}</li><li>${sc.notes}</li></ul></div>`:''}
          <div class="b-grp full"><div class="b-grp-h">Next step</div><ul class="b-list"><li>${c.salesCall?'Confirm the store-visit date':'Sales callback, then book a store visit'} — the design brief is captured at the visit, and the Design Reveal + quotation run from it.</li></ul></div>
        </div>
      </div>`;
  }

  const metaLine=`${c.salesforce.config} · ${c.salesforce.area} sq.ft · ${c.salesforce.project}<br>${sc.by||(c.isa&&c.isa.by)||'Inside Sales'}${sc.visit?(' · visit '+sc.visit):''} · designer ${(c.designer&&c.designer!=='—')?c.designer:'unassigned'}`;
  let m=document.getElementById('briefModal'); if(!m){ m=document.createElement('div'); m.id='briefModal'; document.body.appendChild(m); }
  m.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(20,22,26,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:28px 18px';
  m.innerHTML=`<div class="b-card"><style>${BRIEF_CSS}</style>
    <div class="b-hd">
      <div><div class="b-name">${c.name}</div><div class="b-meta">${metaLine}</div></div>
      <button class="b-x" onclick="document.getElementById('briefModal').remove()">Close</button>
    </div>
    <div class="b-body">
      <div class="b-tiles">
        <div class="b-tile"><span>Who lives here</span><b>${sc.occupants||'To be captured at visit'}</b></div>
        <div class="b-tile"><span>Budget</span><b>${sc.budget||'Not captured yet'}</b></div>
        <div class="b-tile"><span>What they came for</span><b>${c.salesforce.intent}</b></div>
      </div>
      <div class="b-stage" style="--sc:${st.col}"><b>${st.label} · ${st.sub}</b>${ready?'':' — no store visit yet, so there is no design brief to auto-fit.'}</div>
      ${main}
    </div>
  </div>`;
}

/* keep the selection label glued to the node during any transform */
tr.on('transform', updateSelLabel);
tr.on('dragmove', updateSelLabel);

/* ---------------- tools + hint ---------------- */
function setTool(t){
  tool = t;
  document.querySelectorAll('.tool[data-tool]').forEach(b=>b.classList.toggle('on', b.dataset.tool===t));
  if(t==='pan'){ setPan(true); }
  else { setPan(false); stage.container().style.cursor = (t==='room'||t==='door'||t==='window')?'crosshair':'default'; }
  if(t==='room') showHint('Click and drag on the canvas to draw a room', 1600);
  else if(t==='door') showHint('Click on a wall to place a door', 1800);
  else if(t==='window') showHint('Click on a wall to place a window', 1800);
}
let hintTimer;
function showHint(msg, autohide){
  const h=document.getElementById('hint'); h.textContent=msg; h.classList.add('show');
  clearTimeout(hintTimer); if(autohide) hintTimer=setTimeout(hideHint, autohide);
}
function hideHint(){ document.getElementById('hint').classList.remove('show'); }

/* ---------------- keyboard ---------------- */
window.addEventListener('keydown', e=>{
  if(e.target && (e.target.tagName==='INPUT' || e.target.tagName==='TEXTAREA' || e.target.isContentEditable)) return;
  if(e.code==='Space' && !spacePan && tool!=='pan'){ spacePan=true; prevTool=tool; setPan(true); e.preventDefault(); }
  else if(e.key==='Delete' || e.key==='Backspace'){ if(selected){ deleteSelected(); e.preventDefault(); } }
  else if(e.key==='Escape'){ if(drawing){ tempRect&&tempRect.destroy(); tempRect=null; drawing=null; hideHint(); } else selectNode(null); }
  else if(e.key==='v'||e.key==='V'){ setTool('select'); }
  else if(e.key==='r'||e.key==='R'){ setTool('room'); }
  else if(e.key==='d'||e.key==='D'){ setTool('door'); }
  else if(e.key==='w'||e.key==='W'){ setTool('window'); }
});
window.addEventListener('keyup', e=>{
  if(e.code==='Space' && spacePan){ spacePan=false; setPan(false); setTool(prevTool); }
});

/* ---------------- build tool rail + SKU palette ---------------- */
const TOOLS = [   // select and pan side by side, then the drawing tools
  {t:'select', n:'Select', svg:'<path d="M5 3l14 7-6 2-2 6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'},
  {t:'pan', n:'Pan', svg:'<path d="M9 11V6a1.5 1.5 0 0 1 3 0v5m0-1V5a1.5 1.5 0 0 1 3 0v6m0-1V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.3-1.8L5 15.5a1.6 1.6 0 0 1 2.3-2.2L9 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'},
  {t:'room', n:'Room', svg:'<path d="M4 4h16v16H4zM4 9h16M9 20V9" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'},
  {t:'door', n:'Door', svg:'<path d="M6 20V4h9v16M15 8a6 6 0 0 1 5 6v6H6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12.5" cy="12" r="1" fill="currentColor"/>'},
  {t:'window', n:'Window', svg:'<path d="M4 4h16v16H4zM12 4v16M4 12h16" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'},
];
document.getElementById('tools').innerHTML =
  TOOLS.map(x=>`<button class="tool" data-tool="${x.t}" onclick="setTool('${x.t}')"><svg viewBox="0 0 24 24" fill="none">${x.svg}</svg>${x.n}</button>`).join('')
  + `<div class="tool-sep"></div>`
  + `<button class="tool" id="libToggle" onclick="toggleLib()"><svg viewBox="0 0 24 24" fill="none"><path d="M4 5h7v14H4zM13 5h7v14h-7M4 9h7M13 9h7M4 14h7M13 14h7" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Furniture</button>`
  + `<div class="tool-sep"></div>`
  + `<button class="tool danger" onclick="deleteSelected()"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M6 7l1 13h10l1-13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Delete</button>`;
// left furniture drawer open/close (frees the right panel for the quotation)
function toggleLib(){
  const app=document.querySelector('.ed-app'); const off=app.classList.toggle('lib-off');
  const b=document.getElementById('libToggle'); if(b) b.classList.toggle('on', !off);
  setTimeout(()=>{ resize(); zoomFit(); }, 30);   // let the grid reflow, then resize the stage
}

/* ---------------- SKU palette (category tabs + real 3/4 thumbnails) ---------------- */
let skuCat = "Modular";
function buildPalette(){
  const tabs=document.getElementById('skuTabs');
  if(tabs) tabs.innerHTML = CAT_ORDER.map(c=>`<button class="sku-tab ${c===skuCat?'on':''}" onclick="setSkuCat('${c}')">${c}</button>`).join('');
  const grid=document.getElementById('skuGrid');
  if(skuCat==='Modular'){
    grid.innerHTML = MOD_ORDER.map(id=>{ const m=MODULES[id]; const price = m.pricePerFt ? '₹'+m.pricePerFt.toLocaleString('en-IN')+'/ft' : '₹'+m.price.toLocaleString('en-IN');
      return `<button class="sku-btn" onclick="addModule('${id}')">
        <div class="sku-sw">${moduleSvgIcon(m, m.finish||'white')}</div>
        <div class="sku-n">${m.n}</div><div class="sku-d">${price} · ${m.room}</div></button>`; }).join('');
    return;
  }
  const items=Object.values(SKUS).filter(s=>s.cat===skuCat);
  grid.innerHTML = items.map(s=>`<button class="sku-btn" onclick="addSku('${s.id}', true)">
    <div class="sku-sw"><img src="${s.perspURL}" alt="${s.name}" loading="lazy"></div>
    <div class="sku-n">${s.name}</div><div class="sku-d">${s.w}' × ${s.d}'</div></button>`).join('');
}
function setSkuCat(c){ skuCat=c; buildPalette(); }

/* ---------------- init ---------------- */
function resize(){ stage.width(wrap.clientWidth); stage.height(wrap.clientHeight); drawGrid(); }
window.addEventListener('resize', resize);
stage.position({x:90, y:90}); drawGrid(); updateZoomLabel();
setTool('select');
buildPlan3BHK();                  // open with the traced 3 BHK plan (gap-free) — the EMPTY SHELL
autoOpenings();                   // windows on exterior walls, doors between rooms + balconies
// NOTE: the design (modular + furniture) is NOT placed on load. The canvas starts as the empty
// shell; the "Design reveal" builds it (buildDesign), staged + narrated, from blank.
(function(){ const sel=document.getElementById('custSelect');   // the brain: load customers, select the first
  if(sel && typeof CUSTOMER_ORDER!=='undefined') sel.innerHTML=CUSTOMER_ORDER.map(id=>`<option value="${id}">${rosterIdOf(CUSTOMERS[id]) || CUSTOMERS[id].name}</option>`).join('');
  if(typeof CUSTOMER_ORDER!=='undefined') selectCustomer(CUSTOMER_ORDER[0]);
})();
updateSummary();
zoomFit();
// render the CC0 models to thumbnails, then build the palette. Expose SKUS_READY so the reveal can await it.
document.getElementById('skuGrid').innerHTML = '<div class="sku-loading">Loading furniture… <b id="skuProg">0</b>/'+Object.keys(SKU_META).length+'</div>';
window.SKUS_READY = loadSKUs((done)=>{ const p=document.getElementById('skuProg'); if(p) p.textContent=done; })
  .then(()=>{ buildPalette(); updateSummary(); })              // palette only — no auto furnishing
  .catch(err=>{ document.getElementById('skuGrid').innerHTML='<div class="sku-loading">Model load failed: '+((err&&err.message)||err)+'</div>'; });
