// Setup C10 ("Nathan, Josh and Leslie") split into one name per coordinator. Pure, so the
// browser (the Setup page) and the server (access.ts) read the cell the same way.

/** "Nathan, Josh and Leslie" -> ['Nathan', 'Josh', 'Leslie'] (case kept, blanks dropped).
 *  Splits on commas, semicolons, "&", a whole-word "and" and new lines. */
export function splitCoordinators(text: string | null | undefined): string[] {
	return (text ?? '')
		.split(/[,;&\n]|\band\b/i)
		.map((s) => s.trim())
		.filter(Boolean);
}
