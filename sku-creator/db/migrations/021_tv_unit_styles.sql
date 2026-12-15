-- TV unit styles beside kitchen and wardrobe styles (packages/core/src/kitchenStyles.ts). A TV unit style uses
-- base_shade for the console and drawers, wall_shade for the back panel behind the TV, tall_shade for tall and
-- wall-hung cabinets, accent_shade for open shelves, boxes and the top, insert_shade for glass display fronts.
alter table kitchen_style drop constraint if exists kitchen_style_room_check;
alter table kitchen_style add constraint kitchen_style_room_check check (room in ('kitchen', 'wardrobe', 'tv'));
