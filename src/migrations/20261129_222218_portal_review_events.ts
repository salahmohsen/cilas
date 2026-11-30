import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_review_events_from" AS ENUM('draft', 'submitted', 'changes_requested', 'approved', 'rejected');
  CREATE TYPE "public"."enum_review_events_to" AS ENUM('draft', 'submitted', 'changes_requested', 'approved', 'rejected');
  CREATE TYPE "public"."enum_review_events_request" AS ENUM('changes', 'removal');
  CREATE TABLE "review_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"article_id" integer,
  	"course_id" integer,
  	"publication_id" integer,
  	"version" numeric,
  	"from" "enum_review_events_from" NOT NULL,
  	"to" "enum_review_events_to" NOT NULL,
  	"request" "enum_review_events_request",
  	"note" varchar,
  	"actor_id" integer,
  	"at" timestamp(3) with time zone NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "review_events_id" integer;
  -- Hand-written: Payload has no CHECK. A row belongs to exactly one reviewed document.
  ALTER TABLE "review_events" ADD CONSTRAINT "review_events_one_document_check" CHECK (num_nonnulls("article_id", "course_id", "publication_id") = 1);
  ALTER TABLE "review_events" ADD CONSTRAINT "review_events_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "review_events" ADD CONSTRAINT "review_events_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "review_events" ADD CONSTRAINT "review_events_publication_id_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "review_events" ADD CONSTRAINT "review_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "review_events_article_idx" ON "review_events" USING btree ("article_id");
  CREATE INDEX "review_events_course_idx" ON "review_events" USING btree ("course_id");
  CREATE INDEX "review_events_publication_idx" ON "review_events" USING btree ("publication_id");
  CREATE INDEX "review_events_actor_idx" ON "review_events" USING btree ("actor_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_review_events_fk" FOREIGN KEY ("review_events_id") REFERENCES "public"."review_events"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_review_events_id_idx" ON "payload_locked_documents_rels" USING btree ("review_events_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_review_events_fk";
  
  DROP INDEX "payload_locked_documents_rels_review_events_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "review_events_id";
  ALTER TABLE "review_events" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "review_events" CASCADE;
  DROP TYPE "public"."enum_review_events_from";
  DROP TYPE "public"."enum_review_events_to";
  DROP TYPE "public"."enum_review_events_request";`)
}
