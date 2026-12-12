## What changed

<!-- One or two sentences. Link the issue if there is one. -->

## Why

## How it was checked

- [ ] `npx ng lint`
- [ ] `npm test -- --watch=false`
- [ ] `npx ng build web`
- [ ] Tried on a phone-sized screen

## Checklist

- [ ] Follows ARCHITECTURE.md (layers, four files per component, no comments)
- [ ] Database changes are a new file in `supabase/migrations`, never an edit to an applied one
- [ ] No secrets, phone numbers, bank details or employer names
- [ ] Rules that must hold are enforced in the database, not only in the app
