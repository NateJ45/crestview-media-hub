<script lang="ts">
	// The short notes about first Sundays on My Sundays: your own planned day once the welcome
	// panel has gone, "You're showing someone the ropes", and the two-question "How was it?"
	// after your day (read by coordinators only). Nothing here when there is nothing to say.
	import Icon from '../Icon.svelte';
	import { Avatar, Button, Card, Field, Segmented } from '../ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { FEEL_WORDS, HOW_NOTE_MAX } from '#lib/first-sunday.js';
	import { rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import type { NewcomerView } from '#lib/server/newcomer.js';

	let { view, today = '' }: { view: NewcomerView; today?: string } = $props();

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	const own = $derived(view.welcome ? null : view.plan);
	// "Showing someone the ropes" only in the week it applies (from today to 7 days ahead).
	const showing = $derived(
		today
			? view.showing.filter((s) => {
					const days =
						(Date.parse(`${s.date.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) /
						864e5;
					return days >= 0 && days <= 7;
				})
			: view.showing
	);
	const any = $derived(!!own || showing.length > 0 || !!view.howAsk);
	let feel = $state('');
	let note = $state('');
	let busy = $state(false);
	let thanked = $state(false);
</script>

{#if any || thanked}
	<div class="notes">
		{#if view.howAsk}
			<div class="cell" out:rise={{ duration: 160 }}>
				<Card title="How was it?" tone="sky">
					<p class="muted">
						{longDate(view.howAsk)} was your first Sunday. Only the leaders see this.
					</p>
					<form
						class="stack"
						method="POST"
						action="/my/first-sunday?/how"
						use:busyEnhance={{
							update: false,
							toast: true,
							busy: (b) => (busy = b),
							after: (r) => (thanked = r.type === 'success')
						}}
					>
						<Segmented
							name="feel"
							legend="How did it feel?"
							bind:value={feel}
							options={FEEL_WORDS.map((w, i) => ({ value: String(i + 1), label: `${i + 1} ${w}` }))}
						/>
						<Field
							type="textarea"
							rows={2}
							id="how-note"
							name="note"
							label="Anything you want to say? (optional)"
							bind:value={note}
							maxlength={HOW_NOTE_MAX}
						/>
						<div><Button type="submit" icon="check" {busy} disabled={!feel}>Send</Button></div>
					</form>
				</Card>
			</div>
		{:else if thanked}
			<p class="thanks" role="status" in:rise>
				<Icon name="check" size={20} />Thank you. Only the leaders see your answer.
			</p>
		{/if}

		{#if own}
			<div class="cell" in:rise>
				<Card title="Your first Sunday" job={own.tone as Tone}>
					<div class="who">
						{#if own.buddy}<Avatar name={own.buddy} size={40} />{:else}<Icon
								name="calendar"
								size={28}
							/>{/if}
						<p>
							Your first Sunday: <strong>{longDate(own.date)}</strong>, {own.buddy
								? `you'll be with ${own.buddy} on ${own.jobLabel}.`
								: `watching ${own.jobLabel}.`}
						</p>
					</div>
					<div>
						<Button variant="secondary" size="sm" href="/my/first-sunday">
							Read the First Sunday pack
						</Button>
					</div>
				</Card>
			</div>
		{/if}

		{#each showing as s (s.person + s.date)}
			<div class="cell" in:rise>
				<Card title="Showing someone the ropes" job={s.tone as Tone}>
					<div class="who">
						<Avatar name={s.person} size={40} face={null} />
						<p>
							You're showing <strong>{s.person}</strong> the ropes on
							<strong>{longDate(s.date)}</strong> ({s.jobLabel}).
						</p>
					</div>
				</Card>
			</div>
		{/each}
	</div>
{/if}

<style>
	.notes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: var(--gutter);
		align-items: stretch;
		min-width: 0;
	}
	.cell {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.cell > :global(*) {
		flex: 1;
	}
	p {
		margin: 0;
	}
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.thanks {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
</style>
