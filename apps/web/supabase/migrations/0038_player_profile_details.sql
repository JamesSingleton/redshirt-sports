CREATE TABLE "player_film" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "player_film_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"player_sport_id" bigint NOT NULL,
	"url" text NOT NULL,
	"site" text NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"posted_on" date,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_film_player_sport_id_url_unique" UNIQUE("player_sport_id","url"),
	CONSTRAINT "player_film_url_check" CHECK ("player_film"."url" ~ '^https://' and length("player_film"."url") <= 500),
	CONSTRAINT "player_film_site_check" CHECK ("player_film"."site" in ('hudl', 'youtube', 'x', 'instagram', 'maxpreps', 'vimeo')),
	CONSTRAINT "player_film_kind_check" CHECK ("player_film"."kind" in ('highlights', 'game', 'interview', 'other')),
	CONSTRAINT "player_film_title_check" CHECK (length("player_film"."title") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "published_wire_events" DROP CONSTRAINT "published_wire_events_type_check";--> statement-breakpoint
ALTER TABLE "recruitment_events" DROP CONSTRAINT "recruitment_events_type_check";--> statement-breakpoint
ALTER TABLE "recruitment_events" DROP CONSTRAINT "recruitment_events_school_check";--> statement-breakpoint
ALTER TABLE "player_sports" ADD COLUMN "jersey_number" smallint;--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD COLUMN "recruiter_name" text;--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD COLUMN "visit_type" text;--> statement-breakpoint
ALTER TABLE "player_film" ADD CONSTRAINT "player_film_player_sport_id_player_sports_id_fk" FOREIGN KEY ("player_sport_id") REFERENCES "public"."player_sports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_film" ADD CONSTRAINT "player_film_created_by_user_id_users_table_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users_table"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_film_created_by_user_id_index" ON "player_film" USING btree ("created_by_user_id");--> statement-breakpoint
ALTER TABLE "player_sports" ADD CONSTRAINT "player_sports_jersey_number_check" CHECK ("player_sports"."jersey_number" is null or "player_sports"."jersey_number" between 0 and 99);--> statement-breakpoint
ALTER TABLE "published_wire_events" ADD CONSTRAINT "published_wire_events_type_check" CHECK ("published_wire_events"."type" in ('entered', 'offered', 'contacted', 'visit_scheduled', 'visited', 'coach_visit', 'committed', 'decommitted', 'signed', 'enrolled', 'withdrew'));--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD CONSTRAINT "recruitment_events_recruiter_name_check" CHECK ("recruitment_events"."recruiter_name" is null or ("recruitment_events"."type" in ('offered', 'contacted', 'visit_scheduled', 'visited', 'coach_visit') and length("recruitment_events"."recruiter_name") between 1 and 80));--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD CONSTRAINT "recruitment_events_coach_visit_recruiter_check" CHECK ("recruitment_events"."type" <> 'coach_visit' or "recruitment_events"."recruiter_name" is not null);--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD CONSTRAINT "recruitment_events_visit_type_check" CHECK ("recruitment_events"."visit_type" is null or ("recruitment_events"."type" in ('visit_scheduled', 'visited') and "recruitment_events"."visit_type" in ('official', 'unofficial')));--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD CONSTRAINT "recruitment_events_type_check" CHECK ("recruitment_events"."type" in ('entered', 'offered', 'contacted', 'visit_scheduled', 'visited', 'coach_visit', 'committed', 'decommitted', 'signed', 'enrolled', 'withdrew'));--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD CONSTRAINT "recruitment_events_school_check" CHECK (("recruitment_events"."type" in ('offered', 'contacted', 'visit_scheduled', 'visited', 'coach_visit', 'committed', 'decommitted', 'signed', 'enrolled')) = ("recruitment_events"."school_id" is not null or "recruitment_events"."school_name" is not null));--> statement-breakpoint
-- Internal, read only by the server; no public API access (see 0020).
ALTER TABLE "player_film" ENABLE ROW LEVEL SECURITY;
