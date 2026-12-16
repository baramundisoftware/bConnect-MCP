/**
 * For tests of the shared client that send writes to check something else (errors,
 * retries, cache, the secret-route and request-path gates): the client's own write
 * gate (#449) is open for the file and restored after it. The write gate itself is
 * tested in __tests__/write-gate.test.ts.
 */
import { afterAll, beforeAll } from 'vitest';

export function withWritesOn(): void {
  const saved = process.env.ALLOW_WRITE_OPERATIONS;
  beforeAll(() => { process.env.ALLOW_WRITE_OPERATIONS = 'true'; });
  afterAll(() => {
    if (saved === undefined) {delete process.env.ALLOW_WRITE_OPERATIONS;} else {process.env.ALLOW_WRITE_OPERATIONS = saved;}
  });
}
