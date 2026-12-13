/** Field validators. Each returns true or a message for the editor. */

export const httpUrl = (value: unknown): true | string =>
  typeof value === 'string' && /^https?:\/\/\S+$/.test(value)
    ? true
    : 'Enter a full URL starting with https:// or http://'

export const optionalHttpUrl = (value: unknown): true | string => (value ? httpUrl(value) : true)

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export const TIME_OF_DAY = 'Use 24-hour HH:MM in Cairo time, e.g. 19:00'
export const END_AFTER_START = 'End time must be after the start time.'

export const timeOfDay = (value: unknown): true | string =>
  typeof value === 'string' && TIME.test(value) ? true : TIME_OF_DAY

// Zero-padded HH:MM strings sort the same way as the times they name.
export const endAfterStart = (end: unknown, start: unknown): true | string =>
  typeof end !== 'string' || typeof start !== 'string' || !TIME.test(start) || end > start
    ? true
    : END_AFTER_START

export const notBelow = (value: unknown, floor: unknown, name: string): true | string =>
  typeof value !== 'number' || typeof floor !== 'number' || value >= floor
    ? true
    : `Must not be below ${name}.`

const SITE_PATH = /^\/(?!\/)\S*$/
const LOCALE_PATH = /^\/(en|ar)([/?#]|$)/

/** A page on this site written without its language (`/courses`), or a full URL. */
export const optionalSiteLink = (value: unknown): true | string => {
  if (!value) return true
  if (typeof value !== 'string') return 'Enter a link.'
  if (LOCALE_PATH.test(value)) return 'Leave out the language: write /courses, not /en/courses.'
  return SITE_PATH.test(value) ? true : httpUrl(value)
}
