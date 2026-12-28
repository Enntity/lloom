// SPDX-License-Identifier: MIT
import { integer, requireThat } from './common.mjs';

export const defaultWindowMs = 3600000;
export const maxWindowMs = 30 * 86400000;
// A window nobody is waiting for outlives its deadline by this much, so a holder that
// is minutes late extends it instead of losing it. A waiter ends the grace at once.
export const windowGraceMs = 900000;
// How long before its end a window's holder is warned.
export const warningLead = durationMs => Math.min(Math.max(Math.floor(durationMs * 0.1), 60000), 900000);
export const windowCapability = 'reservation-windows-v1';

export function windowDuration(body) {
  requireThat(body.durationMs === undefined || body.leaseMs === undefined,
    'INVALID_INPUT', 'Choose durationMs for a bounded window or leaseMs for a supervised heartbeat, not both', 400);
  if (body.durationMs === undefined) return null;
  integer(body.durationMs, 'durationMs', 1000, maxWindowMs);
  return body.durationMs;
}
