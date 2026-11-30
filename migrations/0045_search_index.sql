-- The hub's search index (docs/SEARCH.md). One row per searchable UNIT (a guide section, a
-- checklist step, a help card, a person...). Everything here is DERIVED from other tables and
-- rebuilt on demand, so it is left out of backups (DERIVED_TABLES in src/lib/backup-format.ts)
-- and no write path writes to it directly (src/lib/server/search/refresh.ts does).
-- cap = the capability needed to see the row; aud = JSON list of tokens the viewer must ALL
-- hold; owner = '' or the one person it belongs to. Every query filters on all three in SQL.
-- NEVER an email, phone number or away date in any column.
CREATE TABLE search_units (
	id INTEGER PRIMARY KEY,
	uid TEXT NOT NULL UNIQUE,
	source TEXT NOT NULL,
	kind TEXT NOT NULL,
	ref TEXT NOT NULL,
	seq INTEGER NOT NULL DEFAULT 0,
	title TEXT NOT NULL,
	heading TEXT NOT NULL DEFAULT '',
	body TEXT NOT NULL DEFAULT '',
	keywords TEXT NOT NULL DEFAULT '',
	href TEXT NOT NULL,
	cap TEXT NOT NULL,
	aud TEXT NOT NULL DEFAULT '[]',
	owner TEXT NOT NULL DEFAULT '',
	room TEXT NOT NULL DEFAULT '',
	jobs TEXT NOT NULL DEFAULT '[]',
	status TEXT NOT NULL DEFAULT '',
	date TEXT NOT NULL DEFAULT '',
	-- yyyy-MM-dd after which the row is not shown ('' = always).
	until TEXT NOT NULL DEFAULT '',
	page INTEGER,
	note TEXT NOT NULL DEFAULT '',
	hash TEXT NOT NULL
);
CREATE INDEX search_units_source ON search_units (source);
CREATE INDEX search_units_ref ON search_units (ref, seq);

CREATE VIRTUAL TABLE search_fts USING fts5 (
	title,
	heading,
	body,
	keywords,
	content = 'search_units',
	content_rowid = 'id',
	tokenize = 'porter unicode61 remove_diacritics 2',
	prefix = '2 3'
);

CREATE TRIGGER search_units_ai AFTER INSERT ON search_units BEGIN
	INSERT INTO search_fts (rowid, title, heading, body, keywords)
	VALUES (new.id, new.title, new.heading, new.body, new.keywords);
END;
CREATE TRIGGER search_units_ad AFTER DELETE ON search_units BEGIN
	INSERT INTO search_fts (search_fts, rowid, title, heading, body, keywords)
	VALUES ('delete', old.id, old.title, old.heading, old.body, old.keywords);
END;
CREATE TRIGGER search_units_au AFTER UPDATE ON search_units BEGIN
	INSERT INTO search_fts (search_fts, rowid, title, heading, body, keywords)
	VALUES ('delete', old.id, old.title, old.heading, old.body, old.keywords);
	INSERT INTO search_fts (rowid, title, heading, body, keywords)
	VALUES (new.id, new.title, new.heading, new.body, new.keywords);
END;

-- Unstemmed words per source and visibility, for typo correction. A correction is only ever
-- taken from words the viewer could have read.
CREATE TABLE search_vocab (
	source TEXT NOT NULL,
	cap TEXT NOT NULL,
	aud TEXT NOT NULL,
	owner TEXT NOT NULL,
	word TEXT NOT NULL,
	PRIMARY KEY (source, cap, aud, owner, word)
);
CREATE INDEX search_vocab_word ON search_vocab (word);

-- What has changed since the index was built. The triggers below bump a topic in the SAME
-- transaction as the write, so no write path can forget the index; the index is brought up to
-- date before the next search reads it.
CREATE TABLE search_changes (
	topic TEXT PRIMARY KEY,
	version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE search_built (
	source TEXT PRIMARY KEY,
	signature TEXT NOT NULL,
	units INTEGER NOT NULL DEFAULT 0,
	built_at TEXT NOT NULL
);

CREATE TRIGGER search_wiki_ai AFTER INSERT ON wiki_pages BEGIN
	INSERT INTO search_changes (topic) VALUES ('wiki') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_wiki_au AFTER UPDATE ON wiki_pages BEGIN
	INSERT INTO search_changes (topic) VALUES ('wiki') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_wiki_ad AFTER DELETE ON wiki_pages BEGIN
	INSERT INTO search_changes (topic) VALUES ('wiki') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_docs_ai AFTER INSERT ON documents BEGIN
	INSERT INTO search_changes (topic) VALUES ('doc:' || new.kind) ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_docs_au AFTER UPDATE ON documents BEGIN
	INSERT INTO search_changes (topic) VALUES ('doc:' || new.kind) ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_docs_ad AFTER DELETE ON documents BEGIN
	INSERT INTO search_changes (topic) VALUES ('doc:' || old.kind) ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_gear_ai AFTER INSERT ON gear BEGIN
	INSERT INTO search_changes (topic) VALUES ('gear') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_gear_au AFTER UPDATE ON gear BEGIN
	INSERT INTO search_changes (topic) VALUES ('gear') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_faults_ai AFTER INSERT ON faults BEGIN
	INSERT INTO search_changes (topic) VALUES ('faults') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_faults_au AFTER UPDATE ON faults BEGIN
	INSERT INTO search_changes (topic) VALUES ('faults') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_shoots_ai AFTER INSERT ON shoots BEGIN
	INSERT INTO search_changes (topic) VALUES ('shoots') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_shoots_au AFTER UPDATE ON shoots BEGIN
	INSERT INTO search_changes (topic) VALUES ('shoots') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_claims_ai AFTER INSERT ON shoot_claims BEGIN
	INSERT INTO search_changes (topic) VALUES ('shoots') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_claims_au AFTER UPDATE ON shoot_claims BEGIN
	INSERT INTO search_changes (topic) VALUES ('shoots') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_profiles_ai AFTER INSERT ON profiles BEGIN
	INSERT INTO search_changes (topic) VALUES ('profiles') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
CREATE TRIGGER search_profiles_au AFTER UPDATE ON profiles BEGIN
	INSERT INTO search_changes (topic) VALUES ('profiles') ON CONFLICT (topic) DO UPDATE SET version = version + 1;
END;
