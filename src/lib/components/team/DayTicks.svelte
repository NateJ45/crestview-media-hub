<script lang="ts">
	// Days to tick, laid out like a calendar: one row a month, the month's name on the left and
	// its days as small date tiles (weekday over the day number) on the right. Each tile is a
	// real checkbox, so the form posts `name=<date>` for every ticked day. A day with a note
	// (a special service) says "Special" on the tile and the note in full under its month.
	// DESIGN.md "Volunteer forms".
	import Icon from '#lib/components/Icon.svelte';
	import { longDate } from '#lib/team.js';

	type Day = { date: string; label: string };

	let {
		days,
		name,
		picked,
		ontoggle,
		legend,
		hint
	}: {
		days: Day[];
		name: string;
		picked: string[];
		ontoggle: (date: string) => void;
		legend: string;
		hint?: string;
	} = $props();

	const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
	const word = (iso: string, o: Intl.DateTimeFormatOptions) =>
		at(iso).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
	// "Thursday, December 24 (Christmas Eve, one service at 5:00 pm)" keeps its bracket as a note.
	const noteOf = (label: string) => /\(([^)]+)\)\s*$/.exec(label)?.[1] ?? '';
	const months = $derived.by(() => {
		const out: { key: string; name: string; days: (Day & { note: string })[] }[] = [];
		for (const d of days) {
			const key = d.date.slice(0, 7);
			let m = out.find((x) => x.key === key);
			if (!m) out.push((m = { key, name: word(d.date, { month: 'long' }), days: [] }));
			m.days.push({ ...d, note: noteOf(d.label) });
		}
		return out;
	});
</script>

<fieldset class="ticks">
	<legend>{legend}</legend>
	{#if hint}<p class="hint">{hint}</p>{/if}
	<div class="months">
		{#each months as m (m.key)}
			<div class="month">
				<span class="mname" aria-hidden="true">{m.name}</span>
				<ul class="row" aria-label={m.name}>
					{#each m.days as d (d.date)}
						<li>
							<label class="day" class:special={!!d.note}>
								<input
									type="checkbox"
									{name}
									value={d.date}
									checked={picked.includes(d.date)}
									onchange={() => ontoggle(d.date)}
									aria-label="Away on {longDate(d.date)}{d.note ? `, ${d.note}` : ''}"
								/>
								<span class="wd">{word(d.date, { weekday: 'short' })}</span>
								<span class="num">{word(d.date, { day: 'numeric' })}</span>
								<span class="st">
									<span class="on"><Icon name="close" size={14} stroke={2.6} /> Away</span>
									<span class="off">{d.note ? 'Special' : 'Free'}</span>
								</span>
							</label>
						</li>
					{/each}
				</ul>
				{#each m.days.filter((d) => d.note) as d (d.date)}
					<p class="note">
						{word(d.date, { weekday: 'short' })}
						{word(d.date, { day: 'numeric' })}: {d.note}
					</p>
				{/each}
			</div>
		{/each}
	</div>
</fieldset>

<style>
	.ticks {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		float: left;
		width: 100%;
		padding: 0;
		font-weight: var(--w-semi);
	}
	.hint {
		margin: calc(var(--s-2) * -1) 0 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.months {
		display: grid;
		gap: var(--s-4);
	}
	.month {
		display: grid;
		grid-template-columns: 6.5rem minmax(0, 1fr);
		column-gap: var(--s-3);
		row-gap: var(--s-2);
		align-items: start;
	}
	.mname {
		padding-top: var(--s-3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.row {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.note {
		grid-column: 2;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (max-width: 479.98px) {
		.row {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: var(--s-1);
		}
		.month {
			grid-template-columns: minmax(0, 1fr);
		}
		.mname {
			padding-top: 0;
		}
		.note {
			grid-column: 1;
		}
	}
	.day {
		position: relative;
		display: grid;
		justify-items: center;
		gap: var(--s-h);
		padding: var(--s-2) var(--s-1);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring-2);
		cursor: pointer;
		line-height: var(--lh-tight);
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.day input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.wd {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.num {
		font-family: var(--font-num);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.st {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.on {
		display: none;
		align-items: center;
		gap: var(--s-h);
		font-weight: var(--w-semi);
		color: var(--acc);
	}
	.special .off {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.day:has(input:checked) {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.day:has(input:checked) .on {
		display: inline-flex;
	}
	.day:has(input:checked) .off {
		display: none;
	}
	.day:has(input:focus-visible) {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring, as ChoiceChip */
		outline-offset: 2px; /* raw-ok: the focus ring, as ChoiceChip */
	}
	@media (hover: hover) {
		.day:hover {
			box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink3);
		}
		.day:has(input:checked):hover {
			box-shadow: var(--ring-acc);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.day {
			transition: none;
		}
	}
</style>
