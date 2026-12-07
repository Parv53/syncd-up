-- Remove old tasks that were saved as "Unassigned".
-- Run this once in the Supabase SQL Editor.
-- (New tasks must now be assigned to a group or a member.)

DELETE FROM tasks
WHERE assignee_name IS NULL
   OR BTRIM(assignee_name) = ''
   OR LOWER(BTRIM(assignee_name)) = 'unassigned';
