'use client'

import { Button, Drawer, Popup, PopupList, toast, useModal, useDrawerSlug } from '@payloadcms/ui'
import { NextIntlClientProvider } from 'next-intl'
import { useRef, useState, type ReactNode } from 'react'

import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { ScheduleActionsProvider } from '@/components/space/schedule-actions'
import { SAMPLE_INBOX_PATH } from '@/lib/session-review-paths'

import {
  calendarAdminText,
  type AdminLanguage,
  type CalendarEditorMessages,
} from '../calendar-admin-text'
import { CourseCalendar } from '../course-calendar'
import { HeldChangeNotice, type HeldChange } from './held-change-notice'
import { HeldDeleteDialog, HeldDeleteItem } from './held-delete-item'
import { HeldListNotice } from './held-list-notice'
import { sampleSchedule, type SampleState } from './sample-schedule'
import { SendForReviewButton } from './send-for-review-button'
import styles from './session-review.module.css'

/** The words of the preview page itself, which no product screen shows. */
const PAGE = {
  en: {
    sample: 'Preview on sample data. Nothing is saved.',
    inbox: 'Open the Inbox screen',
    calendar: 'Course calendar',
    edit: 'Session edit view',
    drawer: 'New session from the course’s Sessions list',
    list: 'Sessions list',
    refused: 'Refused actions',
    refusedButton: 'Try a bulk delete',
    create: 'Create new session',
    viewer: 'Shown to',
    states: { finished: 'Fellow, nothing waits', waiting: 'Fellow, waiting', admin: 'Admin' },
    deleteWaits: 'Fellow, delete waits',
    actions: 'Session menu',
    save: 'Save',
    fields: [
      ['Title', 'Translating the humanities'],
      ['Meeting', 'Tue 27 Oct 2026, 18:00 to 20:00'],
      ['Delivery', 'Online'],
    ],
    course: 'Translation Lab',
    sessions: ['Reading drafts together', 'The translator’s note'],
  },
  ar: {
    sample: 'معاينة ببيانات تجريبية. لا يُحفظ شيء.',
    inbox: 'افتح شاشة الوارد',
    calendar: 'تقويم المساق',
    edit: 'صفحة تعديل الجلسة',
    drawer: 'جلسة جديدة من قائمة جلسات المساق',
    list: 'قائمة الجلسات',
    refused: 'إجراءات مرفوضة',
    refusedButton: 'جرّب الحذف الجماعي',
    create: 'أنشئ جلسة جديدة',
    viewer: 'كما يراها',
    states: { finished: 'زميل، لا شيء ينتظر', waiting: 'زميل، تغيير ينتظر', admin: 'مشرف' },
    deleteWaits: 'زميل، حذف ينتظر',
    actions: 'قائمة الجلسة',
    save: 'حفظ',
    fields: [
      ['العنوان', 'ترجمة العلوم الإنسانية'],
      ['اللقاء', 'الثلاثاء ٢٧ أكتوبر ٢٠٢٦، من ١٨:٠٠ إلى ٢٠:٠٠'],
      ['طريقة اللقاء', 'عبر الإنترنت'],
    ],
    course: 'مختبر الترجمة',
    sessions: ['نقرأ المسودات معًا', 'حاشية المترجم'],
  },
}

type Text = ReturnType<typeof calendarAdminText>['t']

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2 className={styles.heading}>{title}</h2>
      {children}
    </section>
  )
}

function CalendarSample({
  state,
  language,
  messages,
}: {
  state: SampleState
  language: AdminLanguage
  messages: CalendarEditorMessages
}) {
  const [sample] = useState(() =>
    sampleSchedule(state, `/${language}${SAMPLE_INBOX_PATH}?item=sessions:1`),
  )
  return (
    <ScheduleActionsProvider actions={sample.actions}>
      <CourseCalendar
        courseId="sample"
        language={language}
        messages={messages}
        withdraw={state === 'admin' ? undefined : sample.withdraw}
      />
    </ScheduleActionsProvider>
  )
}

type EditState = 'finished' | 'waiting' | 'delete' | 'admin'

