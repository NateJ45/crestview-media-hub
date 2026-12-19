// The views of /admin/emails (`?view=`): the emails themselves, the send history and the Creative
// email previews. Pure, so the page and the load share one list.
export const EMAIL_VIEWS = ['emails', 'history', 'creative'] as const;
export type EmailsView = (typeof EMAIL_VIEWS)[number];

export const EMAIL_VIEW_LABELS: Record<EmailsView, string> = {
	emails: 'Emails',
	history: 'Send history',
	creative: 'Creative emails'
};

/** The address of a view (the emails are the page's default, so no `view=`). */
export const emailsViewHref = (v: EmailsView): string =>
	v === 'emails' ? '/admin/emails' : `/admin/emails?view=${v}`;
