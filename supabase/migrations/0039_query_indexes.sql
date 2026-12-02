DROP INDEX "ballot_entries_ballot_id_index";--> statement-breakpoint
DROP INDEX "poll_voters_poll_id_index";--> statement-breakpoint
CREATE INDEX "games_kickoff_at_index" ON "games" USING btree ("kickoff_at");