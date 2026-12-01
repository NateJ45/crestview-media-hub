<script lang="ts">
	// On a person's page (minors.read): the under-18 marker, the guardian contact, photo consent
	// by use and the guardian's agreement to contact sharing. Editing needs minors.manage (the
	// page's actions check it). Kept in the hub only: nothing goes to the Sheet or is emailed.
	import { Button, Card, Field, Sheet } from '../ui/index.js';
	import ConsentRow from './ConsentRow.svelte';
	import Under18Mark from './Under18Mark.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import {
		CONSENT_SCOPES,
		CONSENT_WORDS,
		GUARDIAN_LIMITS,
		MAX_YEARS_AHEAD,
		monthWords,
		type Answer
	} from '#lib/minors.js';
	import { rise } from '#lib/motion.js';
	import { dayDate } from '#lib/team.js';
	import type { MinorRecord } from '#lib/server/minors.js';

	let {
		person,
		record,
		today,
		editable = false
	}: {
		person: string;
		record: MinorRecord | null;
		today: string;
		editable?: boolean;
	} = $props();

	let month = $state('');
	let year = $state('');
	let team = $state('');
	let website = $state('');
	let social = $state('');
	let sharing = $state('');
	let name = $state('');
	let relationship = $state('');
	let phone = $state('');
	let email = $state('');
	let copy = $state(false);
	let loadedFrom = '';
	const pick = (a: Answer) => (a === true ? 'yes' : a === false ? 'no' : '');
	$effect.pre(() => {
		const r = record;
		const key = JSON.stringify([person, r]);
		if (key === loadedFrom) return;
		loadedFrom = key;
		month = r ? String(Number(r.turns18.slice(5))) : '';
		year = r ? r.turns18.slice(0, 4) : '';
		team = pick(r?.consent.team.value ?? null);
		website = pick(r?.consent.website.value ?? null);
		social = pick(r?.consent.social.value ?? null);
		sharing = pick(r?.sharing.value ?? null);
		name = r?.guardian?.name ?? '';
		relationship = r?.guardian?.relationship ?? '';
		phone = r?.guardian?.phone ?? '';
		email = r?.guardian?.email ?? '';
		copy = r?.guardian?.copy ?? false;
	});

	const months = [
		{ value: '', label: 'Month' },
		...Array.from({ length: 12 }, (_, i) => ({
			value: String(i + 1),
			label: new Date(Date.UTC(2000, i, 1)).toLocaleDateString('en-US', {
				month: 'long',
				timeZone: 'UTC'
			})
		}))
	];
	const years = $derived([
		{ value: '', label: 'Year' },
		...Array.from({ length: MAX_YEARS_AHEAD + 1 }, (_, i) => {
			const y = String(Number(today.slice(0, 4)) + i);
			return { value: y, label: y };
		})
	]);
	const answers = [
		{ value: '', label: 'Not recorded' },
		{ value: 'yes', label: 'Agreed' },
		{ value: 'no', label: 'Not agreed' }
	];
	const stamp = (by: string, at: string | null) =>
		at ? `Recorded by ${by}, ${dayDate(at.slice(0, 10))}` : '';
	const consentStamp = $derived.by(() => {
		if (!record) return '';
		const all = [...CONSENT_SCOPES.map((s) => record.consent[s]), record.sharing]
			.filter((s) => s.at)
			.sort((a, b) => b.at!.localeCompare(a.at!));
		return all.length ? stamp(all[0].by, all[0].at) : 'Nothing recorded yet.';
	});

	let busy = $state('');
	let markOpen = $state(false);
	const enhance = (what: string) => ({
		toast: true,
		reset: false,
		busy: (b: boolean) => (busy = b ? what : '')
	});
</script>

