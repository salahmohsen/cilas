/** The largest id a `serial` / `integer` column holds. A larger one is an error in Postgres, not a miss. */
const MAX_ID = 2147483647

/** A database row id from text: a positive whole number a column can hold, else null. */
export const recordIdOf = (raw: string): number | null => {
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null
  const id = Number(raw)
  return id <= MAX_ID ? id : null
}
