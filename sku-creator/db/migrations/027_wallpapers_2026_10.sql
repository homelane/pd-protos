-- More wallpaper designs (15 Oct 2026, asked for by PD: "curtains, pelmets, wallpapers ..."): three Life n Colors and
-- three Asian Paints designs, priced in catalogues/surfaces.json from each brand's roll price plus the quote file's
-- install rate. preview_hex is a display approximation only (no texture scans yet), as for every shade.

insert into shade (code, finish_code, name, preview_hex) values
  ('wallpaper-lnc-atarangi-green-teal-stripe',        'wallpaper', 'Life n Colors, Modern Green & Teal Layered Stripe (Atarangi)',                  '#a9bba6'),
  ('wallpaper-lnc-nritya-terracotta',                 'wallpaper', 'Life n Colors, Nritya Indian Wallpaper in Terracotta',                          '#b5553a'),
  ('wallpaper-lnc-kanan-dark-green',                  'wallpaper', 'Life n Colors, Kanan Roll Wallpaper, Dark Green',                               '#2f4a35'),
  ('wallpaper-ap-autumn-rain-fern-w159xe47n75',       'wallpaper', 'Asian Paints Replay - Autumn Rain - Fern Green W159XE47N75',                    '#3f5e3c'),
  ('wallpaper-ap-thousand-flowers-peacock-w151z706n75', 'wallpaper', 'Asian Paints Magnificent South - Thousand Flowers - Peacock Blue W151Z706N75', '#1e2e4e'),
  ('wallpaper-ap-tribal-ways-rain-blue-w145z390n75',  'wallpaper', 'Asian Paints Sandtales - Tribal Ways - Rain Blue W145Z390N75',                  '#7f9db5')
on conflict (code) do nothing;
