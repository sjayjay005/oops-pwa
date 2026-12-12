import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A guard against the bug that sent a fine to the wrong team.
 *
 * Several functions resolved the caller's membership with
 *
 *   from member where user_id = auth.uid() and active limit 1
 *
 * which is correct with one team and arbitrary with two: Postgres returns
 * whichever row it likes, so renaming a team renamed the other one and
 * issue_fine filed a fine against the wrong group. 0033 added
 * `and team_id = private.my_team_id()` to all thirteen.
 *
 * Nothing in the app can catch that - it is SQL, and it only misbehaves for
 * someone on two teams - so it is caught here, where a new migration
 * reintroducing the shape fails the build.
 */
const DIR = join(process.cwd(), 'supabase/migrations');

/** Migrations whose definitions were superseded by 0029 or 0033. */
const SUPERSEDED = new Set([
  '0001_core.sql',
  '0003_harden_functions.sql',
  '0006_issue_and_second.sql',
  '0008_team_admin.sql',
  '0010_settle.sql',
  '0012_disputes.sql',
  '0018_comments_and_giphy.sql',
  '0020_media.sql',
  '0022_pot_pay_rules.sql',
  '0024_fair_play.sql',
]);

function migrations(): string[] {
  return readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
}

describe('migrations', () => {
  it('has migrations to check', () => {
    expect(migrations().length).toBeGreaterThan(30);
  });

  it('never resolves a membership without naming the team', () => {
    const offenders: string[] = [];
    for (const file of migrations()) {
      if (SUPERSEDED.has(file)) continue;
      const sql = readFileSync(join(DIR, file), 'utf8');
      // A lookup by user alone, not narrowed to a team, in a file that is not
      // one of the known-superseded ones.
      const bad = /from member\s+where user_id = auth\.uid\(\)(?![^;]*team_id = private\.my_team_id\(\))[^;]*limit 1/gs;
      if (bad.test(sql)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it('keeps every revoke in a migration that creates no function', () => {
    // The auto-grant on this project re-grants EXECUTE after a migration's
    // DDL, so a revoke beside a create is silently undone. 0008 learned that
    // and 0009 repaired it; this stops it recurring.
    const offenders: string[] = [];
    for (const file of migrations()) {
      const sql = readFileSync(join(DIR, file), 'utf8');
      const creates = /^\s*create (or replace )?function/im.test(sql);
      const revokes = /^\s*revoke execute/im.test(sql);
      if (creates && revokes) offenders.push(file);
    }
    // 0006 and 0008 predate the discovery and are left as the record of it:
    // 0008's revoke is the one that silently failed, and 0009 repaired it.
    // Every migration since keeps its revoke separate, and this is what makes
    // sure the next one does too.
    const historical = new Set(['0006_issue_and_second.sql', '0008_team_admin.sql']);
    expect(offenders.filter((f) => !historical.has(f))).toEqual([]);
  });
});
