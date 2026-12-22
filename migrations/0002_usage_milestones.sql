CREATE TABLE usage_milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  milestone INTEGER NOT NULL CHECK (milestone IN (1, 2, 5, 10)),
  host TEXT NOT NULL CHECK (host IN ('web', 'vscode'))
);
