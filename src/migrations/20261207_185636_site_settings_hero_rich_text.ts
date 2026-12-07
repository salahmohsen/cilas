import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// The hero description turns from plain text into rich text: each non-blank
// line becomes one paragraph; blank text becomes NULL. The hero scene goes.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  UPDATE "site_settings_locales" SET "hero_description" = NULL
    WHERE btrim("hero_description", E' \\t\\r\\n') = '';
  UPDATE "site_settings_locales" AS l SET "hero_description" = (
    SELECT jsonb_build_object('root', jsonb_build_object(
      'type', 'root', 'format', '', 'indent', 0, 'direction', NULL, 'version', 1,
      'children', COALESCE(jsonb_agg(jsonb_build_object(
        'type', 'paragraph', 'format', '', 'indent', 0, 'direction', NULL, 'version', 1, 'textFormat', 0,
        'children', jsonb_build_array(jsonb_build_object(
          'type', 'text', 'text', btrim(line, E' \\t\\r\\n'), 'format', 0, 'detail', 0, 'mode', 'normal', 'style', '', 'version', 1
        ))
      ) ORDER BY n), '[]'::jsonb)
    ))::text
    FROM unnest(string_to_array(replace(l."hero_description", E'\\r', ''), E'\\n')) WITH ORDINALITY AS t(line, n)
    WHERE btrim(line, E' \\t\\r\\n') <> ''
  )
  WHERE l."hero_description" IS NOT NULL;
  ALTER TABLE "site_settings_locales" ALTER COLUMN "hero_description" SET DATA TYPE jsonb USING "hero_description"::jsonb;
  ALTER TABLE "site_settings" DROP COLUMN "hero_scene";
  DROP TYPE IF EXISTS "public"."enum_site_settings_hero_scene";`)
}

// Back to plain text: one line per paragraph, its text nodes joined.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  CREATE TYPE "public"."enum_site_settings_hero_scene" AS ENUM('felucca', 'crowd');
  ALTER TABLE "site_settings_locales" ALTER COLUMN "hero_description" SET DATA TYPE varchar USING "hero_description"::text;
  UPDATE "site_settings_locales" AS l SET "hero_description" = (
    SELECT NULLIF(string_agg(
      (SELECT string_agg(t #>> '{}', '') FROM jsonb_path_query(p, 'strict $.**.text', '{}', true) AS t),
      E'\\n' ORDER BY n
    ), '')
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(l."hero_description"::jsonb -> 'root' -> 'children') = 'array'
        THEN l."hero_description"::jsonb -> 'root' -> 'children' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS c(p, n)
  )
  WHERE l."hero_description" IS NOT NULL;
  ALTER TABLE "site_settings" ADD COLUMN "hero_scene" "enum_site_settings_hero_scene" DEFAULT 'felucca' NOT NULL;`)
}
