import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Forms gain a description, shown under the apply page's title. The Bridge
// forms (every year's and the template) take the note the Bridge apply page
// used to hard-code, in both languages.
const NOTE = {
  en: "Please don’t feel discouraged to apply if your English is not ‘proficient’. We welcome all ‘English-es’ and embrace bi-linguality in our discussions. However, we ask you to fill in the form in English as many of the assigned readings at CILAS are in English.",
  ar: "ورجاء لا تشعروا بالإحباط والخوف من التقديم إذا كانت انجليزيتكم ليست طلقة، نحن نرحب بالجميع وبكل مستوياتهم في اللغة، كما أننا نتبنى ثنائية اللغة في المناقشات، ولكن مع ذلك نود لو تملئوا استمارة التقديم بالإنجليزية حيث أن معظم القراءات في سيلاس تكون باللغة الإنجليزية.",
}

const paragraph = (text: string, direction: 'ltr' | 'rtl') =>
  JSON.stringify({
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction,
      children: [
        {
          type: 'paragraph',
          format: '',
          indent: 0,
          version: 1,
          direction,
          textFormat: 0,
          textStyle: '',
          children: [
            { type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 },
          ],
        },
      ],
    },
  })

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "forms_locales" ADD COLUMN "description" jsonb;`)
  for (const [locale, direction] of [
    ['en', 'ltr'],
    ['ar', 'rtl'],
  ] as const) {
    await db.execute(sql`
    INSERT INTO "forms_locales" ("_locale", "_parent_id", "description")
    SELECT ${locale}::"_locales", "id", ${paragraph(NOTE[locale], direction)}::jsonb
      FROM "forms"
      WHERE "id" IN (
        SELECT "registration_form_id" FROM "programmes" WHERE "registration_form_id" IS NOT NULL
        UNION SELECT "bridge_template_id" FROM "registration_defaults" WHERE "bridge_template_id" IS NOT NULL
      )
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE SET "description" = EXCLUDED."description";`)
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "forms_locales" DROP COLUMN "description";`)
}
