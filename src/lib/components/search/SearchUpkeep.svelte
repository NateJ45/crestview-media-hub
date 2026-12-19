<script lang="ts">
	// /admin/search: the misses (with what to do about each), the guide gaps (questions the
	// answer card did not help with), the words that mean the same, and picture text waiting
	// to be checked.
	import { enhance } from '$app/forms';
	import { placeNames } from '#lib/catalog.js';
	import { JOB_LABEL } from '#lib/search/view.js';
	import { listFlip, rise } from '#lib/motion.js';
	import type { Miss } from '#lib/server/search/loop.js';
	import type { GuideGap } from '#lib/server/search/ask-feedback.js';
	import type { WordGroup } from '#lib/server/search/words.js';
	import type { ReadRow } from '#lib/server/search/ai/ocr.js';
	import ContentHeader from '../content/ContentHeader.svelte';
	import Notice from '../content/Notice.svelte';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import EmptyState from '../ui/EmptyState.svelte';
	import Field from '../ui/Field.svelte';
	import Chips from './Chips.svelte';

	let {
		data,
		message,
		header = true
	}: {
		data: {
			misses: Miss[];
			gaps: GuideGap[];
			words: WordGroup[];
			reads: ReadRow[];
			guides: { slug: string; title: string }[];
		};
		message: string | null;
		/** Hub upkeep draws its own title and menu, so it leaves this header off. */
		header?: boolean;
	} = $props();

	/** The one miss or word group being worked on. */
	let open = $state<{ id: string; how: 'word' | 'pin' | 'edit' } | null>(null);
	const toggle = (id: string, how: 'word' | 'pin' | 'edit') =>
		(open = open?.id === id && open.how === how ? null : { id, how });

	const done = () => {
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			open = null;
		};
	};

	const jobs = [
		{ value: '', label: 'Any job' },
		...Object.entries(JOB_LABEL).map(([value, label]) => ({ value, label }))
	];
	const rooms = [
		{ value: '', label: 'Any room' },
		...placeNames().map((r) => ({ value: r, label: r }))
	];
	const guideOptions = $derived([
		{ value: '', label: 'Choose a guide' },
		...data.guides.map((g) => ({ value: g.slug, label: g.title }))
	]);

	const times = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
	const said = (m: Miss) =>
		[
			m.none ? `Found nothing ${times(m.none, 'time')}` : '',
			m.devices ? `on ${times(m.devices, 'device')}` : '',
			m.unopened ? `${times(m.unopened, 'search')} opened nothing` : ''
		]
			.filter(Boolean)
			.join(', ')
			.replace('searchs', 'searches');
	const gapSaid = (g: GuideGap) =>
		[
			g.unanswered ? `No answer ${times(g.unanswered, 'time')}` : '',
			g.unhelpful ? `Not helpful ${times(g.unhelpful, 'time')}` : '',
			g.told ? `Told the leaders ${times(g.told, 'time')}` : '',
			g.devices ? `on ${times(g.devices, 'device')}` : '',
			g.helped ? `helped ${times(g.helped, 'time')}` : ''
		]
			.filter(Boolean)
			.join(', ');
</script>

