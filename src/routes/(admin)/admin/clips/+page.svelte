<script lang="ts">
	// Clips waiting for the preacher's OK, for whoever may give it (the pastor, church staff,
	// coordinators, the Creative leader). Each row: the line that hooks, the time range, who marked it (first
	// name), "Open at 12:34" on the sermon, and Give OK. Below, the clips that have the OK, each
	// with Take back (a post made from it that is Ready to post goes back to Being made). Calm
	// words: waiting is neutral, never red; nothing here emails anyone.
	import { enhance } from '$app/forms';
	import {
		Button,
		Card,
		EmptyState,
		Hidden,
		ListRow,
		StatusMark
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { formatTime, lengthWords, okLamp, rangeWords } from '#lib/social-clips.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state('');
	const run = (id: string) => () => {
		busy = id;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = '';
		};
	};
	const message = $derived(form && 'message' in form ? form.message : null);
	const meta = (c: (typeof data.waiting)[number]) =>
		[
			`${rangeWords(c.start, c.end)} (${lengthWords(c.end - c.start)})`,
			c.sermonTitle || `Sermon, ${c.weekWords}`,
			`Marked by ${c.by}`,
			c.note
		]
			.filter(Boolean)
			.join('. ');
</script>

<AdminHeader
	back={data.back}
	status={data.waiting.length
		? `${data.waiting.length} waiting for the preacher's OK`
		: "Nothing waiting for the preacher's OK"}
/>

<div class="stack">
	{#if message}<Notice bad>{message}</Notice>{/if}

	<Card title="Waiting for the preacher's OK" titleId="cw" sem="social" pad="flush">
		{#if data.waiting.length}
			<ul class="ui-list" aria-labelledby="cw">
				{#each data.waiting as c (c.id)}
					<ListRow title={c.hook} meta={meta(c)}>
						{#snippet status()}<StatusMark tone={okLamp(false).tone}>
								{okLamp(false).words}
							</StatusMark>{/snippet}
						{#snippet trailing()}
							{#if c.link}
								<Button size="sm" variant="secondary" icon="external" href={c.link}>
									Open at {formatTime(c.start)}<span class="visually-hidden">: {c.hook}</span>
								</Button>
							{/if}
							<form method="POST" action="?/giveOk" use:enhance={run(c.id)}>
								<Hidden fields={{ id: c.id }} />
								<Button type="submit" size="sm" icon="check" busy={busy === c.id}>
									Give OK<span class="visually-hidden">: {c.hook}</span>
								</Button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			<EmptyState compact title="Nothing waiting" icon="check">
				When the Creative team marks a sermon clip it shows up here for the preacher's OK.
			</EmptyState>
		{/if}
	</Card>

	{#if data.given.length}
		<Card title="Already OK'd" titleId="cg" sem="social" pad="flush">
			<ul class="ui-list" aria-labelledby="cg">
				{#each data.given as c (c.id)}
					<ListRow title={c.hook} meta="{meta(c)}{c.okBy ? `. OK from ${c.okBy}` : ''}">
						{#snippet status()}<StatusMark tone={okLamp(true).tone}>
								{okLamp(true).words}
							</StatusMark>{/snippet}
						{#snippet trailing()}
							<form method="POST" action="?/takeBackOk" use:enhance={run(c.id)}>
								<Hidden fields={{ id: c.id }} />
								<Button type="submit" size="sm" variant="quiet" busy={busy === c.id}>
									Take back<span class="visually-hidden">: {c.hook}</span>
								</Button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	{/if}
</div>
