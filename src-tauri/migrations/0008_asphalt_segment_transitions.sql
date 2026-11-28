ALTER TABLE asphalt_segments
    ADD COLUMN end_width_m REAL NOT NULL DEFAULT 1
    CHECK (end_width_m > 0);

UPDATE asphalt_segments
SET end_width_m = width_m;

ALTER TABLE asphalt_segments
    ADD COLUMN segment_type TEXT NOT NULL DEFAULT 'constant'
    CHECK (segment_type IN ('constant', 'transition'));

ALTER TABLE asphalt_segments
    ADD COLUMN transition_side TEXT NOT NULL DEFAULT 'both'
    CHECK (transition_side IN ('both', 'left', 'right'));

ALTER TABLE asphalt_segments
    ADD COLUMN alignment TEXT NOT NULL DEFAULT 'auto'
    CHECK (alignment IN ('auto', 'axis', 'top', 'bottom'));
