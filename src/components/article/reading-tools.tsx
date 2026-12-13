'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react'

import { Accordion } from '@/components/arc/accordion/accordion'
import { CourseToc } from '@/components/course/course-toc'
import type { Section } from '@/lib/article-body'

/** A thin bar across the top of the viewport that fills as the essay is read. */
export function ReadingProgress({ target }: { target: string }) {
  const t = useTranslations('Article')
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const el = document.getElementById(target)
    if (!el) return
    const update = () => {
      const { top, height } = el.getBoundingClientRect()
      const total = height - window.innerHeight
      setProgress(total <= 0 ? 1 : Math.min(1, Math.max(0, -top / total)))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [target])
  return (
    <div
      aria-label={t('progress')}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(progress * 100)}
      className="fixed inset-x-0 top-0 z-50 h-0.5"
      role="progressbar"
    >
      <div
        className="h-full origin-left bg-foreground transition-transform duration-150 ease-out rtl:origin-right"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  )
}

/**
 * "On this page" for rich text (an essay, a form's messages): the course
 * page's list (CourseToc). The rich text renders plain headings, so the
 * elements that `headings` selects inside `container` first get the section
 * ids, in order, in a layout effect, before the list looks them up.
 */
export function ArticleToc({
  container,
  heading,
  sections,
  headings,
}: {
  container: string
  heading: string
  sections: Section[]
  /** The CSS selector of the section headings, one per section, in order. */
  headings: string
}) {
  useLayoutEffect(() => {
    document
      .getElementById(container)
      ?.querySelectorAll(headings)
      .forEach((h, i) => {
        if (sections[i]) h.id = sections[i].id
      })
  }, [container, sections, headings])
  return (
    <CourseToc
      heading={heading}
      sections={sections.map(({ id, title }) => ({ id, label: title }))}
    />
  )
}

const SIZES = [0.92, 1, 1.1, 1.22] as const
const SIZE_KEY = 'cilas-text-size'
const SIZE_EVENT = 'cilas-text-size'

/** The saved size step, read from this browser (the default on the server). */
const readStep = (): number => {
  try {
    const saved = Number(localStorage.getItem(SIZE_KEY) ?? 1)
    return saved >= 0 && saved < SIZES.length ? saved : 1
  } catch {
    return 1 // Storage blocked: the default size.
  }
}
const subscribeStep = (onChange: () => void) => {
  window.addEventListener(SIZE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(SIZE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** A− | A+ for the essay text, remembered in this browser. */
export function TextSize({ target }: { target: string }) {
  const t = useTranslations('Article')
  const step = useSyncExternalStore(subscribeStep, readStep, () => 1)
  const setStep = (update: (s: number) => number) => {
    try {
      localStorage.setItem(SIZE_KEY, String(update(step)))
    } catch {
      // Storage blocked: the size will not be remembered.
    }
    window.dispatchEvent(new Event(SIZE_EVENT))
  }
  useEffect(() => {
    document.getElementById(target)?.style.setProperty('--reading-scale', String(SIZES[step]))
  }, [step, target])
  return (
    <div aria-label={t('textSize')} className="pub-article-size" role="group">
      <button
        aria-label={t('smaller')}
        className="text-xs"
        disabled={step === 0}
        onClick={() => setStep((s) => s - 1)}
        type="button"
      >
        <bdi dir="ltr">A−</bdi>
      </button>
      <button
        aria-label={t('larger')}
        className="text-base"
        disabled={step === SIZES.length - 1}
        onClick={() => setStep((s) => s + 1)}
        type="button"
      >
        <bdi dir="ltr">A+</bdi>
      </button>
    </div>
  )
}

/** The essay's notes, folded so the text ends cleanly. */
export function ArticleNotes({ title, children }: { title: string; children: ReactNode }) {
  return <Accordion defaultOpen={-1} items={[{ title, content: children }]} />
}
