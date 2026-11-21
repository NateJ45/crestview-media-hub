-- Did the email to the coordinators go for this enquiry? The form stores the row first, then
-- asks the Sheet's script (contract action notifyEnquiry) to email them in the background.
-- notify: NULL = never tried (fixture mode, or a row from before this), 'sent' or 'failed'.
-- notify_at is an ISO timestamp.
ALTER TABLE enquiries ADD COLUMN notify TEXT;
ALTER TABLE enquiries ADD COLUMN notify_at TEXT;
