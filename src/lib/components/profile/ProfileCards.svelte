<script lang="ts">
	// The Profile view of My details (DESIGN.md "Settings sections"): settings sections on the
	// left (picture, then About you and What teammates can see in ONE form with ONE Save), a live
	// "How teammates see you" card in a sticky rail from 56rem, and a sticky save bar. Every save
	// is the viewer's own (the actions use their key, never a form field).
	import type { Snippet } from 'svelte';
	import {
		ActionBar,
		Avatar,
		Button,
		Card,
		ConfirmSheet,
		Field,
		SettingRow,
		SettingsGroup,
		StatusChip,
		Switch
	} from '#lib/components/ui/index.js';
	import { useUnsavedGuard } from '#lib/editor/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { onDestroy, tick } from 'svelte';
	import { rise } from '#lib/motion.js';
	import { PROFILE_LIMITS, type Face, type ProfileText } from '#lib/profiles.js';
	import PictureEditor from './PictureEditor.svelte';

	export interface MyProfile extends ProfileText {
		rota: string;
		face: Face | null;
		avatarKind: '' | 'initial' | 'emblem' | 'photo';
		pictureHidden: boolean;
		textHidden: boolean;
		phone: string;
		showEmail: boolean;
		showPhone: boolean;
		/** Under 18 with no guardian agreement: the two switches are off and cannot be turned on. */
		sharingLocked: boolean;
		email: string;
		/** Show the one-time coordinator nudge. */
		nudge: boolean;
	}

	let {
		profile,
		errors = {},
		sharingError = '',
		children
	}: {
		profile: MyProfile;
		errors?: Partial<Record<keyof ProfileText, string>>;
		sharingError?: string;
		/** More sections after sharing (the under-18 record). */
		children?: Snippet;
	} = $props();

	let displayName = $state('');
	let bio = $state('');
	let does = $state('');
	let fact = $state('');
	let phone = $state('');
	let showEmail = $state(false);
	let showPhone = $state(false);
	let loadedFrom = '';
	$effect(() => {
		const p = profile;
		const key = JSON.stringify([
			p.displayName,
			p.bio,
			p.does,
			p.fact,
			p.phone,
			p.showEmail,
			p.showPhone
		]);
		if (key === loadedFrom) return;
		loadedFrom = key;
		({ displayName, bio, does, fact, phone, showEmail, showPhone } = p);
	});

	let saving = $state(false);
	let dismissing = $state(false);

	// Typed values against the loaded ones: a neutral "Unsaved changes", never red.
	const dirty = $derived(
		displayName !== profile.displayName ||
			bio !== profile.bio ||
			does !== profile.does ||
			fact !== profile.fact ||
			phone !== profile.phone ||
			showEmail !== profile.showEmail ||
			showPhone !== profile.showPhone
	);

	// Leaving with typed changes asks first; a save clears the typed-against-loaded difference, so
	// the guard stays quiet after it.
	const guard = useUnsavedGuard(() => dirty);

	// "Saved" shows for three seconds after a save (the polite status says it aloud once).
	let justSaved = $state(false);
	let savedTimer: ReturnType<typeof setTimeout> | undefined;
	function afterSave(result: { type: string }) {
		// A refusal can sit well below the docked Save button: take the person to the field.
		if (result.type === 'failure') {
			void tick().then(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
		}
		if (result.type !== 'success') return;
		justSaved = true;
		clearTimeout(savedTimer);
		savedTimer = setTimeout(() => (justSaved = false), 3000);
	}
	onDestroy(() => clearTimeout(savedTimer));
	$effect(() => {
		if (dirty) justSaved = false;
	});

	const SEE = 'Teammates can see this';
	const ONLY_YOU = 'Only you can see this';

	// The preview shows a contact only when its switch is on and sharing is not locked.
	const shownName = $derived(displayName.trim() || profile.rota);
	const shownEmail = $derived(
		showEmail && !profile.sharingLocked && profile.email ? profile.email : ''
	);
	const shownPhone = $derived(showPhone && !profile.sharingLocked ? phone.trim() : '');
	// What each switch means right now, in words beside it (colour is never the only sign).
	const emailState = $derived(shownEmail ? SEE : ONLY_YOU);
	const phoneState = $derived(
		showPhone && !phone.trim() ? 'Add your number above to share it' : shownPhone ? SEE : ONLY_YOU
	);
</script>

{#snippet previewCard()}
	<Card title="How teammates see you" sem="directory">
		<div class="pv-card">
			<div class="pv-who">
				<Avatar name={shownName} face={profile.face} size={56} />
				<div class="pv-id">
					<p class="pv-name">{shownName}</p>
				</div>
			</div>
			{#if profile.textHidden}
				<p class="pv-sub">A leader has hidden your words, so others see only your name.</p>
			{:else}
				{#if does.trim()}
					<p class="pv-line"><span class="pv-k">What I do</span>{does.trim()}</p>
				{/if}
				{#if bio.trim()}
					<p class="pv-line"><span class="pv-k">About</span>{bio.trim()}</p>
				{/if}
				{#if fact.trim()}
					<p class="pv-line"><span class="pv-k">Fun fact</span>{fact.trim()}</p>
				{/if}
				{#if !does.trim() && !bio.trim() && !fact.trim()}
					<p class="pv-sub">Your words show here as you type them.</p>
				{/if}
			{/if}
			<div class="pv-line">
				<span class="pv-k">Get in touch</span>
				{#if shownEmail || shownPhone}
					{#if shownEmail}<span class="pv-contact">Email: {shownEmail}</span>{/if}
					{#if shownPhone}<span class="pv-contact">Phone: {shownPhone}</span>{/if}
				{:else}
					Only leaders can reach you
				{/if}
			</div>
		</div>
	</Card>
{/snippet}

<ConfirmSheet
	bind:open={guard.confirmLeave}
	title="Leave without saving?"
	body="Your changes to your profile are not saved yet."
	confirmLabel="Leave"
	cancelLabel="Keep editing"
	onconfirm={() => guard.leaveAnyway()}
/>
<svelte:window onbeforeunload={guard.onUnload} />

<!-- The container is this wrapper: an element cannot query its own size. -->
<div class="pv-wrap">
	<div class="pv">
		<div class="settings col">
			{#if profile.nudge}
				<div class="nudge" transition:rise>
					<p>
						<strong>New people need a way to reach a leader.</strong> Think about turning on your email
						or phone under "What teammates can see".
					</p>
					<form
						method="POST"
						action="?/nudge"
						use:busyEnhance={{ busy: (b) => (dismissing = b), toast: true }}
					>
						<Button type="submit" size="sm" variant="quiet" busy={dismissing}>Not now</Button>
					</form>
				</div>
			{/if}

			<SettingsGroup
				id="profile"
				title="Your picture"
				help="A photo or a drawn one, beside your name on the team pages. It saves as soon as you choose it."
				pad="body"
			>
				<PictureEditor
					name={profile.displayName || profile.rota}
					face={profile.face}
					kind={profile.avatarKind}
					hidden={profile.pictureHidden}
				/>
			</SettingsGroup>

			<!-- One form, one Save: the words, then what teammates can see. -->
			<form
				method="POST"
				action="?/profile"
				class="settings-form"
				id="profile-form"
				use:busyEnhance={{
					busy: (b) => (saving = b),
					toast: true,
					reset: false,
					after: afterSave
				}}
			>
				<SettingsGroup
					id="about"
					title="About you"
					help="Your name and a few words for the team. All of it is optional."
					pad="body"
				>
					<div class="fields">
						{#if profile.textHidden}
							<p class="note-bad" role="status">
								A leader has hidden your words, so others see only your name and jobs. Ask them
								about it.
							</p>
						{/if}
						<Field
							label="What to call you"
							id="p-name"
							name="displayName"
							maxlength={PROFILE_LIMITS.displayName}
							placeholder={profile.rota}
							hint="Leave empty to use {profile.rota}, as on the rota"
							error={errors.displayName}
							bind:value={displayName}
						/>
						<Field
							label="What I do on the team"
							id="p-does"
							name="does"
							maxlength={PROFILE_LIMITS.does}
							placeholder="Sound on second Sundays, and I fix cables"
							error={errors.does}
							bind:value={does}
						/>
						<Field
							label="About me"
							id="p-bio"
							name="bio"
							type="textarea"
							rows={3}
							maxlength={PROFILE_LIMITS.bio}
							hint="Some of the team are under 18: leave out addresses, schools and phone numbers."
							error={errors.bio}
							bind:value={bio}
						/>
						<Field
							label="Fun fact or favourite piece of gear"
							id="p-fact"
							name="fact"
							maxlength={PROFILE_LIMITS.fact}
							error={errors.fact}
							bind:value={fact}
						/>
					</div>
				</SettingsGroup>

				<SettingsGroup
					id="sharing"
					title="What teammates can see"
					help="What you switch on shows to signed-in Media Team members in the team directory, and nowhere else. Leaders can already see the Roster."
					state={shownEmail && shownPhone
						? 'Email and phone'
						: shownEmail
							? 'Email'
							: shownPhone
								? 'Phone'
								: 'Nothing shared'}
				>
					{#if profile.sharingLocked}
						<p class="locked">
							<Icon name="shield" size={20} />
							<span>
								<strong>Locked off.</strong> Teammates cannot see your email or phone. A leader can turn
								this on.
							</span>
						</p>
					{/if}
					<SettingRow
						inline
						label="Email"
						hint={profile.email
							? `${profile.email}, from the Roster. ${profile.sharingLocked ? '' : `${emailState}.`}`
							: 'There is no email for you on the Roster.'}
					>
						<Switch
							box
							name="showEmail"
							label="Show my email to teammates"
							disabled={profile.sharingLocked || !profile.email}
							bind:checked={showEmail}
						/>
					</SettingRow>
					<SettingRow
						id="p-phone"
						label="Phone number"
						hint="The hub does not copy numbers from the rota. Add yours only if you want to share it."
						stack
					>
						<Field
							label="Phone number"
							hideLabel
							id="p-phone"
							name="phone"
							type="tel"
							autocomplete="tel"
							error={sharingError || undefined}
							bind:value={phone}
						/>
					</SettingRow>
					<SettingRow
						inline
						label="Show my phone number"
						hint={profile.sharingLocked ? undefined : `${phoneState}.`}
					>
						<Switch
							box
							name="showPhone"
							label="Show my phone number to teammates"
							disabled={profile.sharingLocked || !phone.trim()}
							bind:checked={showPhone}
						/>
					</SettingRow>
				</SettingsGroup>

				<!-- Below 56rem the rail is gone: the preview sits above the Save bar. -->
				<div class="pv-inline">
					{@render previewCard()}
				</div>

				<ActionBar
					primary={{
						label: 'Save my profile',
						type: 'submit',
						form: 'profile-form',
						busy: saving,
						busyLabel: 'Saving'
					}}
					note={dirty ? 'Unsaved changes' : 'Changes show to the team once saved.'}
					label="Save your profile"
				>
					{#snippet lead()}
						{#if justSaved}<StatusChip state="saved" />{/if}
					{/snippet}
				</ActionBar>
				<p class="visually-hidden" role="status">{justSaved ? 'Profile saved' : ''}</p>
			</form>

			{@render children?.()}
		</div>

		<aside class="rail" aria-label="Preview">
			{@render previewCard()}
		</aside>
	</div>
</div>

<style>
	.pv-wrap {
		container: pv / inline-size;
		min-width: 0;
	}
	.pv {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.settings-form {
		display: grid;
		gap: var(--s-10);
		min-width: 0;
		padding-bottom: var(--s-2);
	}
	.rail {
		display: none;
	}
	.col {
		display: grid;
		gap: var(--s-10);
		max-width: var(--measure-wide);
		width: 100%;
	}
	@container pv (min-width: 56rem) {
		/* The form starts at the page's left edge, under the title, and the live preview keeps
		   beside it: nothing is centred in a wide panel with empty tracks either side. */
		.pv {
			grid-template-columns: minmax(0, var(--measure-wide)) minmax(18rem, 22rem);
			gap: var(--s-12);
			align-items: start;
		}
		.rail {
			display: block;
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--s-4));
		}
		.pv-inline {
			display: none;
		}
	}
	.fields {
		display: grid;
		gap: var(--s-5);
		min-width: 0;
	}
	.locked {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-3) var(--card-pad);
		background: var(--sf2);
	}
	.nudge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--accbg);
	}
	.nudge p {
		flex: 1 1 220px;
		margin: 0;
	}

	/* The preview card. */
	.pv-card {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.pv-who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.pv-id {
		min-width: 0;
	}
	.pv-name {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	.pv-sub {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pv-line {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.pv-k {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.pv-contact {
		display: block;
	}
	.pv-inline {
		min-width: 0;
	}
</style>
