<script lang="ts">
	// The band's part of the Times section (docs/LEADER-PAGES-PLAN.md step 11, the old band desk's
	// Details sheet): what a band reader sees (the rehearsal words, notes, what is still short) and,
	// for a worship leader, the "band needed" switch with Undo, the rehearsal words and notes form,
	// who is away, and putting a worship team person who is not on the band yet on an open seat.
	// Every write is the page's own action on the version the page showed; the server checks again.
	import { tick } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Field, StatusChip } from '#lib/components/ui/index.js';
	import Switch from '#lib/components/ui/Switch.svelte';
	import { expand } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { BandDetail, BandPart } from '#lib/service-times.js';
	import { postLead, saidAndTold } from './lead-post.js';

	let {
		band,
		planned = {}
	}: {
		band: BandPart;
		/** The day and time of a rehearsal set on the band's own list, by service. */
		planned?: Record<string, string>;
	} = $props();

	let editing = $state<string | null>(null);
	let saving = $state(false);
	let adding = $state(false);
	let person = $state('');
	let seat = $state('');

	const current = (key: string) => band.services.find((s) => s.key === key);

	/** Turns the band on or off for one service; Undo is the same write the other way. */
	async function toggle(s: BandDetail, on: boolean) {
		const said = on ? `The band is needed for ${s.title}.` : `No band for ${s.title}.`;
		const r = await postLead('bandNeeded', {
			serviceKey: s.key,
			version: String(s.version),
			needed: on ? 'yes' : 'no'
		});
		if (!r.ok) return toast.show({ message: r.message, tone: 'error' });
		toast.show({
			message: said,
			tone: 'ok',
			undo: async () => {
				const u = await postLead('bandNeeded', {
					serviceKey: s.key,
					version: String(current(s.key)?.version ?? s.version),
					needed: on ? 'no' : 'yes'
				});
				if (!u.ok) throw new Error(u.message);
			}
		});
	}

	async function change(s: BandDetail) {
		editing = s.key;
		await tick();
		document.getElementById(`band-words-${s.key}`)?.focus();
	}
	async function close(key: string) {
		editing = null;
		await tick();
		document.querySelector<HTMLElement>(`[data-band-edit="${key}"]`)?.focus();
	}

	async function putOn() {
		const [serviceKey, positionId, n] = seat.split('|');
		if (!person || !serviceKey) return;
		adding = true;
		const r = await postLead('bandSlot', { serviceKey, positionId, seat: n, person, expected: '' });
		adding = false;
		if (!r.ok) return toast.show({ message: r.message, tone: 'error' });
		toast.show({ message: saidAndTold('Put on the band and on the seat.', r), tone: 'ok' });
		person = '';
		seat = '';
	}
</script>

<section class="bandpart" aria-labelledby="t-band">
	<h3 id="t-band">Band</h3>
	<ul class="rows">
		{#each band.services as s (s.key)}
			<li>
				<span class="name">{s.title}</span>
				<span class="val" class:unset={!s.needed || !(s.words || planned[s.title])}>
					{#if !s.needed}No band{:else}{s.words || planned[s.title] || 'Rehearsal not set'}{/if}
				</span>
				<span class="act">
					{#if band.edit}
						{#key s.version}
							<Switch
								box
								checked={s.needed}
								label="The band is needed, {s.title}"
								onchange={(on) => toggle(s, on)}
							/>
						{/key}
					{/if}
				</span>
				{#if s.needed}
					{#if s.notes}<p class="note">{s.notes}</p>{/if}
					{#if s.short.length}
						<p class="flags">
							<StatusChip state="state-check" label="Short: {s.short.join(', ')}" />
						</p>
					{/if}
					{#if s.away}<p class="note">Away: {s.away}</p>{/if}
					{#if band.edit && editing !== s.key}
						<p class="more">
							<Button variant="quiet" size="sm" data-band-edit={s.key} onclick={() => change(s)}>
								Change words and notes<span class="visually-hidden">, {s.title}</span>
							</Button>
						</p>
					{/if}
					{#if band.edit && editing === s.key}
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<form
							class="edit"
							method="post"
							action="?/bandWords"
							onkeydown={(e) => {
								if (e.key === 'Escape') close(s.key);
							}}
							transition:expand
							use:busyEnhance={{
								busy: (b) => (saving = b),
								toast: true,
								after: (res) => {
									if (res.type === 'success') close(s.key);
								}
							}}
						>
							<input type="hidden" name="serviceKey" value={s.key} />
							<input type="hidden" name="version" value={s.version} />
							<Field
								type="textarea"
								id="band-words-{s.key}"
								name="rehearsalAt"
								label="Rehearsal, {s.title}"
								hint="When and where, in your own words."
								value={s.rehearsalAt}
								rows={2}
								max={200}
								optional
							/>
							<Field
								type="textarea"
								id="band-notes-{s.key}"
								name="notes"
								label="Notes, {s.title}"
								value={s.notes}
								rows={3}
								max={400}
								optional
							/>
							<div class="buttons">
								<Button type="submit" size="sm" busy={saving}>Save</Button>
								<Button variant="quiet" size="sm" onclick={() => close(s.key)}>Cancel</Button>
							</div>
						</form>
					{/if}
				{/if}
			</li>
		{/each}
	</ul>

	{#if band.edit && band.addable.length && band.open.length}
		<form
			class="add"
			onsubmit={(e) => {
				e.preventDefault();
				void putOn();
			}}
		>
			<Field
				type="select"
				id="band-add-person"
				label="Put on the band"
				hint="A worship team person who is not on the band yet."
				bind:value={person}
				options={[
					{ value: '', label: 'Pick a person' },
					...band.addable.map((a) => ({ value: a.key, label: a.label }))
				]}
			/>
			<Field
				type="select"
				id="band-add-seat"
				label="On this seat"
				bind:value={seat}
				options={[{ value: '', label: 'Pick a seat' }, ...band.open]}
			/>
			<div class="buttons">
				<Button type="submit" size="sm" busy={adding} disabled={!person || !seat}>Put on</Button>
			</div>
		</form>
	{/if}
</section>

<style>
	.bandpart {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	h3 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	@media (min-width: 1024px) {
		h3 {
			display: none;
		}
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows > li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) 0;
		border-top: 1px solid var(--ln);
	}
	.rows > li:first-child {
		border-top: 0;
	}
	.name {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.val {
		grid-column: 1;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		overflow-wrap: break-word;
	}
	.val.unset {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.act {
		grid-column: 2;
		grid-row: 1 / span 2;
		justify-self: end;
	}
	.note,
	.flags,
	.more,
	.edit {
		grid-column: 1 / -1;
		margin: 0;
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.edit,
	.add {
		display: grid;
		gap: var(--s-2);
		padding-block: var(--s-2);
		max-width: 24rem;
	}
	.add {
		border-top: 1px solid var(--ln);
	}
	.buttons {
		display: flex;
		gap: var(--s-2);
	}
</style>
