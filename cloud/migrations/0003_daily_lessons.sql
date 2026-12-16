-- Single-owner Worker. Lessons outlive the seven-day model response cache.
CREATE TABLE IF NOT EXISTS daily_lessons (
  day TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  lesson TEXT NOT NULL,
  answers TEXT NOT NULL DEFAULT '[null,null,null,null]',
  score INTEGER CHECK(score BETWEEN 0 AND 4),
  draft TEXT NOT NULL DEFAULT '',
  feedback TEXT,
  version INTEGER NOT NULL DEFAULT 1
);
