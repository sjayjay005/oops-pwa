/**
 * The publishable (anon) key is designed to ship in the browser bundle: it
 * carries no privileges of its own, and every table is protected by row-level
 * security. The service role key is a different matter and must never appear
 * here, in the repo, or anywhere the browser can reach it.
 */
export const environment = {
  production: false,
  supabaseUrl: 'https://elrqzxrkosvgndeajogx.supabase.co',
  supabaseAnonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVscnF6eHJrb3N2Z25kZWFqb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MzY4OTQsImV4cCI6MjExMjUxMjg5NH0.X_E7atvqGyEkfJvMHKTYQ2a2okKDyvhpghV9JnvJ9Dc',
};
