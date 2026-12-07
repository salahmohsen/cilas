import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Courses lose the epigraph: where a course (or a version of it) has no
// subtitle, its epigraph becomes the subtitle. Articles and events gain one.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  UPDATE "courses_locales" SET "subtitle" = btrim("epigraph")
    WHERE btrim(coalesce("epigraph", '')) <> '' AND btrim(coalesce("subtitle", '')) = '';
  UPDATE "_courses_v_locales" SET "version_subtitle" = btrim("version_epigraph")
    WHERE btrim(coalesce("version_epigraph", '')) <> '' AND btrim(coalesce("version_subtitle", '')) = '';
  ALTER TABLE "articles_locales" ADD COLUMN "subtitle" varchar;
  ALTER TABLE "_articles_v_locales" ADD COLUMN "version_subtitle" varchar;
  ALTER TABLE "events_locales" ADD COLUMN "subtitle" varchar;
  ALTER TABLE "_events_v_locales" ADD COLUMN "version_subtitle" varchar;
  ALTER TABLE "courses_locales" DROP COLUMN "epigraph";
  ALTER TABLE "_courses_v_locales" DROP COLUMN "version_epigraph";`)
}

// The columns come back empty: a moved subtitle cannot be told from a written one.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "courses_locales" ADD COLUMN "epigraph" varchar;
  ALTER TABLE "_courses_v_locales" ADD COLUMN "version_epigraph" varchar;
  ALTER TABLE "articles_locales" DROP COLUMN "subtitle";
  ALTER TABLE "_articles_v_locales" DROP COLUMN "version_subtitle";
  ALTER TABLE "events_locales" DROP COLUMN "subtitle";
  ALTER TABLE "_events_v_locales" DROP COLUMN "version_subtitle";`)
}
