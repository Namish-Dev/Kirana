/**
 * Impact metrics, derived from what is already stored: how entries were made
 * (voice vs typed, time to save, corrections) and whether WhatsApp reminders
 * bring money in. Demo-run entries are left out.
 */
import type { Entry, ShopEvent } from "./types";

export const REMINDER_WINDOW_DAYS = 7;

export interface ImpactStats {
  entries: number; // entries with metrics (voice + typed)
  voice: number;
  typed: number;
  voiceShare: number; // 0..1
  medianSeconds: number | null; // mic start -> saved, voice entries
  correctedShare: number; // 0..1 of entries needing a spoken correction
  remindersSent: number;
  collectedAfterReminders: number; // payments within 7 days after a reminder to that customer
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function impactStats(entries: Entry[], events: ShopEvent[]): ImpactStats {
  // One sentence can save two entries (part-paid bill): count it once.
  const seen = new Set<string>();
  const tracked = entries.filter((e) => {
    if (e.deleted || !e.meta || e.meta.input === "demo") return false;
    if (e.group) {
      if (seen.has(e.group)) return false;
      seen.add(e.group);
    }
    return true;
  });
  const voice = tracked.filter((e) => e.meta!.input === "voice");
  const typed = tracked.length - voice.length;
  const times = voice.map((e) => e.meta!.ms).filter((x): x is number => typeof x === "number" && x > 0);
  const med = median(times);

  const reminders = events.filter((e) => e.type === "reminder_sent" && e.source !== "demo");
  const window = REMINDER_WINDOW_DAYS * 86_400_000;
  const counted = new Set<string>();
  let collected = 0;
  for (const r of reminders) {
    if (!r.customerId) continue;
    for (const p of entries) {
      if (p.deleted || p.type !== "record_payment" || p.customerId !== r.customerId || counted.has(p.id)) continue;
      if (p.ts > r.ts && p.ts - r.ts <= window) {
        counted.add(p.id);
        collected += p.amount;
      }
    }
  }
  return {
    entries: tracked.length,
    voice: voice.length,
    typed,
    voiceShare: tracked.length ? voice.length / tracked.length : 0,
    medianSeconds: med === null ? null : Math.round(med / 100) / 10,
    correctedShare: tracked.length ? tracked.filter((e) => e.meta!.corrections > 0).length / tracked.length : 0,
    remindersSent: reminders.length,
    collectedAfterReminders: Math.round(collected * 100) / 100,
  };
}
