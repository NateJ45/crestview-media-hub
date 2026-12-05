-- Events get Save draft and Publish (wave 2.6, decision 2; docs/REFERENCE.md "Events rota").
-- draft: 1 = not shown to the team yet. A draft is read only by people who may manage that
-- event's team (the admin Events page); the team's events page, search, For you, the calendar
-- feed, Needs you counts and supervision crews all leave it out, and nobody can take a place on
-- it. The default 0 keeps every existing event, and every row a seed script inserts, published.
ALTER TABLE events ADD COLUMN draft INTEGER NOT NULL DEFAULT 0 CHECK (draft IN (0, 1));
