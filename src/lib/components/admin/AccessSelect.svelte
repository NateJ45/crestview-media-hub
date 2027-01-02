<script lang="ts">
	// One person's place on one team, as a select on their own row (Roles and access): Not on
	// it, Member or Leader. When the rota puts them on the team (Training tab, schedule, Creative
	// or band rota) Member is the floor: "Not on it" is left out, the tooltip says why, and in a
	// person's sheet (`full`) the option itself says "from the rota".
	// AV Leader is the AV leaders list, which only Roster people can be on. Picking a value calls
	// `onpick`; the page saves it at once and offers Undo. Sizes are the density tokens.
	import type { Place, TeamPlace } from '#lib/server/access-screen.js';

	let {
		place,
		who,
		teamLabel,
		leaderAllowed = true,
		busy = false,
		full = false,
		onpick
	}: {
		place: TeamPlace;
		/** The person's name, for the spoken label. */
		who: string;
		teamLabel: string;
		/** False for AV and someone off the Roster: the leaders list is Roster names. */
		leaderAllowed?: boolean;
		busy?: boolean;
		/** Fill the width it is given (a person's sheet) instead of the table's compact width. */
		full?: boolean;
		onpick: (value: Place) => void;
	} = $props();

	const options = $derived([
		...(place.floor ? [] : [{ value: 'none', label: 'Not on it' }]),
		{ value: 'member', label: place.floor && full ? 'Member, from the schedule' : 'Member' },
		...(leaderAllowed || place.place === 'lead' ? [{ value: 'lead', label: 'Leader' }] : [])
	]);
</script>

<select
	class="input pick"
	class:full
	class:on={place.place !== 'none'}
	class:lead={place.place === 'lead'}
	aria-label="{who} on {teamLabel}"
	value={place.place}
	disabled={busy}
	title={place.floor ? `On ${teamLabel} from the schedule: ${place.from.join(', ')}` : undefined}
	onchange={(e) => onpick((e.currentTarget as HTMLSelectElement).value as Place)}
>
	{#each options as o (o.value)}
		<option value={o.value}>{o.label}</option>
	{/each}
</select>

<style>
	/* The table's compact select: the control height, a short width, the quiet ink when empty. */
	.pick {
		width: 100%;
		min-width: 8rem;
		min-height: var(--btn-h);
		padding-left: var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.pick.full {
		width: 100%;
		min-height: var(--input-h);
		font-size: var(--t-base);
	}
	.pick.on {
		color: var(--ink);
		font-weight: var(--w-medium);
	}
	.pick.lead {
		border-color: var(--acc);
		font-weight: var(--w-semi);
	}
	.pick:disabled {
		cursor: progress;
	}
</style>
