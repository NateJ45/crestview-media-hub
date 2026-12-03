-- "I can make it after all" (UI unity wave 2.1, decision 1): a volunteer who sent "I can't make
-- it" may take their job back while it is still open. The decline row is kept (nothing is
-- deleted) and stamped, so "Handed back" leaves it out and the leaders' "Needs you" row can say
-- who came back. NULL = still handed back.
ALTER TABLE declines ADD COLUMN returned_at TEXT;
