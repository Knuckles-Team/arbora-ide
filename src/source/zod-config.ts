import { z } from 'zod'

/**
 * Validate without generated code. The default makes zod probe `new Function('')` at start, which a page that allows
 * no `unsafe-eval` reports as a script-src violation (IDE-PACKAGE-R001.4). Import this before any schema is defined.
 */
z.config({ jitless: true })
