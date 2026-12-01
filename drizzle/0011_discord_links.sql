-- Discord verification (1 Dec 2026, Prashant: "ask an email whenever a new person joins, and verify"):
-- one row per Discord account. /verify <email> stores a short-lived code sent to that email; /code <code>
-- links the Discord account to the expert with that email and gives them the Expert role.
CREATE TABLE "hub"."discord_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discord_user_id" text NOT NULL,
	"discord_username" text,
	"email" text NOT NULL,
	"expert_id" uuid,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	"code_attempts" integer DEFAULT 0 NOT NULL,
	"codes_sent" integer DEFAULT 0 NOT NULL,
	"codes_window_start" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hub"."discord_links" ADD CONSTRAINT "discord_links_expert_id_experts_id_fk" FOREIGN KEY ("expert_id") REFERENCES "hub"."experts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "discord_links_discord_user_id_key" ON "hub"."discord_links" USING btree ("discord_user_id");--> statement-breakpoint
CREATE INDEX "discord_links_expert_id_idx" ON "hub"."discord_links" USING btree ("expert_id");
