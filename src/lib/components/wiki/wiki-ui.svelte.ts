// Small shared state for the guide pages. The layout draws the phone guide bar and the one
// Contents sheet ("On this page", "All guides", and the guide's tools in its foot); the page
// under it owns the reading progress and the share panel, so both meet here. The layout also
// works out which heading is current so "On this page" can mark it wherever it is shown.
export interface BarReading {
	percent: number;
	word: string;
	done: boolean;
}

export const wikiUi = $state<{
	/** The Contents sheet, opened on its "All guides" view (the guide bar, or any page). */
	treeOpen: boolean;
	treeHidden: boolean;
	treeKeep: boolean;
	activeHeading: string;
	/** "Share this guide" (the sheet is in the guide page; the Contents sheet's foot opens it). */
	shareOpen: boolean;
	/** "Edit" was pressed in the Contents sheet: the guide page opens its words for editing. */
	editAsked: boolean;
	/** Where the guide bar's way back leads when it is not the guide above: the path they came from. */
	back: { href: string; label: string } | null;
	/** This visit's reading progress, for the guide bar (wiki/ReadingTrack placement="bar"). */
	read: BarReading | null;
}>({
	treeOpen: false,
	treeHidden: false,
	treeKeep: false,
	activeHeading: '',
	shareOpen: false,
	editAsked: false,
	back: null,
	read: null
});
