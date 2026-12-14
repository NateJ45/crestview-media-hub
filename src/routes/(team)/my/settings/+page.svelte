<script lang="ts">
	// Settings (DESIGN.md "Personal settings", template 1 of "Admin, edit and settings pages"): a
	// section list beside one column of groups, a row per setting, and ONE save model: everything
	// here saves on the press. Appearance and text size are the same controls as the account menu
	// and the phone "More" sheet, so they agree everywhere.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import NotificationSettings from '#lib/components/notices/NotificationSettings.svelte';
	import PhoneCard from '#lib/components/pwa/PhoneCard.svelte';
	import InstallSteps from '#lib/components/pwa/InstallSteps.svelte';
	import PasskeyRow from '#lib/components/team/PasskeyRow.svelte';
	import StudioCredit from '#lib/components/StudioCredit.svelte';
	import ActingSwitch from '#lib/components/ActingSwitch.svelte';
	import {
		Badge,
		Button,
		Hidden,
		PageHeader,
		SettingRow,
		SettingsGroup,
		SettingsPage,
		Switch
	} from '#lib/components/ui/index.js';
	import type { SettingsSection } from '#lib/components/ui/SettingsPage.svelte';
	import { page } from '$app/state';
	import { parseTheme } from '#lib/theme.js';
	import { parseTextSize } from '#lib/text-size.js';
	import { toast } from '#lib/toast.svelte.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { TourState } from '#lib/tours/types.js';
	import { fmtAgo } from '../../../(admin)/admin/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let signingOut = $state(false);
	let resetting = $state(false);

	const others = $derived(data.devices.filter((d) => !d.current));
	// "Show everything": only while the hub setting teamFocus is on (layout data `focus`).
	const focus = $derived(data.focus);
	const toursOff = $derived(
		tourStore.off ?? (page.data.tours as TourState | undefined)?.off ?? false
	);
	const pushCount = $derived(data.pushDevices.length);
	const seen = (iso: string) => (iso ? `Last used ${fmtAgo(iso).toLowerCase()}` : 'Signed in');
	const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

	const sections = $derived.by<SettingsSection[]>(() => [
		{
			id: 'look',
			label: 'Look',
			summary: `${cap(parseTheme(page.data.theme) ?? 'system')}, ${parseTextSize(page.data.text) ?? 'standard'}`
		},
		...(page.data.linkedChildren?.length
			? [
					{
						id: 'children',
						label: 'Children',
						summary: page.data.acting ? `Looking at ${page.data.acting}` : 'Your own hub'
					}
				]
			: []),
		...(data.emails.length
			? [
					{
						id: 'email',
						label: 'Email',
						summary: `${data.emails.filter((e) => e.value !== 'off' && !e.held).length} on`
					}
				]
			: []),
		{
			id: 'notifications',
			label: 'Notifications',
			summary: !data.push.on
				? 'In the hub'
				: pushCount
					? `${pushCount === 1 ? '1 device' : `${pushCount} devices`}`
					: 'Alerts off'
		},
		{
			id: 'phone',
			label: 'Signing in',
			summary: data.devices.length > 1 ? `${data.devices.length} devices` : '1 device'
		},
		// Off the rota there is a calendar only for a band member (their band seats).
		...(data.onRota || data.links
			? [{ id: 'calendar', label: 'Calendar', summary: data.links ? 'Ready' : 'Not switched on' }]
			: []),
		{ id: 'tips', label: 'Tips and first steps', summary: toursOff ? 'Tips off' : 'Tips on' }
	]);

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(data.links!.https);
			toast.show({ message: 'Link copied. Paste it into your calendar app.', tone: 'ok' });
		} catch {
			toast.show({ message: 'Could not copy. Open Help to see the link.', tone: 'error' });
		}
	}
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { tick } from 'svelte';
	const emailForms = $state<Record<string, HTMLFormElement>>({});
</script>

