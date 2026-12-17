-- Some library modules have fractional sizes (e.g. 25.5 mm).
alter table nucleus_module
  alter column min_w type numeric, alter column max_w type numeric,
  alter column min_h type numeric, alter column max_h type numeric,
  alter column min_d type numeric, alter column max_d type numeric,
  alter column skirt_mm type numeric;
