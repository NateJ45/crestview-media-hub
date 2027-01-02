// The privacy page promises: "If the hub starts keeping something new, this page will say so."
// This builds the real database from the migrations and wants every table in one of two lists:
// covered by words on the page, or holding nothing about a person. A new table fails here until
// somebody decides. If no words fit it, `privacy.ts` needs new ones, and the church has to publish
// them at /admin/content/privacy before the public page says so (docs/REFERENCE.md "Privacy page").
import { beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_PRIVACY } from './privacy.js';

// In two parts: only safeguarding.ts may name its own tables (safeguarding.spec.ts).
const SAFE = 'safeguarding';

/** Words on the page, exactly as they stand there, and the tables they cover. */
const COVERED: Record<string, string> = {
	'Your name, email, jobs and the dates you are away': `
		assignments av_access av_draft av_draft_history av_draft_meta av_history av_leaders
		av_overlap av_people av_setup av_specials av_sundays av_training away away_checks away_dates
		band_confirmations band_declines band_forms band_history band_kind_defaults band_members
		band_offers band_positions band_prep band_rehearsal_answers band_rehearsal_items
		band_rehearsals band_services band_singer_keys band_skills band_slots band_swaps
		band_templates choir_members choir_sundays confirmations cover_cascades creative_contacts
		creative_forms creative_marks creative_members creative_overlap creative_slots declines draft
		event_assignments learn_requests meta people role_grants service_order_people services
		shadow_plans shoot_asks shoot_claims slot_offers slot_requests swap_passes swaps team_members
		training worship_asks`,
	'a history of who changed what': `
		brand_files caption_runs caption_settings caption_transcripts date_changes document_revisions
		documents events gear gear_maps gear_plan_checks gear_plans gear_ports gear_upkeep
		gear_wishes integrations job_marks jobs library_items licences logs page_schedule
		pco_settings places prep_series prep_slides repeats search_miss_done search_reads
		search_settings search_synonyms service_changes service_notes service_nudges
		service_order_alerts service_order_docs service_order_history service_orders service_switches
		service_templates service_types shoot_spots shoots shot_spots social_clips social_highlights
		social_months social_sermons stream_stats sunday_recaps teams type_jobs wiki_assets
		wiki_pages wiki_revisions worship_ai_settings worship_docs`,
	'What you do in the hub': `
		arrivals audit catalogue_history checklist_ticks course_attempts course_draws course_progress
		faults feedback field_card_ticks gear_loans gear_upkeep_done gear_wish_votes hub_events
		interests job_history leader_notes learning_assigned library_flags live_flags live_preflight
		live_presence live_runs meeting_rsvps practice_results practice_weeks prep_needs
		reading_progress search_fts search_units search_vectors search_vocab self_limits service_acts
		service_edits service_history service_order_seen shoot_reminders shoot_shot_ticks
		social_posts thanks todo_routines todos training_progress`,
	'team chat': `
		chat_ai_counts chat_bookmarks chat_canvas_revisions chat_canvases chat_card_answers
		chat_cards chat_dm_members chat_drafts chat_edits chat_emoji chat_emoji_recent chat_files
		chat_forum chat_gif_favs chat_gifs chat_hook_uses chat_hooks chat_hub_lines chat_line_kinds
		chat_meet chat_meet_pairs chat_mention_reads chat_mentions chat_message_previews
		chat_messages chat_person_mutes chat_pictures chat_poll_options chat_poll_votes chat_polls
		chat_prefs chat_presence chat_previews chat_reactions chat_reads chat_reminders chat_reports
		chat_room_prefs chat_room_rules chat_rooms chat_saved chat_scheduled chat_thread_follows
		chat_transcript_days chat_welcome_seen chat_workflows voice_prefs`,
	'Your profile, phone number and picture, if you add them, and how you like the hub set up': `
		calendar_feeds faith_prefs first_run home_marks nav_groups nav_lead nav_prefs nav_team
		newcomer_welcome notification_prefs profiles queue_snoozes shoot_reminder_prefs tour_marks
		xp_seen`,
	'The emails and notices we send you': `
		app_installs band_mail creative_mail email_controls email_holds email_prefs email_send_now
		email_sends for_you_seen mail_extra mail_optouts mail_problems mail_sends member_mail
		music_sends news_email_now news_seen news_sends notification_reads notifications push_items
		push_sends push_settings push_subscriptions service_nudge_people service_order_sends`,
	'Pictures and clips of Sundays and events': `
		galleries gallery_items gallery_links media media_people media_request_files media_requests
		media_revisions video_comments video_reviews video_versions`,
	'the music the band and choir use': `
		band_playlists band_setlist music_files music_uses song_uses songs`,
	'Any safeguarding training you have done': `
		${SAFE}_dates ${SAFE}_trainings`,
	'What you send on the Try a Sunday form': `
		bring_ins enquiries`,
	'The browser and network address you sign in from': `
		account passkey rateLimit session signin_limits user verification`,
	'a scrambled code made from that address': `
		wiki_helpful_seen`,
	'the month a young person turns 18': `
		guardian_links minors youth_ok youth_ok_posts`
};

