<script lang="ts">
	// Your part on the service page (docs/SERVICE-PAGE-PLAN.md section 2 "Header", slice 5): what you
	// hold on this date and every answer you can give about it, in one place: "I'll be there" and
	// taking it back, "I can't make it", the rehearsal, the choir's "Can you sing?", "I've learned the
	// set", your key for a song and "I'm here". Every form posts to the page's own actions
	// (`own-actions.ts`), which always take the person from the session, never from a field. An
	// answer shows at once (`Overlay`) and goes back with a message if the hub refuses it. A day that
	// has gone, or a guardian looking at a child's hub, only reads.
	// `strip`: the one quiet line People starts with on the day itself ("I'm here", "My checklist").
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { Button, Field, Hidden, ListRow, StatusChip } from '#lib/components/ui/index.js';
	import CoverPicker from '#lib/components/CoverPicker.svelte';
	import WorshipCant from '#lib/components/worship/WorshipCant.svelte';
	import JobGuide from '#lib/components/team/JobGuide.svelte';
	import { expand } from '#lib/motion.js';
	import { dayShort } from '#lib/service-page.js';
	import {
		mayAnswer,
		rotaAnswerWords,
		seatAnswerWords,
		type OwnRota,
		type OwnSeat,
		type YourPart
	} from '#lib/your-part.js';

	let {
		part: all,
		strip = false,
		cant = null
	}: {
		part: YourPart;
		strip?: boolean;
		/** Opened to say "I can't make it" to one thing (a rota row's id, a band service's key or `choir`):
		 *  only that one is drawn, with its form open, so the form is never under another part. */
		cant?: string | null;
	} = $props();

	const part = $derived<YourPart>(
		cant
			? {
					...all,
					rota: all.rota.filter((r) => r.id === cant),
					seats: all.seats
						.filter((s) => s.serviceKey === cant)
						.map((s) => ({ ...s, rehearsal: null, songs: [] })),
					choir: cant === 'choir' ? all.choir : null,
					here: null,
					extras: null
				}
			: all
	);

	type Answer = '' | 'yes' | 'no';
	const rotaSaid = new Overlay<boolean>();
	const seatSaid = new Overlay<Answer>();
	const rehearsalSaid = new Overlay<Answer>();
	const choirSaid = new Overlay<Answer>();
	const learnedSaid = new Overlay<boolean>();

	const may = $derived(mayAnswer(part));
	const seatNow = (s: OwnSeat): Answer =>
		seatSaid.shown(s.serviceKey, s.declined ? 'no' : s.confirmed ? 'yes' : '');
	const rotaNow = (r: OwnRota) => rotaSaid.shown(r.id, r.confirmed);
	const answered = (f: FormData): Answer => {
		const a = f.get('answer');
		return a === 'yes' || a === 'no' ? a : '';
	};
	// svelte-ignore state_referenced_locally (where it starts; the person opens and shuts it after)
	let cantOpen = $state<string | null>(cant);
	/** Per row and job: the name the person says has already agreed to cover (`suggest_<slot>`). */
	let agreed = $state<Record<string, string>>({});
	let guideOpen = $state(false);
	let helpOpen = $state(false);
	const ex = $derived(part.extras);
	const jobWord = $derived(
		ex?.guides.length ? (ex.guides.length > 1 ? 'your jobs' : ex.guides[0].name) : ''
	);
	const anything = $derived(!!part.rota.length || !!part.seats.length || !!part.choir);
</script>

