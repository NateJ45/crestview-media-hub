<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// The one sheet that posts a new shoot or changes one (docs/REFERENCE.md "Shoot board"), for
	// leaders (`shoots.manage`): the form, "Ask someone", and Archive or Bring back at the foot.
	// It is drawn once on the Shoots page, and the page's "Post a shoot" button, the leaders' table
	// and a card's menu open it (`openNew`, `openEdit`). It posts to the page's own actions
	// (`?/save`, `?/ask`, `?/withdrawAsk`, `?/status`).
	// "Ask someone": an upcoming open shoot with a spot left leads its sheet with a picker of the
	// Creative rota; the person answers Yes or No in For you and a yes is their own guarded claim.
	// "Post a shoot" from another page links to the Shoots page with ?new=1, read here (never in the
	// load), which opens the empty sheet once. A chat message's "Add to the shoot board" opens it
	// with the message's words as the brief (`data.prefill`).
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate, replaceState } from '$app/navigation';
	import ShootFields from '#lib/components/shoots/ShootFields.svelte';
	import { emptyShoot, valuesOf, type ShootValues } from '#lib/components/shoots/shoot-values.js';
	import type { ShootTemplate } from '#lib/shoot-templates.js';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import type { Shoot } from '#lib/shoots.js';

	let {
		data,
		form
	}: {
		data: {
			shoots: Shoot[];
			today: string;
			prefill?: string | null;
			/** "Start from a template": the published list, else the built-in ones. */
			templates?: ShootTemplate[];
			/** "Ask someone": the Creative rota's names, and each upcoming shoot's asks. */
			askable?: string[];
			asks?: Record<string, { id: string; person: string; open: boolean; words: string }[]>;
		};
		form?: { message?: string } | null;
	} = $props();

	let open = $state(false);
	let busy = $state(false);
	let id = $state('');
	let values = $state<ShootValues>(emptyShoot());
	// Each opening of the sheet starts the fields afresh.
	let opened = $state(0);

	export function openNew() {
		id = '';
		values = emptyShoot();
		opened++;
		open = true;
	}
	export function openEdit(s: Shoot) {
		id = s.id;
		values = valuesOf(s);
		opened++;
		open = true;
	}
	// A chat message's "Add to the shoot board": the New shoot sheet opens with its words as the
	// brief (server/chat-prefill.ts); the save is the same action and checks as a typed one.
	let prefilled = false;
	$effect(() => {
		const words = data.prefill;
		if (prefilled || !words) return;
		prefilled = true;
		untrack(() => {
			openNew();
			values.brief = words;
		});
	});
	const editing = $derived(data.shoots.find((s) => s.id === id));
	// "Ask someone" shows for an open shoot still to come with a spot left.
	const askHere = $derived(
		!!editing &&
			editing.status === 'open' &&
			editing.date >= data.today &&
			editing.claims.length < editing.needs &&
			!!data.askable
	);
	const shootAsks = $derived((id && data.asks?.[id]) || []);
	const askOptions = $derived.by(() => {
		const holds = new Set(editing?.claims.map((c) => c.person) ?? []);
		const waiting = new Set(shootAsks.filter((a) => a.open).map((a) => a.person));
		return [
			{ value: '', label: 'Pick someone' },
			...(data.askable ?? [])
				.filter((n) => !holds.has(n) && !waiting.has(n))
				.map((n) => ({ value: n, label: n }))
		];
	});
	let askPerson = $state('');
	let askJob = $state('photo');
	let asking = $state(false);
	// ?new=1 opens the empty sheet once, then leaves the address so a reload does not open it
	// again. It waits for the page's own transition to finish first: opening the sheet
	// mid-transition aborts it (a console error).
	afterNavigate(async () => {
		if (page.url.searchParams.get('new') !== '1') return;
		await document.activeViewTransition?.finished.catch(() => {});
		openNew();
		const u = new URL(page.url.href);
		u.searchParams.delete('new');
		replaceState(u, page.state);
	});
</script>

<Sheet bind:open title={id ? 'Edit the shoot' : 'Post a shoot'}>
	{#if askHere}
		<section class="ask-someone" aria-labelledby="ask-h">
			<h3 id="ask-h" class="ask-h">Ask someone</h3>
			<p class="ask-hint">
				They get a Yes or No in For you. Yes gives them the spot; No comes back to you.
			</p>
			{#if shootAsks.length}
				<ul class="asked">
					{#each shootAsks as a (a.id)}
						<li>
							<span>{a.words}</span>
							{#if a.open}
								<form method="POST" action="?/withdrawAsk" use:enhance>
									<input type="hidden" name="ask" value={a.id} />
									<Button
										type="submit"
										variant="quiet"
										size="sm"
										aria-label="Take back the ask to {a.person}"
									>
										Take back
									</Button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<form
				method="POST"
				action="?/ask&id={id}"
				class="ask-row"
				use:enhance={() => {
					asking = true;
					return async ({ update, result }) => {
						await update({ reset: false });
						if (result.type === 'success') askPerson = '';
						asking = false;
					};
				}}
			>
				<Field
					label="Who"
					id="ask-person"
					name="person"
					type="select"
					options={askOptions}
					bind:value={askPerson}
				/>
				{#if editing?.kind === 'both'}
					<Field
						label="Doing"
						id="ask-job"
						name="job"
						type="select"
						options={[
							{ value: 'photo', label: jobName('photo') },
							{ value: 'video', label: jobName('video') }
						]}
						bind:value={askJob}
					/>
				{/if}
				<Button type="submit" variant="secondary" disabled={!askPerson || asking}>
					{asking ? 'Asking...' : 'Ask'}
				</Button>
			</form>
		</section>
	{/if}
	<form
		id="shoot-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				busy = false;
			};
		}}
	>
		{#if form?.message && open}<Notice bad>{form.message}</Notice>{/if}
		{#key opened}
			<ShootFields bind:values isNew={!id} templates={data.templates} />
		{/key}
	</form>
	{#if id}
		<form
			method="POST"
			action="?/status&id={id}&to={editing?.status === 'archived' ? 'open' : 'archived'}"
			class="put-away"
			use:enhance={() =>
				async ({ update }) => {
					open = false;
					await update({ reset: false });
				}}
		>
			<Button type="submit" variant="quiet">
				{editing?.status === 'archived' ? 'Bring this shoot back' : 'Archive this shoot'}
			</Button>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="shoot-form" disabled={busy}>
			{busy ? 'Saving...' : id ? 'Save changes' : 'Post the shoot'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.ask-someone {
		display: grid;
		gap: var(--s-2);
		padding-bottom: var(--s-4);
		margin-bottom: var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.ask-h {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.ask-hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.asked {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.asked li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.ask-row {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
	}
	.ask-row > :global(*:first-child) {
		flex: 1 1 12rem;
		min-width: 0;
	}
	.put-away {
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
</style>
