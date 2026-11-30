<script lang="ts" module>
	export interface Lead {
		heading: string;
		title: string;
		note: string;
		bar: { value: number; max: number; label: string } | null;
		href: string;
		action: string;
	}
</script>

<script lang="ts">
	// The Academy's one lead: carry on with what you started (or where to begin), with its
	// progress and one primary button. `next` is the quiet second way on.
	import { Button, Card, ProgressBar } from '../ui/index.js';

	let { lead, next = null }: { lead: Lead | null; next?: { label: string; href: string } | null } =
		$props();
</script>

<Card
	tour="next-up"
	tone="sky"
	elevation="lifted"
	pad="lg"
	title={lead ? lead.heading : "You're up to date"}
>
	<div class="lead">
		{#if lead}
			<p class="title">{lead.title}</p>
			{#if lead.note}<p class="sub">{lead.note}</p>{/if}
			{#if lead.bar}
				<ProgressBar value={lead.bar.value} max={lead.bar.max} label={lead.bar.label} />
			{/if}
			<div class="acts">
				<Button href={lead.href} iconEnd="arrow-right">{lead.action}</Button>
				{#if next}<Button variant="quiet" href={next.href}>
						Next on your {next.label} path
					</Button>{/if}
			</div>
		{:else}
			<p class="sub">Nothing waiting for you. Browse a guide whenever you like.</p>
			<div class="acts">
				<Button href="/wiki" iconEnd="arrow-right">Read the guides</Button>
			</div>
		{/if}
	</div>
</Card>

<style>
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.title {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: 700;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}
	.sub {
		margin: 0;
		max-width: 62ch;
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	@media (max-width: 719.98px) {
		.title {
			font-size: var(--t-xl);
		}
	}
</style>
