import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_applicant_comment_reactions_reaction" AS ENUM('agree', 'thank_you', 'celebrate', 'insightful', 'same_question', 'rocket');
  CREATE TABLE "applicant_comment_reactions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"comment_id" integer NOT NULL,
  	"account_id" integer NOT NULL,
  	"reaction" "enum_applicant_comment_reactions_reaction" NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "applicant_comment_reactions_id" integer;
  ALTER TABLE "applicant_comment_reactions" ADD CONSTRAINT "applicant_comment_reactions_comment_id_applicant_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."applicant_comments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "applicant_comment_reactions" ADD CONSTRAINT "applicant_comment_reactions_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "applicant_comment_reactions_comment_idx" ON "applicant_comment_reactions" USING btree ("comment_id");
  CREATE INDEX "applicant_comment_reactions_account_idx" ON "applicant_comment_reactions" USING btree ("account_id");
  CREATE INDEX "applicant_comment_reactions_updated_at_idx" ON "applicant_comment_reactions" USING btree ("updated_at");
  CREATE INDEX "applicant_comment_reactions_created_at_idx" ON "applicant_comment_reactions" USING btree ("created_at");
  CREATE UNIQUE INDEX "comment_account_reaction_idx" ON "applicant_comment_reactions" USING btree ("comment_id","account_id","reaction");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_applicant_comment_reactions_fk" FOREIGN KEY ("applicant_comment_reactions_id") REFERENCES "public"."applicant_comment_reactions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_applicant_comment_reaction_idx" ON "payload_locked_documents_rels" USING btree ("applicant_comment_reactions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "applicant_comment_reactions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "applicant_comment_reactions" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_applicant_comment_reactions_fk";
  
  DROP INDEX IF EXISTS "payload_locked_documents_rels_applicant_comment_reaction_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "applicant_comment_reactions_id";
  DROP TYPE "public"."enum_applicant_comment_reactions_reaction";`)
}
