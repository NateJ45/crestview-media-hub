// "The next page was reached from a search result": set by the palette and the results page,
// read once by Landed.svelte.
let next = false;

export const landing = {
	expect(): void {
		next = true;
	},
	take(): boolean {
		const was = next;
		next = false;
		return was;
	}
};
