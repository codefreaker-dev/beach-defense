ALTER TABLE scores ADD COLUMN session TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_scores_session ON scores(session, score DESC);
