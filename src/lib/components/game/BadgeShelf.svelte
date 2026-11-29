<script lang="ts">
	// Every badge, grouped. Earned ones are drawn in colour with their tier named; locked ones
	// are an outline that says how to earn them; hidden ones say "Hidden" until earned. A badge
	// going from locked to earned fades its colour in (opacity only). Own badges only.
	import Icon from '../Icon.svelte';
	import BadgeEmblem from './BadgeEmblem.svelte';
	import { BADGES, BADGE_GROUPS, TIERS, type Badge } from '#lib/badges.js';

	let { earned }: { earned: string[] } = $props();
	const have = $derived(new Set(earned));
	const stateOf = (b: Badge) => (have.has(b.id) ? 'earned' : b.hidden ? 'hidden' : 'locked');
	const groups = $derived(
		BADGE_GROUPS.map((g) => ({
			...g,
			badges: BADGES.filter((b) => b.group === g.id),
			got: BADGES.filter((b) => b.group === g.id && have.has(b.id)).length
		})).filter((g) => g.badges.length)
	);
</script>

<div class="shelf">
	{#each groups as g (g.id)}
		<section class="grp" aria-labelledby="bg-{g.id}">
			<h3 id="bg-{g.id}">{g.label} <small>{g.got} of {g.badges.length}</small></h3>
			<ul>
				{#each g.badges as b (b.id)}
					{@const st = stateOf(b)}
					<li class={st} style:--t="var(--g-{TIERS[b.tier].hue})">
						<BadgeEmblem badge={b} state={st} size={56} />
						<div class="tx">
							<strong>{st === 'hidden' ? 'Hidden' : b.name}</strong>
							<span class="how">
								{st === 'hidden' ? 'Keep going and it will show itself.' : b.how}
							</span>
							<span class="meta">
								{#if st === 'earned'}
									<Icon name="check" size={14} stroke={2.6} /> Earned, {TIERS[b.tier].label}
								{:else if st === 'locked'}
									<Icon name="lock" size={14} /> Not yet, {TIERS[b.tier].label}
								{:else}
									<Icon name="help" size={14} /> Hidden
								{/if}
							</span>
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.shelf {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	h3 {
		margin: 0 0 var(--s-3);
		font-size: var(--t-base);
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
	}
	h3 small {
		font-weight: 500;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: var(--s-3);
	}
	li {
		display: flex;
		gap: var(--s-3);
		align-items: center;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
		transition:
			background var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	li.earned {
		background: color-mix(in srgb, var(--t) 8%, var(--sf));
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--t) 40%, var(--ln));
	}
	.tx {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}
	.how {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.meta {
		margin-top: 2px;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--ink2);
	}
	li.earned .meta {
		color: var(--t);
	}
	@media (prefers-reduced-motion: reduce) {
		li {
			transition: none;
		}
	}
</style>
