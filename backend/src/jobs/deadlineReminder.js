import { supabase } from '../config/supabase.js'
import { readDb } from '../config/localStore.js'
import {
  isDueWithin24Hours,
  notifyAssignmentDueSoonIfNeeded,
  notifyTaskDueSoonIfNeeded,
} from '../services/notifications.service.js'

let running = false

export async function checkUpcomingDeadlines() {
  if (running) return
  running = true
  const now = new Date()

  try {
    if (!supabase) {
      const db = readDb()
      for (const assignment of db.assignments || []) {
        if (
          assignment.status !== 'Completed' &&
          assignment.status !== 'Submitted' &&
          isDueWithin24Hours(assignment.due_date, now)
        ) {
          await notifyAssignmentDueSoonIfNeeded({ assignment, now })
        }
      }
      for (const task of db.tasks || []) {
        if (task.status !== 'Done' && isDueWithin24Hours(task.due_date, now)) {
          await notifyTaskDueSoonIfNeeded({ task, now })
        }
      }
      return
    }

    const [{ data: assignments }, { data: tasks }] = await Promise.all([
      supabase
        .from('assignments')
        .select('*')
        .not('due_date', 'is', null)
        .not('status', 'in', '("Completed","Submitted")'),
      supabase
        .from('tasks')
        .select('*')
        .not('due_date', 'is', null)
        .neq('status', 'Done'),
    ])

    for (const assignment of assignments || []) {
      if (isDueWithin24Hours(assignment.due_date, now)) {
        await notifyAssignmentDueSoonIfNeeded({ assignment, now }).catch((err) =>
          console.error('Assignment deadline reminder error:', err.message),
        )
      }
    }

    for (const task of tasks || []) {
      if (isDueWithin24Hours(task.due_date, now)) {
        await notifyTaskDueSoonIfNeeded({ task, now }).catch((err) =>
          console.error('Task deadline reminder error:', err.message),
        )
      }
    }
  } catch (err) {
    console.error('Deadline reminder job failed:', err.message)
  } finally {
    running = false
  }
}

export function startDeadlineReminderJob(intervalMs = 15 * 60 * 1000) {
  checkUpcomingDeadlines()
  return setInterval(checkUpcomingDeadlines, intervalMs)
}
