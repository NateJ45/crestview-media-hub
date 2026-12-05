<script lang="ts">
	// Switches (split from Rota setup, 2026-12-02): the hub's own switches as settings groups
	// (DESIGN.md "Settings groups and rows"). "What's switched on" says in words what is on, off
	// or not set up, each row linking to the group that changes it; then Search, Notifications to
	// phones and the booth code, and under them the "Switching it on" cards for admins.
	import { Button, SectionHeader, SetupSteps } from '#lib/components/ui/index.js';
	import RowsCard from '#lib/components/ui/RowsCard.svelte';
	import SettingRow from '#lib/components/ui/SettingRow.svelte';
	import SwitchState, { type Look } from '#lib/components/admin/SwitchState.svelte';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import PushAdminCard from '#lib/components/pwa/PushAdminCard.svelte';
	import SearchSetup from '#lib/components/search/SearchSetup.svelte';
	import { AI_WORDS } from '#lib/search/ai-words.js';
	import { consequenceFor, SWITCH_WORDS, type SwitchKey } from '#lib/switch-words.js';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = { key: SwitchKey; name: string; look: Look; word: string; href: string };

	const cardOpen = (id: string) => data.cards.some((c) => c.id === id);
	const aiLook = (f: 'ask' | 'meaning' | 'ocr'): { look: Look; word: string } => {
		const s = data.search.ai.find((a) => a.feature === f);
		if (s?.on) return { look: 'on', word: 'On' };
		if (s?.wanted) return { look: 'waiting', word: 'Not set up' };
		return { look: 'off', word: 'Off' };
	};
	const switched = $derived.by<Row[]>(() => {
		const keys = data.push.keys;
		const mode = data.push.mode;
		const rows: Row[] = [
			{
				key: 'push',
				name: 'Phone notices',
				...(!keys
					? { look: 'waiting', word: 'Not set up' }
					: mode === 'on'
						? { look: 'on', word: 'On' }
						: mode === 'test'
							? { look: 'on', word: 'On for test only' }
							: { look: 'off', word: 'Off' }),
				href: '#push-card'
			},
			{
				key: 'forms',
				name: 'Forms in the hub',
				...(data.formsInApp ? { look: 'on', word: 'On' } : { look: 'off', word: 'Off' }),
				href: cardOpen('setup-forms') ? '#ss-setup-forms' : '/my/check-in'
			},
			{
				key: 'emails',
				name: 'Short emails',
				...(data.emailsTried
					? { look: 'waiting', word: 'Being tried' }
					: { look: 'off', word: 'Off' }),
				href: cardOpen('setup-emails') ? '#ss-setup-emails' : '/admin/emails'
			}
		] as Row[];
		for (const f of ['ask', 'meaning', 'ocr'] as const)
			rows.push({ key: f, name: AI_WORDS[f].title, ...aiLook(f), href: '#search' });
		rows.push({
			key: 'here',
			name: "I'm here at the booth",
			...(data.arrivals ? { look: 'on', word: 'On' } : { look: 'off', word: 'Off' }),
			href: data.arrivals ? '#booth' : '#push-card'
		} as Row);
		return rows;
	});
	const onCount = $derived(switched.filter((r) => r.look === 'on').length);
</script>

<ContentHeader status="Changes here apply to the whole hub. The Sheet is never touched." />

<div class="split-wrap">
	<div class="split">
		<div class="stack" style="gap: var(--s-6)">
			<RowsCard
				tour="switches-summary"
				title="What's switched on"
				sem="confirm"
				figure="{onCount} of {switched.length} on"
				help="Each row goes to the place that changes it."
			>
				{#each switched as r (r.key)}
					<SettingRow
						label={r.name}
						stack
						tag={SWITCH_WORDS[r.key].tag}
						consequence={consequenceFor(r.key, r.look === 'on')}
					>
						<SwitchState look={r.look} word={r.word} href={r.href} name={r.name} />
					</SettingRow>
				{/each}
			</RowsCard>

			{#if data.booth}
				<RowsCard title="Booth links" sem="booth">
					<SettingRow
						label="OBS, ProPresenter and the desk"
						hint="Read only, through the bridge on the booth PC. Each is off until switched on."
					>
						<Button variant="secondary" size="sm" href="/admin/setup/integrations">Open</Button>
					</SettingRow>
				</RowsCard>
			{/if}

			{#if data.arrivals}
				<div id="booth">
					<RowsCard title="Booth check-in code" sem="confirm">
						<SettingRow
							label="Printable code"
							hint="Put it up in the booth. Scanning it opens the I'm here page; the person still signs in and taps the button."
						>
							<Button variant="secondary" size="sm" icon="print" href="/admin/setup/booth-code">
								Open the code
							</Button>
						</SettingRow>
					</RowsCard>
				</div>
			{/if}
		</div>

		<div class="stack" style="gap: var(--s-6)" data-tour="switches-groups">
			<SearchSetup
				units={data.search.units}
				built={data.search.builtAt ? fmtAgo(data.search.builtAt, Date.now()).toLowerCase() : ''}
				ai={data.search.ai}
				voice={data.search.voice}
				canReindex={data.search.canReindex}
				canSwitch={data.search.canSwitch}
				message={form?.message ?? null}
			/>
			<PushAdminCard
				push={data.push}
				stepsHref={cardOpen('setup-push') ? '#ss-setup-push' : undefined}
			/>
		</div>
	</div>
</div>

{#if data.cards.length}
	<section
		class="stack"
		style="gap: var(--s-3); margin-top: var(--s-8)"
		aria-labelledby="turn-on-h"
	>
		<SectionHeader id="turn-on-h" title="Switching it on" />
		<div class="dash">
			{#each data.cards as c (c.id)}
				<SetupSteps
					class="s-6 m-12"
					id={c.id}
					title={c.title}
					lede={c.lede}
					steps={c.steps}
					dismissAction="/admin/switches?/setupAway"
				/>
			{/each}
		</div>
	</section>
{/if}
