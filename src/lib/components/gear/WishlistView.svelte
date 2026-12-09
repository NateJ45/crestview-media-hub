<script lang="ts">
	// The gear wishlist (docs/DESIGN.md "Wishlist"): what the team would like to get, as rows with
	// the vote count at the left (one vote each: your own is shown as yours, everyone else's only
	// as a count), the wish and why, and one status chip at the right. Chips narrow it to Open
	// (ideas), Planned (asked for) and Settled. No prices. Leaders move a wish through Idea, Asked
	// for, Got it, Not now with the select that takes the chip's place. Never red or green.
	import { enhance } from '$app/forms';
	import { showFirstProblem } from '#lib/forms/first-problem.js';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Badge,
		Button,
		Chip,
		ChipRow,
		EmptyState,
		Field,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import Icon from '../Icon.svelte';
	import { contextMenu } from '../ui/context-menu.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import {
		WISH_LIMITS,
		WISH_PRIORITY_WORDS,
		WISH_STATUSES,
		WISH_STATUS_WORDS,
		sortWishes,
		type WishProblems
	} from '#lib/gear-upkeep.js';
	import type { PageProps } from '../../../routes/(team)/my/gear/wishlist/$types';

	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();

	let adding = $state(false);
	let name = $state('');
	let why = $state('');
	let priority = $state('soon');
	let link = $state('');
	let busy = $state(false);

	const problems = $derived(
		((form as { problems?: WishProblems } | null)?.problems ?? {}) as WishProblems
	);
	const message = $derived((form as { message?: string } | null)?.message ?? '');
	type Show = '' | 'open' | 'planned' | 'settled';
	let show = $state<Show>('');
	const group = (w: (typeof data.wishes)[number]): Exclude<Show, ''> =>
		w.status === 'idea' ? 'open' : w.status === 'asked' ? 'planned' : 'settled';
	const count = (g: Show) => data.wishes.filter((w) => group(w) === g).length;
	const open = $derived(data.wishes.filter((w) => group(w) !== 'settled'));
	const shown = $derived(sortWishes(data.wishes.filter((w) => !show || group(w) === show)));
	const SHOWS: { key: Exclude<Show, ''>; label: string }[] = [
		{ key: 'open', label: 'Ideas' },
		{ key: 'planned', label: 'Planned' },
		{ key: 'settled', label: 'Settled' }
	];
	const host = (u: string) => {
		try {
			return new URL(u).hostname.replace(/^www\./, '');
		} catch {
			return 'link';
		}
	};
</script>

