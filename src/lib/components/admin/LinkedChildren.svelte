<script lang="ts">
	// Linked children (docs/GUARDIANS-PLAN.md): a guardian's ask waits here for a leader. OK picks the
	// child's Roster row (or adds them with no email of their own) and writes the Roster's Guardian
	// column through the Sheet; nobody is emailed. A guardian is a first name or "not on the team",
	// never an address. Ended links stay in the record, never deleted.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card, EmptyState, Field } from '#lib/components/ui/index.js';
	import { agoWords } from '#lib/admin-queue.js';
	import ChildDevices from '#lib/components/team/ChildDevices.svelte';

	type Props = {
		data: {
			asks: { id: number; name: string; jobs: string; askedAt: string; who: string }[];
			linked: {
				id: number;
				child: string;
				who: string;
				adult?: boolean;
				devices: { id: string; name: string; lastSeen: string; shared: boolean }[];
			}[];
			roster: string[];
		};
		form?: { id?: number; message?: string } | null;
		/** The names of the page's actions: Safeguarding calls them childOk...; the old page's names are the default. */
		act?: Partial<Record<'ok' | 'decline' | 'keep' | 'end' | 'signOut', string>>;
	};
	let { data, form, act = {} }: Props = $props();
	const to = (k: 'ok' | 'decline' | 'keep' | 'end' | 'signOut') => `?/${act[k] ?? k}`;
	let picks = $state<Record<number, string>>({});
	let names = $state<Record<number, string>>({});
	const now = Date.now();
	const options = $derived([
		{ value: '', label: 'Pick their row on the Roster' },
		{ value: '__new', label: 'Add them to the Roster' },
		...data.roster.map((r) => ({ value: r, label: r }))
	]);
	const note = (id: number) => (form && 'id' in form && form.id === id ? form.message : '');
</script>

<div class="stack">
	<Card sem="people" title="Waiting for a leader" figure={data.asks.length || undefined}>
		{#if data.asks.length}
			<ul class="asks">
				{#each data.asks as a (a.id)}
					<li>
						<div class="who">
							<strong>{a.name}</strong>
							<span class="meta">
								{a.who}. Asked {agoWords(a.askedAt, now)}.{a.jobs
									? ` Interested in: ${a.jobs}.`
									: ''}
							</span>
						</div>
						<form
							method="POST"
							action={to('ok')}
							class="ok"
							use:busyEnhance={{ toast: true, reset: false }}
						>
							<input type="hidden" name="id" value={a.id} />
							<Field
								label="Their row on the Roster"
								id="gl-pick-{a.id}"
								name="child"
								type="select"
								{options}
								bind:value={() => picks[a.id] ?? '', (v) => (picks[a.id] = v)}
							/>
							{#if picks[a.id] === '__new'}
								<Field
									label="Their full name"
									id="gl-name-{a.id}"
									name="fullName"
									bind:value={() => names[a.id] ?? '', (v) => (names[a.id] = v)}
									maxlength={80}
								/>
								<Field
									label="Put them on the rota now"
									id="gl-on-{a.id}"
									name="onRota"
									type="checkbox"
									hint="Leave this off and their parent sees them greyed, Not on a rota yet, until a leader puts them on one."
								/>
							{/if}
							<div class="btns">
								<Button type="submit">Say yes</Button>
							</div>
							{#if note(a.id)}<p class="say" role="status">{note(a.id)}</p>{/if}
						</form>
						<form
							method="POST"
							action={to('decline')}
							use:busyEnhance={{ toast: true, reset: false }}
						>
							<input type="hidden" name="id" value={a.id} />
							<Button type="submit" variant="secondary" size="sm">Close this ask</Button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<EmptyState variant="line" title="Nobody is waiting." />
		{/if}
	</Card>

	{#if data.linked.some((l) => l.adult)}
		<Card sem="people" title="Turned 18">
			<p class="meta">
				Do they have their own email now? Add it on the Roster, then end the link or keep it.
				Nothing changes until you choose.
			</p>
			<ul class="asks">
				{#each data.linked.filter((l) => l.adult) as l (l.id)}
					<li class="row">
						<div class="who">
							<strong>{l.child}</strong>
							<span class="meta">{l.who}.</span>
						</div>
						<div class="btns">
							<form
								method="POST"
								action={to('keep')}
								use:busyEnhance={{ toast: true, reset: false }}
							>
								<input type="hidden" name="id" value={l.id} />
								<Button type="submit" variant="secondary" size="sm">Keep the link</Button>
							</form>
							<form
								method="POST"
								action={to('end')}
								use:busyEnhance={{ toast: true, reset: false }}
							>
								<input type="hidden" name="id" value={l.id} />
								<Button type="submit" variant="secondary" size="sm">End the link</Button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}

	<Card sem="people" title="Linked" pad={data.linked.length ? 'md' : 'line'}>
		{#if data.linked.length}
			<ul class="asks">
				{#each data.linked as l (l.id)}
					<li class="row">
						<div class="who">
							<strong>{l.child}</strong>
							<span class="meta">Signs in through a guardian. {l.who}.</span>
						</div>
						<form method="POST" action={to('end')} use:busyEnhance={{ toast: true, reset: false }}>
							<input type="hidden" name="id" value={l.id} />
							<Button type="submit" variant="secondary" size="sm">End the link</Button>
						</form>
						<div class="devs">
							<ChildDevices
								name={l.child.trim().split(/\s+/)[0] || l.child}
								linkId={l.id}
								devices={l.devices}
								action={to('signOut')}
							/>
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<EmptyState variant="line" title="No children are linked yet." />
		{/if}
	</Card>
</div>

<style>
	.stack {
		display: grid;
		gap: var(--gutter);
	}
	.asks {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-4);
	}
	.asks li {
		display: grid;
		gap: var(--s-3);
	}
	.asks li.row {
		grid-template-columns: 1fr auto;
		align-items: center;
	}
	.devs {
		grid-column: 1 / -1;
	}
	.btns {
		display: flex;
		gap: var(--s-2);
	}
	.who {
		display: grid;
		gap: var(--s-1);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.ok {
		display: grid;
		gap: var(--s-3);
		max-width: 28rem;
	}
	.say {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
