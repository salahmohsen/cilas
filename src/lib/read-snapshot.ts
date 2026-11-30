import {
  commitTransaction,
  createLocalReq,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from 'payload'

/**
 * Runs reads against one frozen state of the database: every read that gets
 * `req` sees the same rows, whatever commits meanwhile (REPEATABLE READ). A
 * read without `req`, or one that follows an error Payload turned into a
 * rollback (a `Forbidden`), leaves the snapshot, so a caller returns at once
 * after it and awaits its reads one at a time.
 *
 * It is a snapshot and not a row lock on purpose: a draft save only inserts a
 * version row, which a lock on the parent row does not stop, and an admin bulk
 * update takes no lock at all.
 */
export const inSnapshot = async <T>(
  payload: Payload,
  work: (req: PayloadRequest) => Promise<T>,
): Promise<T> => {
  const req = await createLocalReq({}, payload)
  const id = await payload.db.beginTransaction({
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  })
  if (id === null) throw new Error('This database cannot start a snapshot.')
  req.transactionID = id
  try {
    const result = await work(req)
    if (req.transactionID) await commitTransaction(req)
    return result
  } catch (error) {
    await killTransaction(req)
    throw error
  }
}
