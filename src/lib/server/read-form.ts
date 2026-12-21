// A form post a browser did not make (text/plain, an empty body, a broken multipart) makes
// `request.formData()` throw, which SvelteKit answers with a 500 and a logged error. Public
// actions read the form through this instead and answer 400 in their own words.
export async function readForm(request: Request): Promise<FormData | null> {
	try {
		return await request.formData();
	} catch {
		return null;
	}
}

/** What a public form says when its post could not be read at all. */
export const UNREADABLE_POST = 'That did not send properly. Please reload the page and try again.';
