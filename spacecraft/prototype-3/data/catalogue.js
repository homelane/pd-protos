/* ===================== data/catalogue.js =====================
   Loose-furniture catalogue (display data). Pure data, no logic — loaded
   before the engine and registered with HLData so it can later be served
   from an API without touching editor.js. */
// The 30 photoreal CC0 SKUs (Poly Haven, CC0). Real dims are measured from each
// GLB at load; here we only give a display name, category and price.
const SKU_META = {
  sofa3:{n:"3-seater sofa",c:"Seating",p:132000},
  sofa2:{n:"2-seater sofa",c:"Seating",p:98000},
  sofaLounge:{n:"Lounge sofa",c:"Seating",p:145000},
  armchair:{n:"Armchair",c:"Seating",p:42000},
  loungeChair:{n:"Lounge chair",c:"Seating",p:38000},
  accentChair:{n:"Accent chair",c:"Seating",p:34000},
  ottoman:{n:"Ottoman",c:"Seating",p:14000},
  diningChair:{n:"Dining chair",c:"Seating",p:9000},
  coffee:{n:"Coffee table",c:"Tables",p:26000},
  coffeeOval:{n:"Coffee table, oval",c:"Tables",p:28000},
  coffeeRound:{n:"Round coffee table",c:"Tables",p:22000},
  dining:{n:"Dining table",c:"Tables",p:96000},
  sideTable:{n:"Side table",c:"Tables",p:12000},
  nightstand:{n:"Nightstand",c:"Tables",p:16000},
  console:{n:"Console table",c:"Tables",p:34000},
  daybed:{n:"Day bed",c:"Beds",p:62000},
  bedFrame:{n:"Bed frame",c:"Beds",p:78000},
  sideboard:{n:"Sideboard",c:"Storage",p:54000},
  drawers:{n:"Chest of drawers",c:"Storage",p:32000},
  openShelf:{n:"Open shelving",c:"Storage",p:28000},
  displayShelf:{n:"Display unit",c:"Storage",p:24000},
  wallShelf:{n:"Wall shelf",c:"Storage",p:9000},
  ceilingLamp:{n:"Ceiling lamp",c:"Lighting",p:14000},
  deskLamp:{n:"Desk lamp",c:"Lighting",p:6000},
  chandelier:{n:"Chandelier",c:"Lighting",p:42000},
  tv:{n:"Television",c:"Decor",p:58000},
  plantTall:{n:"Floor plant",c:"Decor",p:6000},
  planter:{n:"Planter box",c:"Decor",p:4000},
  vase:{n:"Ceramic vase",c:"Decor",p:2200},
  bowl:{n:"Decor bowl",c:"Decor",p:1500},
  // modern pieces hand-picked from SketchUp 3D Warehouse (arbitrary units -> `fit` = real larger footprint dim, ft;
  // optional rotX/rotY in degrees correct up-axis / facing per model)
  w_sofa3:{n:"Modern sofa",c:"Seating",p:148000,fit:6.4},
  w_sectional:{n:"Sectional sofa",c:"Seating",p:205000,fit:8.6},
  w_bed:{n:"Queen bed",c:"Beds",p:96000,fitW:5.0,fitD:6.5},   // Indian queen: 5' wide × 6.5' long
  w_tvunit:{n:"TV wall unit",c:"Storage",p:78000,fit:6.5},
  w_dining:{n:"Dining table",c:"Tables",p:118000,fit:6.0},
  w_desk:{n:"Office desk",c:"Tables",p:52000,fit:5.0},
  w_island:{n:"Kitchen island",c:"Kitchen",p:145000,fit:4.8},
};
const CAT_ORDER = ["Modular","Seating","Tables","Beds","Storage","Kitchen","Lighting","Decor"];
if(window.HLData) HLData.register('catalogue', {SKU_META:SKU_META, CAT_ORDER:CAT_ORDER});
