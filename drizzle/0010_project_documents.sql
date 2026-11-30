-- Project SOWs (30 Nov 2026): a project's document can name the template experts sign in the portal and the
-- project's values for its placeholders; each issued copy gets a number (SOW-PDFQA-0001) and can be declined.
ALTER TABLE "hub"."expert_documents" DROP CONSTRAINT "expert_documents_status_check";--> statement-breakpoint
ALTER TABLE "hub"."expert_documents" ADD COLUMN "doc_number" text;--> statement-breakpoint
ALTER TABLE "hub"."expert_documents" ADD COLUMN "declined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hub"."project_documents" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "hub"."project_documents" ADD COLUMN "fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "hub"."project_documents" ADD CONSTRAINT "project_documents_template_id_document_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "hub"."document_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "expert_documents_doc_number_key" ON "hub"."expert_documents" USING btree ("doc_number") WHERE doc_number is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "expert_documents_open_project_doc_key" ON "hub"."expert_documents" USING btree ("expert_id","project_document_id") WHERE status = 'sent' and project_document_id is not null;--> statement-breakpoint
ALTER TABLE "hub"."expert_documents" ADD CONSTRAINT "expert_documents_status_check" CHECK (status in ('draft', 'sent', 'signed', 'void', 'declined'));