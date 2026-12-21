/**
 * Rollover — carry unfinished day-work to today. ONE definition, two callers:
 * the nightly cron (`runRollover`) and the client-triggered route
 * (`handleUserRollover`), both in `cronJobs.ts`.
 *
 * This is the Worker's port of `public.rollover_tasks` (migrations 80, 81, 84,
 * 85), and it must say the same thing:
 *
 * - **Lands in anytime** (D-080/081): the clock and the slot are dropped. A
 *   task inside a passed slot is judged by the slot's date, not its own.
 * - **Never a step** (`parent_task_id IS NULL`).
 * - **D-145 — a missed recurring occurrence carries only while its series has
 *   no later occurrence that has come due.** A daily habit never piles up
 *   (today's supersedes yesterday's); a weekly one carries day by day until
 *   next week's arrives, and then the missed one stays where it was. At most
 *   one occurrence per series is ever carried. Identity is
 *   `(recurrence_id, recurrence_date)`, never `do_date`.
 * - **The carried occurrence is pinned** (`recurrence_overridden`) so an
 *   edit-all regeneration leaves it on today.
 * - **D-147 — `roll_count` counts days carried**, the gap to today.
 *
 * The first Worker port rolled every open row with none of the recurring rules
 * (it was a copy of the 2026-08 SQL, before D-145). On the flip it swept every
 * superseded occurrence in the account to today — a weekly "Get ready for
 * Sunday service" showed three copies, one marked ↻114d. `tests/rollover.test.ts`
 * had held the rule against the legacy Supabase migration, which nothing ran any
 * more. `worker/src/rollover.check.ts` now runs THIS statement against a real
 * Postgres (PGlite) — the battery drives the deployed code, never a copy.
 */
import type { Sql } from "./db.ts";

/**
 * Roll one user's unfinished work onto `today` (an ISO date in the app's zone).
 * Returns the ids moved. `today` is passed in so the cron and the route agree
 * on the day and tests can pin it.
 */
export async function rolloverUserTasks(sql: Sql, userId: string, today: string): Promise<string[]> {
  const standing = await rolloverStandingTasks(sql, userId, today);
  const rows = (await sql`
    UPDATE tasks t
    SET do_date = ${today}::date,
        start_time = NULL,
        slot_id = NULL,
        roll_count = t.roll_count + (${today}::date - d.eff_date),
        recurrence_overridden = t.recurrence_overridden OR t.recurrence_id IS NOT NULL,
        status = 'planned',
        updated_at = now()
    FROM (
      SELECT tk.id, COALESCE(s.do_date, tk.do_date) AS eff_date
      FROM tasks tk
      LEFT JOIN slots s ON s.id = tk.slot_id
      WHERE tk.user_id = ${userId}
    ) d
    WHERE t.id = d.id
      AND t.user_id = ${userId}
      AND t.status IN ('inbox', 'planned')
      AND d.eff_date IS NOT NULL
      AND d.eff_date < ${today}::date
      AND t.parent_task_id IS NULL
      AND (
        t.recurrence_id IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM tasks nx
          WHERE nx.user_id = ${userId}
            AND nx.recurrence_id = t.recurrence_id
            AND nx.recurrence_date > t.recurrence_date
            AND nx.recurrence_date <= ${today}::date
            AND nx.status <> 'trashed'
        )
      )
    RETURNING t.id
  `) as { id: string }[];

  await sql`
    UPDATE user_settings
    SET last_rollover_date = ${today}::date, updated_at = now()
    WHERE user_id = ${userId}
  `;
  return [...standing, ...rows.map((r) => r.id)];
}

/**
 * D-263 (docs/slot-queue.md §6, I5) — work committed to a standing slot's
 * sitting that passed undone does NOT land on today's anytime row: that day has
 * no time kept for it. It goes to the series' next sitting in the same week if
 * there is one (still committed, still in the week), else back to the FRONT of
 * the slot's queue — undated, off the week, in the backlog, homed by the series.
 * `roll_count` grows either way (D-147), so a task that keeps missing shows it.
 *
 * Runs before the general rollover, which then never sees these rows: they are
 * either in a future sitting or undated. Several rows from one series keep
 * their relative order at the front.
 */
export async function rolloverStandingTasks(sql: Sql, userId: string, today: string): Promise<string[]> {
  const due = (await sql`
    SELECT tk.id, tk.standing_id, tk.standing_order, s.do_date::text AS eff,
      (SELECT s2.id || '|' || s2.do_date::text
         FROM slots s2
        WHERE s2.user_id = ${userId}
          AND s2.recurrence_id = tk.standing_id
          AND s2.do_date >= ${today}::date
          AND s2.do_date < (date_trunc('week', s.do_date)::date + 7)
        ORDER BY s2.do_date, s2.start_time
        LIMIT 1) AS next_sitting
    FROM tasks tk
    JOIN slots s ON s.id = tk.slot_id
    WHERE tk.user_id = ${userId}
      AND tk.standing_id IS NOT NULL
      AND tk.status IN ('inbox', 'planned')
      AND tk.parent_task_id IS NULL
      AND s.do_date < ${today}::date
    ORDER BY tk.standing_order DESC NULLS LAST, tk.created_at DESC
  `) as { id: string; standing_id: string; standing_order: number | null; eff: string; next_sitting: string | null }[];

  const moved: string[] = [];
  const fronts = new Map<string, number>();
  for (const r of due) {
    if (r.next_sitting) {
      const [slotId, doDate] = r.next_sitting.split("|");
      await sql`
        UPDATE tasks
        SET slot_id = ${slotId}, do_date = ${doDate}::date, start_time = NULL, status = 'planned',
            roll_count = roll_count + (${today}::date - ${r.eff}::date), updated_at = now()
        WHERE id = ${r.id} AND user_id = ${userId}
      `;
    } else {
      let front = fronts.get(r.standing_id);
      if (front === undefined) {
        const q = (await sql`
          SELECT min(standing_order) AS m FROM tasks
          WHERE user_id = ${userId} AND standing_id = ${r.standing_id}
            AND status IN ('inbox', 'backlog', 'planned')
        `) as { m: number | null }[];
        front = (q[0]?.m ?? 0);
      }
      front -= 1;
      fronts.set(r.standing_id, front);
      await sql`
        UPDATE tasks
        SET slot_id = NULL, do_date = NULL, start_time = NULL, sprint_id = NULL,
            standing_order = ${front}, status = 'backlog',
            roll_count = roll_count + (${today}::date - ${r.eff}::date), updated_at = now()
        WHERE id = ${r.id} AND user_id = ${userId}
      `;
    }
    moved.push(r.id);
  }
  return moved;
}
