<script lang="ts">
	// The Shoots section of the service page: each Creative shoot on the date with its crew, how far
	// the shot list has got (it opens in the page's panel, where the crew tick shots off), spots, upload link and day, all read here. A Creative person takes a spot or gives it
	// back; a Creative leader adds or changes a shoot in the page's panel (`ShootFields`, the same
	// form as the shoot board) or asks someone to take a spot ("Ask someone", the board's own ask: the
	// person answers Yes or No in For you). Every button posts to the board's own writes (`shoots-actions.ts`).
	import { jobName } from '#lib/catalog.js';
	import { Button, Field, Menu } from '#lib/components/ui/index.js';
	import {
		emptyShoot,
		fieldsOf,
		valuesOf,
		type ShootValues
	} from '#lib/components/shoots/shoot-values.js';
	import {
		crewNeeded,
		crewWords,
		type ServiceShoot,
		type ShootsPart
	} from '#lib/service-shoots.js';
	import { progressWords, shotProgress } from '#lib/shot-list.js';
	import { dayShort } from '#lib/service-page.js';
	import { spotMapHref } from '#lib/spot-links.js';
	import { shortDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import LatePart from './LatePart.svelte';
	import { dayPanels, shotList } from './late-parts.js';
	import { postLead } from './lead-post.js';
	import PanelFoot from './PanelFoot.svelte';
	import { servicePanel } from './service-panel.svelte.js';

	let { shoots, date }: { shoots: ShootsPart; date: string } = $props();

	const shots = (s: ServiceShoot) => (s.brief ? shotProgress(s.brief, s.ticks) : null);
	$effect(() => {
		if (shoots.canAdd || shoots.list.some((s) => s.edit)) dayPanels.soon();
		if (shoots.list.some((s) => shots(s)?.total)) shotList.soon();
	});

	let values = $state<ShootValues>(emptyShoot());
	let editing = $state<{ id: string; seen: string; was: ShootValues } | null>(null);
	let busy = $state(false);
	let problem = $state('');

	const time = (hm: string) => {
		const [h, m] = hm.split(':').map(Number);
		return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
	};
	const when = (s: ServiceShoot) =>
		[s.endTime ? `${time(s.start)} to ${time(s.endTime)}` : time(s.start), s.place]
			.filter(Boolean)
			.join(', ');

	export function add() {
		values = emptyShoot(date);
		editing = null;
		problem = '';
		servicePanel.show({ title: 'Add a shoot', subtitle: dayShort(date), body: form });
	}
	function change(s: ServiceShoot) {
		if (!s.edit) return;
		values = valuesOf(s.edit.input);
		editing = { id: s.id, seen: s.edit.seen, was: valuesOf(s.edit.input) };
		problem = '';
		servicePanel.show({ title: 'Change the shoot', subtitle: s.title, body: form });
	}

	const must = async (p: ReturnType<typeof postLead>) => {
		const r = await p;
		if (!r.ok) throw new Error(r.message);
	};
	async function save(e: SubmitEvent) {
		e.preventDefault();
		const was = editing;
		busy = true;
		problem = '';
		const r = await postLead('shootSave', {
			...fieldsOf(values),
			...(was ? { id: was.id, seen: was.seen } : {})
		});
		busy = false;
		if (!r.ok) return void (problem = r.message);
		const now = r.data.shoot as { id: string; seen: string };
		servicePanel.close();
		toast.show({
			message: r.message,
			tone: 'ok',
			undo: () =>
				was
					? must(postLead('shootSave', { ...fieldsOf(was.was), id: was.id, seen: now.seen }))
					: must(postLead('shootStatus', { id: now.id, to: 'archived' }))
		});
	}
	async function takeOff(s: ServiceShoot) {
		const r = await postLead('shootStatus', { id: s.id, to: 'archived' });
		toast.show({
			message: r.message,
			tone: r.ok ? 'ok' : 'error',
			undo: r.ok ? () => must(postLead('shootStatus', { id: s.id, to: 'open' })) : undefined
		});
	}
	async function spot(s: ServiceShoot, name: 'shootClaim' | 'shootUnclaim', job = '') {
		busy = true;
		const r = await postLead(name, { id: s.id, job });
		busy = false;
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
	}
	// "Ask someone": the picker shows who may be asked (data only a leader gets) and what has
	// been asked already; it reads the live list, so a new ask shows at once after the page reloads.
	let askingId = $state('');
	let askPerson = $state('');
	let askJob = $state('photo');
	let askProblem = $state('');
	const askShoot = $derived(shoots.list.find((x) => x.id === askingId) ?? null);
	const askFrom = $derived(askShoot?.edit?.ask ?? null);
	function askFor(s: ServiceShoot) {
		askingId = s.id;
		askPerson = '';
		askJob = s.kind === 'video' ? 'video' : 'photo';
		askProblem = '';
		servicePanel.show({ title: 'Add people', subtitle: s.title, body: askBody });
	}
	const canAsk = $derived(!!askFrom && !askFrom.full && askFrom.people.includes(askPerson));
	async function ask() {
		busy = true;
		askProblem = '';
		const r = await postLead('shootAsk', {
			id: askingId,
			person: askPerson,
			job: askShoot?.kind === 'both' ? askJob : ''
		});
		busy = false;
		if (!r.ok) return void (askProblem = r.message);
		askPerson = '';
		toast.show({ message: r.message, tone: 'ok' });
	}
	// Someone who has already said yes: straight on, with no ask. Undo takes them off again.
	async function putOn(person: string, job: string) {
		const id = askingId;
		busy = true;
		askProblem = '';
		const r = await postLead('shootPutOn', { id, person, job });
		busy = false;
		if (!r.ok) return void (askProblem = r.message);
		askPerson = '';
		toast.show({
			message: r.message,
			tone: 'ok',
			undo: () => must(postLead('shootTakeOff', { id, person }))
		});
	}
	async function takeOffCrew(person: string, job: string) {
		const id = askingId;
		const r = await postLead('shootTakeOff', { id, person });
		toast.show({
			message: r.message,
			tone: r.ok ? 'ok' : 'error',
			undo: r.ok ? () => must(postLead('shootPutOn', { id, person, job })) : undefined
		});
	}
	async function takeBack(id: string) {
		const r = await postLead('shootAskWithdraw', { ask: id });
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
	}
	// The shot list in the page's panel. Found by id, so it stays live as the crew tick.
	let listId = $state('');
	const listShoot = $derived(shoots.list.find((x) => x.id === listId) ?? null);
	function openList(s: ServiceShoot) {
		listId = s.id;
		servicePanel.show({ title: 'Shot list', subtitle: `${s.title}, ${when(s)}`, body: listBody });
	}
	const mine = (s: ServiceShoot) => s.crew.some((c) => c.mine);
	const room = (s: ServiceShoot) => s.open && s.crew.length < s.needs;
</script>

{#snippet listBody()}
	{#if listShoot}
		{@const me = listShoot.crew.find((c) => c.mine)}
		<div class="form">
			{#if !me && shoots.canClaim}
				<p class="sub">
					{room(listShoot)
						? 'Take a spot on this shoot to tick shots off.'
						: 'The people with a spot on this shoot tick the shots off.'}
				</p>
			{/if}
			<LatePart late={shotList}>
				{#snippet children(m)}
					<m.default
						id={listShoot.id}
						brief={listShoot.brief}
						today={date === shoots.today}
						job={me?.job ?? null}
						ticks={listShoot.ticks}
						canTick={!!me && shoots.canClaim}
						label="Shot list for {listShoot.title}"
					/>
				{/snippet}
			</LatePart>
		</div>
	{/if}
{/snippet}

{#snippet askBody()}
	{#if askShoot && askFrom}
		<div class="form">
			<p class="sub">
				Already said yes? Put them on. Not sure yet? Ask, and they answer Yes or No in For you.
			</p>
			{#if askFrom.on.length}
				<ul class="asked" aria-label="On this shoot">
					{#each askFrom.on as c (c.key)}
						<li>
							<span>{c.name}, {jobName(c.job).toLowerCase()}</span>
							{#if !c.uploaded}
								<Button
									variant="quiet"
									size="sm"
									aria-label="Take {c.name} off"
									onclick={() => takeOffCrew(c.key, c.job)}
								>
									Take off
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if askFrom.asked.length}
				<ul class="asked">
					{#each askFrom.asked as a (a.id)}
						<li>
							<span>{a.words}</span>
							{#if a.open}
								<Button
									variant="quiet"
									size="sm"
									aria-label="Take back the ask to {a.person}"
									onclick={() => takeBack(a.id)}
								>
									Take back
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<form
				id="sv-ask-form"
				class="form"
				onsubmit={(e) => {
					e.preventDefault();
					putOn(askPerson, askShoot.kind === 'both' ? askJob : '');
				}}
			>
				<Field
					label="Who"
					id="sv-ask-person"
					name="person"
					type="select"
					options={[
						{ value: '', label: 'Pick someone' },
						...askFrom.team.map((p) => ({ value: p.key, label: p.name }))
					]}
					bind:value={askPerson}
				/>
				{#if askShoot.kind === 'both'}
					<Field
						label="Doing"
						id="sv-ask-job"
						name="job"
						type="select"
						options={[
							{ value: 'photo', label: jobName('photo') },
							{ value: 'video', label: jobName('video') }
						]}
						bind:value={askJob}
					/>
				{/if}
			</form>
			<PanelFoot>
				{#if askProblem}<p class="problem line" role="alert">{askProblem}</p>{/if}
				<Button variant="secondary" disabled={!canAsk || busy} onclick={ask}>Ask first</Button>
				<Button type="submit" form="sv-ask-form" {busy} disabled={!askPerson}>Put them on</Button>
			</PanelFoot>
		</div>
	{:else}
		<p class="sub">This shoot is closed, so nobody can be added.</p>
	{/if}
{/snippet}

{#snippet form()}
	<form id="sv-shoot-form" class="form" onsubmit={save}>
		<LatePart late={dayPanels}>
			{#snippet children(m)}
				<m.ShootFields
					bind:values
					isNew={!editing}
					templates={shoots.templates}
					idPrefix="sv-shoot-"
					tight
				/>
			{/snippet}
		</LatePart>
	</form>
	<PanelFoot>
		{#if problem}<p class="problem line" role="alert">{problem}</p>{/if}
		<Button variant="quiet" onclick={() => servicePanel.close()}>Cancel</Button>
		<Button type="submit" form="sv-shoot-form" {busy}>
			{editing ? 'Save the shoot' : 'Add the shoot'}
		</Button>
	</PanelFoot>
{/snippet}

<div class="shoots">
	{#each shoots.list as s (s.id)}
		{@const need = crewNeeded(s)}
		{@const list = shots(s)}
		<article aria-labelledby="sh-{s.id}">
			<header>
				<h3 id="sh-{s.id}">
					<a href="/my/shoots?open={encodeURIComponent(s.id)}">{s.title}</a>
				</h3>
				{#if s.edit}
					<Menu
						icon="more"
						label="{s.title}: change or take off"
						items={[
							{ label: 'Change', onselect: () => change(s) },
							...(s.edit.ask ? [{ label: 'Add people', onselect: () => askFor(s) }] : []),
							{ label: 'Take off the board', danger: true, onselect: () => takeOff(s) }
						]}
					/>
				{/if}
			</header>
			<p class="sub">{when(s)}</p>
			<dl>
				<div>
					<dt>Crew</dt>
					<dd>
						{crewWords(s)}
						{#if need}<span class="need">{need}</span>{/if}
					</dd>
				</div>
				{#if s.edit?.ask?.asked.length}
					<div>
						<dt>Asked</dt>
						<dd>{s.edit.ask.asked.map((a) => a.words).join('. ')}</dd>
					</div>
				{/if}
				{#if s.spots}
					<div>
						<dt>Spots</dt>
						<dd><a href={spotMapHref(s.spots.mapId)}>{s.spots.names.join(', ')}</a></dd>
					</div>
				{/if}
				<div>
					<dt>Pictures</dt>
					<dd>
						{#if s.albumUrl}
							<a href={s.albumUrl} target="_blank" rel="noopener">Upload here</a>
						{:else}
							No upload link yet
						{/if}
						{#if s.uploadBy}<span class="sub">By {shortDate(s.uploadBy)}</span>{/if}
					</dd>
				</div>
			</dl>
			{#if list?.total}
				<div class="list">
					<Button
						variant={mine(s) && date === shoots.today ? 'primary' : 'secondary'}
						size="sm"
						icon="check"
						onclick={() => openList(s)}
					>
						Shot list
					</Button>
					<span class="sub">{progressWords(list)}</span>
				</div>
			{/if}
			{#if shoots.canClaim && mine(s) && s.open}
				<span class="out">
					<Button variant="quiet" size="sm" disabled={busy} onclick={() => spot(s, 'shootUnclaim')}>
						Give my spot back
					</Button>
				</span>
			{:else if shoots.canClaim && !mine(s) && room(s)}
				{#if s.kind === 'both'}
					<Menu
						label="Take a spot"
						align="start"
						items={(['photo', 'video'] as const).map((j) => ({
							label: jobName(j),
							onselect: () => spot(s, 'shootClaim', j)
						}))}
					/>
				{:else}
					<Button
						variant="secondary"
						size="sm"
						disabled={busy}
						onclick={() => spot(s, 'shootClaim', s.kind)}
					>
						Take a spot
					</Button>
				{/if}
			{/if}
		</article>
	{:else}
		<p class="none">No shoot is set for this day.</p>
	{/each}
	<p class="cards">
		<a href="/my/shoots/card/photo">Photo card</a>
		<a href="/my/shoots/card/video">Video card</a>
		<a href="/my/shoots/spots">Spot maps</a>
	</p>
</div>

<style>
	.shoots {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	article {
		display: grid;
		justify-items: start;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
	}
	h3 {
		margin: 0;
		min-width: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	a {
		color: var(--acc);
	}
	h3 a {
		color: var(--ink);
		text-decoration: none;
	}
	h3 a:hover {
		text-decoration: underline;
	}
	p,
	dl,
	dd {
		margin: 0;
	}
	.sub,
	dt,
	.none {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dl {
		display: grid;
		gap: var(--s-2);
		width: 100%;
	}
	dl > div {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		gap: var(--s-2);
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.need {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.list {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	/* A quiet button's words line up with the text over it. */
	.out {
		margin-inline-start: calc(-1 * var(--s-4));
	}
	.cards {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-4);
		font-size: var(--t-sm);
	}
	.cards a {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
	}
	.form {
		display: grid;
		gap: var(--s-4);
	}
	/* In the panel's foot: over the buttons, the whole width. */
	.line {
		flex: 1 0 100%;
	}
	.problem {
		color: var(--bad);
		font-size: var(--t-sm);
	}
	.asked {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
	}
	.asked li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
</style>
