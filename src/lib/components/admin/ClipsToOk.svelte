<script lang="ts">
	// "Clips to OK" on Church overview (`#clips`; it was /admin/clips): the sermon clips waiting for
	// the preacher's OK, each with the line that hooks, the time range, who marked it (first name),
	// "Open at 12:34" on the sermon and Give OK; below, the clips that have the OK, each with Take
	// back (a post made from it that is Ready to post goes back to Being made). Calm words: waiting
	// is neutral, never red; nothing here emails anyone. Only drawn for someone with `clips.approve`.
	import {
		Button,
		Card,
		EmptyState,
		Hidden,
		ListRow,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { ClipOk } from '#lib/server/clips-ok-route.js';
	import { formatTime, lengthWords, okLamp, rangeWords } from '#lib/social-clips.js';

	let { waiting, given }: { waiting: ClipOk[]; given: ClipOk[] } = $props();

	let busy = $state('');
	const meta = (c: ClipOk) =>
		[
			`${rangeWords(c.start, c.end)} (${lengthWords(c.end - c.start)})`,
			c.sermonTitle || `Sermon, ${c.weekWords}`,
			`Marked by ${c.by}`,
			c.note
		]
			.filter(Boolean)
			.join('. ');
	const run = (id: string) => ({
		busy: (b: boolean) => (busy = b ? id : ''),
		toast: true,
		reset: false
	});
</script>

<div id="clips" class="clips">
	<Card title="Clips to OK" titleId="cw" sem="social" pad={waiting.length ? 'flush' : undefined}>
		{#if waiting.length}
			<ul class="ui-list" aria-labelledby="cw">
				{#each waiting as c (c.id)}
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
							<form method="POST" action="?/giveOk" use:busyEnhance={run(c.id)}>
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

	{#if given.length}
		<Card title="Already OK'd" titleId="cg" sem="social" pad="flush">
			<ul class="ui-list" aria-labelledby="cg">
				{#each given as c (c.id)}
					<ListRow title={c.hook} meta="{meta(c)}{c.okBy ? `. OK from ${c.okBy}` : ''}">
						{#snippet status()}<StatusMark tone={okLamp(true).tone}>
								{okLamp(true).words}
							</StatusMark>{/snippet}
						{#snippet trailing()}
							<form method="POST" action="?/takeBackOk" use:busyEnhance={run(c.id)}>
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

<style>
	.clips {
		display: grid;
		gap: var(--gutter);
		scroll-margin-top: calc(var(--rail-h) + var(--s-4));
	}
</style>
