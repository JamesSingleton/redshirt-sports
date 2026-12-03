CREATE TABLE "high_schools" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "high_schools_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"city" text,
	"state" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "high_schools_name_check" CHECK (length(trim("high_schools"."name")) between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "high_school_id" bigint;--> statement-breakpoint
CREATE UNIQUE INDEX "high_schools_name_city_state_unique" ON "high_schools" USING btree (lower("name"),lower(coalesce("city", '')),lower(coalesce("state", '')));--> statement-breakpoint
CREATE INDEX "high_schools_name_trgm_index" ON "high_schools" USING gin ("name" extensions.gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_high_school_id_high_schools_id_fk" FOREIGN KEY ("high_school_id") REFERENCES "public"."high_schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "players_high_school_id_index" ON "players" USING btree ("high_school_id");--> statement-breakpoint
ALTER TABLE "high_schools" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Backfill: one high school per typed name (ignoring case and spaces at the
-- ends), in its most common spelling, located at the hometown most of its
-- players list. Near-miss spellings stay separate, to merge in admin.
INSERT INTO "high_schools" ("name", "city", "state")
SELECT
  mode() WITHIN GROUP (ORDER BY trim("high_school_name")),
  mode() WITHIN GROUP (ORDER BY "hometown_city") FILTER (WHERE "hometown_city" IS NOT NULL),
  mode() WITHIN GROUP (ORDER BY "hometown_state") FILTER (WHERE "hometown_state" IS NOT NULL)
FROM "players"
WHERE trim(coalesce("high_school_name", '')) <> ''
GROUP BY lower(trim("high_school_name"));--> statement-breakpoint
-- Link each player, and republish anyone whose spelling changed.
UPDATE "players" p
SET "high_school_id" = hs."id",
    "high_school_name" = hs."name",
    "pending_since" = CASE
      WHEN p."high_school_name" IS DISTINCT FROM hs."name"
        THEN coalesce(p."pending_since", now())
      ELSE p."pending_since"
    END
FROM "high_schools" hs
WHERE lower(trim(p."high_school_name")) = lower(hs."name");--> statement-breakpoint
-- A blank name was never a school.
UPDATE "players" SET "high_school_name" = NULL
WHERE "high_school_name" IS NOT NULL AND trim("high_school_name") = '';
