import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "form_submissions_result_enrollment_outcomes" DROP CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollment_id_enrollments_id_fk";
  
  ALTER TABLE "form_submissions_result_enrollment_outcomes" ADD CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollm_864931d7_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE set null ON UPDATE no action;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "form_submissions_result_enrollment_outcomes" DROP CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollm_864931d7_fk";
  
  ALTER TABLE "form_submissions_result_enrollment_outcomes" ADD CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE set null ON UPDATE no action;`)
}
