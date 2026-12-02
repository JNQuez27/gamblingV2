-- Consultation removed from the app (2026-10-07): the chat screen is replaced
-- by the local Price list, and severe PGSI / distress results now offer the
-- NCMH crisis line instead. Drop its tables (created in 0001_init.sql).
-- WARNING: permanently deletes any stored consultation messages.
drop table if exists consultation_messages;
drop table if exists consultation_sessions;
