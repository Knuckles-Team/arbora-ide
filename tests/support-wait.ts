/**
 * Wait for a condition the code under test reaches by itself. There is no wall-clock deadline here: a deadline turns a
 * slow host into a failed test (the zero-flake policy). A condition that never holds is a hang, and the project's
 * `testTimeout` ends it. The check runs after each task of the event loop.
 */
export async function until(check: () => boolean): Promise<void> {
  while (!check()) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** Wait until `read` returns a value, and return it. */
export async function waitFor<T>(read: () => T | null | undefined | false): Promise<T> {
  for (;;) {
    const value = read()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}