{#snippet monthFields()}
	<div class="two">
		<Field
			type="select"
			id="m18-month"
			name="month"
			label="Turns 18 in"
			required
			options={months}
			bind:value={month}
		/>
		<Field
			type="select"
			id="m18-year"
			name="year"
			label="Year"
			required
			options={years}
			bind:value={year}
		/>
	</div>
{/snippet}

<div id="under-18" class="anchor">
	<Card
		tour="person-under18"
		sem="under-18"
		title="Under 18"
		figure={record ? `turns 18 in ${monthWords(record.turns18)}` : undefined}
	>
		{#if !record}
			<p>
				{person} is not marked as under 18. Only the month they turn 18 is kept, never a date of birth.
			</p>
			{#if editable}
				<div>
					<Button type="button" variant="secondary" icon="plus" onclick={() => (markOpen = true)}>
						Mark as under 18
					</Button>
				</div>
				<Sheet bind:open={markOpen} title="Mark {person} as under 18">
					<form
						id="m18-form"
						class="stack"
						method="POST"
						action="?/minorMark"
						use:busyEnhance={{
							...enhance('mark'),
							after: (r) => {
								if (r.type === 'success') markOpen = false;
							}
						}}
					>
						<p>Only the month they turn 18 is kept, never a date of birth.</p>
						{@render monthFields()}
					</form>
					{#snippet footer()}
						<Button type="submit" form="m18-form" icon="check" busy={busy === 'mark'}>
							Mark as under 18
						</Button>
						<Button type="button" variant="secondary" onclick={() => (markOpen = false)}>
							Not now
						</Button>
					{/snippet}
				</Sheet>
			{/if}
		{:else}
			<p class="top" in:rise>
				<Under18Mark />
				<span>
					Marked by {record.markedBy}. Contact sharing is
					{record.sharing.value === true ? 'allowed' : 'off and locked'}. The marker ends by itself
					the month after they turn 18.
				</span>
			</p>
			<div class="cols">
				<section aria-labelledby="g-h">
					<h3 id="g-h">Guardian contact</h3>
					{#if editable}
						<form
							class="stack"
							method="POST"
							action="?/minorGuardian"
							use:busyEnhance={enhance('guardian')}
						>
							<Field
								id="g-name"
								name="guardianName"
								label="Name"
								autocomplete="off"
								maxlength={GUARDIAN_LIMITS.name}
								bind:value={name}
							/>
							<div class="two">
								<Field
									id="g-rel"
									name="relationship"
									label="Relationship"
									autocomplete="off"
									maxlength={GUARDIAN_LIMITS.relationship}
									bind:value={relationship}
								/>
								<Field
									id="g-phone"
									name="guardianPhone"
									label="Phone"
									type="tel"
									autocomplete="off"
									maxlength={GUARDIAN_LIMITS.phone}
									bind:value={phone}
								/>
							</div>
							<Field
								id="g-email"
								name="guardianEmail"
								label="Email"
								type="email"
								autocomplete="off"
								maxlength={GUARDIAN_LIMITS.email}
								bind:value={email}
							/>
							<Field
								id="g-copy"
								name="copy"
								type="checkbox"
								label="Wants a copy of important notices"
								hint="Saved as a preference only. The hub sends nothing."
								bind:checked={copy}
							/>
							<div><Button type="submit" busy={busy === 'guardian'}>Save guardian</Button></div>
						</form>
						{#if record.guardian?.at}
							<p class="hint">{stamp(record.guardian.by, record.guardian.at)}</p>
						{/if}
					{:else if record.guardian}
						<p>
							{record.guardian.name}, {record.guardian.relationship}<br />{record.guardian.phone}
							{record.guardian.email}
						</p>
					{:else}
						<p>No guardian contact on file.</p>
					{/if}
				</section>
				<section aria-labelledby="c-h">
					<h3 id="c-h">Consent</h3>
					{#if editable}
						<form
							class="stack"
							method="POST"
							action="?/minorConsent"
							use:busyEnhance={enhance('consent')}
						>
							<div class="two">
								<Field
									type="select"
									id="c-team"
									name="team"
									label="Photos: {CONSENT_WORDS.team.toLowerCase()}"
									options={answers}
									bind:value={team}
								/>
								<Field
									type="select"
									id="c-web"
									name="website"
									label="Photos: {CONSENT_WORDS.website.toLowerCase()}"
									options={answers}
									bind:value={website}
								/>
							</div>
							<div class="two">
								<Field
									type="select"
									id="c-social"
									name="social"
									label="Photos: {CONSENT_WORDS.social.toLowerCase()}"
									options={answers}
									bind:value={social}
								/>
								<Field
									type="select"
									id="c-share"
									name="sharing"
									label="Share contact details"
									options={answers}
									bind:value={sharing}
								/>
							</div>
							<div><Button type="submit" busy={busy === 'consent'}>Save consent</Button></div>
						</form>
						<p class="hint">{consentStamp}</p>
					{:else}
						{#each CONSENT_SCOPES as s (s)}
							<ConsentRow label={CONSENT_WORDS[s]} value={record.consent[s].value} />
						{/each}
						<ConsentRow label="Contact sharing" value={record.sharing.value} />
					{/if}
				</section>
			</div>
			{#if editable}
				<div class="foot">
					<form class="mark" method="POST" action="?/minorMark" use:busyEnhance={enhance('month')}>
						{@render monthFields()}
						<Button type="submit" variant="secondary" busy={busy === 'month'}>Change month</Button>
					</form>
					<form method="POST" action="?/minorRemove" use:busyEnhance={enhance('remove')}>
						<Button type="submit" variant="quiet" busy={busy === 'remove'}>
							Marked by mistake: take it off
						</Button>
					</form>
				</div>
			{/if}
		{/if}
		<p class="hint">
			Seen by coordinators and admins only. Kept in the hub, not the Sheet.
			<a href="/admin/people/under-18">What the hub does for under 18s</a>
		</p>
	</Card>
</div>

<style>
	.anchor {
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--gutter));
		container-type: inline-size;
	}
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
		margin-bottom: var(--s-3);
	}
	.hint {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	section > .hint {
		margin-top: var(--s-3);
	}
	.top {
		display: flex;
		align-items: flex-start;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
	}
	.top span {
		flex: 1 1 240px;
	}
	.cols,
	.two {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.two {
		align-items: end;
	}
	@container (min-width: 420px) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@container (min-width: 760px) {
		.cols {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-6);
		}
		/* Each column is half the card: pairs still fit side by side. */
		.cols .two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.mark {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
	}
	.mark .two {
		flex: 0 1 22rem;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
</style>
