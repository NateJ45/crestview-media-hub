<script lang="ts">
	// "What I have" on the shoot board (docs/DESIGN.md "Kit bag"): the kit the person has out,
	// each with its due day and one "Bring back" button, and "Take kit" which opens a sheet of
	// what is in the cupboard to tick, optionally for one of the shoots they hold a spot on (then
	// it is due the day after). A leader also sees everything that is out, with "Mark as back".
	// Plain words, first names only, past due is never red. Posts to /my/kit.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import { GEAR_JOB_WORDS, gearHref, type GearJob } from '#lib/gear.js';
	import { addDays, DEFAULT_LOAN_DAYS, dayWords, MAX_LOAN_DAYS, loanWords } from '#lib/kit.js';
	import type { KitLine } from '#lib/server/gear-loans.js';
	import { toast } from '#lib/toast.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import { linkMenu, contextMenu } from '#lib/components/ui/context-menu.svelte.js';

	let {
		kit,
		shoots,
		today,
		canTake,
		leader
	}: {
		kit: {
			mine: KitLine[];
			shelf: { id: string; name: string; job: string }[];
			everything: KitLine[];
		};
		/** Shoots the person holds a spot on, soonest first. */
		shoots: { id: string; title: string; date: string }[];
		today: string;
		canTake: boolean;
		leader: boolean;
	} = $props();

	let open = $state(false);
	let busy = $state(false);
	let shoot = $state('');
	// svelte-ignore state_referenced_locally
	let dueOn = $state(addDays(today, DEFAULT_LOAN_DAYS));
	const others = $derived(kit.everything.filter((k) => !k.mine));
	const groups = $derived(
		(['photo', 'video'] as const)
			.map((j) => ({ job: j, items: kit.shelf.filter((g) => g.job === j) }))
			.filter((g) => g.items.length)
	);
	const shootOptions = $derived([
		{ value: '', label: 'Not for a particular shoot' },
		...shoots.map((s) => ({ value: s.id, label: `${s.title}, ${dayWords(s.date)}` }))
	]);
	// Only worth showing when there is something to say or do.
	const show = $derived(kit.mine.length || kit.shelf.length || others.length);

	type Done = {
		result: { type: string; data?: Record<string, unknown> };
	};
	const run =
		(ok: string, close = false) =>
		() => {
			busy = true;
			return async ({ result }: Done) => {
				// The action lives on /my/kit, so stay here and just refresh this page's data.
				await invalidateAll();
				busy = false;
				if (result.type === 'success') {
					toast.show({ message: ok, tone: 'ok' });
					if (close) open = false;
				} else if (result.type === 'failure')
					toast.show({ message: String(result.data?.message ?? 'That did not work.') });
			};
		};
</script>

{#if show}
	<section class="have" data-tour="kit-have" aria-labelledby="kit-have-h">
		<header>
			<h2 id="kit-have-h">What I have</h2>
			{#if canTake && kit.shelf.length}
				<Button size="sm" variant="secondary" icon="plus" onclick={() => (open = true)}>
					Take kit
				</Button>
			{/if}
		</header>

		{#if kit.mine.length}
			<ul>
				{#each kit.mine as k (k.id)}
					<li
						use:contextMenu={() =>
							linkMenu(k.name, gearHref(k.gearId), [
								{
									label: 'Bring back',
									icon: 'check',
									onselect: () =>
										menuAction('/my/kit?/bring', { gear: k.gearId }, 'Back in the cupboard.')
								}
							])}
					>
						<a class="what" href={gearHref(k.gearId)}>
							<span class="name">{k.name}</span>
							<span class="when">{loanWords(k, today)}</span>
						</a>
						<form method="POST" action="/my/kit?/bring" use:enhance={run('Back in the cupboard.')}>
							<input type="hidden" name="gear" value={k.gearId} />
							<Button type="submit" size="sm" variant="quiet" {busy}>Bring back</Button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="none">Nothing out under your name.</p>
		{/if}

		{#if leader && others.length}
			<h3>Out with the team</h3>
			<ul>
				{#each others as k (k.id)}
					<li
						use:contextMenu={() =>
							linkMenu(k.name, gearHref(k.gearId), [
								{
									label: 'Mark as back',
									icon: 'check',
									onselect: () =>
										menuAction('/my/kit?/bring', { gear: k.gearId }, 'Marked as back.')
								}
							])}
					>
						<a class="what" href={gearHref(k.gearId)}>
							<span class="name">{k.name}</span>
							<span class="when">{loanWords(k, today)}</span>
						</a>
						<form method="POST" action="/my/kit?/bring" use:enhance={run('Marked as back.')}>
							<input type="hidden" name="gear" value={k.gearId} />
							<Button type="submit" size="sm" variant="quiet" {busy}>Mark as back</Button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

{#snippet foot()}
	<Button type="submit" form="kit-take" {busy} busyLabel="Taking">Take these</Button>
{/snippet}

<Sheet bind:open title="Take kit" side="right" veil="light" closeLabel="Close" footer={foot}>
	<form
		id="kit-take"
		class="take"
		method="POST"
		action="/my/kit?/take"
		use:enhance={run('That kit is yours until it is due back.', true)}
	>
		{#each groups as g (g.job)}
			<fieldset>
				<legend>{GEAR_JOB_WORDS[g.job as GearJob]}</legend>
				{#each g.items as i (i.id)}
					<label class="pick">
						<input type="checkbox" name="gear" value={i.id} />
						<span>{i.name}</span>
					</label>
				{/each}
			</fieldset>
		{/each}
		{#if shoots.length}
			<Field
				label="For which shoot?"
				id="kit-shoot"
				type="select"
				name="shoot"
				bind:value={shoot}
				options={shootOptions}
				hint="Kit for a shoot is due back the day after it."
			/>
		{/if}
		{#if !shoot}
			<Field
				label="Back by"
				id="kit-due"
				type="date"
				name="dueOn"
				bind:value={dueOn}
				min={today}
				max={addDays(today, MAX_LOAN_DAYS)}
			/>
		{/if}
	</form>
</Sheet>

<style>
	.have {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--bd);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	h3 {
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 3rem;
		border-top: var(--ring-w-1) solid var(--bd);
	}
	li:first-child {
		border-top: 0;
	}
	.what {
		display: grid;
		min-width: 0;
		padding: var(--s-2) 0;
		color: inherit;
		text-decoration: none;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.when {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.what:hover .name {
		text-decoration: underline;
	}
	.what:focus-visible {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.take {
		display: grid;
		gap: var(--s-4);
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.pick {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: max(var(--btn-h), var(--tap, 44px));
		cursor: pointer;
	}
	.pick input {
		inline-size: 1.25rem;
		block-size: 1.25rem;
		accent-color: var(--acc);
	}
	.pick:has(input:focus-visible) {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
</style>