<svelte:head><title>Gear wishlist · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col" class:fill={data.wishes.length === 0}>
	<PageHeader
		title="Gear"
		status="{open.length} still wanted"
		lede="Things the team would like to get. Vote for the ones that would help you most."
		primary={{ label: 'Suggest something', icon: 'plus', onclick: () => (adding = true) }}
	/>
	<GearTabs current="/my/gear/wishlist" />

	{#if message}<Notice>{message}</Notice>{/if}

	{#if data.wishes.length === 0}
		<div class="blank">
			<EmptyState title="Nothing on the wishlist yet" icon="heart">
				Suggest the thing that would make a Sunday easier. Others can vote for it, and the leaders
				see what the team wants most.
				{#snippet action()}
					<Button icon="plus" onclick={() => (adding = true)}>Suggest something</Button>
				{/snippet}
			</EmptyState>
		</div>
	{:else}
		<section class="list" aria-label="Wishlist">
			<div class="tools">
				<ChipRow label="Which wishes to show">
					<Chip
						label="All"
						count={data.wishes.length}
						selected={show === ''}
						onclick={() => (show = '')}
					/>
					{#each SHOWS as g (g.key)}
						<Chip
							label={g.label}
							count={count(g.key)}
							selected={show === g.key}
							onclick={() => (show = show === g.key ? '' : g.key)}
						/>
					{/each}
				</ChipRow>
			</div>
			{#if shown.length === 0}
				<div class="none">
					<EmptyState kind="filtered" onclear={() => (show = '')}>
						No wish is {show === 'open'
							? 'just an idea'
							: show === 'planned'
								? 'planned'
								: 'settled'} right now.
					</EmptyState>
				</div>
			{/if}
			<ul class="wishes">
				{#each shown as w (w.id)}
					<li
						class="wish"
						class:settled={group(w) === 'settled'}
						use:contextMenu={() => ({
							label: w.name,
							groups: [
								[
									{
										label: w.mine ? 'Yours' : 'Vote',
										icon: 'arrow-up',
										checked: w.mine,
										onselect: () => menuAction('?/vote', { id: w.id, on: w.mine ? 'no' : 'yes' })
									},
									data.manage && {
										label: 'Archive',
										icon: 'archive',
										onselect: () => menuAction('?/archive', { id: w.id })
									}
								]
							]
						})}
					>
						<form
							method="POST"
							action="?/vote"
							use:enhance={() =>
								async ({ update }) =>
									update({ reset: false })}
							class="vote"
						>
							<input type="hidden" name="id" value={w.id} />
							<input type="hidden" name="on" value={w.mine ? 'no' : 'yes'} />
							<!-- The name starts with the words on the button, then says which wish. -->
							<button type="submit" class="vbtn" class:mine={w.mine} aria-pressed={w.mine}>
								<Icon name="arrow-up" size={16} />
								<span class="n">{w.votes}</span>
								<span class="l">{w.mine ? 'Yours' : 'Vote'}</span>
								<span class="visually-hidden">: {w.name}</span>
							</button>
						</form>
						<div class="body">
							<strong class="name">{w.name}</strong>
							{#if w.why}<p class="why">{w.why}</p>{/if}
							<p class="sub">
								<span>Wanted {WISH_PRIORITY_WORDS[w.priority].toLowerCase()}</span>
								{#if w.from}<span>Suggested by {w.from}</span>{/if}
								{#if w.link}
									<span>
										<a href={w.link} target="_blank" rel="noopener noreferrer">{host(w.link)}</a>
									</span>
								{/if}
							</p>
						</div>
						<div class="end">
							{#if data.manage}
								<form
									method="POST"
									action="?/status"
									use:enhance={() =>
										async ({ update }) =>
											update({ reset: false })}
								>
									<input type="hidden" name="id" value={w.id} />
									<Field
										label="Status of {w.name}"
										id="s-{w.id}"
										name="status"
										type="select"
										value={w.status}
										hideLabel
										options={WISH_STATUSES.map((st) => ({
											value: st,
											label: WISH_STATUS_WORDS[st]
										}))}
										onchange={(e) =>
											(e.currentTarget as unknown as HTMLSelectElement).form?.requestSubmit()}
									/>
								</form>
								<form
									method="POST"
									action="?/archive"
									use:enhance={() =>
										async ({ update }) =>
											update()}
								>
									<input type="hidden" name="id" value={w.id} />
									<Button type="submit" variant="quiet" size="sm" aria-label="Archive {w.name}">
										Archive
									</Button>
								</form>
							{:else}
								<Badge tone={w.status === 'asked' || w.status === 'got' ? 'info' : 'neutral'}>
									{WISH_STATUS_WORDS[w.status]}
								</Badge>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<Sheet bind:open={adding} title="Suggest something" side="right">
	<form
		method="POST"
		action="?/add"
		class="form"
		use:enhance={() => {
			busy = true;
			return async ({ result, update, formElement }) => {
				busy = false;
				await update({ reset: false });
				if (result.type === 'success') {
					name = why = link = '';
					priority = 'soon';
					adding = false;
				} else if (result.type === 'failure') await showFirstProblem(formElement);
			};
		}}
	>
		<Field
			label="What would you like"
			id="w-name"
			name="name"
			bind:value={name}
			max={WISH_LIMITS.name}
			error={problems.name}
		/>
		<Field
			label="Why it would help"
			id="w-why"
			name="why"
			type="textarea"
			bind:value={why}
			max={WISH_LIMITS.why}
			optional
			error={problems.why}
		/>
		<Field
			label="How soon"
			id="w-priority"
			name="priority"
			type="select"
			bind:value={priority}
			options={Object.entries(WISH_PRIORITY_WORDS).map(([value, label]) => ({
				value,
				label
			}))}
			error={problems.priority}
		/>
		<Field
			label="A link"
			id="w-link"
			name="link"
			type="url"
			bind:value={link}
			optional
			hint="A page that shows what you mean. Please leave prices out."
			error={problems.link}
		/>
		<div class="actions">
			<Button type="submit" {busy} busyLabel="Saving">Add to the list</Button>
			<Button variant="quiet" type="button" onclick={() => (adding = false)}>Cancel</Button>
		</div>
	</form>
</Sheet>

<style>
	.blank {
		flex: 1 1 auto;
		display: grid;
		place-items: center;
		padding: var(--s-8) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.list {
		min-width: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.tools {
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.none {
		padding: var(--s-8) var(--s-5);
	}
	.wishes {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* One row: the vote at the left, the wish, and its status (or the leaders' controls) at the
	   right; under 720px the right-hand part drops under the wish, in line with it. */
	.wish {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-2) var(--s-4);
		align-items: start;
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.wish:first-child {
		border-top: 0;
	}
	.vbtn {
		display: grid;
		justify-items: center;
		gap: 0;
		width: 3.5rem;
		min-height: 3.75rem;
		padding: var(--s-1) 0;
		border: var(--ring-w-1h) solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		line-height: var(--lh-snug);
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.vbtn :global(svg) {
		color: var(--ink3);
	}
	@media (hover: hover) {
		.vbtn:hover {
			border-color: var(--acc);
			background: var(--accbg);
		}
	}
	.vbtn.mine {
		background: var(--accbg);
		border-color: var(--acc);
		color: var(--acc);
	}
	.vbtn.mine :global(svg) {
		color: var(--acc);
	}
	.vbtn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.n {
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-bold);
		font-size: var(--t-md);
	}
	.l {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.settled .name {
		color: var(--ink2);
	}
	.why {
		margin: 0;
		max-width: 70ch;
		overflow-wrap: anywhere;
	}
	.sub {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.sub span + span::before {
		content: '·';
		content: '·' / '';
		margin-right: var(--s-2);
		color: var(--ink3);
	}
	.end {
		grid-column: 2;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	@media (min-width: 720px) {
		.wish {
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
		}
		.end {
			grid-column: auto;
			justify-content: flex-end;
		}
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.actions {
		display: flex;
		gap: var(--s-2);
		flex-wrap: wrap;
	}
</style>
