import { revalidatePath } from 'next/cache'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import type { Field, GlobalConfig } from 'payload'

import { PEOPLE_PAGES } from '@/lib/people-pages'
import { isAdmin } from '@/access'
import { SOCIAL_PLATFORMS } from '@/fields/social'
import { optionalSiteLink } from '@/fields/validators'
import { questionDescriptionFeatures } from '@/lexical/question-description-features'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  access: { read: isAdmin, update: isAdmin },
  hooks: {
    // WARNING: keep the root path. `/en` matches no layout tag, and the sitemap sits outside `/(frontend)/[locale]`.
    afterChange: [
      ({ doc }) => {
        try {
          revalidatePath('/', 'layout')
        } catch {
          // Seed and import scripts have no Next cache, and this call throws there.
        }
        return doc
      },
    ],
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Contact',
          fields: [
            {
              label: 'Contact',
              type: 'group',
              fields: [
                {
                  name: 'contact_emails',
                  type: 'group',
                  fields: [
                    { name: 'admissions', type: 'text' },
                    { name: 'info', type: 'text' },
                  ],
                },
                {
                  name: 'social_links',
                  type: 'array',
                  fields: [
                    {
                      name: 'platform',
                      type: 'select',
                      options: SOCIAL_PLATFORMS.map((s) => ({
                        label: s,
                        value: s,
                      })),
                    },
                    { name: 'url', type: 'text' },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'People pages',
          fields: [
            {
              name: 'people_pages',
              label: 'People pages',
              type: 'group',
              admin: {
                description:
                  'Turn a page off to take it off the site: its address shows not found, and the header, footer and sitemap leave it out. With one page on, the header shows it in place of People. With none on, People leaves the header.',
              },
              fields: PEOPLE_PAGES.map(({ key, label }): Field => ({
                name: key,
                label,
                type: 'checkbox',
                defaultValue: true,
              })),
            },
          ],
        },
        {
          label: 'Website content',
          fields: [
            {
              name: 'hero',
              label: 'Home hero',
              type: 'group',
              fields: [
                {
                  name: 'description',
                  type: 'richText',
                  editor: lexicalEditor({ features: questionDescriptionFeatures }),
                  localized: true,
                  admin: {
                    description:
                      'Shown below the headline on the home page. Leave blank to use the default text for this language.',
                  },
                },
              ],
            },
            {
              name: 'announcements',
              label: 'Announcement bar',
              type: 'array',
              labels: { singular: 'Announcement', plural: 'Announcements' },
              admin: {
                description:
                  'Shown in the bar above every page, in this order, before the open registration deadlines. A visitor who closes the bar sees it again when this list changes.',
              },
              fields: [
                { name: 'message', type: 'text', localized: true, required: true },
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'link',
                      type: 'text',
                      validate: optionalSiteLink,
                      admin: {
                        description:
                          'Optional. A page on this site without the language, such as /courses, or a full URL starting with https://.',
                      },
                    },
                    {
                      name: 'link_label',
                      label: 'Link text',
                      type: 'text',
                      localized: true,
                      admin: {
                        condition: (_, sibling) => Boolean((sibling as { link?: unknown }).link),
                        description: 'Leave blank to show "Details".',
                      },
                    },
                  ],
                },
              ],
            },
            {
              name: 'faq',
              label: 'FAQ',
              type: 'array',
              labels: { singular: 'Question', plural: 'Questions' },
              admin: { description: 'Shown on the home page, in this order.' },
              fields: [
                { name: 'question', type: 'text', localized: true, required: true },
                { name: 'answer', type: 'textarea', localized: true, required: true },
              ],
            },
          ],
        },
        {
          label: 'Pigeon Tower rollout',
          fields: [
            {
              // ADR 0009: spaces ship behind this switch; Off is the launch default.
              label: 'Pigeon Tower',
              type: 'group',
              fields: [
                {
                  name: 'spaces_mode',
                  type: 'select',
                  required: true,
                  defaultValue: 'off',
                  options: [
                    { label: 'Off', value: 'off' },
                    { label: 'Trial', value: 'trial' },
                    { label: 'On', value: 'on' },
                  ],
                  admin: {
                    description:
                      'Off: space pages return not found and writes are refused; data stays. Trial: only the chosen courses, plus the community and cohort checkboxes. On: every space.',
                  },
                },
                {
                  name: 'spaces_trial_courses',
                  type: 'relationship',
                  relationTo: 'courses',
                  hasMany: true,
                  admin: {
                    condition: (data) =>
                      (data as { spaces_mode?: unknown }).spaces_mode === 'trial',
                    description: 'In Trial, only these courses have a space.',
                  },
                },
                {
                  name: 'spaces_trial_community',
                  label: 'Community space',
                  type: 'checkbox',
                  defaultValue: false,
                  admin: {
                    condition: (data) =>
                      (data as { spaces_mode?: unknown }).spaces_mode === 'trial',
                  },
                },
                {
                  name: 'spaces_trial_cohorts',
                  label: 'Cohort spaces',
                  type: 'relationship',
                  relationTo: 'programmes',
                  hasMany: true,
                  admin: {
                    condition: (data) =>
                      (data as { spaces_mode?: unknown }).spaces_mode === 'trial',
                    description: 'In Trial, only these programmes have a cohort space.',
                  },
                },
                {
                  name: 'ai_buttons',
                  label: 'Show the Study with AI buttons',
                  type: 'checkbox',
                  defaultValue: true,
                  admin: {
                    description: 'Off hides them on every page of the site, in spaces too.',
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  ],
}
