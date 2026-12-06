import { DEFAULT_DIGEST } from '@/lib/space-email-prefs'

/**
 * When a first step is done from what the account already has, so a member
 * who set things up before the checklist existed does not see it again. The
 * saved tick (the visit row's flag) still counts. Each rule is written here
 * once; the Spaces page reads them, nothing else decides.
 */

/**
 * "Check your name and photo": a name, and a photo the member uploaded. A
 * person has no stored default photo. Without one the page draws a generated
 * avatar from the person's id, so any photo here is a real upload, by the
 * member, an admin or an import. An account with no person has nothing to check.
 */
export const profileStepDone = (
  person: { name: string; photo: string | null } | null,
  flagged = false,
): boolean => flagged || Boolean(person && person.name.trim() !== '' && person.photo)

/**
 * "Choose your email digest": a value other than the default, or a row the
 * member saved. Every account gets the weekly default, and a row also appears
 * without a choice (the first digest sent, the unsubscribe link), so a row
 * alone proves nothing. A daily or off value can only be a choice. A weekly
 * one is a choice when the row carries the language the member saved it in:
 * the checklist, the rail form and Settings write it, the digest sender and
 * the unsubscribe link never do. A save of the stop switch alone also writes
 * it, so that counts too. The saved tick (the visit row's flag) counts as well.
 */
export const digestStepDone = (
  preference: { digest: 'daily' | 'weekly' | 'off' | null; saved: boolean },
  flagged = false,
): boolean =>
  flagged || preference.saved || (preference.digest != null && preference.digest !== DEFAULT_DIGEST)
