import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../../data')
const DB_PATH = path.join(DATA_DIR, 'db.json')

const DEFAULT_USER_ID = 'user-alex-morgan'

function createSeedData() {
  return {
    users: [
      {
        id: DEFAULT_USER_ID,
        full_name: 'Alex Morgan',
        email: 'alex.morgan@university.edu',
        password: 'password123',
        major: 'Computer Science',
        role_label: 'Student',
        avatar_initials: 'AM',
        created_at: new Date().toISOString(),
      },
    ],
    subjects: [
      {
        id: 'subj-cse314',
        owner_id: DEFAULT_USER_ID,
        name: 'Database Programming',
        code: 'CSE 314',
        color: 'coral',
        created_at: new Date().toISOString(),
      },
    ],
    assignments: [
      {
        id: 'asg-db-norm',
        subject_id: 'subj-cse314',
        title: 'Database normalization report',
        description:
          'Analyze the legacy university registration schema up to BCNF, document functional dependencies, and prepare normalized DDL scripts.',
        due_date: '2026-05-24',
        due_label: 'Due May 24',
        status: 'In progress',
        created_by: DEFAULT_USER_ID,
        created_at: new Date().toISOString(),
      },
    ],
    members: [
      {
        id: 'mem-1',
        assignment_id: 'asg-db-norm',
        user_id: DEFAULT_USER_ID,
        name: 'Alex Morgan',
        email: 'alex.morgan@university.edu',
        initials: 'AM',
        role: 'Leader',
      },
      {
        id: 'mem-2',
        assignment_id: 'asg-db-norm',
        user_id: null,
        name: 'Jamie Lee',
        email: 'jamie.lee@university.edu',
        initials: 'JL',
        role: 'Member',
      },
      {
        id: 'mem-3',
        assignment_id: 'asg-db-norm',
        user_id: null,
        name: 'Maya Patel',
        email: 'maya.patel@university.edu',
        initials: 'MP',
        role: 'Member',
      },
      {
        id: 'mem-4',
        assignment_id: 'asg-db-norm',
        user_id: null,
        name: 'Noah Kim',
        email: 'noah.kim@university.edu',
        initials: 'NK',
        role: 'Member',
      },
    ],
    submodules: [],
    messages: [],
    tasks: [],
    submission_requirements: [],
    notifications: [
      {
        id: 'notif-1',
        user_id: DEFAULT_USER_ID,
        title: 'Upcoming deadline',
        message: 'Database normalization report (CSE 314) is due May 24.',
        is_read: false,
        link: '/assignments/asg-db-norm',
        created_at: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
      },
    ],
  }
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedData()
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8')
    return seed
  }
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
  } catch {
    const seed = createSeedData()
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8')
    return seed
  }
}

export function readDb() {
  return ensureDb()
}

export function writeDb(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8')
}

export function newId(prefix = 'id') {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

export const DEMO_USER_ID = DEFAULT_USER_ID
