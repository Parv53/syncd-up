-- Member tags ("Groups") + crowns
-- Run this once in the Supabase SQL Editor.
--
-- Crown = members.role = 'Leader' (unchanged, so existing leaders keep their crown).
-- Tags are per assignment room, and each member can have at most one (members.tag_id).

CREATE TABLE IF NOT EXISTS member_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#2f8f83',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- No duplicate tag names inside the same room (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS member_tags_assignment_name_unique
  ON member_tags (assignment_id, LOWER(name));

-- One tag per member. Deleting a tag sets its members back to "no tag".
ALTER TABLE members
  ADD COLUMN IF NOT EXISTS tag_id UUID REFERENCES member_tags(id) ON DELETE SET NULL;

GRANT ALL PRIVILEGES ON member_tags TO service_role;

-- Make Supabase pick up the new table/column right away
NOTIFY pgrst, 'reload schema';
