<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// The shoot-day lead (docs/SHOOT-DAY-PLAN.md part 6, DESIGN.md "Shoot day on home"): for someone
	// holding a spot on a shoot today or in the next three days. One card, four times:
	//   soon   the day, when and where, the cheat sheets and the Academy pages to brush up with
	//   eve    "Tomorrow: <shoot>", arrive time, kit reminders, the field card
	//   day    arrive by (start minus 15), where, who is on it (first names), the tricky bits, the
	//          shot list with the crew's shared ticks and the section the clock is in lit, the
	//          shot spots and the field card
	//   after  "I've uploaded" and the upload date
	// The list is `ShotChecklist`, the same one the service page and the shoot board draw, so a tick
	// made in one shows in all three. Words only, never red.
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card } from '#lib/components/ui/index.js';
	import Facts from '#lib/components/events/Facts.svelte';
	import ShotChecklist from '#lib/components/shoots/ShotChecklist.svelte';
	import TrickyBits from '#lib/components/shoots/TrickyBits.svelte';
	import FieldCardLink from '#lib/components/creative/FieldCardLink.svelte';
	import { EVE_REMINDERS, shootDayWords, type ShootDayData } from '#lib/home/shoot-day.js';
	import { clockWords, uploadByWords } from '#lib/shoots.js';
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';

	let { day }: { day: ShootDayData } = $props();

	const words = $derived(shootDayWords(day.state));
	const openHref = $derived(`/my/shoots?open=${encodeURIComponent(day.id)}`);
	const jobWord = $derived(jobName(day.job));
	const when = $derived(
		`${clockWords(day.start)}${day.endTime ? ` to ${clockWords(day.endTime)}` : ''}`
	);
	const crewWords = $derived(
		day.crew.length ? day.crew.map((c) => `${c.name} (${c.job})`).join(', ') : ''
	);
	const pictures = $derived(uploadByWords(day, day.today, fmtDay));
</script>

{#snippet sheets()}
	<section aria-labelledby="sd-sheets">
		<h3 id="sd-sheets" class="sub">Cheat sheets</h3>
		<div class="tiles">
			{#each day.learning.sheets as link, i (link.href)}
				<FieldCardLink job={day.job} shoot={day.id} {link} icon={i ? 'pin' : undefined} />
			{/each}
		</div>
	</section>
{/snippet}
{#snippet guides()}
	{#if day.learning.guides.length}
		<section aria-labelledby="sd-guides">
			<h3 id="sd-guides" class="sub">Brush up in the Academy</h3>
			<div class="tiles">
				{#each day.learning.guides as link (link.href)}
					<FieldCardLink job={day.job} shoot={day.id} {link} icon="book" />
				{/each}
			</div>
		</section>
	{/if}
{/snippet}

<Card
	sem="shoots"
	job={day.job}
	title={day.title}
	figure={day.state === 'soon' ? fmtDay(day.date) : words.label}
	elevation="lifted"
	pad="md"
	tour="shoot-day"
>
	<div class="day stack">
		<Facts
			rows={[
				{
					label: day.state === 'after' ? 'It was' : 'Arrive by',
					value: day.state === 'after' ? when : clockWords(day.arriveBy)
				},
				...(day.state === 'after' ? [] : [{ label: 'Starts', value: when }]),
				{ label: 'Where', value: day.place },
				{ label: 'Your job', value: jobWord },
				{ label: 'With', value: crewWords }
			]}
		/>

		{#if day.state === 'eve'}
			<section aria-labelledby="sd-kit">
				<h3 id="sd-kit" class="sub">Tonight</h3>
				<ul class="plain" role="list">
					{#each EVE_REMINDERS as r (r)}
						<li><span class="dot" aria-hidden="true"></span>{r}</li>
					{/each}
				</ul>
			</section>
			{@render sheets()}
			<TrickyBits situations={day.situations} shoot={day.id} job={day.job} />
			{@render guides()}
			<div class="links">
				<Button variant="secondary" href={openHref} icon="check">Read the shot list</Button>
			</div>
		{:else if day.state === 'soon'}
			{@render sheets()}
			{@render guides()}
			<div class="links">
				<Button variant="secondary" href={openHref} icon="check">Read the shot list</Button>
			</div>
		{:else if day.state === 'day'}
			{@render sheets()}
			<TrickyBits situations={day.situations} shoot={day.id} job={day.job} />
			<ShotChecklist
				id={day.id}
				brief={day.brief}
				today
				job={day.job}
				ticks={day.ticks}
				canTick
				label="Shot list for {day.title}"
			/>
			{@render guides()}
			<div class="links">
				<Button variant="quiet" href={openHref}>Open the shoot</Button>
			</div>
		{:else}
			<section class="after" aria-label="After the shoot">
				{#if day.uploaded}
					<p class="line">
						<Icon name="check" size={16} /> Thank you. You said your pictures are up.
					</p>
				{:else}
					<p class="line">When your pictures are in the hub, say so.</p>
					<div class="links">
						<Button variant="primary" href={openHref} icon="check">I've uploaded</Button>
					</div>
				{/if}
				{#if pictures}<p class="quiet">{pictures}</p>{/if}
			</section>
		{/if}
	</div>
</Card>

<style>
	.day {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.sub {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.plain {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--s-1h);
	}
	.plain li {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
	}
	.dot {
		flex: none;
		width: var(--s-1h);
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--ink2);
		transform: translateY(calc(var(--s-1h) * -1));
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--s-2);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.after {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
</style>
