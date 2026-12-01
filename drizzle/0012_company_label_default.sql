-- 1 Dec 2026 (Prashant: "no need to mention via FynoLabs"): new jobs show "AI data partner".
-- Applied to production by hand the same day (and recorded in hub.__drizzle_migrations).
ALTER TABLE "hub"."jobs" ALTER COLUMN "public_company_label" SET DEFAULT 'AI data partner';
