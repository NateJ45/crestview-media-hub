// Whether the Feedback sheet is open. One sheet lives in AppShell; the profile menu and the
// phone "More" sheet open it from here, remembering the page the person was on.
export const feedback = $state({ open: false });

export function openFeedback(): void {
	feedback.open = true;
}
