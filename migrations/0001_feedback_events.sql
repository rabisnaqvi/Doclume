CREATE TABLE feedback_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thumb TEXT NOT NULL CHECK (thumb IN ('up', 'down')),
  host TEXT NOT NULL CHECK (host IN ('web', 'vscode')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
