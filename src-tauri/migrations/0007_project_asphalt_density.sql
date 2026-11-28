ALTER TABLE projects
    ADD COLUMN asphalt_density_t_m3 REAL
    CHECK (asphalt_density_t_m3 IS NULL OR (asphalt_density_t_m3 > 0 AND asphalt_density_t_m3 <= 1000));
