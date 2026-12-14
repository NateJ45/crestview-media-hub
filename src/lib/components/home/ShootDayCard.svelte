<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// The shoot-day lead (docs/SHOOT-DAY-PLAN.md part 6, DESIGN.md "Shoot day on home"): for someone
	// holding a spot on a shoot today, or tomorrow after 5pm. One card in three parts of the day:
	//   eve    "Tomorrow: <shoot>", arrive time, kit reminders, the field card
	//   day    arrive by (start minus 15), where, who is on it (first names), the tricky bits, the
	//          shot list with the crew's shared ticks and the section the clock is in lit, the
	//          shot spots and the field card
	//   after  "I've uploaded" and the upload date
	// Ticks go through the shoot board's own `?/tick` action (the person is the signed-in one, a
	// live spot is checked on the server). Words only, never red. On a station day Sunday mode
	// draws this same card inside the station's panel (`SundayMode`), so it is never a second lead.
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card } from '#lib/components/ui/index.js';
	import Facts from '#lib/components/events/Facts.svelte';
	import ShotList from '#lib/components/shoots/ShotList.svelte';
	import TrickyBits from '#lib/components/shoots/TrickyBits.svelte';
	import { postAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { shownTicks } from '#lib/components/shoots/shot-marks.js';
	import { fieldCardPath } from '#lib/field-cards.js';
	import { EVE_REMINDERS, shootDayWords, type ShootDayData } from '#lib/home/shoot-day.js';
	import { spotsListHref } from '#lib/shot-spots.js';
	import { clockWords, uploadByWords } from '#lib/shoots.js';
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';

	let {
		day,
		preview = false
	}: {
		day: ShootDayData;
		/** "Show this home as of": read only, no ticks. */
		preview?: boolean;
	} = $props();

	const words = $derived(shootDayWords(day.state));
	const openHref = $derived(`/my/shoots?open=${encodeURIComponent(day.id)}`);
	const cardHref = $derived(`${fieldCardPath(day.job)}?shoot=${encodeURIComponent(day.id)}`);
	const jobWord = $derived(jobName(day.job));
	const when = $derived(
		`${clockWords(day.start)}${day.endTime ? ` to ${clockWords(day.endTime)}` : ''}`
	);
	const crewWords = $derived(
		day.crew.length ? day.crew.map((c) => `${c.name} (${c.job})`).join(', ') : ''
	);
	const pictures = $derived(uploadByWords(day, day.today, fmtDay));

	// A tick shows at once and goes back with an error toast if the hub refuses it.
	const marks = new Overlay<boolean>();
	const ticks = $derived(shownTicks(day.ticks, marks));
	function tick(key: string, on: boolean) {
		void marks.run(key, on, () =>
			postAction(`/my/shoots?/tick&id=${encodeURIComponent(day.id)}`, {
				key,
				on: on ? '1' : '0'
			})
		);
	}
</script>

<Card
	sem="shoots"
	job={day.job}
	title={words.title(day.title)}
	figure={words.label}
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
			<TrickyBits situations={day.situations} shoot={day.id} job={day.job} />
			<div class="links">
				<Button variant="secondary" href={cardHref} icon={day.job === 'photo' ? 'camera' : 'video'}>
					{jobWord} field card
				</Button>
				<Button variant="quiet" href={openHref}>Read the shoot</Button>
			</div>
		{:else if day.state === 'day'}
			<TrickyBits situations={day.situations} shoot={day.id} job={day.job} />
			<ShotList
				brief={day.brief}
				job={day.job}
				{ticks}
				canTick={!preview}
				onTick={tick}
				now={day.at}
				label="Shot list for {day.title}"
			/>
			<div class="links">
				<Button variant="secondary" href={cardHref} icon={day.job === 'photo' ? 'camera' : 'video'}>
					{jobWord} field card
				</Button>
				<Button variant="quiet" href={spotsListHref} icon="pin">Shot spots</Button>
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
