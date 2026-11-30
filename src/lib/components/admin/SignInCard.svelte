<script lang="ts">
	// "Hub sign-ins" on the coordinators' overview: a small ring of who on the rota has signed
	// in, and the last few people with when. Counts and first names only.
	import { Avatar, Card, ListRow, Meter } from '#lib/components/ui/index.js';

	let {
		signedIn,
		onRota,
		thisMonth,
		recent,
		ago,
		class: extra = ''
	}: {
		signedIn: number;
		onRota: number;
		thisMonth: number;
		recent: { rota: string; lastSeen: string }[];
		ago: (iso: string) => string;
		class?: string;
	} = $props();
</script>

<Card
	class={extra}
	sem="sign-ins"
	title="Hub sign-ins"
	titleId="who"
	figure="{thisMonth} this month"
	pad="flush"
>
	<div class="ring">
		<Meter
			value={Math.min(signedIn, onRota)}
			max={Math.max(1, onRota)}
			label="People on the rota who have signed in"
			unit="signed in"
			size={88}
		/>
		<p>
			<strong>
				{signedIn} of {onRota}
				{onRota === 1 ? 'person has' : 'people have'} signed in.
			</strong>
			People sign in with the email on their Roster row.
		</p>
	</div>
	{#if recent.length > 0}
		<ul class="ui-list" aria-labelledby="who">
			{#each recent as s (s.rota)}
				<ListRow title={s.rota} meta={ago(s.lastSeen)}>
					{#snippet leading()}
						<Avatar name={s.rota} />
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	.ring {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-5);
	}
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
