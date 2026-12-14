<script lang="ts">
	// A leader's email switches for one person (docs/REFERENCE.md "Leader email holds"), used in the
	// Roles sheet and on Your team. "Automatic emails" off holds every email the person could turn
	// off; each kind below can be held on its own. A switch on means they get it. Sign-in emails are
	// never held. Saves happen in the page (`onchange`), one switch at a time.
	import { SettingRow, SettingsGroup, Switch } from '#lib/components/ui/index.js';
	import { EMAIL_SETTINGS, type EmailSetting } from '#lib/email-settings.js';
	import { HOLD_ALL, type HoldKind } from '#lib/email-holds.js';

	let {
		who,
		held,
		kinds,
		allowAll = true,
		busy = null,
		onchange
	}: {
		/** The name the page shows for them (first name on Your team). */
		who: string;
		held: readonly string[];
		/** The kinds this leader may hold, in order. */
		kinds: readonly EmailSetting[];
		/** "Automatic emails" (every kind): only when every team they are on is one this leader leads. */
		allowAll?: boolean;
		/** The kind saving now, so only its switch waits. */
		busy?: string | null;
		onchange: (kind: HoldKind, hold: boolean) => void;
	} = $props();

	const first = $derived(who.trim().split(/\s+/)[0] || who);
	const allOff = $derived(held.includes(HOLD_ALL));
</script>

<SettingsGroup
	id="email-holds"
	title="Emails"
	sem="emails"
	state={allOff ? 'No emails' : held.length ? 'Some off' : undefined}
	tone={held.length ? 'warn' : 'neutral'}
	help="Turn off emails {first} should not get. They still get sign-in codes, and can still see everything in the hub."
>
	{#if allowAll || allOff}
		<SettingRow
			label="Automatic emails"
			hint={allOff
				? `Off: ${first} gets no emails from the hub except sign-in codes.`
				: 'Off stops every email the hub sends them on its own, now and new ones later.'}
		>
			<Switch
				box
				checked={!allOff}
				label="Automatic emails for {who}"
				disabled={busy === HOLD_ALL || !allowAll}
				onchange={(on) => onchange(HOLD_ALL, !on)}
			/>
		</SettingRow>
	{/if}
	{#each kinds as k (k)}
		<SettingRow label={EMAIL_SETTINGS[k].label} hint={EMAIL_SETTINGS[k].hint}>
			<Switch
				box
				checked={!allOff && !held.includes(k)}
				label="{EMAIL_SETTINGS[k].label} for {who}"
				disabled={allOff || busy === k}
				onchange={(on) => onchange(k, !on)}
			/>
		</SettingRow>
	{/each}
</SettingsGroup>
