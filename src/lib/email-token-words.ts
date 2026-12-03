// The fill-in words of the short emails as chips and menu items: "{firstName}" is shown as
// "First name". Pure; the stored token never changes (email-templates.ts owns the tokens).

const WORDS: Record<string, string> = {
	firstName: 'First name',
	date: 'Sunday',
	month: 'Month',
	job: 'Job'
};

/** "{firstName}" gives "First name"; an unknown token gives its name in plain words. */
export function tokenWord(token: string): string {
	const key = token.replace(/^\{|\}$/g, '');
	if (WORDS[key]) return WORDS[key];
	const spaced = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
	return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Appends a token to some typed words, with a space between when one is needed. */
export function withToken(text: string, token: string): string {
	return text === '' || /\s$/.test(text) ? text + token : `${text} ${token}`;
}
