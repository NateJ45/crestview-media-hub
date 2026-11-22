-- Sign-in by a 6-digit code and the shared-computer option (2026-11-22).
-- The code itself lives in Better Auth's "verification" table, hashed (email OTP plugin).
-- session.shared: Better Auth additional field, 1 on a "This is a shared computer" session
-- (12 hours at most, ends when the browser closes, no passkey offered).
alter table "session" add column "shared" integer;

-- Fixed-window counters for the sign-in pages: emails asked for per address and per network,
-- codes typed per network, wrong codes per address. Keys hold hashes, never an email or an IP.
create table signin_limits (
	key text primary key,
	count integer not null,
	window_start integer not null
);
