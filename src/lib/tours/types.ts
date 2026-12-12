// Tours and tips are plain data (docs/REFERENCE.md "Tours and tips", DESIGN.md "How to add a tour").
// Nothing here touches the DOM: the engine is components/tours/TourHost.svelte.
import type { Capability } from '#lib/capabilities.js';

export type Workspace = 'team' | 'admin' | 'worship';
export type Place = 'bottom' | 'top' | 'right' | 'left';

export interface StepWords {
	/** A `data-tour` key. Without one the step is a card in the middle of the screen. */
	target?: string;
	title: string;
	/** One or two short sentences. */
	body: string;
	place?: Place;
}

export interface TourStep extends StepWords {
	/** The person is invited to do it: the real control stays usable and using it moves on. */
	advance?: 'click';
	/** What changes below 1024px (the tab bar and More in place of the sidebar). */
	narrow?: Partial<StepWords>;
	/** Shown only while this `data-tour` key is on screen (a step about your Sundays needs one). */
	needs?: string;
}

export interface Tour {
	id: string;
	/** Raise it when the page changes enough to say "What's new here". */
	version: number;
	kind: 'welcome' | 'page';
	/** The name in "Tours and help". */
	name: string;
	/** Who it is for: a capability, never a role name. */
	cap: Capability;
	/** A welcome tour belongs to a workspace. */
	workspace?: Workspace;
	/** Pathname patterns ("/admin/people/[name]"). A welcome tour's first is its home. */
	routes: string[];
	/** Offered only while this key is on screen (the caller's Start button). */
	needs?: string;
	steps: TourStep[];
}

export interface Tip {
	id: string;
	version: number;
	cap: Capability;
	target: string;
	title: string;
	body: string;
	place?: Place;
	/** Where it may show; empty means any signed-in page. */
	routes?: string[];
	/** 'wide': from 1024px with a mouse. 'narrow': below 1024px. */
	width?: 'wide' | 'narrow';
	/** Only when the target scrolls sideways (a chip row with more to the right). */
	overflowing?: boolean;
}

export type Outcome = 'shown' | 'finished' | 'skipped' | 'dismissed';

export interface Seen {
	version: number;
	outcomes: Outcome[];
}

/** One person's tour state, as the layouts send it. Keys are "tour:<id>" and "tip:<id>". */
export interface TourState {
	off: boolean;
	seen: Record<string, Seen>;
	/** A service is being called: nothing appears unasked. */
	live: boolean;
}
