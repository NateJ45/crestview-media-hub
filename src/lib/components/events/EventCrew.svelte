<script lang="ts">
	// The crew of an event in one line of a row (DESIGN.md "Events rota"): every role by name
	// with who has it (first names), or how many places are open in words. An open place wears a
	// dashed outline and the word "open", your own says "You" beside a tick: never colour alone,
	// never red. At most `max` roles, then "and 2 more" (the sheet has them all).
	import Icon from '../Icon.svelte';

	type Role = { id: string; name: string; needs: number; places: { who: string; mine: boolean }[] };

	let {
		roles,
		closed = false,
		max = 4
	}: {
		roles: Role[];
		/** Over or called off: open places are no longer offered, so they are not counted. */
		closed?: boolean;
		max?: number;
	} = $props();

	const shown = $derived(roles.slice(0, max));
	const more = $derived(roles.length - shown.length);
	const words = (r: Role) => {
		const names = r.places.map((p) => (p.mine ? 'You' : p.who));
		const open = closed ? 0 : Math.max(0, r.needs - r.places.length);
		if (open) names.push(r.needs > 1 ? `${open} open` : 'open');
		return names.join(', ') || 'nobody';
	};
</script>

{#if roles.length}
	<span class="crew">
		{#each shown as r (r.id)}
			{@const mine = r.places.some((p) => p.mine)}
			<span class="role" class:open={!closed && r.places.length < r.needs} class:mine>
				{#if mine}<Icon name="check" size={14} />{/if}
				<span class="n">{r.name}</span>
				<span class="w">{words(r)}</span>
			</span>
		{/each}
		{#if more > 0}<span class="more">and {more} more</span>{/if}
	</span>
{:else}
	<span class="more">The crew is still being worked out</span>
{/if}

<style>
	.crew {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.role {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		font-size: var(--t-xs);
		line-height: var(--lh-tight);
		color: var(--ink2);
	}
	.n,
	.w {
		white-space: nowrap;
	}
	.n {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.role.open {
		background: none;
		outline: 1px dashed var(--ln2);
		outline-offset: -1px;
	}
	.role.mine {
		background: var(--youbg);
		color: var(--ink);
	}
	.more {
		font-size: var(--t-xs);
		color: var(--ink2);
	}
</style>
