/**
 * Write gate of the shared client (REQ-SRV-012, #449).
 *
 * The servers refuse a write tool while ALLOW_WRITE_OPERATIONS is not "true".
 * This is the second layer: whatever a tool is called and however a server
 * dispatches it, the client sends nothing but GET, HEAD and OPTIONS while
 * writes are off. Read on every request, like the secret-route gate, so the
 * gateway's closed gates (gates.ts) hold here too.
 */

/** A method that changes data: anything but GET, HEAD and OPTIONS (#254). */
export function isWriteMethod(method: string | undefined): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes((method ?? "GET").toUpperCase());
}

/** Refusal raised before a write request is sent while writes are off. */
export class WriteOperationsBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WriteOperationsBlockedError";
  }
}

/** Throws WriteOperationsBlockedError for a write method unless ALLOW_WRITE_OPERATIONS=true. */
export function assertWriteAllowed(
  method: string,
  url: string,
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (!isWriteMethod(method) || env.ALLOW_WRITE_OPERATIONS === "true") {
    return;
  }
  // The path only: a query string can carry values that don't belong in a message.
  const path = String(url).split(/[?#]/)[0];
  throw new WriteOperationsBlockedError(
    `Refusing ${String(method).toUpperCase()} ${path}: write operations are disabled. ` +
    `Set ALLOW_WRITE_OPERATIONS=true to enable write operations.`,
  );
}
