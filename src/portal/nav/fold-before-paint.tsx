'use client'

import { NARROW } from './breakpoint'

/**
 * The server cannot know the window's width, so it renders the cookie's end. In a narrow window the rail
 * starts folded, and this puts it there while the HTML is still being parsed, before the first paint.
 */
const FOLD_NOW = `(function(s){if(!matchMedia('${NARROW}').matches)return;s.style.setProperty('--rail-fold','1');var b=s.querySelector('[data-portal-sidebar]');if(b)b.setAttribute('data-folded','true')})(document.currentScript.parentElement)`

/** A direct child of the portal shell, after the sidebar. React must not run it again on the client. */
export function FoldBeforePaint(): React.JSX.Element {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: FOLD_NOW }}
    />
  )
}
