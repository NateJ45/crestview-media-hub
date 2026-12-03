// "Big cue" has one dialog on the page (in `LiveNow`) and two ways in: the chip in the Now
// panel's options and, for a follower on a phone, a button in the live dock. The dock asks; the
// panel, which knows whose cue it is, opens. Set only in the browser (effects and clicks).
export const bigCue = $state({
	/** There is a cue to show: the viewer has a job on the run (or picked one on the page). */
	can: false,
	/** The dock's button was pressed: `LiveNow` opens the dialog and clears this. */
	ask: false
});
