// The shapes the phone kit shares (docs/DESIGN.md "Phone kit"): one `Action` for every docked
// or header button, one `MenuItem` for the header's overflow menu.
import type { ComponentProps } from 'svelte';
import type Icon from '../Icon.svelte';

export type IconName = ComponentProps<typeof Icon>['name'];

export interface Action {
	label: string;
	/**
	 * A link (`onclick` then runs as well, as it opens). Without it the action is a button: `onclick`,
	 * or `type="submit"` with `form`.
	 */
	href?: string;
	onclick?: () => void;
	type?: 'button' | 'submit';
	/** The id of the form a submit button belongs to, when it sits outside it (a docked bar). */
	form?: string;
	icon?: IconName;
	busy?: boolean;
	/** A short verb shown while busy ("Saving"). */
	busyLabel?: string;
	disabled?: boolean;
	/** Why it is disabled, in words: touch never shows a tooltip. */
	disabledReason?: string;
	/** The view's filled button is elsewhere for now: drawn secondary even where it comes first. */
	secondary?: boolean;
}

export interface MenuItem {
	label: string;
	href?: string;
	onselect?: () => void;
	icon?: IconName;
	/** Something that removes or gives up: last in the menu. */
	danger?: boolean;
}
