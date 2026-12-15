ALTER TABLE ebook_viewer_preference
    ADD COLUMN IF NOT EXISTS appearance VARCHAR(16);
