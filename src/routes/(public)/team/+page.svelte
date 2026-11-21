<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';

	const perks = [
		{ icon: 'calendar', text: 'Your Sundays, with the time and room' },
		{ icon: 'list', text: 'Your checklist, ticked off as you go' },
		{ icon: 'user', text: "Tell the coordinators if you can't make it" }
	] as const;
</script>

<Seo
	title="For the team"
	description="For people already on the Crestview Media Team: sign in to see your Sundays and your checklist."
/>

<div class="page-wrap">
	<PageHeader
		title="For the team"
		lede="Your Sundays, your checklist and swaps, all in one place."
	/>

	<div class="grid-main layout">
		<Card pad="lg" label="On the rota?">
			<h2 class="card-h">On the rota?</h2>
			<p class="help">Sign in with the email the rota emails go to. No password needed.</p>
			<ul class="perks">
				{#each perks as p (p.text)}
					<li>
						<span class="ic" aria-hidden="true"><Icon name={p.icon} size={22} /></span>{p.text}
					</li>
				{/each}
			</ul>
			<div><Button href="/sign-in" size="lg" icon="mail">Sign in</Button></div>
		</Card>
		<Card tone="tint" label="Not on the team yet?">
			<h2 class="card-h small">Not on the team yet?</h2>
			<p class="help">
				Have a look at the jobs and how to join. Nobody is thrown in at the deep end.
			</p>
			<div><Button href="/jobs" variant="secondary">Meet the jobs</Button></div>
		</Card>
	</div>

	<JoinPrompt primary={false} />
</div>

<style>
	.layout {
		margin-bottom: var(--s-12);
	}
	.card-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
	}
	.card-h.small {
		font-family: var(--sans);
		font-weight: 700;
		font-size: var(--t-md);
	}
	.help {
		line-height: 1.5;
		color: var(--ink2);
	}
	.perks {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.perks li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		color: var(--ink);
	}
	.ic {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
	}
</style>
