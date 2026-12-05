-- The sign-up form's optional "Anything you'd like to ask?" box (docs/REFERENCE.md "Content").
-- Up to 500 characters, as typed. Read by leaders on /admin and the enquiries board only:
-- never in search, notices, push, the Sheet email or any export.
ALTER TABLE enquiries ADD COLUMN question TEXT;
