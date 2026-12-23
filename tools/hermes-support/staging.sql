-- Apply only to the separate private staging database, never the OpenHeard DB.
CREATE TABLE hermes_support_draft (
  stage TEXT NOT NULL CHECK (stage IN ('preview', 'production')),
  principal TEXT NOT NULL CHECK (principal IN ('HQ', 'MAC')),
  workspace TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('reply', 'help', 'release_note')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sources TEXT NOT NULL CHECK (json_valid(sources) AND json_type(sources) = 'array'),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (stage, principal, workspace, id)
) STRICT, WITHOUT ROWID;
