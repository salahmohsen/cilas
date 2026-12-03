import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Copies into the thread each `review_events` row that has no thread event: the
 * old container wrote only `review_events` after 20261202_034733 ran, until the
 * new one took over. The mapping is that migration's. A row is copied already
 * when a thread event has its document, `at` and mapped kind and source: the
 * hook writes both rows with the same `at`, and kind and source follow from the
 * move alone (the removed/withdrawn status also follows from the actor's roles,
 * which can change). Tier and `thread_status` change only for copied rows and
 * their documents, so a second run changes nothing.
 */
export const recopyReviewEvents = async (db: MigrateUpArgs['db']): Promise<void> => {
  await db.execute(sql`
  DO $$
  DECLARE
    copied integer[]; c record; doc record; ev record; live boolean; st text;
  BEGIN
    DROP TABLE IF EXISTS pg_temp.missed_review_events;
    CREATE TEMP TABLE missed_review_events AS
    SELECT m.*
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
        ) AS "removed",
        CASE
          WHEN re."to" = 'submitted' THEN 'change'
          WHEN re."to" = 'changes_requested' THEN 'message'
          ELSE 'status'
        END AS "kind",
        CASE
          WHEN re."to" = 'submitted' AND re."request" = 'removal' THEN 'removal-request'
          WHEN re."to" = 'submitted' THEN 'owner-send'
        END AS "source"
      FROM "review_events" re
    ) m
    WHERE NOT EXISTS (
      SELECT 1 FROM "thread_events" te
      WHERE te."at" = m."at"
        AND te."article_id" IS NOT DISTINCT FROM m."article_id"
        AND te."course_id" IS NOT DISTINCT FROM m."course_id"
        AND te."publication_id" IS NOT DISTINCT FROM m."publication_id"
        AND te."kind"::text = m."kind"
        AND te."source"::text IS NOT DISTINCT FROM m."source"
    );

    -- A row that is no move (from = to) is unmapped: stop. A new version sent
    -- while submitted (submitted to submitted) is a move.
    IF EXISTS (
      SELECT 1 FROM pg_temp.missed_review_events
      WHERE "from"::text = "to"::text AND "to"::text <> 'submitted'
    ) THEN
      RAISE EXCEPTION 'review_events holds a row that is no move (from = to): no thread event maps it';
    END IF;

    WITH inserted AS (
      INSERT INTO "thread_events" ("article_id", "course_id", "publication_id", "at", "actor_id", "side", "kind", "body", "status", "note", "source", "version")
      SELECT
        m."article_id", m."course_id", m."publication_id", m."at", m."actor_id",
        CASE
          WHEN m."to" = 'submitted' THEN 'owner'
          WHEN m."to" = 'draft' AND NOT m."removed" THEN 'owner'
          ELSE 'admin'
        END::"enum_thread_events_side",
        m."kind"::"enum_thread_events_kind",
        CASE WHEN m."to" = 'changes_requested' THEN m."text" END,
        CASE
          WHEN m."to" = 'approved' THEN 'published'
          WHEN m."to" = 'rejected' AND m."request" = 'removal' THEN 'kept'
          WHEN m."to" = 'rejected' THEN 'declined'
          WHEN m."to" = 'draft' AND m."removed" THEN 'removed'
          WHEN m."to" = 'draft' THEN 'withdrawn'
        END::"enum_thread_events_status",
        CASE
          WHEN m."to" IN ('approved', 'rejected') OR (m."to" = 'draft' AND m."removed") THEN m."text"
        END,
        m."source"::"enum_thread_events_source",
        m."version"
      FROM pg_temp.missed_review_events m
      ORDER BY m."at", m."id"
      RETURNING "id"
    )
    SELECT array_agg("id") INTO copied FROM inserted;
    DROP TABLE pg_temp.missed_review_events;

    -- The tier of a live item: a copied approval with no later approval or
    -- removal gets the document's current tier. Publications have no tier.
    UPDATE "thread_events" te SET "tier" = d."tier"::text::"enum_thread_events_tier"
    FROM "articles" d
    WHERE te."id" = ANY(copied) AND te."article_id" = d."id" AND te."status"::text = 'published'
      AND d."tier"::text IN ('community', 'public')
      AND NOT EXISTS (
        SELECT 1 FROM "thread_events" x
        WHERE x."article_id" = te."article_id" AND x."status"::text IN ('published', 'removed')
          AND (x."at", x."id") > (te."at", te."id")
      );
    UPDATE "thread_events" te SET "tier" = d."tier"::text::"enum_thread_events_tier"
    FROM "courses" d
    WHERE te."id" = ANY(copied) AND te."course_id" = d."id" AND te."status"::text = 'published'
      AND d."tier"::text IN ('community', 'public')
      AND NOT EXISTS (
        SELECT 1 FROM "thread_events" x
        WHERE x."course_id" = te."course_id" AND x."status"::text IN ('published', 'removed')
          AND (x."at", x."id") > (te."at", te."id")
      );

    -- thread_status of each document that got a row: the walk of threadState (src/lib/thread-state.ts).
    FOR c IN SELECT * FROM (VALUES ('articles', 'article_id'), ('courses', 'course_id'), ('publications', 'publication_id')) AS t(tbl, col) LOOP
      FOR doc IN EXECUTE format('SELECT DISTINCT %I AS id FROM thread_events WHERE id = ANY($1) AND %I IS NOT NULL', c.col, c.col) USING copied LOOP
        EXECUTE format('SELECT "from" = ''approved'' FROM review_events WHERE %I = $1 ORDER BY "at", "id" LIMIT 1', c.col) INTO live USING doc.id;
        live := COALESCE(live, false);
        st := CASE WHEN live THEN 'published' ELSE 'sent' END;
        FOR ev IN EXECUTE format('SELECT kind::text AS kind, source::text AS source, status::text AS status, visibility::text AS visibility FROM thread_events WHERE %I = $1 ORDER BY "at", "id"', c.col) USING doc.id LOOP
          IF ev.kind = 'change' THEN
            IF ev.source = 'removal-request' THEN st := 'removal';
            ELSIF ev.source = 'owner-send' AND st <> 'discussion' THEN st := CASE WHEN live THEN 'edits' ELSE 'sent' END;
            END IF;
          ELSIF ev.kind = 'message' THEN
            IF ev.visibility IS DISTINCT FROM 'public' THEN CONTINUE; END IF;
            IF st IN ('sent', 'edits') THEN st := 'discussion'; END IF;
          ELSIF ev.kind = 'reviewer' THEN CONTINUE;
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

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_thread_events_visibility" AS ENUM('public', 'internal');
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
  	"approved_version" numeric,
  	"ended_at" timestamp(3) with time zone,
  	"ended_event_id" numeric
  );
  
  ALTER TABLE "thread_events" ADD COLUMN "visibility" "enum_thread_events_visibility" DEFAULT 'public';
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
  CREATE INDEX "thread_events_visibility_idx" ON "thread_events" USING btree ("visibility");
  CREATE INDEX "thread_events_reviewer_idx" ON "thread_events" USING btree ("reviewer_id");
  CREATE INDEX "payload_locked_documents_rels_thread_reviewers_id_idx" ON "payload_locked_documents_rels" USING btree ("thread_reviewers_id");
  -- Hand-written: Payload has no CHECK. A reviewer row belongs to exactly one reviewed document.
  ALTER TABLE "thread_reviewers" ADD CONSTRAINT "thread_reviewers_one_document_check" CHECK (num_nonnulls("article_id", "course_id", "publication_id") = 1);`)
  await recopyReviewEvents(db)
}

// The rows `recopyReviewEvents` added stay, with their `thread_status`: they
// are the rows the hook writes, in a table and columns that an earlier
// migration owns, and nothing marks them apart. A second `up` skips them.
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   -- Hand-written: the old enums have no place for these rows, so they go first.
  DELETE FROM "thread_events" WHERE "kind" = 'reviewer' OR "side" = 'reviewer';
  DELETE FROM "notifications" WHERE "kind" IN ('review_assigned', 'initially_approved');
  -- Hand-written: without the column an internal note (or one with no visibility) would read as a message every owner sees.
  DELETE FROM "thread_events" WHERE "visibility" IS DISTINCT FROM 'public';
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
  DROP INDEX "thread_events_visibility_idx";
  DROP INDEX "thread_events_reviewer_idx";
  DROP INDEX "payload_locked_documents_rels_thread_reviewers_id_idx";
  ALTER TABLE "thread_events" DROP COLUMN "visibility";
  ALTER TABLE "thread_events" DROP COLUMN "reviewer_move";
  ALTER TABLE "thread_events" DROP COLUMN "reviewer_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "thread_reviewers_id";
  DROP TYPE "public"."enum_thread_events_visibility";
  DROP TYPE "public"."enum_thread_events_reviewer_move";`)
}