function EditViewSample({ t, language }: { t: Text; language: AdminLanguage }) {
  const page = PAGE[language]
  const [state, setState] = useState<EditState>('finished')
  const [asking, setAsking] = useState(false)
  const bar = useRef<HTMLDivElement>(null)
  const change: HeldChange =
    state === 'waiting' || state === 'delete'
      ? {
          state,
          onWithdraw: () => {
            setState('finished')
            toast.success(t('review.withdrawn'))
          },
        }
      : state === 'admin'
        ? { state, href: `/${language}${SAMPLE_INBOX_PATH}?item=sessions:1` }
        : { state }
  const message = {
    finished: 'review.sessionFinished',
    waiting: 'review.sessionWaiting',
    delete: 'review.sessionDeleteWaiting',
    admin: 'review.sessionAdmin',
  } as const
  const title = page.fields[0]![1]!
  return (
    <Section title={page.edit}>
      <SegmentedControl
        label={page.viewer}
        value={state}
        onValueChange={(value) => setState(value as EditState)}
        options={[
          { value: 'finished', label: page.states.finished },
          { value: 'waiting', label: page.states.waiting },
          { value: 'delete', label: page.deleteWaits },
          { value: 'admin', label: page.states.admin },
        ]}
      />
      <div className={styles.document}>
        <div ref={bar} className={styles.documentBar}>
          <h3 className={styles.documentTitle}>{title}</h3>
          {state === 'admin' ? (
            <Button buttonStyle="primary" margin={false} type="button">
              {page.save}
            </Button>
          ) : (
            <>
              <SendForReviewButton
                label={t('review.send')}
                onClick={() => {
                  setState('waiting')
                  toast.success(t('review.sendSession'))
                }}
              />
              <Popup
                button={
                  <>
                    <span className={styles.dots} aria-hidden="true" />
                    <span className={styles.srOnly}>{page.actions}</span>
                  </>
                }
                buttonType="custom"
                buttonClassName={styles.menuButton}
                horizontalAlign="right"
                render={({ close }) => (
                  <PopupList.ButtonGroup>
                    <HeldDeleteItem
                      label={t('review.delete')}
                      onAsk={() => {
                        close()
                        setAsking(true)
                      }}
                    />
                  </PopupList.ButtonGroup>
                )}
              />
            </>
          )}
        </div>
        <HeldChangeNotice
          change={change}
          text={{
            message: t(message[state]),
            openRequest: t('review.openRequest'),
          }}
        />
        <dl className={styles.fields}>
          {page.fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd dir="auto">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {asking ? (
        <HeldDeleteDialog
          text={{
            title: t('review.deleteTitle', { title }),
            body: t('review.deleteBody'),
            confirm: t('review.deleteConfirm'),
            cancel: t('review.cancel'),
          }}
          onConfirm={() => {
            setState('delete')
            toast.success(t('review.sendSession'))
          }}
          onClose={() => {
            setAsking(false)
            // The menu item that asked is gone, so focus goes back to the menu.
            requestAnimationFrame(() =>
              bar.current?.querySelector<HTMLElement>(`.${styles.menuButton}`)?.focus(),
            )
          }}
        />
      ) : null}
    </Section>
  )
}

/** A new session cannot open by id until approved: the drawer closes and the toast says why. */
function DrawerSample({ t, language }: { t: Text; language: AdminLanguage }) {
  const page = PAGE[language]
  const slug = useDrawerSlug('sample-session')
  const { openModal, closeModal } = useModal()
  return (
    <Section title={page.drawer}>
      <div>
        <Button
          buttonStyle="secondary"
          margin={false}
          onClick={() => openModal(slug)}
          type="button"
        >
          {page.create}
        </Button>
      </div>
      <Drawer slug={slug} title={page.create}>
        {/* The drawer renders outside the view, so it takes Arc's tokens itself. */}
        <div className={`arc-scope ${styles.document}`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <dl className={styles.fields}>
            {page.fields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="auto">{value}</dd>
              </div>
            ))}
          </dl>
          <div>
            <SendForReviewButton
              label={t('review.send')}
              onClick={() => {
                closeModal(slug)
                toast.success(t('review.sent'))
              }}
            />
          </div>
        </div>
      </Drawer>
    </Section>
  )
}

/**
 * Every dashboard screen of a finished course's session changes, on sample
 * data (plan PR S1). Each part is the one S3 connects to the real form.
 */
export function PreviewGallery({
  language,
  messages,
}: {
  language: AdminLanguage
  messages: CalendarEditorMessages
}) {
  const page = PAGE[language]
  const { t } = calendarAdminText(language, messages)
  const [state, setState] = useState<SampleState>('waiting')
  return (
    <div className={styles.gallery}>
      <p>
        {page.sample} <a href={`/${language}${SAMPLE_INBOX_PATH}`}>{page.inbox}</a>
      </p>

      <Section title={page.calendar}>
        <SegmentedControl
          label={page.viewer}
          value={state}
          onValueChange={(value) => setState(value as SampleState)}
          options={(['finished', 'waiting', 'admin'] as const).map((value) => ({
            value,
            label: page.states[value],
          }))}
        />
        <CalendarSample key={state} state={state} language={language} messages={messages} />
      </Section>

      <NextIntlClientProvider locale={language} messages={messages} timeZone="Africa/Cairo">
        <EditViewSample t={t} language={language} />
      </NextIntlClientProvider>
      <DrawerSample t={t} language={language} />

      <Section title={page.list}>
        <HeldListNotice
          openCalendar={t('review.openCalendar')}
          courses={[
            {
              key: 'sample',
              message: t('review.listNotice', { n: 3, course: page.course }),
              href: '#',
            },
          ]}
        />
        <ul className={styles.rows}>
          {page.sessions.map((session) => (
            <li key={session}>{session}</li>
          ))}
        </ul>
      </Section>

      <Section title={page.refused}>
        <div>
          <Button
            buttonStyle="secondary"
            margin={false}
            onClick={() => toast.error(t('review.refused'))}
            type="button"
          >
            {page.refusedButton}
          </Button>
        </div>
      </Section>
    </div>
  )
}
