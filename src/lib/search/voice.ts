// "Speak a search": the words an admin reads before switching it on, and the small pure
// rules the mic button follows (voice.spec.ts). Shared with the browser, so no server code.
// The browser's own speech service turns speech into words: in Chrome and Edge that sends the
// audio to Google or Microsoft. The hub never records or stores audio or what was said; the
// words only fill the search box.

export const VOICE_WORDS = {
	title: 'Speak a search',
	says: "Adds a microphone button to search. The browser's own speech service turns what is said into words: in Chrome the sound goes to Google, in Edge to Microsoft, in Safari to Apple. The hub never records or keeps the sound or the words; they only fill the search box. It costs nothing.",
	/** The same facts in two sentences, for a settings row. */
	short:
		"Adds a microphone button to search. The browser's own speech service (Google, Microsoft or Apple) turns the sound into words; the hub keeps neither. It costs nothing.",
	needs: 'a browser that can do it (Chrome, Edge, Safari); others show no button'
} as const;

/** The setting's key in `search_settings`. */
export const VOICE_KEY = 'voice';

/** Only exactly "on" is on: missing, blank or anything else is off. */
export const isVoiceOn = (value: string | null | undefined) => value === 'on';

/** What the button says to a screen reader, and under the box, for each problem the browser reports. */
export function voiceProblem(error: string): string {
	switch (error) {
		case 'not-allowed':
		case 'service-not-allowed':
			return 'The microphone is blocked for this site. Allow it in the browser, or type instead.';
		case 'no-speech':
			return 'Nothing was heard. Try again, a little closer.';
		case 'audio-capture':
			return 'No microphone was found.';
		case 'network':
			return 'Speaking needs a signal. Type instead.';
		case 'aborted':
			return '';
		default:
			return 'That did not work. Try again, or type instead.';
	}
}

/** Joins the pieces the browser hears into one line for the box. */
export function heardText(parts: readonly string[]): string {
	return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}
