ALTER TABLE "published_wire_events" DROP CONSTRAINT "published_wire_events_type_check";--> statement-breakpoint
ALTER TABLE "recruitment_events" DROP CONSTRAINT "recruitment_events_type_check";--> statement-breakpoint
ALTER TABLE "recruitments" DROP CONSTRAINT "recruitments_status_check";--> statement-breakpoint
ALTER TABLE "recruitments" ALTER COLUMN "entered_at" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "recruitments_staged_index" ON "recruitments" USING btree ("player_sport_id") WHERE "recruitments"."status" = 'announced';--> statement-breakpoint
ALTER TABLE "published_wire_events" ADD CONSTRAINT "published_wire_events_type_check" CHECK ("published_wire_events"."type" in ('announced', 'entered', 'offered', 'contacted', 'visit_scheduled', 'visited', 'coach_visit', 'committed', 'decommitted', 'signed', 'enrolled', 'withdrew'));--> statement-breakpoint
ALTER TABLE "recruitment_events" ADD CONSTRAINT "recruitment_events_type_check" CHECK ("recruitment_events"."type" in ('announced', 'entered', 'offered', 'contacted', 'visit_scheduled', 'visited', 'coach_visit', 'committed', 'decommitted', 'signed', 'enrolled', 'withdrew'));--> statement-breakpoint
ALTER TABLE "recruitments" ADD CONSTRAINT "recruitments_entered_at_check" CHECK ("recruitments"."entered_at" is not null or "recruitments"."status" in ('announced', 'withdrawn'));--> statement-breakpoint
ALTER TABLE "recruitments" ADD CONSTRAINT "recruitments_staged_transfer_check" CHECK ("recruitments"."status" <> 'announced' or "recruitments"."kind" = 'transfer');--> statement-breakpoint
ALTER TABLE "recruitments" ADD CONSTRAINT "recruitments_status_check" CHECK ("recruitments"."status" in ('announced', 'entered', 'committed', 'signed', 'enrolled', 'withdrawn'));