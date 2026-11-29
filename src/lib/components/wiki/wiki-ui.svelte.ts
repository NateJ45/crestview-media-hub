// Small shared state for the guide pages. The "All guides" sheet is rendered by the wiki
// layout but its button sits in each page under the title; the layout also works out which
// heading is current so the "On this page" list can mark it wherever it is shown.
export const wikiUi = $state({
	treeOpen: false,
	treeHidden: false,
	treeKeep: false,
	activeHeading: ''
});
