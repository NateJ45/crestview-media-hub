-- Indexes for reads and clean-ups that scanned a whole table (found by a D1 rows-read audit,
-- 2026-12-09). Indexes only: no data changes. See docs/PERFORMANCE.md "D1 rows read".

-- OCR queue and the "read by AI, check it" list: WHERE state ... ORDER BY updated_at.
CREATE INDEX IF NOT EXISTS search_reads_state_updated ON search_reads (state, updated_at);

-- The oversight page's counts and the hidden-messages list. Partial: most rows are neither.
CREATE INDEX IF NOT EXISTS chat_messages_hidden ON chat_messages (hidden_at) WHERE hidden_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS chat_messages_taken_down ON chat_messages (taken_down_at) WHERE taken_down_at IS NOT NULL;

-- Daily clean-ups and the push counts: WHERE <time> < ? (or >= ?).
CREATE INDEX IF NOT EXISTS push_items_at ON push_items (at);
CREATE INDEX IF NOT EXISTS push_sends_sent_at ON push_sends (sent_at);
CREATE INDEX IF NOT EXISTS notifications_created_at ON notifications (created_at);
CREATE INDEX IF NOT EXISTS notification_reads_at ON notification_reads (at);
CREATE INDEX IF NOT EXISTS signin_limits_window ON signin_limits (window_start);

-- Digest mail: WHERE state = 'digest' AND created_at >= ?.
CREATE INDEX IF NOT EXISTS member_mail_state_created ON member_mail (state, created_at);

-- Sign-out clean-up by session, and the stats read of recent "I'll be there" answers.
CREATE INDEX IF NOT EXISTS push_subscriptions_session ON push_subscriptions (session_id);
CREATE INDEX IF NOT EXISTS confirmations_at ON confirmations (at);
