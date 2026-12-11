<script lang="ts">
	// The calm system lines of a Sunday crew room (DESIGN.md "Chat", "Crew rooms"): one row per
	// open job ("A camera spot is open on Sunday") and per handed-back job that is held again
	// ("Camera is covered"). Rows, not bubbles: a lamp in the job's colour with a word, the line,
	// and at most one action. "I can do this" is the existing D1 offer (the page's `offer`
	// action); a leader gets "Find cover", which opens Today on /admin. Names nobody, never red,
	// never pushed. Worked out from the rota on each load, so a filled job turns "covered" itself.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { CoverLine } from '#lib/chat-crew.js';
	import Button from '../ui/Button.svelte';
	import Icon from '../Icon.svelte';

	type Line = CoverLine & { offer: 'can' | 'made' | 'none' | null; offerId: string | null };

	let { lines, findCover = false }: { lines: Line[]; findCover?: boolean } = $props();

	// The offer shows at once (DESIGN.md "Saves that show at once"): the line says "You offered"
	// before the hub answers, and goes back with an error toast if it refuses.
	const made = new Overlay<boolean>();
	const offerOf = (l: Line) => (made.shown(l.slot, false) ? 'made' : l.offer);

	function opts(slot: string) {
		return made.enhance(slot, true, {
			update: false,
			after: (r) => {
				if (r.type !== 'success') return;
				const message = String(r.data?.message ?? '');
				toast.show({ message: message || 'Offer sent. A leader will put you in.', tone: 'ok' });
			}
		});
	}
</script>

{#if lines.length}
	<ul class="lines" aria-label="Jobs on this service">
		{#each lines as l (l.slot + l.state)}
			<li class="line {l.state}" style:--tone="var(--{l.tone})" in:rise>
				<span class="lamp" aria-hidden="true">
					{#if l.state === 'covered'}<Icon name="check" size={12} stroke={3} />{:else}<span
							class="dot"
						></span>{/if}
				</span>
				<span class="words">
					<span class="tag">{l.state === 'open' ? 'Open' : 'Covered'}</span>
					<span class="say">{l.words}</span>
				</span>
				{#if offerOf(l) === 'can'}
					<form method="POST" action="?/offer" use:busyEnhance={opts(l.slot)}>
						<input type="hidden" name="slot" value={l.slot} />
						<Button type="submit" size="sm" variant="secondary">
							I can do this<span class="visually-hidden">: {l.job}</span>
						</Button>
					</form>
				{:else if offerOf(l) === 'made'}
					<span class="note">You offered. A leader will put you in.</span>
				{:else if l.state === 'open' && findCover}
					<Button href="/admin" size="sm" variant="quiet" iconEnd="arrow-right">
						Find cover<span class="visually-hidden">: {l.job}</span>
					</Button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	/* System rows sit apart from the messages: full width, a quiet surface, a hairline between. */
	.lines {
		display: grid;
		gap: 1px; /* raw-ok: a hairline gap between system rows */
		margin: var(--s-2) var(--s-4) 0;
		padding: 0;
		overflow: hidden;
		border-radius: var(--r-sm);
		background: var(--ln);
		list-style: none;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-height: var(--side-row);
		padding: var(--s-1h) var(--s-3);
		background: var(--sf2);
		font-size: var(--t-sm);
	}
	/* The lamp: a small square in the job's colour (never a status colour), a dot while open
	   and a tick once it is covered. The word beside it carries the meaning. */
	.lamp {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-5);
		height: var(--s-5);
		border-radius: var(--r-xs);
		background: var(--tone);
		color: var(--sf);
	}
	.dot {
		width: var(--s-1h);
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: currentColor;
	}
	.covered .lamp {
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--tone); /* raw-ok: an outlined lamp, the job is held */
		color: var(--tone);
	}
	.words {
		flex: 1 1 12rem;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-2);
	}
	.tag {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.say {
		color: var(--ink);
	}
	.covered .say {
		color: var(--ink2);
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	form {
		display: contents;
	}
	@media (pointer: coarse) {
		.line {
			min-height: var(--tap);
		}
	}
</style>
