-- Remove notification types that no longer exist.
-- Run this once in the Supabase SQL Editor.

DELETE FROM notifications
WHERE title IN ('New member joined', 'Unassigned task due in 24h');
