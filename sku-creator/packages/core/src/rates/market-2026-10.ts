// Indian market rate card: its shape only.
// value removed for the public copy: every rate, the pricing policy (discount bands, margins, offer, design fee),
// the multipliers, the benchmarks and the sources are set to 0 or left empty. The private copy holds the figures.

import type { RateCard } from '../costing.js';

export const MARKET_RATES: RateCard = {
  "id": "market-2026-10",
  "title": "Indian market rates, October 2026",
  "compiled": "2026-10-01",
  "gst_pct": 18,
  "boards": {
    "bwr-plywood": {
      "6": {
        "label": "BWR/BWP plywood 6 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "8": {
        "label": "BWR/BWP plywood 8 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "9": {
        "label": "BWR/BWP plywood 9 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "12": {
        "label": "BWR/BWP plywood 12 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "18": {
        "label": "BWR/BWP plywood 18 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      }
    },
    "bwp-plywood": {
      "6": {
        "label": "BWP plywood 6 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "8": {
        "label": "BWP plywood 8 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "9": {
        "label": "BWP plywood 9 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "12": {
        "label": "BWP plywood 12 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      },
      "18": {
        "label": "BWP plywood 18 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      }
    },
    "particle-board": {
      "18": {
        "label": "Pre-laminated particle board 18 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      }
    },
    "mdf": {
      "18": {
        "label": "Plain MDF 18 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      }
    },
    "hdhmr": {
      "18": {
        "label": "Plain HDHMR 18 mm",
        "unit": "sqft",
        "low": 0,
        "typical": 0,
        "high": 0,
        "sources": []
      }
    }
  },
  "finishes": {
    "laminate": {
      "label": "Decorative laminate 1 mm (suede / matt)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "high-gloss": {
      "label": "High-gloss laminate 1 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "acrylic": {
      "label": "Acrylic laminate 1.5 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "pu": {
      "label": "PU paint, applied (per face)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "membrane": {
      "label": "Membrane shutter, finished",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "metallic": {
      "label": "Metallic laminate 1 mm (brushed stainless and the like)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "veneer": {
      "label": "Natural wood veneer, laid",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "glass": {
      "label": "Toughened clear glass 5 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "glass-frosted": {
      "label": "Frosted glass 4-5 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "glass-lacquered": {
      "label": "Lacquered glass 4 mm (Saint-Gobain)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "mirror": {
      "label": "Mirror 4-5 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    }
  },
  "liner": {
    "label": "Liner / balancing laminate 0.8 mm",
    "unit": "sqft",
    "low": 0,
    "typical": 0,
    "high": 0,
    "sources": []
  },
  "stone": {
    "granite-black": {
      "label": "Black granite slab 18-20 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "marble-white": {
      "label": "White marble slab, Indian (Makrana, Banswara, Udaipur)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "marble-black": {
      "label": "Black marble slab (Nero Marquina type)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    }
  },
  "edge_band": {
    "thin": {
      "label": "PVC edge band 0.8 x 22 mm",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "thick": {
      "label": "PVC edge band 2 x 22 mm",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    }
  },
  "hardware": {
    "hinge": {
      "label": "Soft-close concealed hinge with plate",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "drawer_runner": {
      "label": "Soft-close telescopic channel 450-500 mm",
      "unit": "pair",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "lift_up": {
      "label": "Gas strut lift-up",
      "unit": "pair",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "minifix": {
      "label": "Minifix cam + bolt 15 mm",
      "unit": "set",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "dowel": {
      "label": "Wooden dowel 8 x 30 mm",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "shelf_support": {
      "label": "Shelf support pin 5 mm",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "leg": {
      "label": "Adjustable leg, 100 mm (-10 to +20 mm), 125 kg a leg at the least",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "skirting_m": {
      "label": "PVC skirting 100 mm",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "handle": {
      "label": "Bar handle up to 160 mm",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "handle_long": {
      "label": "Bar handle 320 mm",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "knob": {
      "label": "Cabinet knob",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "gola_m": {
      "label": "Gola L-profile (top channel)",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "alu_profile_m": {
      "label": "Aluminium shutter / glass profile",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "hanging_rail_m": {
      "label": "Oval wardrobe hanging rail, aluminium",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "wood_frame_m": {
      "label": "Solid wood frame section (rubber wood)",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "gola_c_m": {
      "label": "Gola C-profile (mid channel)",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "wall_hanger": {
      "label": "Cabinet hanging brackets, a pair",
      "unit": "pair",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "slide_set": {
      "label": "Sliding wardrobe fitting set (tracks, rollers, soft close)",
      "unit": "set",
      "low": 0,
      "typical": 0,
      "high": 0,
      "gst_included": true,
      "sources": []
    },
    "slide_set_light": {
      "label": "Sliding cabinet door fitting set (light)",
      "unit": "set",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "anti_tip": {
      "label": "Wall fixing against tipping (bracket, screws, plugs)",
      "unit": "set",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    }
  },
  "labour": {
    "fabrication_sqft": {
      "label": "Factory fabrication: cutting, edge banding, boring",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    }
  },
  "site": {
    "ceiling_gypsum_sqft": {
      "label": "Gypsum false ceiling on a GI frame, fixed (board, frame, labour)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "ceiling_cove_rft": {
      "label": "Cove band in a false ceiling, extra over flat",
      "unit": "rft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "paint_sqft": {
      "label": "Interior emulsion, premium, putty, primer and two coats",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "downlight": {
      "label": "LED downlight, supplied and fixed",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "led_strip_roll": {
      "label": "Cove LED strip with its driver, a 5 m roll, fixed",
      "unit": "roll",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "wallpaper_sqft": {
      "label": "Wallpaper, mid range, by the sq ft of wall (a 57 sq ft roll)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "gst_included": true
    },
    "wallpaper_fix_sqft": {
      "label": "Wallpaper fixing, labour",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "panel_fix_sqft": {
      "label": "Fixing factory-made wall panels on site (carpenter, adhesive, screws)",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "trim_panelling_sqft": {
      "label": "Moulding or beaded MDF panelling, painted, installed",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "fluted_panel_sqft": {
      "label": "Fluted wall panels (WPC or MDF), installed",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "lacquered_glass_sqft": {
      "label": "Lacquered glass, 6 mm",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "glass_partition_sqft": {
      "label": "Toughened glass partition, 10-12 mm on an aluminium profile, installed",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "glass_partition_fluted_sqft": {
      "label": "Fluted glass partition on a profile, installed",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "elec_point": {
      "label": "Electrical point, light or fan (6 A), wired from the board",
      "unit": "point",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "gst_included": true
    },
    "elec_point_heavy": {
      "label": "Heavy electrical point (16 A, AC or geyser)",
      "unit": "point",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "gst_included": true
    }
  },
  "soft": {
    "fabric_regular_m": {
      "label": "Curtain fabric, regular (polyester or cotton blend), a metre",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "fabric_sheer_m": {
      "label": "Curtain fabric, sheer, a metre",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "fabric_blackout_m": {
      "label": "Curtain fabric, blackout, a metre",
      "unit": "m",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "stitch_eyelet_panel": {
      "label": "Stitching a curtain panel, eyelet heading",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "stitch_pleat_panel": {
      "label": "Stitching a curtain panel, pleated heading",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "rod_rft": {
      "label": "Curtain rod with brackets and finials",
      "unit": "rft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "track_rft": {
      "label": "Curtain track, manual, aluminium, single",
      "unit": "rft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "fit_window": {
      "label": "Fitting curtains or a blind at a window",
      "unit": "window",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "blind_roller_sqft": {
      "label": "Roller blind, supplied",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "blind_roller_blackout_sqft": {
      "label": "Roller blind, blackout, supplied",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "blind_roman_sqft": {
      "label": "Roman blind, supplied",
      "unit": "sqft",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    }
  },
  "bought": {
    "deliver_large": {
      "label": "Delivering and assembling a large piece (sofa, bed, wardrobe, dining set)",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "deliver_small": {
      "label": "Delivering a small piece (chair, table, lamp, decor)",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "install_builtin": {
      "label": "Installing a built-in appliance (chimney, hob, oven, dishwasher)",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": []
    },
    "deliver_appliance": {
      "label": "Delivering a free-standing appliance",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    }
  },
  "delivery": {
    "packing_unit": {
      "label": "Packing, a cabinet",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "packing_piece": {
      "label": "Packing, a piece",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "transport_m3": {
      "label": "Transport, factory to warehouse to site",
      "unit": "m3",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "install_unit": {
      "label": "Installation, a cabinet",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "install_piece": {
      "label": "Installation, a piece",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "consumables_unit": {
      "label": "Site consumables, a cabinet",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    },
    "consumables_piece": {
      "label": "Site consumables, a piece",
      "unit": "piece",
      "low": 0,
      "typical": 0,
      "high": 0,
      "sources": [],
      "assumed": true
    }
  },
  "pricing": {
    "policy": {
      "discount": {
        "min": 0,
        "max": 0
      },
      "margin": {
        "floor": 0,
        "target": 0,
        "ceiling": 0
      }
    },
    "classes": {
      "modular": {
        "discount": {
          "min": 0,
          "max": 0
        },
        "margin": {
          "floor": 0,
          "target": 0,
          "ceiling": 0
        },
        "decided": "PD, 13 Oct 2026"
      },
      "services": {
        "discount": {
          "min": 0,
          "max": 0
        },
        "margin": {
          "floor": 0,
          "target": 0,
          "ceiling": 0
        },
        "decided": "PD, 21 Oct 2026"
      },
      "furnishings": {
        "discount": {
          "min": 0,
          "max": 0
        },
        "margin": {
          "floor": 0,
          "target": 0,
          "ceiling": 0
        },
        "decided": "PD, 21 Oct 2026"
      },
      "furniture": {
        "discount": {
          "min": 0,
          "max": 0
        },
        "margin": {
          "floor": 0,
          "target": 0,
          "ceiling": 0
        },
        "decided": "PD, 21 Oct 2026"
      },
      "appliances": {
        "discount": {
          "min": 0,
          "max": 0
        },
        "margin": {
          "floor": 0,
          "target": 0,
          "ceiling": 0
        },
        "decided": "PD, 21 Oct 2026"
      }
    },
    "offer": {
      "min_order": 0,
      "below": 0,
      "decided": "PD, 21 Oct 2026"
    },
    "design_fee": {
      "on": "order",
      "pct": 0,
      "cap": 0,
      "discount": 0,
      "decided": "PD, 21 Oct 2026"
    },
    "wastage": 0,
    "multiplier": {
      "*": {
        "low": 0,
        "typical": 0,
        "high": 0
      },
      "acrylic": {
        "low": 0,
        "typical": 0,
        "high": 0
      },
      "pu": {
        "low": 0,
        "typical": 0,
        "high": 0
      },
      "membrane": {
        "low": 0,
        "typical": 0,
        "high": 0
      }
    },
    "multiplier_sources": [],
    "benchmarks": []
  }
} as RateCard;
