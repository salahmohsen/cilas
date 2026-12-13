import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "site_settings_announcements" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"link" varchar
  );
  
  CREATE TABLE "site_settings_announcements_locales" (
  	"message" varchar NOT NULL,
  	"link_label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  ALTER TABLE "site_settings_announcements" ADD CONSTRAINT "site_settings_announcements_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_announcements_locales" ADD CONSTRAINT "site_settings_announcements_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings_announcements"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "site_settings_announcements_order_idx" ON "site_settings_announcements" USING btree ("_order");
  CREATE INDEX "site_settings_announcements_parent_id_idx" ON "site_settings_announcements" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "site_settings_announcements_locales_locale_parent_id_unique" ON "site_settings_announcements_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "site_settings_announcements_locales_parent_id_idx" ON "site_settings_announcements_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "site_settings_announcements" CASCADE;
  DROP TABLE "site_settings_announcements_locales" CASCADE;`)
}
