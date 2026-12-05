<script lang="ts">
	// The gear wishlist: what the team would like to get. One vote each (your own is shown as
	// yours, everyone else's only as a count), no prices. Leaders move a wish through Idea, Asked
	// for, Got it, Not now. Status is never red or green.
	import { enhance } from '$app/forms';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Badge, Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import {
		WISH_LIMITS,
		WISH_PRIORITY_WORDS,
		WISH_STATUSES,
		WISH_STATUS_WORDS,
		type WishProblems
	} from '#lib/gear-upkeep.js';
	import { expand } from '#lib/motion.js';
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
	const open = $derived(data.wishes.filter((w) => w.status === 'idea' || w.status === 'asked'));
	const closed = $derived(data.wishes.filter((w) => w.status === 'got' || w.status === 'notnow'));
	const host = (u: string) => {
		try {
			return new URL(u).hostname.replace(/^www\./, '');
		} catch {
			return 'link';
		}
	};
</script>

<svelte:head><title>Gear wishlist · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		status="{open.length} {open.length === 1 ? 'idea' : 'ideas'}"
		lede="Things the team would like to get. Vote for the ones that would help you most."
	>
		{#snippet actions()}
			<Button icon="plus" onclick={() => (adding = !adding)}>Suggest something</Button>
		{/snippet}
	</PageHeader>
	<GearTabs current="/my/gear/wishlist" />

	{#if message}<p class="note" role="status">{message}</p>{/if}

	{#if adding}
		<div transition:expand>
			<Card title="Suggest something">
				<form
					method="POST"
					action="?/add"
					class="form"
					use:enhance={() => {
						busy = true;
						return async ({ result, update }) => {
							busy = false;
							await update({ reset: false });
							if (result.type === 'success') {
								name = why = link = '';
								priority = 'soon';
								adding = false;
							}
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
			</Card>
		</div>
	{/if}

	{#if data.wishes.length === 0}
		<EmptyState title="Nothing on the wishlist yet" icon="heart">
			Suggest the thing that would make a Sunday easier. Others can vote it up.
		</EmptyState>
	{/if}

	{#each [{ key: 'open', title: 'Ideas', list: open }, { key: 'closed', title: 'Settled', list: closed }] as sec (sec.key)}
		{#if sec.list.length}
			<Card title={sec.title} figure={String(sec.list.length)}>
				<ul class="wishes">
					{#each sec.list as w (w.id)}
						<li class="wish">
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
								<button
									type="submit"
									class="vbtn"
									class:mine={w.mine}
									aria-pressed={w.mine}
									aria-label="{w.mine ? 'Take back your vote for' : 'Vote for'} {w.name}"
								>
									<span class="n">{w.votes}</span>
									<span class="l">{w.mine ? 'Yours' : 'Vote'}</span>
								</button>
							</form>
							<div class="body">
								<div class="head">
									<strong>{w.name}</strong>
									<Badge>{WISH_PRIORITY_WORDS[w.priority]}</Badge>
									<Badge tone={w.status === 'asked' || w.status === 'got' ? 'info' : 'neutral'}>
										{WISH_STATUS_WORDS[w.status]}
									</Badge>
								</div>
								{#if w.why}<p class="why">{w.why}</p>{/if}
								<p class="sub">
									{#if w.from}Suggested by {w.from}.{/if}
									{#if w.link}<a href={w.link} target="_blank" rel="noopener noreferrer">
											{host(w.link)}
										</a>{/if}
								</p>
								{#if data.manage}
									<div class="lead">
										<form
											method="POST"
											action="?/status"
											use:enhance={() =>
												async ({ update }) =>
													update({ reset: false })}
										>
											<input type="hidden" name="id" value={w.id} />
											<Field
												label="Status"
												id="s-{w.id}"
												name="status"
												type="select"
												value={w.status}
												hideLabel
												options={WISH_STATUSES.map((s) => ({
													value: s,
													label: WISH_STATUS_WORDS[s]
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
											<Button type="submit" variant="quiet" size="sm">Archive</Button>
										</form>
									</div>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			</Card>
		{/if}
	{/each}
</div>

<style>
	.wishes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.wish {
		display: flex;
		gap: var(--s-3);
		padding: var(--s-3) 0;
		border-top: 1px solid var(--bd);
	}
	.wish:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.vbtn {
		display: grid;
		place-items: center;
		gap: 0;
		min-width: 3.5rem;
		min-height: 3.5rem;
		border: 1px solid var(--bd);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.vbtn.mine {
		background: var(--accbg);
		border-color: var(--acc);
		color: var(--acc);
	}
	.vbtn:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.n {
		font-weight: var(--w-bold);
		font-size: var(--t-md);
	}
	.l {
		font-size: var(--t-xs);
	}
	.body {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		flex: 1;
	}
	.head {
		display: flex;
		gap: var(--s-2);
		align-items: center;
		flex-wrap: wrap;
	}
	.why {
		margin: 0;
	}
	.sub {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.lead {
		display: flex;
		gap: var(--s-2);
		align-items: center;
		flex-wrap: wrap;
	}
	.form {
		display: grid;
		gap: var(--s-3);
		max-width: 36rem;
	}
	.actions {
		display: flex;
		gap: var(--s-2);
		flex-wrap: wrap;
	}
	.note {
		margin: 0;
		color: var(--ink2);
	}
</style>
