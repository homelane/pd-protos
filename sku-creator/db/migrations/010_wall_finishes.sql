-- Wall finishes for the Nucleus surfaces: wallpaper designs HomeLane has quoted (brand, collection,
-- design code as on the quote), more interior paint shades, and E3 fluted panelling.
-- preview_hex is a display approximation only (no texture scans yet), as for every shade.

insert into finish (code, name) values
  ('wallpaper', 'Wallpaper'),
  ('e3-fluted', 'E3 fluted panel')
on conflict (code) do nothing;

insert into shade (code, finish_code, name, preview_hex) values
  ('wallpaper-excelhome-casablanca-71042-1', 'wallpaper', 'Excelhome Casablanca, Calming Rustic 71042-1 (white texture)', '#ebe6dc'),
  ('wallpaper-excelhome-hotspots-78204-1',   'wallpaper', 'Excelhome Hot Spots, Amelie 78204-1 (abstract beige)',          '#d9c8aa'),
  ('wallpaper-artisan-tinytots-g78351',      'wallpaper', 'Artisan Tiny Tots 2, G78351 Blue (kids)',                         '#a9cfe6'),
  ('wallpaper-artisan-picturesque-ab-tp-054-2', 'wallpaper', 'Artisan Picturesque, AB-TP-054-2 Tropical Green',             '#dfe6d8'),
  ('wallpaper-artisan-eldoredo-el21004-5',   'wallpaper', 'Artisan El Doredo, EL21004-5 Chevron',                            '#e6dccb'),
  ('wallpaper-lnc-saanjh',                   'wallpaper', 'Life n Colors, Saanjh Indian design',                             '#e7c3a3'),
  ('wallpaper-lnc-vanya',                    'wallpaper', 'Life n Colors, Vanya Indian design',                              '#d6dcc8'),
  ('wallpaper-lnc-vintage-olive-stripe',     'wallpaper', 'Life n Colors, Vintage Olive & Beige motif stripe',               '#e3dcc6'),
  ('wallpaper-lnc-pankhudi',                 'wallpaper', 'Life n Colors, Pankhudi Indian floral (red & cream)',             '#f1e7d6'),
  ('paint-greige',        'paint', 'Greige',        '#cfc6b8'),
  ('paint-sand-beige',    'paint', 'Sand Beige',    '#dccbb0'),
  ('paint-sage-green',    'paint', 'Sage Green',    '#a9b49c'),
  ('paint-olive',         'paint', 'Olive',         '#8a8a5c'),
  ('paint-terracotta',    'paint', 'Terracotta',    '#c47a5a'),
  ('paint-dusty-rose',    'paint', 'Dusty Rose',    '#d6aeaa'),
  ('paint-powder-blue',   'paint', 'Powder Blue',   '#b9cbd8'),
  ('paint-midnight-blue', 'paint', 'Midnight Blue', '#2f3d55'),
  ('paint-charcoal',      'paint', 'Charcoal',      '#4a4b4f'),
  ('paint-ivory',         'paint', 'Ivory',         '#f3eee2'),
  ('e3-fluted-g1-4501',   'e3-fluted', 'E3-G1 4501 (colour not digitised)', '#4f4a45')
on conflict (code) do nothing;
