/**
 * The width where the sidebar takes over from the phone bottom bar. CSS
 * cannot import it: each `@media (width ...)` rule of the shell keeps a
 * comment that points here.
 */
export const WIDE = '(width >= 700px)'

/**
 * A sidebar window too narrow for an open sidebar beside a page of two columns,
 * so the rail starts folded here.
 */
export const NARROW = '(700px <= width < 900px)'
