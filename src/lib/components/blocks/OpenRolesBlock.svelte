<script lang="ts">
	// Where we need people: live counts from the rota (per job, never names), bars only when
	// there are gaps. The words come from the block; {job} is the job most in need.
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { LiveData, OpenRolesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Card, ProgressBar } from '#lib/components/ui/index.js';
	import InlineText from './InlineText.svelte';

	let { block, roles }: { block: OpenRolesBlock; roles: NonNullable<LiveData['roles']> } = $props();
	const OPEN_WEEKS = 8;
	const openTotal = $derived(roles.reduce((n, r) => n + r.sundays, 0));
	const busiest = $derived(
		roles.reduce<(typeof roles)[number] | null>(
			(a, r) => (r.sundays > (a?.sundays ?? 0) ? r : a),
			null
		)
	);
	const open = $derived(roles.filter((r) => r.sundays > 0));
	const covered = $derived(roles.filter((r) => r.sundays === 0));
</script>

<div class="roles-wrap {block.span ?? ''}" id={block.id}>
	<Card title={block.title} figure={block.figure} link={block.link ?? undefined}>
		{#if openTotal === 0}
			<p class="roles-lede"><InlineText text={block.coveredText} /></p>
			{#if roles.length}
				<ul class="covered" role="list">
					{#each roles as r (r.key)}
						<li>
							<span class="ok-tick" aria-hidden="true">
								<Icon name="check" size={16} stroke={3} />
							</span>
							<span class="covered-words"><strong>{r.job}</strong> covered</span>
						</li>
					{/each}
				</ul>
			{/if}
		{:else}
			{#if busiest}
				<p class="roles-lede">
					<InlineText text={fillTokens(block.neededText, { job: busiest.job })} />
				</p>
			{/if}
			<div class="roles">
				{#each open as r (r.key)}
					<ProgressBar
						value={r.sundays}
						max={OPEN_WEEKS}
						label={r.job}
						unit="Sundays still need someone"
						tone={r.key}
						status={r.sundays === busiest?.sundays ? 'Most needed' : 'Needed'}
						statusTone="warn"
					/>
				{/each}
			</div>
			{#if covered.length}
				<ul class="covered" role="list">
					{#each covered as r (r.key)}
						<li>
							<span class="ok-tick" aria-hidden="true">
								<Icon name="check" size={16} stroke={3} />
							</span>
							<span class="covered-words"><strong>{r.job}</strong> covered</span>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		<!-- A text link, not a button: the hero and the closing form carry the strong
	     "Try a Sunday" on the page (one strong call to action per band). -->
		<p class="roles-act">
			<a class="roles-link" href={block.button.href}>
				{block.button.label}<Icon name="arrow-right" size={18} />
			</a>
		</p>
	</Card>
</div>

<style>
	.roles-wrap {
		display: grid;
		scroll-margin-top: var(--sticky-top);
	}
	/* ---------- Where we need people ---------- */
	.roles {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.roles-lede {
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
	}
	.roles-lede :global(strong) {
		color: var(--ink);
	}
	.roles-act {
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.roles-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		font-weight: 700;
		color: var(--acc);
		text-underline-offset: 3px;
	}
	.roles-link :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.roles-link:hover :global(svg) {
			transform: translateX(2px);
		}
	}
	.covered {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.covered li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-md);
		background: var(--okbg);
		color: var(--ink2);
		line-height: 1.25;
	}
	.covered-words {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.covered strong {
		display: block;
		color: var(--ink);
	}
	.ok-tick {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		flex: none;
		border-radius: var(--r-pill);
		background: var(--ok);
		color: var(--sf);
	}
</style>
