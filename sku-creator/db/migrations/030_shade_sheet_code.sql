-- A colour that is not on the Core Finish Sheet (a style's colour read off a homelane.com photo, code pending; or an
-- older sample shade) said to be one of the sheet's shades: its sheet code (17 Oct 2026). Set on the Finishes board
-- by someone on the Category team, who is recorded; until then the board only suggests. With it, a style using the
-- colour goes to SpaceCraft as that sheet shade: its name, HomeLane code, colour and finish image.

alter table shade add column if not exists sheet_code    text references shade(code);
alter table shade add column if not exists sheet_code_by text;
alter table shade add column if not exists sheet_code_at timestamptz;
