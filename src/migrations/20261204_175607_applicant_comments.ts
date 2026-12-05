import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "applicant_comments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"application_id" integer NOT NULL,
  	"choice" varchar NOT NULL,
  	"author_id" integer,
  	"parent_id" integer,
  	"body" varchar,
  	"edited_at" timestamp(3) with time zone,
  	"deleted_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "applicant_comments_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "applicant_comments_id" integer;
  ALTER TABLE "applicant_comments" ADD CONSTRAINT "applicant_comments_application_id_form_submissions_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."form_submissions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "applicant_comments" ADD CONSTRAINT "applicant_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "applicant_comments" ADD CONSTRAINT "applicant_comments_parent_id_applicant_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."applicant_comments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "applicant_comments_rels" ADD CONSTRAINT "applicant_comments_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."applicant_comments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "applicant_comments_rels" ADD CONSTRAINT "applicant_comments_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "applicant_comments_application_idx" ON "applicant_comments" USING btree ("application_id");
  CREATE INDEX "applicant_comments_author_idx" ON "applicant_comments" USING btree ("author_id");
  CREATE INDEX "applicant_comments_parent_idx" ON "applicant_comments" USING btree ("parent_id");
  CREATE INDEX "applicant_comments_updated_at_idx" ON "applicant_comments" USING btree ("updated_at");
  CREATE INDEX "applicant_comments_created_at_idx" ON "applicant_comments" USING btree ("created_at");
  CREATE INDEX "application_choice_idx" ON "applicant_comments" USING btree ("application_id","choice");
  CREATE INDEX "applicant_comments_rels_order_idx" ON "applicant_comments_rels" USING btree ("order");
  CREATE INDEX "applicant_comments_rels_parent_idx" ON "applicant_comments_rels" USING btree ("parent_id");
  CREATE INDEX "applicant_comments_rels_path_idx" ON "applicant_comments_rels" USING btree ("path");
  CREATE INDEX "applicant_comments_rels_users_id_idx" ON "applicant_comments_rels" USING btree ("users_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_applicant_comments_fk" FOREIGN KEY ("applicant_comments_id") REFERENCES "public"."applicant_comments"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_applicant_comments_id_idx" ON "payload_locked_documents_rels" USING btree ("applicant_comments_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "applicant_comments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "applicant_comments_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "applicant_comments" CASCADE;
  DROP TABLE "applicant_comments_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_applicant_comments_fk";
  
  DROP INDEX IF EXISTS "payload_locked_documents_rels_applicant_comments_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "applicant_comments_id";`)
}