{#snippet wroteDown(key: string)}
	{#if part.recorded?.[key]}
		<p class="meta">Recorded by {part.recorded[key]}. You can change it here any time.</p>
	{/if}
{/snippet}

{#if strip}
	{#if part.here || (part.today && part.rota.some((r) => r.jobs.length))}
		<div class="strip" role="group" aria-label="Today">
			{#if part.here}
				<form method="POST" action="?/here" use:busyEnhance={{ toast: true }}>
					{#if part.here.checkedInAt}
						<StatusChip state="state-confirmed" label="You are checked in" />
					{:else}
						<Button type="submit" size="sm">I'm here</Button>
					{/if}
				</form>
			{/if}
			{#if part.rota.some((r) => r.jobs.length)}
				<Button href="/my/checklist" size="sm" variant="secondary">My checklist</Button>
			{/if}
		</div>
	{/if}
{:else}
	<div class="part">
		{#if part.past}
			<p class="quiet">This day has gone, so nothing here can be answered any more.</p>
		{:else if part.acting}
			<p class="quiet">
				You are looking at a child's hub. They answer for themselves when they sign in.
			</p>
		{/if}
		{#if !anything}
			<p class="quiet">You have no part on {dayShort(part.date)}.</p>
		{/if}

		{#each part.rota as r (r.id)}
			{@const yes = rotaNow(r)}
			<section class="block" aria-label="Your jobs">
				<h3>Your {r.jobs.length > 1 ? 'jobs' : 'job'}</h3>
				<ul class="jobs">
					{#each r.jobs as j (j.job + j.service)}
						<li style:--tone={j.tone ? `var(--${j.tone})` : undefined}>
							<strong>{j.job}</strong>
							<span class="meta">
								{j.service}{j.time ? `, ${j.time}` : ''}{j.arrive
									? `. Arrive by ${j.arrive}`
									: ''}{j.room ? `. ${j.room}` : ''}
							</span>
						</li>
					{/each}
				</ul>
				<p class="answer">
					<StatusChip
						variant="text"
						state={yes ? 'state-confirmed' : 'state-not-yet'}
						label={rotaAnswerWords({ ...r, confirmed: yes })}
					/>
				</p>
				{@render wroteDown(r.id)}
				{#if may && !r.away}
					<div class="actions">
						{#if yes}
							<form
								method="POST"
								action="?/confirmRota"
								use:busyEnhance={rotaSaid.enhance(r.id, false, { toast: true })}
							>
								<Hidden fields={{ id: r.id, on: 'no' }} />
								<Button type="submit" size="sm" variant="quiet">Take back my yes</Button>
							</form>
						{:else}
							<form
								method="POST"
								action="?/confirmRota"
								use:busyEnhance={rotaSaid.enhance(r.id, true, { toast: true })}
							>
								<Hidden fields={{ id: r.id, on: 'yes' }} />
								<Button type="submit" size="sm">I'll be there</Button>
							</form>
						{/if}
						<Button
							size="sm"
							variant="secondary"
							type="button"
							aria-expanded={cantOpen === r.id}
							onclick={() => (cantOpen = cantOpen === r.id ? null : r.id)}
						>
							I can't make it
						</Button>
					</div>
					{#if cantOpen === r.id}
						<form
							class="cant"
							method="POST"
							action="?/cantRota"
							use:busyEnhance={{ toast: true, after: () => (cantOpen = null) }}
						>
							<Hidden fields={{ id: r.id }} />
							<CoverPicker
								id={r.id}
								jobs={r.jobs.map((j) => ({ slot: j.slot, role: j.job, tone: j.tone as never }))}
								cover={r.cover}
								bind:agreed
							/>
							<Field
								type="textarea"
								rows={2}
								id={`cant-${r.id}`}
								name="note"
								label="Anything the leaders should know"
								optional
								max={400}
							/>
							<p class="quiet">The leaders are told so they can find cover.</p>
							<Button type="submit" size="sm">Ask for cover</Button>
						</form>
					{/if}
				{/if}
			</section>
		{/each}

		{#each part.seats as s (s.serviceKey)}
			{@const now = seatNow(s)}
			<section class="block" aria-label="Your band seat, {s.name}">
				<h3>{s.position}</h3>
				<p class="meta">
					{s.name}{s.callTime ? `. Call time ${s.callTime}` : ''}
				</p>
				<p class="answer">
					<StatusChip
						variant="text"
						state={now === 'yes' ? 'state-confirmed' : 'state-not-yet'}
						label={seatAnswerWords({ confirmed: now === 'yes', declined: now === 'no' })}
					/>
				</p>
				{@render wroteDown(s.serviceKey)}
				{#if may}
					<div class="actions">
						{#if now !== 'yes'}
							<form
								method="POST"
								action="?/confirmSeat"
								use:busyEnhance={seatSaid.enhance(s.serviceKey, 'yes', { toast: true })}
							>
								<Hidden fields={{ serviceKey: s.serviceKey, on: 'yes' }} />
								<Button type="submit" size="sm">I'll be there</Button>
							</form>
						{:else}
							<form
								method="POST"
								action="?/confirmSeat"
								use:busyEnhance={seatSaid.enhance(s.serviceKey, '', { toast: true })}
							>
								<Hidden fields={{ serviceKey: s.serviceKey, on: 'no' }} />
								<Button type="submit" size="sm" variant="quiet">Take back my yes</Button>
							</form>
						{/if}
						{#if now !== 'no'}
							<Button
								size="sm"
								variant="secondary"
								type="button"
								aria-expanded={cantOpen === s.serviceKey}
								onclick={() => (cantOpen = cantOpen === s.serviceKey ? null : s.serviceKey)}
							>
								I can't make it
							</Button>
						{:else}
							<form
								method="POST"
								action="?/cantSeat"
								use:busyEnhance={seatSaid.enhance(s.serviceKey, '', { toast: true })}
							>
								<Hidden fields={{ serviceKey: s.serviceKey, on: 'no' }} />
								<Button type="submit" size="sm" variant="secondary">I can make it after all</Button>
							</form>
						{/if}
					</div>
					{#if cantOpen === s.serviceKey && now !== 'no'}
						<form
							class="cant"
							transition:expand
							method="POST"
							action="?/cantSeat"
							use:busyEnhance={seatSaid.enhance(s.serviceKey, 'no', {
								toast: true,
								after: (r) => r.type === 'success' && (cantOpen = null)
							})}
						>
							<Hidden fields={{ serviceKey: s.serviceKey, on: 'yes' }} />
							<WorshipCant
								id="seat-{s.serviceKey}"
								items={[
									{
										ask: { kind: 'band', serviceKey: s.serviceKey },
										what: `${s.position}, ${s.name}`
									}
								]}
							/>
							<Button type="submit" size="sm">Tell the worship leaders</Button>
						</form>
					{/if}
				{/if}

				{#if s.rehearsal}
					{@const rs = rehearsalSaid.shown(s.serviceKey, s.rehearsal.answer)}
					<h4>Rehearsal</h4>
					<p class="meta">{s.rehearsal.words}</p>
					{#if s.rehearsal.note}<p class="meta">{s.rehearsal.note}</p>{/if}
					{#if may}
						<form
							class="actions"
							method="POST"
							action="?/rehearsal"
							use:busyEnhance={rehearsalSaid.enhance(s.serviceKey, answered, { toast: true })}
						>
							<Hidden fields={{ serviceKey: s.serviceKey }} />
							{#if rs}
								<StatusChip
									state="state-check"
									label={rs === 'yes' ? "You'll be at the rehearsal" : "Can't make the rehearsal"}
								/>
							{:else}
								<StatusChip label="Not yet answered" />
							{/if}
							<Button
								type="submit"
								name="answer"
								value="yes"
								size="sm"
								variant={rs === 'yes' ? 'primary' : 'secondary'}
							>
								I'll be there
							</Button>
							<Button
								type="submit"
								name="answer"
								value="no"
								size="sm"
								variant={rs === 'no' ? 'primary' : 'secondary'}
							>
								Can't make it
							</Button>
							{#if rs}
								<Button type="submit" name="answer" value="clear" size="sm" variant="quiet">
									Take back
								</Button>
							{/if}
						</form>
					{/if}
				{/if}

				{#if s.songs.length}
					{@const learned = learnedSaid.shown(s.serviceKey, s.learned)}
					<h4>Songs</h4>
					<ul class="songs">
						{#each s.songs as song (song.id)}
							<li>
								<span class="title">{song.title}</span>
								<span class="meta">Band key {song.songKey || 'not set'}</span>
								{#if may}
									<form
										class="key"
										method="POST"
										action="?/myKey"
										use:busyEnhance={{ toast: true }}
									>
										<Hidden fields={{ id: String(song.id) }} />
										<Field
											id={`key-${song.id}`}
											name="songKey"
											label="My key"
											value={song.myKey}
											maxlength={3}
											hint="C, F#, Bb or Am. Empty takes it off."
										/>
										<Button type="submit" size="sm" variant="secondary">Save</Button>
									</form>
								{:else if song.myKey}
									<span class="meta">Your key {song.myKey}</span>
								{/if}
							</li>
						{/each}
					</ul>
					{#if may}
						<form
							class="actions"
							method="POST"
							action="?/learned"
							use:busyEnhance={learnedSaid.enhance(s.serviceKey, !learned, { toast: true })}
						>
							<Hidden fields={{ serviceKey: s.serviceKey, on: learned ? 'no' : 'yes' }} />
							{#if learned}<StatusChip
									state="state-confirmed"
									label="You've learned the set"
								/>{/if}
							<Button type="submit" size="sm" variant={learned ? 'quiet' : 'secondary'}>
								{learned ? 'Take back' : "I've learned the set"}
							</Button>
						</form>
					{/if}
				{/if}
			</section>
		{/each}

		{#if part.choir}
			{@const cs = choirSaid.shown(part.date, part.choir.answer)}
			<section class="block" aria-label="Choir">
				<h3>Choir</h3>
				<p class="meta">Can you sing on {dayShort(part.date)}?</p>
				{@render wroteDown('choir')}
				{#if may}
					<form
						class="actions"
						method="POST"
						action="?/choir"
						use:busyEnhance={choirSaid.enhance(part.date, answered, { toast: true })}
					>
						<Hidden fields={{ date: part.date }} />
						{#if cs}
							<StatusChip
								state="state-check"
								label={cs === 'yes' ? "You'll sing" : "You can't sing"}
							/>
						{:else}
							<StatusChip label="Not yet answered" />
						{/if}
						<Button
							type="submit"
							name="answer"
							value="yes"
							size="sm"
							variant={cs === 'yes' ? 'primary' : 'secondary'}
						>
							Yes, I can
						</Button>
						{#if cs !== 'no'}
							<Button
								type="button"
								size="sm"
								variant="secondary"
								aria-expanded={cantOpen === 'choir'}
								onclick={() => (cantOpen = cantOpen === 'choir' ? null : 'choir')}
							>
								I can't
							</Button>
						{/if}
						{#if cs}
							<Button type="submit" name="answer" value="clear" size="sm" variant="quiet">
								Take back
							</Button>
						{/if}
					</form>
					{#if cantOpen === 'choir' && cs !== 'no'}
						<form
							class="cant"
							transition:expand
							method="POST"
							action="?/choir"
							use:busyEnhance={choirSaid.enhance(part.date, 'no', {
								toast: true,
								after: (r) => r.type === 'success' && (cantOpen = null)
							})}
						>
							<Hidden fields={{ date: part.date, answer: 'no' }} />
							<WorshipCant
								id="choir"
								items={[{ ask: { kind: 'choir', date: part.date }, what: 'the choir' }]}
							/>
							<Button type="submit" size="sm">Tell the worship leaders</Button>
						</form>
					{/if}
				{:else if cs}
					<p class="meta">{cs === 'yes' ? "They'll sing." : "They can't sing."}</p>
				{/if}
			</section>
		{/if}

		{#if part.here && !part.past && !part.acting}
			<section class="block" aria-label="I'm here">
				<h3>When you arrive</h3>
				<form class="actions" method="POST" action="?/here" use:busyEnhance={{ toast: true }}>
					{#if part.here.checkedInAt}
						<StatusChip state="state-confirmed" label="You are checked in" />
					{:else}
						<Button type="submit" size="sm">I'm here</Button>
						<span class="meta">Opens {part.here.opensWords}</span>
					{/if}
				</form>
			</section>
		{/if}

		{#if ex}
			<ul class="ui-list rows" aria-label="More for this day">
				{#if ex.checklist}
					<ListRow
						size="dense"
						title="My checklist"
						meta={ex.checklist.total
							? `${ex.checklist.done} of ${ex.checklist.total} steps ticked`
							: undefined}
						href={`/my/checklist?id=${encodeURIComponent(ex.checklist.id)}`}
					/>
				{/if}
				{#if ex.fieldCard}
					<ListRow size="dense" title="My field card" href={`/my/shoots/card/${ex.fieldCard}`} />
				{/if}
				{#if ex.guides.length}
					<ListRow
						size="dense"
						as="button"
						title={`How ${jobWord} works`}
						onclick={() => (guideOpen = !guideOpen)}
					/>
				{/if}
				{#if ex.helpLinks.length}
					<ListRow
						size="dense"
						as="button"
						title="More help"
						onclick={() => (helpOpen = !helpOpen)}
					/>
				{/if}
				{#if ex.help}
					<ListRow size="dense" title="Something's wrong?" href="/my/help" />
				{/if}
				{#if ex.offline}
					<ListRow size="dense" title="Save for no signal" href="/my/next-sunday" />
				{/if}
			</ul>
			{#if guideOpen}
				<div class="guides" transition:expand>
					{#each ex.guides as g (g.key)}
						<JobGuide guide={g} several={ex.guides.length > 1} />
					{/each}
				</div>
			{/if}
			{#if helpOpen}
				<ul class="ui-list help" transition:expand>
					{#each ex.helpLinks as l (l.href)}
						<ListRow size="dense" title={l.title} href={l.href} />
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.part {
		display: grid;
		gap: var(--s-4);
	}
	.block {
		display: grid;
		gap: var(--s-2);
		padding-bottom: var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.block:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	h4 {
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.jobs,
	.songs {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.jobs li {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		box-shadow: inset 3px 0 0 var(--tone, var(--ln2));
		background: var(--sf);
	}
	.songs li {
		display: grid;
		gap: var(--s-1);
	}
	.title {
		font-weight: var(--w-semi);
	}
	.meta,
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.answer {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.key {
		display: grid;
		justify-items: start;
		gap: var(--s-2);
	}
	.cant {
		display: grid;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
</style>
