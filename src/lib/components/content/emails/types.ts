// The three views of /admin/emails, as `emailsLoad` returns them (server/emails-route.ts).
import type { emailsLoad } from '#lib/server/emails-route.js';

export type EmailsData = Awaited<ReturnType<typeof emailsLoad>>;
export type PreviewsData = Extract<EmailsData, { view: 'emails' }>;
export type HistoryData = Extract<EmailsData, { view: 'history' }>;
export type CreativeData = Extract<EmailsData, { view: 'creative' }>;
