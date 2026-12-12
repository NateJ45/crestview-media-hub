// Chat search (chat parity package 4): whether the results panel beside the room is open, and the
// words in it. Memory only: nothing about what a person searched is stored. Ctrl+F (ChatFrame)
// opens it; the room page draws it.
class ChatSearchState {
	open = $state(false);
	/** What was typed, modifiers included (`from:sam has:file mic*`). */
	q = $state('');
	/** Bumped each time Ctrl+F is pressed so an open panel puts its cursor back in the field. */
	focusTick = $state(0);

	show() {
		this.open = true;
		this.focusTick += 1;
	}
	hide() {
		this.open = false;
	}
}

export const chatSearch = new ChatSearchState();
