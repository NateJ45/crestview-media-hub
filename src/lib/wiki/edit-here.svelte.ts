// "Edit" where the words stand (docs/DESIGN.md "Edit on the guide"): what a guide page and a lesson
// page share. While `words` is set the page shows `Editor` (wiki/GuideWords) in place of its text
// and hides whatever would compete with it. The Edit link still goes to the full editor: with no
// script, in a new tab, and for a page whose changes are not published yet.
import { tick, type Component, type ComponentProps } from 'svelte';
import { goto, invalidate, replaceState } from '$app/navigation';
import { page } from '$app/state';
import type GuideWords from '#lib/components/wiki/GuideWords.svelte';
import { toast } from '#lib/toast.svelte.js';
import { keepPlace, placeIn, type Place } from './place.js';
import { openWords, type OpenWords } from './words.js';

/** What is being edited. */
export interface EditTarget {
	/** The guide page that holds the words. */
	id: string;
	what: 'guide' | 'lesson';
	/** Its full editor's address. */
	full: string;
	/** One line beside Publish, when there is more to say than "the team sees this". */
	note?: string;
}

export class EditHere {
	words = $state.raw<OpenWords | null>(null);
	Editor = $state.raw<Component<ComponentProps<typeof GuideWords>> | null>(null);
	opening = $state(false);
	/** Where the reader was when they pressed Edit. */
	place: Place | null = null;
	/** The words on the page, and the writing area that takes their place (`bind:this`). */
	body = $state<HTMLElement>();
	area = $state<HTMLElement>();
	#at: () => EditTarget;

	constructor(at: () => EditTarget) {
		this.#at = at;
	}

	get at() {
		return this.#at();
	}

	/** On the Edit link: a plain press edits here, one with a modifier key follows the link. */
	press = (e: MouseEvent) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
		e.preventDefault();
		void this.start();
	};

	/**
	 * Arrived by a link that means "put this right" (`?edit=1`, from the leaders' feedback list):
	 * the words open at once, and the address forgets it so a reload only reads.
	 */
	async arrive(may: boolean) {
		if (page.url.searchParams.get('edit') !== '1') return;
		if (may) await this.start();
		const clean = new URL(page.url.href);
		clean.searchParams.delete('edit');
		await tick();
		if (page.url.searchParams.has('edit')) replaceState(clean, page.state);
	}

	async start() {
		if (this.opening || this.words) return;
		this.opening = true;
		const { id, full } = this.at;
		try {
			const [got, mod] = await Promise.all([
				openWords(id),
				import('#lib/components/wiki/GuideWords.svelte')
			]);
			if (id !== this.at.id) return;
			if (got.ok) {
				this.place = placeIn(this.body);
				this.Editor = mod.default;
				this.words = got.words;
			} else if (got.full) await goto(full);
			else toast.show({ message: got.message, tone: 'error' });
		} catch {
			// The editor itself did not load: the full one is a page of its own.
			await goto(full);
		} finally {
			this.opening = false;
		}
	}

	/** Back to reading, at the same part of the page. The page's load `depends('guide:words')`. */
	done = async (published: boolean) => {
		if (published) await invalidate('guide:words');
		if (!this.words) return;
		const back = placeIn(this.area);
		this.words = null;
		await tick();
		keepPlace(() => this.body, back);
		[...document.querySelectorAll<HTMLElement>('[data-edit] a')]
			.find((a) => a.offsetParent)
			?.focus({ preventScroll: true });
	};

	/** Another page came on screen. */
	close() {
		this.words = null;
	}
}
