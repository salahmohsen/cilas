import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_courses_thread_status" AS ENUM('sent', 'edits', 'discussion', 'removal', 'published', 'declined', 'removed', 'withdrawn');
  CREATE TYPE "public"."enum__courses_v_version_thread_status" AS ENUM('sent', 'edits', 'discussion', 'removal', 'published', 'declined', 'removed', 'withdrawn');
  CREATE TYPE "public"."enum_articles_thread_status" AS ENUM('sent', 'edits', 'discussion', 'removal', 'published', 'declined', 'removed', 'withdrawn');
  CREATE TYPE "public"."enum__articles_v_version_thread_status" AS ENUM('sent', 'edits', 'discussion', 'removal', 'published', 'declined', 'removed', 'withdrawn');
  CREATE TYPE "public"."enum_publications_thread_status" AS ENUM('sent', 'edits', 'discussion', 'removal', 'published', 'declined', 'removed', 'withdrawn');
  CREATE TYPE "public"."enum__publications_v_version_thread_status" AS ENUM('sent', 'edits', 'discussion', 'removal', 'published', 'declined', 'removed', 'withdrawn');
  CREATE TYPE "public"."enum_thread_events_side" AS ENUM('owner', 'admin');
  CREATE TYPE "public"."enum_thread_events_kind" AS ENUM('message', 'change', 'status');
  CREATE TYPE "public"."enum_thread_events_status" AS ENUM('published', 'declined', 'removed', 'kept', 'withdrawn');
  CREATE TYPE "public"."enum_thread_events_tier" AS ENUM('community', 'public');
  CREATE TYPE "public"."enum_thread_events_source" AS ENUM('owner-send', 'dashboard-edit', 'removal-request');
  CREATE TABLE "thread_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"article_id" integer,
  	"course_id" integer,
  	"publication_id" integer,
  	"at" timestamp(3) with time zone NOT NULL,
  	"actor_id" integer,
  	"side" "enum_thread_events_side" NOT NULL,
  	"kind" "enum_thread_events_kind" NOT NULL,
  	"body" varchar,
  	"status" "enum_thread_events_status",
  	"tier" "enum_thread_events_tier",
  	"note" varchar,
  	"source" "enum_thread_events_source",
  	"version" numeric,
  	"parts" jsonb,
  	"payload_version" numeric
  );
  
  CREATE TABLE "thread_reads" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"article_id" integer,
  	"course_id" integer,
  	"publication_id" integer,
  	"last_read_event_id" integer
  );
  
  ALTER TABLE "courses" ADD COLUMN "thread_status" "enum_courses_thread_status";
  ALTER TABLE "_courses_v" ADD COLUMN "version_thread_status" "enum__courses_v_version_thread_status";
  ALTER TABLE "articles" ADD COLUMN "thread_status" "enum_articles_thread_status";
  ALTER TABLE "_articles_v" ADD COLUMN "version_thread_status" "enum__articles_v_version_thread_status";
  ALTER TABLE "publications" ADD COLUMN "thread_status" "enum_publications_thread_status";
  ALTER TABLE "_publications_v" ADD COLUMN "version_thread_status" "enum__publications_v_version_thread_status";
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "thread_events_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "thread_reads_id" integer;
  ALTER TABLE "thread_events" ADD CONSTRAINT "thread_events_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_events" ADD CONSTRAINT "thread_events_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_events" ADD CONSTRAINT "thread_events_publication_id_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_events" ADD CONSTRAINT "thread_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_publication_id_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_last_read_event_id_thread_events_id_fk" FOREIGN KEY ("last_read_event_id") REFERENCES "public"."thread_events"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "thread_events_article_idx" ON "thread_events" USING btree ("article_id");
  CREATE INDEX "thread_events_course_idx" ON "thread_events" USING btree ("course_id");
  CREATE INDEX "thread_events_publication_idx" ON "thread_events" USING btree ("publication_id");
  CREATE INDEX "thread_events_actor_idx" ON "thread_events" USING btree ("actor_id");
  CREATE INDEX "thread_reads_user_idx" ON "thread_reads" USING btree ("user_id");
  CREATE INDEX "thread_reads_article_idx" ON "thread_reads" USING btree ("article_id");
  CREATE INDEX "thread_reads_course_idx" ON "thread_reads" USING btree ("course_id");
  CREATE INDEX "thread_reads_publication_idx" ON "thread_reads" USING btree ("publication_id");
  CREATE INDEX "thread_reads_last_read_event_idx" ON "thread_reads" USING btree ("last_read_event_id");
  CREATE UNIQUE INDEX "user_article_idx" ON "thread_reads" USING btree ("user_id","article_id");
  CREATE UNIQUE INDEX "user_course_idx" ON "thread_reads" USING btree ("user_id","course_id");
  CREATE UNIQUE INDEX "user_publication_idx" ON "thread_reads" USING btree ("user_id","publication_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_thread_events_fk" FOREIGN KEY ("thread_events_id") REFERENCES "public"."thread_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_thread_reads_fk" FOREIGN KEY ("thread_reads_id") REFERENCES "public"."thread_reads"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "courses_thread_status_idx" ON "courses" USING btree ("thread_status");
  CREATE INDEX "_courses_v_version_version_thread_status_idx" ON "_courses_v" USING btree ("version_thread_status");
  CREATE INDEX "articles_thread_status_idx" ON "articles" USING btree ("thread_status");
  CREATE INDEX "_articles_v_version_version_thread_status_idx" ON "_articles_v" USING btree ("version_thread_status");
  CREATE INDEX "publications_thread_status_idx" ON "publications" USING btree ("thread_status");
  CREATE INDEX "_publications_v_version_version_thread_status_idx" ON "_publications_v" USING btree ("version_thread_status");
  CREATE INDEX "payload_locked_documents_rels_thread_events_id_idx" ON "payload_locked_documents_rels" USING btree ("thread_events_id");
  CREATE INDEX "payload_locked_documents_rels_thread_reads_id_idx" ON "payload_locked_documents_rels" USING btree ("thread_reads_id");
  -- Hand-written: Payload has no CHECK. A row belongs to exactly one reviewed document.
  ALTER TABLE "thread_events" ADD CONSTRAINT "thread_events_one_document_check" CHECK (num_nonnulls("article_id", "course_id", "publication_id") = 1);
  ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_one_document_check" CHECK (num_nonnulls("article_id", "course_id", "publication_id") = 1);`)

  // Hand-written, self-contained SQL: the same mapping as `threadWriteOf` in
  // src/lib/thread-state.ts, which a test holds to this copy. Every move of
  // src/lib/review.ts is a move to one of the five states, and each state maps
  // below. A row that is no move (from = to) is unmapped: stop.
  await db.execute(sql`
  DO $$
  BEGIN
    IF EXISTS (SELECT 1 FROM "review_events" WHERE "from"::text = "to"::text) THEN
      RAISE EXCEPTION 'review_events holds a row that is no move (from = to): no thread event maps it';
    END IF;
  END $$;

  -- A decision on a removal request by an admin (or a trusted write with no account) is the
  -- removal; the same move by an owner withdraws the request. Side follows the move. The
  -- actor's roles are those of today: review_events keeps no role, and no later state
  -- tells a withdrawal from a removal (both leave the document in draft). Beta, few rows.
  INSERT INTO "thread_events" ("article_id", "course_id", "publication_id", "at", "actor_id", "side", "kind", "body", "status", "tier", "note", "source", "version")
  SELECT
    m."article_id", m."course_id", m."publication_id", m."at", m."actor_id",
    CASE
      WHEN m."to" = 'submitted' THEN 'owner'
      WHEN m."to" = 'draft' AND NOT m."removed" THEN 'owner'
      ELSE 'admin'
    END::"enum_thread_events_side",
    CASE
      WHEN m."to" = 'submitted' THEN 'change'
      WHEN m."to" = 'changes_requested' THEN 'message'
      ELSE 'status'
    END::"enum_thread_events_kind",
    CASE WHEN m."to" = 'changes_requested' THEN m."text" END,
    CASE
      WHEN m."to" = 'approved' THEN 'published'
      WHEN m."to" = 'rejected' AND m."request" = 'removal' THEN 'kept'
      WHEN m."to" = 'rejected' THEN 'declined'
      WHEN m."to" = 'draft' AND m."removed" THEN 'removed'
      WHEN m."to" = 'draft' THEN 'withdrawn'
    END::"enum_thread_events_status",
    NULL,
    CASE
      WHEN m."to" IN ('approved', 'rejected') OR (m."to" = 'draft' AND m."removed") THEN m."text"
    END,
    CASE
      WHEN m."to" = 'submitted' AND m."request" = 'removal' THEN 'removal-request'
      WHEN m."to" = 'submitted' THEN 'owner-send'
    END::"enum_thread_events_source",
    m."version"
  FROM (
    SELECT
      re.*,
      NULLIF(regexp_replace(re."note", '^\\s+|\\s+$', '', 'g'), '') AS "text",
      re."from" = 'approved' OR (
        re."from" = 'submitted' AND re."request" IS NOT DISTINCT FROM 'removal' AND (
          re."actor_id" IS NULL OR EXISTS (
            SELECT 1 FROM "users_roles" ur
            WHERE ur."parent_id" = re."actor_id" AND ur."value" IN ('admin', 'super_admin')
          )
        )
      ) AS "removed"
    FROM "review_events" re
  ) m
  ORDER BY m."at", m."id";

  -- The tier of a live item: the last approval of a document that is live now (no removal
  -- after it) gets the document's current tier, as the hook writes it on an approval.
  -- Publications have no tier.
  UPDATE "thread_events" te SET "tier" = d."tier"::text::"enum_thread_events_tier"
  FROM "articles" d
  WHERE te."article_id" = d."id" AND te."status" = 'published' AND d."tier"::text IN ('community', 'public')
    AND NOT EXISTS (
      SELECT 1 FROM "thread_events" x
      WHERE x."article_id" = te."article_id" AND x."status" IN ('published', 'removed')
        AND (x."at", x."id") > (te."at", te."id")
    );
  UPDATE "thread_events" te SET "tier" = d."tier"::text::"enum_thread_events_tier"
  FROM "courses" d
  WHERE te."course_id" = d."id" AND te."status" = 'published' AND d."tier"::text IN ('community', 'public')
    AND NOT EXISTS (
      SELECT 1 FROM "thread_events" x
      WHERE x."course_id" = te."course_id" AND x."status" IN ('published', 'removed')
        AND (x."at", x."id") > (te."at", te."id")
    );

  -- thread_status, once, for every document with a thread: the walk of threadState (src/lib/thread-state.ts).
  DO $$
  DECLARE
    c record; doc record; ev record; live boolean; st text;
  BEGIN
    FOR c IN SELECT * FROM (VALUES ('articles', 'article_id'), ('courses', 'course_id'), ('publications', 'publication_id')) AS t(tbl, col) LOOP
      FOR doc IN EXECUTE format('SELECT DISTINCT %I AS id FROM thread_events WHERE %I IS NOT NULL', c.col, c.col) LOOP
        EXECUTE format('SELECT "from" = ''approved'' FROM review_events WHERE %I = $1 ORDER BY "at", "id" LIMIT 1', c.col) INTO live USING doc.id;
        live := COALESCE(live, false);
        st := CASE WHEN live THEN 'published' ELSE 'sent' END;
        FOR ev IN EXECUTE format('SELECT kind::text AS kind, source::text AS source, status::text AS status FROM thread_events WHERE %I = $1 ORDER BY "at", "id"', c.col) USING doc.id LOOP
          IF ev.kind = 'change' THEN
            IF ev.source = 'removal-request' THEN st := 'removal';
            ELSIF ev.source = 'owner-send' AND st <> 'discussion' THEN st := CASE WHEN live THEN 'edits' ELSE 'sent' END;
            END IF;
          ELSIF ev.kind = 'message' THEN
            IF st IN ('sent', 'edits') THEN st := 'discussion'; END IF;
          ELSIF ev.status = 'published' THEN live := true; st := 'published';
          ELSIF ev.status = 'kept' THEN st := 'published';
          ELSE
            IF ev.status = 'removed' THEN live := false; END IF;
            st := ev.status;
          END IF;
        END LOOP;
        EXECUTE format('UPDATE %I SET thread_status = $1::%I WHERE id = $2', c.tbl, 'enum_' || c.tbl || '_thread_status') USING st, doc.id;
      END LOOP;
    END LOOP;
  END $$;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_thread_events_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_thread_reads_fk";
  
  DROP INDEX "courses_thread_status_idx";
  DROP INDEX "_courses_v_version_version_thread_status_idx";
  DROP INDEX "articles_thread_status_idx";
  DROP INDEX "_articles_v_version_version_thread_status_idx";
  DROP INDEX "publications_thread_status_idx";
  DROP INDEX "_publications_v_version_version_thread_status_idx";
  DROP INDEX "payload_locked_documents_rels_thread_events_id_idx";
  DROP INDEX "payload_locked_documents_rels_thread_reads_id_idx";
  ALTER TABLE "courses" DROP COLUMN "thread_status";
  ALTER TABLE "_courses_v" DROP COLUMN "version_thread_status";
  ALTER TABLE "articles" DROP COLUMN "thread_status";
  ALTER TABLE "_articles_v" DROP COLUMN "version_thread_status";
  ALTER TABLE "publications" DROP COLUMN "thread_status";
  ALTER TABLE "_publications_v" DROP COLUMN "version_thread_status";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "thread_events_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "thread_reads_id";
  -- Hand-moved: Payload drops the tables first, which drops the constraints above.
  ALTER TABLE "thread_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "thread_reads" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "thread_events" CASCADE;
  DROP TABLE "thread_reads" CASCADE;
  DROP TYPE "public"."enum_courses_thread_status";
  DROP TYPE "public"."enum__courses_v_version_thread_status";
  DROP TYPE "public"."enum_articles_thread_status";
  DROP TYPE "public"."enum__articles_v_version_thread_status";
  DROP TYPE "public"."enum_publications_thread_status";
  DROP TYPE "public"."enum__publications_v_version_thread_status";
  DROP TYPE "public"."enum_thread_events_side";
  DROP TYPE "public"."enum_thread_events_kind";
  DROP TYPE "public"."enum_thread_events_status";
  DROP TYPE "public"."enum_thread_events_tier";
  DROP TYPE "public"."enum_thread_events_source";`)
}
