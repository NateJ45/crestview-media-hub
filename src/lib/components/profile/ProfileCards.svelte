<script lang="ts">
	// The profile cards on My details: picture, about me, and what teammates can see. Every
	// save is the viewer's own (the actions use their key, never a form field).
	import { Button, Card, Field } from '#lib/components/ui/index.js';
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
		sharingError = ''
	}: {
		profile: MyProfile;
		errors?: Partial<Record<keyof ProfileText, string>>;
		sharingError?: string;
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
</script>

<div id="profile">
	<Card title="My picture">
		<PictureEditor
			name={profile.displayName || profile.rota}
			face={profile.face}
			kind={profile.avatarKind}
			hidden={profile.pictureHidden}
		/>
	</Card>
</div>

<!-- One card, one form, one Save: the words, then what teammates can see. -->
<Card title="About me" link={{ href: '/my/team', label: 'See the team' }}>
	{#if profile.nudge}
		<div class="nudge" transition:rise>
			<p>
				<strong>New people need a way to reach a coordinator.</strong> Think about turning on your email
				or phone below.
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
	<form
		method="POST"
		action="?/profile"
		class="stack"
		use:busyEnhance={{ busy: (b) => (saving = b), toast: true, reset: false }}
	>
		{#if profile.textHidden}
			<p class="note-bad" role="status">
				A coordinator has hidden your words, so others see only your name and jobs. Ask them about
				it.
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
			label="Pronouns (optional)"
			id="p-pronouns"
			name="pronouns"
			maxlength={PROFILE_LIMITS.pronouns}
			error={errors.pronouns}
			bind:value={pronouns}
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
		<div id="sharing" class="share">
			<h3>What teammates can see</h3>
			<p class="who">
				Whatever you switch on is shown to signed-in Media Team members on the team directory.
				Coordinators can already see the Roster.
			</p>
			{#if profile.sharingLocked}
				<p class="locked">
					<Icon name="shield" size={20} />
					<span>
						<strong>Locked off.</strong> Teammates cannot see your email or phone. A coordinator can turn
						this on.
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
		<div class="save"><Button type="submit" busy={saving}>Save my profile</Button></div>
	</form>
</Card>

<style>
	.share {
		display: grid;
		gap: var(--s-4);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.share h3 {
		margin: 0;
		font-size: var(--t-md);
	}
	.save {
		position: sticky;
		bottom: 8px;
		padding: var(--s-3) 0 0;
		background: linear-gradient(to bottom, transparent, var(--sf) 30%);
	}
	/* Below 1024px the tab bar sits at the bottom: keep the Save above it. */
	@media (max-width: 1023px) {
		.save {
			bottom: calc(var(--tabbar-h, 64px) + env(safe-area-inset-bottom) + 8px);
		}
	}
	.who {
		margin: 0;
		color: var(--ink2);
	}
	.locked {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md, 12px);
		background: var(--sf2);
	}
	.nudge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md, 12px);
		background: var(--accbg);
	}
	.nudge p {
		flex: 1 1 220px;
		margin: 0;
	}
</style>
