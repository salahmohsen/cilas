import type { ComponentProps } from 'react'

import type { Applicant } from '@/forms/applicants'

import type { PayloadForm } from './payload-form'

/**
 * A saved application as the public form: its answers filled in, every control read-only.
 * The courses are the ones the viewer was given.
 */
export const reviewOf = (a: Applicant) =>
  ({
    form: { id: a.formId, fields: a.fields },
    application: a.choices.length
      ? {
          selectable: true,
          courses: a.choices.map((c) => ({
            id: c.course,
            title: c.title,
            cover: c.cover,
            questions: c.fields ?? [],
            contribution: c.contribution,
          })),
        }
      : undefined,
    review: {
      answers: a.answers,
      choices: a.choices.map((c) => ({
        course: c.course,
        amount: 'amount' in c ? c.amount : null,
        need_reduction: 'need_reduction' in c ? c.need_reduction : null,
        answers: c.answers,
      })),
    },
  }) satisfies Pick<ComponentProps<typeof PayloadForm>, 'form' | 'application' | 'review'>
