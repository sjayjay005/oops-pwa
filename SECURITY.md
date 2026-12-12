# Security

## Reporting a vulnerability

Please report it privately: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue or pull request.

Include what you found, how to reproduce it, and what an attacker could do with it. You should get a reply within a week. Oops is maintained in spare time, so fixes are best effort; you will be told what is planned and credited in the fix if you would like to be.

## What is in scope

- The app in `projects/` and the database rules in `supabase/`.
- Anything that lets one team read or change another team's data, lets someone act as another member, bypasses the seconding, cap or moderation rules, or exposes phone numbers, proof or payment details.

## What is not

- Problems that need a member's unlocked phone or their one-time PIN.
- Vulnerabilities in Supabase, Cloudflare or GitHub themselves: report those to them.

## Supported versions

Only the latest commit on `master` is supported.