<svelte:head><title>Settings · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Settings"
		status="Changes save as you make them."
		lede="Only for you: nothing here changes the hub for anyone else."
		back={data.onRota
			? { href: '/my', label: 'My Sundays' }
			: { href: data.hubHome ?? '/my', label: 'Your page' }}
	/>

	<SettingsPage {sections}>
		<SettingsGroup id="look" title="Look" help="How the hub looks on this device.">
			<SettingRow label="Appearance" hint="Match your device, or choose light or dark.">
				<ThemeChoice hideLabel />
			</SettingRow>
			<SettingRow
				label="Text size"
				hint="Large makes words and buttons bigger. Compact fits more on a big screen."
			>
				<TextSizeChoice hideLabel />
			</SettingRow>
			{#if focus}
				<SettingRow
					inline
					label="Show every page in the menu"
					hint="Off, your own teams lead the menu and the rest wait under Other teams. On, everything you may open is listed."
				>
					<form method="POST" action="?/navFocus" use:busyEnhance={{ toast: true, reset: false }}>
						<Switch
							checked={focus.showEverything}
							label="Show every page in the menu"
							name="menu"
							onValue="everything"
							offValue="teams"
						/>
					</form>
				</SettingRow>
			{/if}
		</SettingsGroup>

		{#if page.data.linkedChildren?.length}
			<SettingsGroup
				id="children"
				title="Children"
				help="Look at a linked child's hub to see their Sundays, confirm, swap or say they can't make it. Chat, exams and leader pages stay with them."
			>
				<ActingSwitch
					children={page.data.linkedChildren}
					acting={page.data.acting ?? null}
					waiting={page.data.linkedWaiting ?? []}
					guardianOnly={page.data.guardianOnly}
				/>
			</SettingsGroup>
		{/if}

		{#if data.emails.length}
			<SettingsGroup
				id="email"
				title="Email"
				help="Sign-in codes and being asked to cover always arrive."
			>
				{#each data.emails as e (e.id)}
					<SettingRow
						inline
						label={e.label}
						hint={e.held
							? 'A leader turned this off for you. Ask them if you want it back.'
							: e.hint}
					>
						{#if e.held}
							<Badge>Off</Badge>
						{:else}
							<form
								method="POST"
								action="?/email"
								bind:this={emailForms[e.id]}
								use:busyEnhance={{ toast: true, reset: false }}
							>
								<Hidden fields={{ kind: e.id }} />
								<Segmented
									name="choice"
									legend={e.label}
									options={e.options}
									value={e.value}
									onchange={() => tick().then(() => emailForms[e.id]?.requestSubmit())}
								/>
							</form>
						{/if}
					</SettingRow>
				{/each}
			</SettingsGroup>
		{/if}

		<SettingsGroup
			id="notifications"
			title="Notifications"
			help="Anything that needs an answer from you always shows in the hub. These choose the rest."
		>
			{#if data.canNotices}
				<NotificationSettings
					prefs={data.notices}
					pushOn={data.push.on}
					hide={data.onRota ? [] : data.links ? ['requests'] : ['schedule', 'requests']}
				/>
			{/if}
			{#if data.shootReminders !== null}
				<SettingRow
					inline
					label="Shoot reminders"
					hint="For a shoot you hold a spot on: a few days out, how to prepare, time to go, back up your cards, pictures due and bringing kit back. Off stops them in the hub and on your phone."
				>
					<form
						method="POST"
						action="?/shootReminders"
						use:busyEnhance={{ toast: true, reset: false }}
					>
						<Switch
							checked={data.shootReminders}
							label="Shoot reminders"
							name="shoot"
							onValue="on"
							offValue="off"
						/>
					</form>
				</SettingRow>
			{/if}
			<PhoneCard push={data.push} devices={data.pushDevices} shared={data.shared} />
		</SettingsGroup>

		<SettingsGroup
			id="phone"
			title="Signing in"
			help="This device, and everywhere else you are signed in."
		>
			<SettingRow
				label="On your home screen"
				hint="Opens like any other app, straight to your Sundays."
				stack
			>
				<InstallSteps />
			</SettingRow>
			<PasskeyRow ids={data.passkeys} shared={data.shared} />
			{#each data.devices.length ? data.devices : [null] as d (d?.id ?? 'this')}
				<SettingRow
					inline
					label={!d || (d.current && d.name === 'A browser') ? 'This device' : d.name}
					hint={!d || d.current ? 'You are using it now.' : `${seen(d.lastSeen)}.`}
					state={!d || d.current ? 'This one' : undefined}
					stateTone="on"
				/>
			{/each}
			{#if others.length}
				<SettingRow
					label="Sign out everywhere else"
					hint={others.length === 1
						? 'Signs the other device out. You stay signed in here.'
						: `Signs the other ${others.length} devices out. You stay signed in here.`}
				>
					<form
						method="POST"
						action="?/signOutOthers"
						use:busyEnhance={{ busy: (b) => (signingOut = b), toast: true }}
					>
						<Button type="submit" size="sm" variant="secondary" busy={signingOut}>Sign out</Button>
					</form>
				</SettingRow>
			{/if}
		</SettingsGroup>

		{#if data.onRota || data.links}
			<SettingsGroup
				id="calendar"
				title="Calendar"
				help={data.onRota
					? 'Your own Sundays in the calendar app you already use.'
					: 'Your band Sundays in the calendar app you already use.'}
			>
				{#if data.links && !data.onRota}
					<SettingRow
						label="Your band Sundays in your calendar"
						hint="Where you play and when. It updates by itself when the band rota changes."
					>
						<Button size="sm" variant="secondary" icon="link" onclick={copyLink}>Copy link</Button>
						<Button size="sm" href={data.links.webcal} icon="calendar">Subscribe</Button>
					</SettingRow>
				{:else if data.links}
					<SettingRow
						label="Your Sundays in your calendar"
						hint="Your job and when to arrive. It updates by itself when the rota changes."
					>
						<Button size="sm" variant="secondary" icon="link" onclick={copyLink}>Copy link</Button>
						<Button size="sm" href={data.links.webcal} icon="calendar">Subscribe</Button>
					</SettingRow>
					<SettingRow
						href="/my/calendar"
						label="Help, or reset the link"
						hint="Steps for Google, Apple and Outlook, and a new link if yours got out."
					/>
				{:else}
					<SettingRow
						label="Your Sundays in your calendar"
						hint={'Until it is, use "Add this Sunday to my calendar" on My Sundays.'}
						state="Not switched on"
					/>
				{/if}
				{#if data.links}
					<SettingRow
						inline
						label="Remind me the evening before"
						hint="At 7pm the day before, from your calendar app. Some apps, Google Calendar among them, ignore this on a subscribed calendar."
					>
						<form
							method="POST"
							action="?/calendarReminder"
							use:busyEnhance={{ toast: true, reset: false }}
						>
							<Switch
								checked={data.reminder}
								label="Remind me the evening before"
								name="remind"
								onValue="on"
								offValue="off"
							/>
						</form>
					</SettingRow>
				{/if}
			</SettingsGroup>
		{/if}

		<SettingsGroup id="tips" title="Tips and first steps" help="Help the hub offers as you go.">
			<SettingRow
				inline
				label="Tips and tours"
				hint={toursOff
					? 'Nothing pops up. You can still replay a tour.'
					: 'A small prompt can show when a page has a tour. Never during a service.'}
			>
				<form
					onsubmit={(e) => {
						e.preventDefault();
						void tourStore.setOff(!toursOff);
					}}
				>
					<Switch checked={!toursOff} label="Tips and tours" />
				</form>
			</SettingRow>
			<SettingRow label="Replay a tour" hint="Every tour stays here, whether tips are on or off.">
				<Button
					size="sm"
					variant="secondary"
					icon="help"
					onclick={() => (tourStore.helpOpen = true)}
				>
					See the tours
				</Button>
			</SettingRow>
			{#if data.onRota}
				<SettingRow
					label="Get set up"
					hint={data.setupShowing
						? 'Your first steps are on My Sundays now.'
						: 'Puts the first steps back on My Sundays, none of them ticked.'}
					state={data.setupShowing ? 'On My Sundays' : 'Put away'}
					stateTone={data.setupShowing ? 'on' : 'off'}
				>
					{#if !data.setupShowing}
						<form
							method="POST"
							action="?/resetSetup"
							use:busyEnhance={{ busy: (b) => (resetting = b), toast: true }}
						>
							<Button type="submit" size="sm" variant="secondary" busy={resetting}>
								Show again
							</Button>
						</form>
					{/if}
				</SettingRow>
			{/if}
		</SettingsGroup>
	</SettingsPage>
	<StudioCredit align="center" space />
</div>
