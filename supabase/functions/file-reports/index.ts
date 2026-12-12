// Turns problem reports into tickets on the issue tracker.
//
// What travels and what does not is the whole point of this function. The
// sentence someone typed stays in the database: it is written in a hurry and
// will name people, quote a fine, or carry a number. The ticket gets the
// reference, the area, and the technical detail that makes a bug reproducible.
//
// Whoever reads the ticket opens the row by its reference to see the words.
// That is one extra step for the maintainer and it is the step that keeps a
// teammate's complaint out of a tracker they never agreed to be in.
//
// Called on a schedule, gated on its own shared secret like send-push.
//   GITHUB_TOKEN        a fine-grained token with Issues: read and write
//   GITHUB_ISSUE_REPO   owner/name of the private tracker repository
//   REPORTS_CRON_SECRET what the caller must present

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface ReportRow {
  id: string;
  ref: string;
  area: string;
  app_version: string | null;
  user_agent: string | null;
  created_at: string;
}

function issueBody(row: ReportRow): string {
  return [
    `Reported from inside the app. Reference **${row.ref}**.`,
    '',
    `- Area: ${row.area}`,
    `- When: ${row.created_at}`,
    `- App version: ${row.app_version || 'unknown'}`,
    `- Browser: ${row.user_agent || 'unknown'}`,
    '',
    'The reporter’s own words are not copied here on purpose: they routinely',
    'name people and quote fines. Read them in Supabase:',
    '',
    '```sql',
    `select description from problem_report where ref = '${row.ref}';`,
    '```',
  ].join('\n');
}

// A shared secret compared with !== leaks its prefix through timing. The
// window is tiny behind HTTPS on the public internet, but a constant-time
// compare costs nothing and removes the argument.
async function sameSecret(given: string | null, expected: string): Promise<boolean> {
  if (!given) return false;
  const digest = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const expected = Deno.env.get('REPORTS_CRON_SECRET');
  if (!expected || !(await sameSecret(req.headers.get('x-cron-secret'), expected))) {
    return json({ error: 'Not for you' }, 401);
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const token = Deno.env.get('GITHUB_TOKEN');
  const repo = Deno.env.get('GITHUB_ISSUE_REPO');
  if (!url || !serviceKey) return json({ error: 'Not configured' }, 500);
  if (!token || !repo) {
    console.error('file-reports is missing GITHUB_TOKEN or GITHUB_ISSUE_REPO');
    return json({ error: 'No tracker configured' }, 503);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: rows, error } = await admin
    .from('problem_report')
    .select('id, ref, area, app_version, user_agent, created_at')
    .is('sent_at', null)
    .order('created_at')
    .limit(20);

  if (error) {
    console.error('report read failed:', error.message);
    return json({ error: 'Could not read reports' }, 500);
  }
  if (!rows?.length) return json({ filed: 0 }, 200);

  let filed = 0;

  for (const row of rows as ReportRow[]) {
    const response = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: `[${row.area}] report ${row.ref}`,
        body: issueBody(row),
        labels: ['from-app', row.area.replace(/\s+/g, '-')],
      }),
    });

    if (!response.ok) {
      const detail = `github returned ${response.status}`;
      console.error(detail);
      await admin
        .from('problem_report')
        .update({ send_error: detail })
        .eq('id', row.id);
      continue;
    }

    const issue = (await response.json()) as { number?: number; html_url?: string };
    const { error: doneError } = await admin
      .from('problem_report')
      .update({
        sent_at: new Date().toISOString(),
        issue_number: issue.number ?? null,
        issue_url: issue.html_url ?? null,
        send_error: null,
      })
      .eq('id', row.id);
    // The ticket already exists. Failing to record that means the next run
    // files the same report again, so it is worth saying loudly even though
    // there is no user-facing surface for it.
    if (doneError) {
      console.error(`filed ${row.ref} as #${issue.number} but could not mark it:`, doneError.message);
    }
    filed += 1;
  }

  return json({ filed, considered: rows.length }, 200);
});
