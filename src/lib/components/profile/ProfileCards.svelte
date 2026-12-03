<script lang="ts">
	// The Profile view of My details (DESIGN.md "Settings sections"): settings sections on the
	// left (picture, then About you and What teammates can see in ONE form with ONE Save), a live
	// "How teammates see you" card in a sticky rail from 56rem, and a sticky save bar. Every save
	// is the viewer's own (the actions use their key, never a form field).
	import type { Snippet } from 'svelte';
	import { Avatar, Button, Card, Field } from '#lib/components/ui/index.js';
	import SettingsSection from '#lib/components/ui/SettingsSection.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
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
	let pronouns = $state('');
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
			p.pronouns,
			p.bio,
			p.does,
			p.fact,
			p.phone,
			p.showEmail,
			p.showPhone
		]);
		if (key === loadedFrom) return;
		loadedFrom = key;
		({ displayName, pronouns, bio, does, fact, phone, showEmail, showPhone } = p);
	});

	let saving = $state(false);
	let dismissing = $state(false);

	// Typed values against the loaded ones: a neutral "Unsaved changes", never red.
	const dirty = $derived(
		displayName !== profile.displayName ||
			pronouns !== profile.pronouns ||
			bio !== profile.bio ||
			does !== profile.does ||
			fact !== profile.fact ||
			phone !== profile.phone ||
			showEmail !== profile.showEmail ||
			showPhone !== profile.showPhone
	);

	// The preview shows a contact only when its switch is on and sharing is not locked.
	const shownName = $derived(displayName.trim() || profile.rota);
	const shownEmail = $derived(
		showEmail && !profile.sharingLocked && profile.email ? profile.email : ''
	);
	const shownPhone = $derived(showPhone && !profile.sharingLocked ? phone.trim() : '');
</script>

{#snippet previewCard()}
	<Card title="How teammates see you" sem="directory">
		<div class="pv-card">
			<div class="pv-who">
				<Avatar name={shownName} face={profile.face} size={56} />
				<div class="pv-id">
					<p class="pv-name">{shownName}</p>
					{#if !profile.textHidden && pronouns.trim()}<p class="pv-sub">{pronouns.trim()}</p>{/if}
				</div>
			</div>
			{#if profile.textHidden}
				<p class="pv-sub">A coordinator has hidden your words, so others see only your name.</p>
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
					Only coordinators can reach you
				{/if}
			</div>
		</div>
	</Card>
{/snippet}

<!-- The container is this wrapper: an element cannot query its own size. -->
<div class="pv-wrap">
	<div class="pv">
		<div class="settings col">
			{#if profile.nudge}
				<div class="nudge" transition:rise>
					<p>
						<strong>New people need a way to reach a coordinator.</strong> Think about turning on your
						email or phone under "What teammates can see".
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

			<SettingsSection
				id="profile"
				title="Your picture"
				help="Choose a photo or a drawn one. It shows beside your name on the team pages."
				sem="details"
			>
				<PictureEditor
					name={profile.displayName || profile.rota}
					face={profile.face}
					kind={profile.avatarKind}
					hidden={profile.pictureHidden}
				/>
			</SettingsSection>

			<!-- One form, one Save: the words, then what teammates can see. -->
			<form
				method="POST"
				action="?/profile"
				class="settings-form"
				use:busyEnhance={{ busy: (b) => (saving = b), toast: true, reset: false }}
			>
				<SettingsSection
					id="about"
					title="About you"
					help="Your name and a few words for the team."
					sem="directory"
				>
					<div class="fields">
						{#if profile.textHidden}
							<p class="note-bad" role="status">
								A coordinator has hidden your words, so others see only your name and jobs. Ask them
								about it.
							</p>
						{/if}
						<div class="two">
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
								label="Pronouns (optional)"
								id="p-pronouns"
								name="pronouns"
								maxlength={PROFILE_LIMITS.pronouns}
								error={errors.pronouns}
								bind:value={pronouns}
							/>
						</div>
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
							hint="{bio.length} of {PROFILE_LIMITS.bio} characters. Some of the team are under 18: leave out addresses, schools and phone numbers."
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
				</SettingsSection>

				<SettingsSection
					id="sharing"
					title="What teammates can see"
					help="Whatever you switch on is shown to signed-in Media Team members on the team directory. Coordinators can already see the Roster."
					sem="roles"
				>
					<div class="fields">
						{#if profile.sharingLocked}
							<p class="locked">
								<Icon name="shield" size={20} />
								<span>
									<strong>Locked off.</strong> Teammates cannot see your email or phone. A coordinator
									can turn this on.
								</span>
							</p>
						{/if}
						<Field
							label="Show my email to teammates"
							id="p-show-email"
							type="checkbox"
							name="showEmail"
							disabled={profile.sharingLocked}
							hint={profile.email ? profile.email : 'There is no email for you on the Roster.'}
							bind:checked={showEmail}
						/>
						<Field
							label="My phone number (optional)"
							id="p-phone"
							name="phone"
							type="tel"
							autocomplete="tel"
							maxlength={PROFILE_LIMITS.phone}
							hint="The hub does not copy numbers from the rota, so add yours if you want to share it."
							error={sharingError || undefined}
							bind:value={phone}
						/>
						<Field
							label="Show my phone number to teammates"
							id="p-show-phone"
							type="checkbox"
							name="showPhone"
							disabled={profile.sharingLocked}
							bind:checked={showPhone}
						/>
					</div>
				</SettingsSection>

				<!-- Below 56rem the rail is gone: the preview sits above the Save bar. -->
				<div class="pv-inline">
					{@render previewCard()}
				</div>

				<div class="savebar">
					<Button type="submit" size="lg" busy={saving}>Save my profile</Button>
					<p class="save-note" aria-live="polite">
						Changes show to the team once saved.
						{#if dirty}<strong class="dirty">Unsaved changes</strong>{/if}
					</p>
				</div>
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
		gap: var(--s-6);
		min-width: 0;
		padding-bottom: var(--s-2);
	}
	.rail {
		display: none;
	}
	.col {
		max-width: 46rem;
		margin-inline: auto;
		width: 100%;
	}
	@container pv (min-width: 56rem) {
		/* Document layout (as PageAside with a measure): the form sits in the middle of the panel and
		   the preview is pinned to its right edge; on a tighter panel the left track gives way first. */
		.pv {
			grid-template-columns: minmax(0, 1fr) minmax(0, 46rem) minmax(20rem, 1fr);
			align-items: start;
		}
		.col {
			grid-column: 2;
			grid-row: 1;
			width: 100%;
		}
		.rail {
			grid-column: 3;
			grid-row: 1;
			justify-self: end;
			width: 20rem;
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
	.two {
		display: grid;
		gap: var(--s-5);
		grid-template-columns: minmax(0, 1fr);
	}
	@container settings (min-width: 34rem) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.locked {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.nudge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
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
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.pv-sub {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pv-line {
		display: grid;
		gap: 2px;
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.pv-k {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: 650;
	}
	.pv-contact {
		display: block;
	}
	.pv-inline {
		min-width: 0;
	}

	/* Save bar: sticks to the foot of the form while you work, clear of the phone tab bar. */
	.savebar {
		position: sticky;
		bottom: var(--s-3);
		z-index: 2;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	@media (max-width: 1023px) {
		.savebar {
			bottom: calc(var(--tabbar-h, 64px) + env(safe-area-inset-bottom) + 8px);
		}
	}
	.save-note {
		margin: 0;
		flex: 1 1 14rem;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.dirty {
		margin-inline-start: var(--s-2);
		color: var(--ink);
	}
</style>