/** Counts, copies of public words, drawings and the hub's own workings: nobody is in them. */
const NOTHING_PERSONAL = `
		ask_feedback booth_events booth_playlist caption_lines caption_reads checklists daily_stats
		data_version event_roles gear_map_boxes gear_map_lines hub_state library_fts live_visits
		pco_plans pull_checks repeat_dates rota_housekeeping search_ai_counts search_built
		search_changes search_misses search_opens search_stats speed_counts subsplash_items
		subsplash_state team_features usage_counts verse_cache voice_usage wiki_helpful
		worship_ai_reads`;

const names = (list: string) => list.split(/\s+/).filter(Boolean);
const covered = Object.values(COVERED).flatMap(names);
const nothing = names(NOTHING_PERSONAL);
/** A column that says who: a name, a way to reach them, or who did it. */
const SAYS_WHO =
	/^(person|rota|who|author|name_of|first_name|email|contact|phone|address|user_?id|ip.*|.*_by|.*_person)$/i;

let db: DatabaseSync;
let tables: string[];
beforeAll(() => {
	db = new DatabaseSync(':memory:');
	for (const f of readdirSync('migrations')
		.filter((n) => n.endsWith('.sql'))
		.sort())
		db.exec(readFileSync(`migrations/${f}`, 'utf8'));
	tables = (
		db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]
	)
		.map((t) => t.name)
		// SQLite's own, and the parts a search index is made of.
		.filter((n) => !n.startsWith('sqlite_') && !/_fts_(data|idx|docsize|config|content)$/.test(n));
}, 60_000);

describe('the privacy page covers every table', () => {
	it('has somebody decide about a new one', () => {
		const known = new Set([...covered, ...nothing]);
		expect(
			tables.filter((t) => !known.has(t)),
			'New tables. Add each to COVERED beside the words on the privacy page that cover it, or to NOTHING_PERSONAL.'
		).toEqual([]);
	});

	it('lists no table twice, and none that is gone', () => {
		const all = [...covered, ...nothing];
		expect(all.filter((t, i) => all.indexOf(t) !== i)).toEqual([]);
		expect(all.filter((t) => !tables.includes(t))).toEqual([]);
	});

	it('leans only on words the page really has', () => {
		expect(Object.keys(COVERED).filter((words) => !DEFAULT_PRIVACY.body.includes(words))).toEqual(
			[]
		);
	});

	it('calls nothing impersonal that has a column saying who', () => {
		const wrong = nothing.flatMap((t) =>
			(db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[])
				.filter((c) => SAYS_WHO.test(c.name))
				.map((c) => `${t}.${c.name}`)
		);
		expect(wrong).toEqual([]);
	});
});
