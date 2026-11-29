import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "form_submissions_choices" DROP CONSTRAINT "form_submissions_choices_course_id_courses_id_fk";
  
  ALTER TABLE "form_submissions_result_enrollment_outcomes" DROP CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollm_864931d7_fk";
  
  ALTER TABLE "form_submissions" DROP CONSTRAINT "form_submissions_form_id_forms_id_fk";
  
  ALTER TABLE "enrollments" DROP CONSTRAINT "enrollments_person_id_people_id_fk";
  
  ALTER TABLE "enrollments" DROP CONSTRAINT "enrollments_course_id_courses_id_fk";
  
  ALTER TABLE "memberships" DROP CONSTRAINT "memberships_person_id_people_id_fk";
  
  ALTER TABLE "memberships" DROP CONSTRAINT "memberships_programme_id_programmes_id_fk";
  
  ALTER TABLE "cycles" DROP CONSTRAINT "cycles_place_id_places_id_fk";
  
  ALTER TABLE "space_posts" DROP CONSTRAINT "space_posts_space_id_spaces_id_fk";
  
  ALTER TABLE "_space_posts_v" DROP CONSTRAINT "_space_posts_v_version_space_id_spaces_id_fk";
  
  ALTER TABLE "space_comments" DROP CONSTRAINT "space_comments_space_id_spaces_id_fk";
  
  ALTER TABLE "space_comments" DROP CONSTRAINT "space_comments_post_id_space_posts_id_fk";
  
  ALTER TABLE "_space_comments_v" DROP CONSTRAINT "_space_comments_v_version_space_id_spaces_id_fk";
  
  ALTER TABLE "_space_comments_v" DROP CONSTRAINT "_space_comments_v_version_post_id_space_posts_id_fk";
  
  ALTER TABLE "governance" DROP CONSTRAINT "governance_person_id_people_id_fk";
  
  ALTER TABLE "sessions" DROP CONSTRAINT "sessions_course_id_courses_id_fk";
  
  ALTER TABLE "_sessions_v" DROP CONSTRAINT "_sessions_v_version_course_id_courses_id_fk";
  
  ALTER TABLE "notifications" DROP CONSTRAINT "notifications_recipient_id_users_id_fk";
  
  ALTER TABLE "push_subscriptions" DROP CONSTRAINT "push_subscriptions_user_id_users_id_fk";
  
  ALTER TABLE "space_files" DROP CONSTRAINT "space_files_space_id_spaces_id_fk";
  
  ALTER TABLE "space_reactions" DROP CONSTRAINT "space_reactions_space_id_spaces_id_fk";
  
  ALTER TABLE "space_reactions" DROP CONSTRAINT "space_reactions_account_id_users_id_fk";
  
  ALTER TABLE "space_preferences" DROP CONSTRAINT "space_preferences_account_id_users_id_fk";
  
  ALTER TABLE "space_votes" DROP CONSTRAINT "space_votes_space_id_spaces_id_fk";
  
  ALTER TABLE "space_votes" DROP CONSTRAINT "space_votes_account_id_users_id_fk";
  
  ALTER TABLE "space_votes" DROP CONSTRAINT "space_votes_post_id_space_posts_id_fk";
  
  ALTER TABLE "space_rsvps" DROP CONSTRAINT "space_rsvps_space_id_spaces_id_fk";
  
  ALTER TABLE "space_rsvps" DROP CONSTRAINT "space_rsvps_account_id_users_id_fk";
  
  ALTER TABLE "space_rsvps" DROP CONSTRAINT "space_rsvps_post_id_space_posts_id_fk";
  
  ALTER TABLE "payload_mcp_api_keys" DROP CONSTRAINT "payload_mcp_api_keys_user_id_users_id_fk";
  
  ALTER TABLE "space_consents" ALTER COLUMN "account_id" DROP NOT NULL;
  ALTER TABLE "space_consents" ADD COLUMN "person_id" integer;
  ALTER TABLE "form_submissions_choices" ADD CONSTRAINT "form_submissions_choices_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "form_submissions_result_enrollment_outcomes" ADD CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollm_864931d7_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_form_id_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."forms"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_programme_id_programmes_id_fk" FOREIGN KEY ("programme_id") REFERENCES "public"."programmes"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "cycles" ADD CONSTRAINT "cycles_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "space_posts" ADD CONSTRAINT "space_posts_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "_space_posts_v" ADD CONSTRAINT "_space_posts_v_version_space_id_spaces_id_fk" FOREIGN KEY ("version_space_id") REFERENCES "public"."spaces"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "space_comments" ADD CONSTRAINT "space_comments_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "space_comments" ADD CONSTRAINT "space_comments_post_id_space_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."space_posts"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "_space_comments_v" ADD CONSTRAINT "_space_comments_v_version_space_id_spaces_id_fk" FOREIGN KEY ("version_space_id") REFERENCES "public"."spaces"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "_space_comments_v" ADD CONSTRAINT "_space_comments_v_version_post_id_space_posts_id_fk" FOREIGN KEY ("version_post_id") REFERENCES "public"."space_posts"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "governance" ADD CONSTRAINT "governance_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "sessions" ADD CONSTRAINT "sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "_sessions_v" ADD CONSTRAINT "_sessions_v_version_course_id_courses_id_fk" FOREIGN KEY ("version_course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_files" ADD CONSTRAINT "space_files_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE restrict ON UPDATE no action;
  ALTER TABLE "space_reactions" ADD CONSTRAINT "space_reactions_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_reactions" ADD CONSTRAINT "space_reactions_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_consents" ADD CONSTRAINT "space_consents_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_preferences" ADD CONSTRAINT "space_preferences_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_votes" ADD CONSTRAINT "space_votes_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_votes" ADD CONSTRAINT "space_votes_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_votes" ADD CONSTRAINT "space_votes_post_id_space_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."space_posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_rsvps" ADD CONSTRAINT "space_rsvps_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_rsvps" ADD CONSTRAINT "space_rsvps_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_rsvps" ADD CONSTRAINT "space_rsvps_post_id_space_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."space_posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_mcp_api_keys" ADD CONSTRAINT "payload_mcp_api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "space_consents_person_idx" ON "space_consents" USING btree ("person_id");
  UPDATE "space_consents" SET "person_id" = "users"."person_id" FROM "users" WHERE "users"."id" = "space_consents"."account_id";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "form_submissions_choices" DROP CONSTRAINT "form_submissions_choices_course_id_courses_id_fk";
  
  ALTER TABLE "form_submissions_result_enrollment_outcomes" DROP CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollm_864931d7_fk";
  
  ALTER TABLE "form_submissions" DROP CONSTRAINT "form_submissions_form_id_forms_id_fk";
  
  ALTER TABLE "enrollments" DROP CONSTRAINT "enrollments_person_id_people_id_fk";
  
  ALTER TABLE "enrollments" DROP CONSTRAINT "enrollments_course_id_courses_id_fk";
  
  ALTER TABLE "memberships" DROP CONSTRAINT "memberships_person_id_people_id_fk";
  
  ALTER TABLE "memberships" DROP CONSTRAINT "memberships_programme_id_programmes_id_fk";
  
  ALTER TABLE "cycles" DROP CONSTRAINT "cycles_place_id_places_id_fk";
  
  ALTER TABLE "space_posts" DROP CONSTRAINT "space_posts_space_id_spaces_id_fk";
  
  ALTER TABLE "_space_posts_v" DROP CONSTRAINT "_space_posts_v_version_space_id_spaces_id_fk";
  
  ALTER TABLE "space_comments" DROP CONSTRAINT "space_comments_space_id_spaces_id_fk";
  
  ALTER TABLE "space_comments" DROP CONSTRAINT "space_comments_post_id_space_posts_id_fk";
  
  ALTER TABLE "_space_comments_v" DROP CONSTRAINT "_space_comments_v_version_space_id_spaces_id_fk";
  
  ALTER TABLE "_space_comments_v" DROP CONSTRAINT "_space_comments_v_version_post_id_space_posts_id_fk";
  
  ALTER TABLE "governance" DROP CONSTRAINT "governance_person_id_people_id_fk";
  
  ALTER TABLE "sessions" DROP CONSTRAINT "sessions_course_id_courses_id_fk";
  
  ALTER TABLE "_sessions_v" DROP CONSTRAINT "_sessions_v_version_course_id_courses_id_fk";
  
  ALTER TABLE "notifications" DROP CONSTRAINT "notifications_recipient_id_users_id_fk";
  
  ALTER TABLE "push_subscriptions" DROP CONSTRAINT "push_subscriptions_user_id_users_id_fk";
  
  ALTER TABLE "space_files" DROP CONSTRAINT "space_files_space_id_spaces_id_fk";
  
  ALTER TABLE "space_reactions" DROP CONSTRAINT "space_reactions_space_id_spaces_id_fk";
  
  ALTER TABLE "space_reactions" DROP CONSTRAINT "space_reactions_account_id_users_id_fk";
  
  ALTER TABLE "space_consents" DROP CONSTRAINT "space_consents_person_id_people_id_fk";
  
  ALTER TABLE "space_preferences" DROP CONSTRAINT "space_preferences_account_id_users_id_fk";
  
  ALTER TABLE "space_votes" DROP CONSTRAINT "space_votes_space_id_spaces_id_fk";
  
  ALTER TABLE "space_votes" DROP CONSTRAINT "space_votes_account_id_users_id_fk";
  
  ALTER TABLE "space_votes" DROP CONSTRAINT "space_votes_post_id_space_posts_id_fk";
  
  ALTER TABLE "space_rsvps" DROP CONSTRAINT "space_rsvps_space_id_spaces_id_fk";
  
  ALTER TABLE "space_rsvps" DROP CONSTRAINT "space_rsvps_account_id_users_id_fk";
  
  ALTER TABLE "space_rsvps" DROP CONSTRAINT "space_rsvps_post_id_space_posts_id_fk";
  
  ALTER TABLE "payload_mcp_api_keys" DROP CONSTRAINT "payload_mcp_api_keys_user_id_users_id_fk";
  
  DROP INDEX "space_consents_person_idx";
  ALTER TABLE "space_consents" ALTER COLUMN "account_id" SET NOT NULL;
  ALTER TABLE "form_submissions_choices" ADD CONSTRAINT "form_submissions_choices_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "form_submissions_result_enrollment_outcomes" ADD CONSTRAINT "form_submissions_result_enrollment_outcomes_enrollm_864931d7_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_form_id_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."forms"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "memberships" ADD CONSTRAINT "memberships_programme_id_programmes_id_fk" FOREIGN KEY ("programme_id") REFERENCES "public"."programmes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cycles" ADD CONSTRAINT "cycles_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_posts" ADD CONSTRAINT "space_posts_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_space_posts_v" ADD CONSTRAINT "_space_posts_v_version_space_id_spaces_id_fk" FOREIGN KEY ("version_space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_comments" ADD CONSTRAINT "space_comments_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_comments" ADD CONSTRAINT "space_comments_post_id_space_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."space_posts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_space_comments_v" ADD CONSTRAINT "_space_comments_v_version_space_id_spaces_id_fk" FOREIGN KEY ("version_space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_space_comments_v" ADD CONSTRAINT "_space_comments_v_version_post_id_space_posts_id_fk" FOREIGN KEY ("version_post_id") REFERENCES "public"."space_posts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "governance" ADD CONSTRAINT "governance_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "sessions" ADD CONSTRAINT "sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_sessions_v" ADD CONSTRAINT "_sessions_v_version_course_id_courses_id_fk" FOREIGN KEY ("version_course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "space_files" ADD CONSTRAINT "space_files_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_reactions" ADD CONSTRAINT "space_reactions_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_reactions" ADD CONSTRAINT "space_reactions_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_preferences" ADD CONSTRAINT "space_preferences_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_votes" ADD CONSTRAINT "space_votes_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_votes" ADD CONSTRAINT "space_votes_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_votes" ADD CONSTRAINT "space_votes_post_id_space_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."space_posts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_rsvps" ADD CONSTRAINT "space_rsvps_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_rsvps" ADD CONSTRAINT "space_rsvps_account_id_users_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_rsvps" ADD CONSTRAINT "space_rsvps_post_id_space_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."space_posts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_mcp_api_keys" ADD CONSTRAINT "payload_mcp_api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "space_consents" DROP COLUMN "person_id";`)
}
