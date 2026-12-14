<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// "On the day" beside the shoot board: the two field cards and the shot spots as three
	// 48px link rows with an icon, a name and one line of what it is for. These were in the
	// header's More menu; here they are one glance away, and they are not repeated there.
	import Icon from '../Icon.svelte';
	import { Card } from '#lib/components/ui/index.js';

	const links = [
		{
			href: '/my/shoots/card/photo',
			icon: 'camera',
			label: `${jobName('photo')} field card`,
			hint: 'Settings, what to shoot, what to skip'
		},
		{
			href: '/my/shoots/card/video',
			icon: 'video',
			label: `${jobName('video')} field card`,
			hint: 'Settings, sound and the shots to get'
		},
		{
			href: '/my/shoots/spots',
			icon: 'pin',
			label: 'Shot spots',
			hint: 'Where to stand in each room'
		}
	] as const;
</script>

<Card title="On the day" level={2} pad="flush">
	<ul class="links">
		{#each links as l (l.href)}
			<li>
				<a href={l.href}>
					<span class="ic" aria-hidden="true"><Icon name={l.icon} size={18} /></span>
					<span class="words">
						<span class="lbl">{l.label}</span>
						<span class="hint">{l.hint}</span>
					</span>
					<span class="go" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.links {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.links li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	a {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2) var(--s-4);
		color: inherit;
		text-decoration: none;
	}
	a:hover {
		background: var(--sf2);
	}
	a:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.ic {
		display: grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.words {
		display: grid;
	}
	.lbl {
		font-weight: var(--w-semi);
	}
	.hint {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.go {
		color: var(--ink3);
	}
</style>
