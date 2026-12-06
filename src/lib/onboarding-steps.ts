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
 * avatar from the person's id, so any photo here is an upload. An account with
 * no person has nothing to check.
 */
export const profileStepDone = (
  person: { name: string; photo: string | null } | null,
  flagged = false,
): boolean => flagged || Boolean(person && person.name.trim() !== '' && person.photo)

/**
 * "Choose your email digest": a value other than the default. Every account
 * gets the weekly default, and a row also appears without a choice (the first
 * digest sent, the unsubscribe link, a save of the stop switch alone), so a
 * stored row proves nothing. A daily or off value can only be a choice. A
 * member who picked weekly is known only by the saved tick.
 */
export const digestStepDone = (
  digest: 'daily' | 'weekly' | 'off' | null,
  flagged = false,
): boolean => flagged || (digest != null && digest !== DEFAULT_DIGEST)
