<script lang="ts">
	// The coordinator Today card for the Sunday just served (or today's): who was on, thank them
	// all in one go, and open the recap.
	import ThanksButton from '../thanks/ThanksButton.svelte';
	import { Button, Card } from '../ui/index.js';
	import { firstName } from '#lib/recap.js';
	import { sundayShelved } from '#lib/sunday-shelf.js';
	import { shortDate } from '#lib/team.js';
	import { plural } from '#lib/format.js';

	let { date, team }: { date: string; team: string[] } = $props();
</script>

<Card
	title="Served {shortDate(date)}"
	sem="this-sunday"
	figure={plural(team.length, 'person', 'people')}
	pad="md"
>
	<p>{team.map(firstName).join(', ')}</p>
	<div class="row">
		<ThanksButton
			team
			sunday={date}
			label="Thank the team"
			heading="Thanks for {shortDate(date)}"
			who="It goes to everyone who served that day: {team.map(firstName).join(', ')}."
		/>
		{#if !sundayShelved('recap')}
			<Button href="/admin/recap?date={date}" variant="quiet" size="sm" iconEnd="arrow-right">
				Sunday recap
			</Button>
		{/if}
	</div>
</Card>

<style>
	p {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
