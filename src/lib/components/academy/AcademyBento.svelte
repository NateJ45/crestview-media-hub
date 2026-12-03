<script lang="ts" module>
	export interface Lead {
		heading: string;
		/** The course, guide or job the next thing belongs to: the card's caption names it. */
		kicker?: string;
		/** The NEXT THING's own title (the lesson or step), not only its course. */
		title: string;
		note: string;
		bar: { value: number; max: number; label: string; count?: string } | null;
		href: string;
		action: string;
	}
</script>

<script lang="ts">
	// The Academy home's bento: the one lead tile (carry on with what you started, with its one
	// button), your level in its ring, your badges and your courses. Fixed, glanceable, your own
	// numbers only. It replaces the old lead card and level strip, so nothing shows twice. See
	// docs/DESIGN.md "Bento".
	import { pluralWord } from '#lib/format.js';
	import { BADGES, badgeById } from '#lib/badges.js';
	import { accentColor } from '#lib/rewards.js';
	import type { XpProfile } from '#lib/server/xp.js';
	import BadgeEmblem from '../game/BadgeEmblem.svelte';
	import LevelRing from '../game/LevelRing.svelte';
	import { Bento, BentoTile, Button, ProgressBar, Ring } from '../ui/index.js';

	let {
		lead,
		next = null,
		wash,
		xp,
		courses,
		coursesHref = null
	}: {
		lead: Lead | null;
		/** The quiet second way on. */
		next?: { label: string; href: string } | null;
		/** The job whose soft colour washes the lead tile (the next step's job). */
		wash?: string;
		xp:
			| (Pick<XpProfile, 'total' | 'level' | 'reward' | 'earned'> & { facts: { lessons: number } })
			| null;
		courses: { total: number; passed: number };
		/** Where the courses tile goes; null while no course is published (no courses tile). */
		coursesHref?: string | null;
	} = $props();

	const lv = $derived(xp?.level.def);
	const colour = $derived(xp ? accentColor(xp.reward.accent, xp.level.def.level) : '');
	// Without a courses tile the badges tile is the wide one and shows more medallions.
	const showCourses = $derived(courses.total > 0 && !!coursesHref);
	const fresh = $derived(!!xp && xp.total === 0);
	const latest = $derived(
		xp
			? xp.earned
					.map((id) => badgeById(id)!)
					.reverse()
					.slice(0, showCourses ? 3 : 6)
			: []
	);
	const hiddenLeft = $derived(
		xp
			? BADGES.filter((b) => !b.hidden).length -
					xp.earned.filter((id) => !badgeById(id)?.hidden).length
			: 0
	);
	const toNext = $derived(
		xp?.level.next
			? `${xp.level.toNext} XP to ${xp.level.next.title}, level ${xp.level.next.level}`
			: 'Top level reached'
	);
	const layout = $derived(!xp ? 'solo' : showCourses ? 'academy-4' : 'academy-3');
</script>

<Bento {layout} label="Your next step, level, badges and courses">
	<BentoTile
		area="a"
		surface="lead"
		{wash}
		tour="next-up"
		level={2}
		label={lead
			? lead.kicker
				? `${lead.heading}, ${lead.kicker}`
				: lead.heading
			: "You're up to date"}
	>
		<div class="lead">
			{#if lead}
				<p class="title">{lead.title}</p>
				{#if lead.note}<p class="sub">{lead.note}</p>{/if}
				{#if lead.bar}
					<ProgressBar
						value={lead.bar.value}
						max={lead.bar.max}
						label={lead.bar.label}
						count={lead.bar.count}
					/>
				{/if}
				<div class="acts">
					<Button href={lead.href} iconEnd="arrow-right">{lead.action}</Button>
					{#if next}<Button variant="quiet" href={next.href}>
							Next on your {next.label} path
						</Button>{/if}
				</div>
			{:else}
				<p class="sub">Nothing waiting for you. Browse a guide whenever you like.</p>
				<div class="acts">
					<Button href="/wiki" iconEnd="arrow-right">Read the guides</Button>
				</div>
			{/if}
		</div>
	</BentoTile>

	{#if xp && lv}
		<BentoTile area="b" href="/my/learn/progress" tour="game-strip" row>
			<LevelRing level={xp.level} {colour} />
			<div class="who" style:--c={colour}>
				<p class="kick">Level {lv.level}</p>
				<p class="name">{lv.title}</p>
				<p class="xpl">
					<strong>{xp.total} XP</strong>
					<span>{toNext}</span>
				</p>
				<p class="blurb">{fresh ? 'Your first lesson or step starts the ring.' : lv.blurb}</p>
			</div>
		</BentoTile>

		<BentoTile
			area="c"
			href="/my/learn/progress"
			label="Badges"
			value={xp.earned.length}
			unit="of {BADGES.length}"
			hint={latest.length ? undefined : `${hiddenLeft} to find. Your first lesson earns one.`}
		>
			{#if latest.length}
				<ul class="meds">
					{#each latest as b (b.id)}
						<li><BadgeEmblem badge={b} size={38} /></li>
					{/each}
				</ul>
				<p class="visually-hidden">
					Latest {pluralWord(latest.length, 'badge')}: {latest.map((b) => b.name).join(', ')}
				</p>
			{/if}
		</BentoTile>

		{#if showCourses && coursesHref}
			<BentoTile area="d" href={coursesHref} label="Courses">
				<div class="crs">
					<Ring
						value={courses.passed}
						max={courses.total}
						label="Courses passed"
						unit="passed"
						size={64}
					/>
					<span class="word">courses passed</span>
				</div>
			</BentoTile>
		{/if}
	{/if}
</Bento>

<style>
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		flex: 1;
		justify-content: center;
	}
	.title {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		overflow-wrap: anywhere;
	}
	.sub {
		margin: 0;
		max-width: 62ch;
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	@media (max-width: 719.98px) {
		.title {
			font-size: var(--t-xl);
		}
	}
	/* Phone: one line of words, and the one button spans the foot of the card. */
	@media (max-width: 639.98px) {
		.sub {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 1;
			line-clamp: 1;
			overflow: hidden;
		}
		.acts {
			flex-direction: column;
			align-items: stretch;
		}
		.acts :global(.btn),
		.acts :global(a) {
			justify-content: center;
		}
		.acts :global(.quiet) {
			display: none;
		}
	}
	/* The level tile: the words beside the ring (BentoTile `row`). */
	.who {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		min-width: 0;
	}
	.kick,
	.name,
	.xpl,
	.blurb {
		margin: 0;
	}
	.kick {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.name {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
	}
	.xpl {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
		align-items: baseline;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.xpl strong {
		font-size: var(--t-base);
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.blurb {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.meds {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		gap: var(--s-2);
	}
	.meds li {
		display: flex;
	}
	.crs {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.word {
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: var(--lh-snug);
	}
</style>
