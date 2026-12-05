import type { ComponentProps } from 'react'

import type { Applicant } from '@/forms/applicants'

import type { PayloadForm } from './payload-form'

type Choice = Applicant['choices'][number]

/** The course's amounts, plus the saved one when the course no longer offers it. */
const contributionOf = ({ contribution, amount }: Choice) =>
  amount == null || contribution?.options?.some((o) => o.amount === amount)
    ? contribution
    : { ...contribution, options: [...(contribution?.options ?? []), { amount }] }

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
            contribution: contributionOf(c),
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
