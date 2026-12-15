<script lang="ts">
	// "How often" (DESIGN.md "Rota setup"): the choices are sentences read from the first date,
	// some weeks of the month are chips, and the next dates are shown under them. It posts one
	// field, `repeat` (`repeat-rule.ts`; '' is once).
	import { untrack } from 'svelte';
	import { expand } from '#lib/motion.js';
	import { Chip, ChipRow, Field, Hidden } from '#lib/components/ui/index.js';
	import {
		MONTH_WEEKS,
		isDay,
		monthWeeks,
		monthlyRule,
		namedDay,
		ruleDates,
		ruleWords,
		weeksFrom
	} from '#lib/repeat-rule.js';
	import { endOfNextYear } from '#lib/rota-housekeeping.js';
	import { dayDate } from '#lib/team.js';

	let {
		id,
		start,
		rule = $bindable(''),
		once = false,
		yearly = false,
		until = ''
	}: {
		id: string;
		/** The first date: the weekday, the alternate weeks and the yearly day are read from it. */
		start: string;
		rule?: string;
		/** Offer "Does not repeat". */
		once?: boolean;
		/** Offer the yearly choices (a special service). */
		yearly?: boolean;
		/** The last day, when there is one. */
		until?: string;
	} = $props();

	const WEEKS: Record<string, string> = {
		'1': 'First',
		'2': 'Second',
		'3': 'Third',
		'4': 'Fourth',
		last: 'Last'
	};
	const kindOf = (r: string) => (r.startsWith('monthly:') ? 'monthly' : r);

	let kind = $state(untrack(() => kindOf(rule)));
	let weeks = $state<string[]>(
		untrack(() => (monthWeeks(rule).length ? monthWeeks(rule) : weeksFrom(start)))
	);
	/** Weeks the person has not chosen themselves follow the first date. */
	let picked = $state(untrack(() => monthWeeks(rule).length > 0));
	const base = $derived(isDay(start) ? start : '');
	const chosen = $derived(picked || !base ? weeks : weeksFrom(base));
	const named = $derived(base ? namedDay(base) : null);

	$effect(() => {
		let next = kind === 'monthly' ? monthlyRule(chosen) : kind;
		// A named day that no longer matches the date falls back to the plain yearly one.
		if (kind.startsWith('yearly:') && kind.slice(7) !== named) next = 'yearly';
		if (next !== untrack(() => rule)) rule = next;
	});
	// Set from outside (the sheet opening again).
	$effect.pre(() => {
		const r = rule;
		untrack(() => {
			if (r.startsWith('monthly:') ? kind !== 'monthly' : kind !== r) {
				kind = kindOf(r);
				picked = monthWeeks(r).length > 0;
				if (picked) weeks = monthWeeks(r);
			}
		});
	});

	const options = $derived([
		...(once ? [{ value: '', label: 'Does not repeat' }] : []),
		{ value: 'weekly', label: base ? ruleWords('weekly', base) : 'Every week' },
		{ value: 'fortnightly', label: base ? ruleWords('fortnightly', base) : 'Every other week' },
		{ value: 'monthly', label: 'Some weeks of the month' },
		...(yearly
			? [{ value: 'yearly', label: base ? ruleWords('yearly', base) : 'Every year' }]
			: []),
		...(yearly && named ? [{ value: `yearly:${named}`, label: `Every year on ${named}` }] : [])
	]);

	function toggle(week: string) {
		const next = chosen.includes(week) ? chosen.filter((w) => w !== week) : [...chosen, week];
		if (!next.length) return;
		weeks = next;
		picked = true;
	}

	const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
	const dates = $derived(
		rule && base ? ruleDates(rule, base, base, endOfNextYear(today), until) : []
	);
	const preview = $derived.by(() => {
		if (!rule || !base) return '';
		if (!dates.length) return 'No dates before the end of next year yet.';
		const next = dates.slice(0, 3).map(dayDate).join('; ');
		const count = `${dates.length} ${dates.length === 1 ? 'date' : 'dates'}`;
		return `${ruleWords(rule, base)}. Next: ${next}. ${count} to the end of ${endOfNextYear(today).slice(0, 4)}.`;
	});
</script>

<Field label="How often" {id} type="select" {options} bind:value={kind} />
{#if kind === 'monthly'}
	<div transition:expand>
		<ChipRow label="Weeks of the month" wrap>
			{#each MONTH_WEEKS as week (week)}
				<Chip label={WEEKS[week]} selected={chosen.includes(week)} onclick={() => toggle(week)} />
			{/each}
		</ChipRow>
	</div>
{/if}
<Hidden fields={{ repeat: rule }} />
{#if preview}<p class="preview" aria-live="polite">{preview}</p>{/if}

<style>
	.preview {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
</style>