{#snippet wordForm(g: { id: string; words: string; job: string; room: string }, miss: string)}
	<form method="post" action="?/saveWords" class="form" use:enhance={done} in:rise>
		<input type="hidden" name="id" value={g.id} />
		<input type="hidden" name="miss" value={miss} />
		<div class="wide">
			<Field
				label="Words that mean the same, with commas"
				id="w-{g.id || miss || 'new'}"
				name="words"
				value={g.words}
				required
			/>
		</div>
		<Field
			label="Job"
			id="j-{g.id || miss || 'new'}"
			name="job"
			type="select"
			options={jobs}
			value={g.job}
		/>
		<Field
			label="Room"
			id="r-{g.id || miss || 'new'}"
			name="room"
			type="select"
			options={rooms}
			value={g.room}
		/>
		<Button type="submit">{g.id ? 'Save' : 'Add words'}</Button>
	</form>
{/snippet}

{#if header}<ContentHeader />{/if}

{#if message}<Notice>{message}</Notice>{/if}

<div class="dash">
	<Card
		tour="search-misses"
		class="s-7 m-12"
		title="Looked for and not found"
		sem="searches"
		level={2}
	>
		<p>The last two weeks. Words and counts only: who searched is never kept.</p>
		{#if !data.misses.length}
			<EmptyState title="Nothing missing" icon="check">
				When a search finds nothing, it shows here.
			</EmptyState>
		{:else}
			<ul class="rows">
				{#each data.misses as m (m.norm)}
					<li animate:listFlip>
						<p class="term">{m.words}</p>
						<p class="meta">{said(m)}</p>
						<div class="acts">
							<Button
								size="sm"
								variant="secondary"
								icon="plus"
								onclick={() => toggle(m.norm, 'word')}
							>
								Add a word
							</Button>
							<Button
								size="sm"
								variant="secondary"
								icon="book"
								onclick={() => toggle(m.norm, 'pin')}
							>
								Link a guide
							</Button>
							<form method="post" action="?/startGuide">
								<input type="hidden" name="miss" value={m.norm} />
								<input type="hidden" name="words" value={m.words} />
								<Button type="submit" size="sm" variant="secondary" icon="edit">
									Start a guide
								</Button>
							</form>
							<form method="post" action="?/ignore" use:enhance={done}>
								<input type="hidden" name="miss" value={m.norm} />
								<Button type="submit" size="sm" variant="quiet">Ignore</Button>
							</form>
						</div>
						{#if open?.id === m.norm && open.how === 'word'}
							{@render wordForm({ id: '', words: `${m.words}, `, job: '', room: '' }, m.norm)}
						{:else if open?.id === m.norm && open.how === 'pin'}
							<form method="post" action="?/pin" class="form" use:enhance={done} in:rise>
								<input type="hidden" name="miss" value={m.norm} />
								<div class="wide">
									<Field
										label="Show this guide for these words"
										id="g-{m.norm}"
										name="guide"
										type="select"
										options={guideOptions}
									/>
								</div>
								<Button type="submit" size="sm">Link it</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</Card>

	<Card class="s-5 m-12" title="Guide gaps" sem="guide-gaps" level={2} titleId="gaps">
		<p>
			Questions the answer did not help with, or could not answer. Words and counts only: who asked
			is never kept.
		</p>
		{#if !data.gaps.length}
			<EmptyState title="No gaps" icon="check">
				When someone says an answer did not help, it shows here.
			</EmptyState>
		{:else}
			<ul class="rows">
				{#each data.gaps as g (g.norm)}
					<li animate:listFlip>
						<p class="term">{g.words}</p>
						<p class="meta">{gapSaid(g)}</p>
						<div class="acts">
							{#if g.guide}
								<Button size="sm" variant="secondary" icon="edit" href="/admin/wiki/{g.guide.id}">
									Edit "{g.guide.title}"
								</Button>
							{/if}
							<form method="post" action="?/startGuide">
								<input type="hidden" name="miss" value={g.norm} />
								<input type="hidden" name="words" value={g.words} />
								<Button type="submit" size="sm" variant="secondary" icon="plus">
									Start a guide
								</Button>
							</form>
							<form method="post" action="?/ignore" use:enhance={done}>
								<input type="hidden" name="miss" value={g.norm} />
								<Button type="submit" size="sm" variant="quiet">Done</Button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>

	<Card class="s-12 m-12" title="Words that mean the same" sem="learning" level={2}>
		<p>Searching any one of them finds the others. A job or room keeps the extra ones to it.</p>
		<ul class="rows">
			{#each data.words as g (g.id)}
				<li animate:listFlip>
					<div class="line">
						<p class="term">{g.words}</p>
						<Chips jobs={g.job ? [g.job] : []} room={g.room} />
						<Button size="sm" variant="quiet" icon="edit" onclick={() => toggle(g.id, 'edit')}>
							Change
						</Button>
					</div>
					{#if open?.id === g.id}
						{@render wordForm(g, '')}
						<form method="post" action="?/archiveWords" use:enhance={done}>
							<input type="hidden" name="id" value={g.id} />
							<Button type="submit" size="sm" variant="quiet">Archive</Button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		<h3>Add words</h3>
		{#key data.words.length}
			{@render wordForm({ id: '', words: '', job: '', room: '' }, '')}
		{/key}
	</Card>

	{#if data.reads.length}
		<Card class="s-12 m-12" title="Words read from pictures" sem="media" level={2}>
			<p>A computer read these. Correct anything wrong, then confirm.</p>
			<ul class="rows">
				{#each data.reads as r (r.id)}
					<li animate:listFlip>
						<p class="term"><a href={r.href}>{r.title}</a></p>
						<form method="post" action="?/read" class="form" use:enhance={done}>
							<input type="hidden" name="id" value={r.id} />
							<div class="wide">
								<Field
									label={r.state === 'failed' ? 'Could not be read: type it here' : 'What it says'}
									id="t-{r.id}"
									name="text"
									type="textarea"
									value={r.text}
								/>
							</div>
							<Button type="submit" size="sm" name="keep" value="1">Confirm</Button>
							<Button type="submit" size="sm" variant="quiet" name="keep" value="0">
								Leave out
							</Button>
						</form>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}
</div>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.rows li {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3) 0;
		border-top: 1px solid var(--ln);
	}
	.term {
		margin: 0;
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	.meta {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* One line a row: the words, the job or room chip, then Change in a column of its own. */
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	.line :global(> button) {
		margin-left: auto;
	}
	.line .term {
		font-weight: var(--w-semi);
	}
	.acts,
	.form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-2);
	}
	.wide {
		flex: 1 1 100%;
	}
</style>
