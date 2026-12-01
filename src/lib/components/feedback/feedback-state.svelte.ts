// Whether the Feedback sheet is open. One sheet lives in AppShell; the profile menu and the
// phone "More" sheet open it from here, remembering the page the person was on.
export const feedback = $state<{ open: boolean; prefill: FeedbackPrefill | null }>({
	open: false,
	prefill: null
});

/** Optional starting words: a kind id from FEEDBACK_KINDS and a "what were you doing" line. */
export type FeedbackPrefill = { kind?: string; doing?: string };

export function openFeedback(prefill?: FeedbackPrefill): void {
	feedback.prefill = prefill ?? null;
	feedback.open = true;
}
