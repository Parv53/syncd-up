-- SYNCD-UP Group Assignment Management System Schema
-- Run this in the Supabase SQL Editor when connecting a Supabase project.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- User profiles linked to Supabase auth.users
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  matric_number TEXT,
  email TEXT UNIQUE NOT NULL,
  major TEXT DEFAULT '',
  role_label TEXT DEFAULT 'Student',
  avatar_initials TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS matric_number TEXT;
ALTER TABLE profiles ALTER COLUMN major SET DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS profiles_matric_number_unique
  ON profiles (UPPER(matric_number))
  WHERE matric_number IS NOT NULL AND BTRIM(matric_number) <> '';

-- Automatically create/sync a profile row when a Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_matric TEXT;
  v_initials TEXT;
BEGIN
  v_full_name := COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(NEW.email, '@', 1));
  v_matric := NULLIF(UPPER(BTRIM(NEW.raw_user_meta_data->>'matric_number')), '');
  v_initials := UPPER(
    LEFT(SPLIT_PART(v_full_name, ' ', 1), 1) ||
    COALESCE(NULLIF(LEFT(SPLIT_PART(v_full_name, ' ', 2), 1), ''), SUBSTRING(SPLIT_PART(v_full_name, ' ', 1) FROM 2 FOR 1))
  );

  INSERT INTO public.profiles (id, full_name, matric_number, email, major, role_label, avatar_initials)
  VALUES (
    NEW.id,
    v_full_name,
    v_matric,
    LOWER(NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'major', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'role_label', ''), 'Student'),
    NULLIF(v_initials, '')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    matric_number = COALESCE(EXCLUDED.matric_number, public.profiles.matric_number),
    email = EXCLUDED.email;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Course / Subject folders
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT DEFAULT 'COURSE',
  color TEXT DEFAULT 'coral',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Group Assignments inside a subject
CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  due_date DATE,
  due_label TEXT,
  status TEXT DEFAULT 'To do' CHECK (status IN ('To do', 'In progress', 'Completed')),
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Assignment team members & roles (Leader / Member)
CREATE TABLE IF NOT EXISTS members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  initials TEXT,
  role TEXT DEFAULT 'Member' CHECK (role IN ('Leader', 'Member')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (assignment_id, email)
);

-- Submodules / topic subchats per assignment
CREATE TABLE IF NOT EXISTS submodules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messages inside a submodule
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submodule_id UUID REFERENCES submodules(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  sender_initials TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tasks & progress tracking per assignment
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assignee_name TEXT DEFAULT 'Unassigned',
  status TEXT DEFAULT 'To do' CHECK (status IN ('To do', 'In progress', 'Done')),
  due_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Submission requirements checklist
CREATE TABLE IF NOT EXISTS submission_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_completed BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Uploaded deliverables / files
CREATE TABLE IF NOT EXISTS files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  requirement_id UUID REFERENCES submission_requirements(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_url TEXT,
  size_bytes BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Notifications for upcoming deadlines & team activity
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  link TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure Express backend (service_role) has full access to all tables and sequences
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;


ALTER TABLE submission_requirements ADD COLUMN IF NOT EXISTS file_type TEXT DEFAULT '';
ALTER TABLE submission_requirements ADD COLUMN IF NOT EXISTS file_name TEXT;
ALTER TABLE submission_requirements ADD COLUMN IF NOT EXISTS file_url TEXT;
ALTER TABLE submission_requirements ADD COLUMN IF NOT EXISTS mime_type TEXT;
ALTER TABLE submission_requirements ADD COLUMN IF NOT EXISTS file_size BIGINT;

-- Member tags + crowns: see database/migrations/001_member_tags.sql

-- Last-read marker per user per chatroom (drives the unread red circle on the Chatrooms tab)
CREATE TABLE IF NOT EXISTS chatroom_reads (
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  submodule_id UUID REFERENCES submodules(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, submodule_id)
);
