import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_thread_events_reviewer_move" AS ENUM('assigned', 'unassigned', 'initial-approved');
  ALTER TYPE "public"."enum_notifications_kind" ADD VALUE 'review_assigned';
  ALTER TYPE "public"."enum_notifications_kind" ADD VALUE 'initially_approved';
  ALTER TYPE "public"."enum_thread_events_side" ADD VALUE 'reviewer';
  ALTER TYPE "public"."enum_thread_events_kind" ADD VALUE 'reviewer';
  CREATE TABLE "thread_reviewers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"article_id" integer,
  	"course_id" integer,
  	"publication_id" integer,
  	"assigned_by_id" integer,
  	"assigned_at" timestamp(3) with time zone NOT NULL,
  	"approved_at" timestamp(3) with time zone,
  	"approved_version" numeric
  );
  
  ALTER TABLE "thread_events" ADD COLUMN "reviewer_move" "enum_thread_events_reviewer_move";
  ALTER TABLE "thread_events" ADD COLUMN "reviewer_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "thread_reviewers_id" integer;
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_publication_id_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_assigned_by_id_users_id_fk" FOREIGN KEY ("assigned_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "thread_reviewers_user_idx" ON "thread_reviewers" USING btree ("user_id");
  CREATE INDEX "thread_reviewers_article_idx" ON "thread_reviewers" USING btree ("article_id");
  CREATE INDEX "thread_reviewers_course_idx" ON "thread_reviewers" USING btree ("course_id");
  CREATE INDEX "thread_reviewers_publication_idx" ON "thread_reviewers" USING btree ("publication_id");
  CREATE INDEX "thread_reviewers_assigned_by_idx" ON "thread_reviewers" USING btree ("assigned_by_id");
  CREATE UNIQUE INDEX "user_article_1_idx" ON "thread_reviewers" USING btree ("user_id","article_id");
  CREATE UNIQUE INDEX "user_course_1_idx" ON "thread_reviewers" USING btree ("user_id","course_id");
  CREATE UNIQUE INDEX "user_publication_1_idx" ON "thread_reviewers" USING btree ("user_id","publication_id");
  ALTER TABLE "thread_events" ADD CONSTRAINT "thread_events_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_thread_reviewers_fk" FOREIGN KEY ("thread_reviewers_id") REFERENCES "public"."thread_reviewers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "thread_events_reviewer_idx" ON "thread_events" USING btree ("reviewer_id");
  CREATE INDEX "payload_locked_documents_rels_thread_reviewers_id_idx" ON "payload_locked_documents_rels" USING btree ("thread_reviewers_id");
  -- Hand-written: Payload has no CHECK. A reviewer row belongs to exactly one reviewed document.
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_one_document_check" CHECK (num_nonnulls("article_id", "course_id", "publication_id") = 1);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   -- Hand-written: the old enums have no place for these rows, so they go first.
  DELETE FROM "thread_events" WHERE "kind" = 'reviewer' OR "side" = 'reviewer';
  DELETE FROM "notifications" WHERE "kind" IN ('review_assigned', 'initially_approved');
  -- Hand-moved: dropping the table first drops this constraint with it.
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_thread_reviewers_fk";
  ALTER TABLE "thread_reviewers" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "thread_reviewers" CASCADE;
  ALTER TABLE "thread_events" DROP CONSTRAINT "thread_events_reviewer_id_users_id_fk";
  
  ALTER TABLE "notifications" ALTER COLUMN "kind" SET DATA TYPE text;
  DROP TYPE "public"."enum_notifications_kind";
  CREATE TYPE "public"."enum_notifications_kind" AS ENUM('submitted', 'approved', 'changes_requested', 'rejected', 'removed', 'application', 'mention', 'comment', 'reply', 'reaction', 'announcement', 'moderation', 'report', 'question', 'event_changed', 'joined', 'withdrawn');
  ALTER TABLE "notifications" ALTER COLUMN "kind" SET DATA TYPE "public"."enum_notifications_kind" USING "kind"::"public"."enum_notifications_kind";
  ALTER TABLE "thread_events" ALTER COLUMN "side" SET DATA TYPE text;
  DROP TYPE "public"."enum_thread_events_side";
  CREATE TYPE "public"."enum_thread_events_side" AS ENUM('owner', 'admin');
  ALTER TABLE "thread_events" ALTER COLUMN "side" SET DATA TYPE "public"."enum_thread_events_side" USING "side"::"public"."enum_thread_events_side";
  ALTER TABLE "thread_events" ALTER COLUMN "kind" SET DATA TYPE text;
  DROP TYPE "public"."enum_thread_events_kind";
  CREATE TYPE "public"."enum_thread_events_kind" AS ENUM('message', 'change', 'status');
  ALTER TABLE "thread_events" ALTER COLUMN "kind" SET DATA TYPE "public"."enum_thread_events_kind" USING "kind"::"public"."enum_thread_events_kind";
  DROP INDEX "thread_events_reviewer_idx";
  DROP INDEX "payload_locked_documents_rels_thread_reviewers_id_idx";
  ALTER TABLE "thread_events" DROP COLUMN "reviewer_move";
  ALTER TABLE "thread_events" DROP COLUMN "reviewer_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "thread_reviewers_id";
  DROP TYPE "public"."enum_thread_events_reviewer_move";`)
}
