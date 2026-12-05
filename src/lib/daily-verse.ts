// The daily verse (DESIGN.md "Daily verse", docs/REFERENCE.md "Daily verse"): one short Bible verse about
// serving, work, gifts and effort, beside the greeting on My Sundays. One `documents` row, kind
// `verses`, slug `daily`, the whole list in `meta.items`, edited at /admin/content/verses with
// ListEditor. Readers get the published list over the code default below (never empty); the
// day picks the verse, so everyone sees the same one and it changes at the church's midnight.
//
// The translation is one setting for the whole list (`meta.version`, shown after each reference)
// with its credit line (`meta.credit`, shown under the verse). The built-in text is the Berean
// Standard Bible (BSB), public domain: no credit line and no verse limit. The NIV may be quoted up
// to 500 verses with Biblica's notice, so a list marked NIV must carry it (`validateVerseSettings`).
// Coordinators paste NIV or NRSV wording in the editor; it never goes in the repo.
// Pure: no server imports.
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';

export const VERSES_KIND = 'verses';
export const VERSES_SLUG = 'daily';
export const VERSES_TITLE = 'Daily verse';
export const MAX_VERSES = 400;

export const VERSE_LIMITS = { ref: 40, text: 320, version: 12, credit: 400 };

/** The built-in list's translation. */
export const DEFAULT_VERSION = 'BSB';

/** Biblica's notice for quoting the NIV (up to 500 verses, with this notice shown). */
export const NIV_CREDIT =
	'Scripture quotations taken from The Holy Bible, New International Version® NIV®. Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.™ Used by permission. All rights reserved worldwide.';

/** A stored item, as ListEditor edits it (flat strings). */
export type VerseItem = ListItem & { ref?: string; text?: string };

/** What readers get: only live items. */
export interface Verse {
	id: string;
	ref: string;
	text: string;
	/** The list's translation, shown after the reference ("NIV"); '' shows none. */
	version: string;
	/** The list's credit line, shown under the verse; '' shows none. */
	credit: string;
	/** Set when the words came from API.Bible (server/bible-api.ts): the page links to it. */
	via?: 'api.bible';
}

/** The list-wide settings, as the editor edits them. */
export interface VerseSettings {
	version: string;
	credit: string;
}

export const VERSE_FIELDS: ListField[] = [
	{
		key: 'ref',
		label: 'Reference',
		hint: 'Book, chapter and verse, for example "Colossians 3:23-24". The translation is added after it.',
		type: 'text',
		required: true,
		max: VERSE_LIMITS.ref
	},
	{
		key: 'text',
		label: 'Verse',
		hint: 'The words, as the translation has them. Keep it short: it sits beside the greeting.',
		type: 'textarea',
		required: true,
		max: VERSE_LIMITS.text
	}
];

/** The starting list (BSB, public domain): serving, work, gifts and effort. */
const DEFAULT_ITEMS: VerseItem[] = [
	{
		id: 'colossians-3-23-24',
		ref: 'Colossians 3:23-24',
		text: 'Whatever you do, work at it with your whole being, as for the Lord and not for men, because you know that you will receive an inheritance from the Lord as your reward. It is the Lord Christ you are serving.'
	},
	{
		id: 'colossians-3-17',
		ref: 'Colossians 3:17',
		text: 'And whatever you do, in word or deed, do it all in the name of the Lord Jesus, giving thanks to God the Father through Him.'
	},
	{
		id: '1-corinthians-15-58',
		ref: '1 Corinthians 15:58',
		text: 'Therefore, my beloved brothers, be steadfast and immovable. Always excel in the work of the Lord, because you know that your labor in the Lord is not in vain.'
	},
	{
		id: 'galatians-6-9',
		ref: 'Galatians 6:9',
		text: 'Let us not grow weary in well-doing, for in due time we will reap a harvest if we do not give up.'
	},
	{
		id: 'galatians-6-10',
		ref: 'Galatians 6:10',
		text: 'Therefore, as we have opportunity, let us do good to everyone, and especially to the family of faith.'
	},
	{
		id: 'galatians-5-13',
		ref: 'Galatians 5:13',
		text: 'For you, brothers, were called to freedom; but do not use your freedom as an opportunity for the flesh. Rather, serve one another in love.'
	},
	{
		id: '1-peter-4-10',
		ref: '1 Peter 4:10',
		text: 'As good stewards of the manifold grace of God, each of you should use whatever gift he has received to serve one another.'
	},
	{
		id: '1-peter-4-11',
		ref: '1 Peter 4:11',
		text: 'If anyone speaks, he should speak as one conveying the words of God. If anyone serves, he should serve with the strength God provides, so that in all things God may be glorified through Jesus Christ, to whom be the glory and the power forever and ever. Amen.'
	},
	{
		id: 'romans-12-11',
		ref: 'Romans 12:11',
		text: 'Do not let your zeal subside; keep your spiritual fervor, serving the Lord.'
	},
	{
		id: 'romans-12-4-5',
		ref: 'Romans 12:4-5',
		text: 'Just as each of us has one body with many members, and not all members have the same function, so in Christ we who are many are one body, and each member belongs to one another.'
	},
	{
		id: 'ephesians-2-10',
		ref: 'Ephesians 2:10',
		text: 'For we are God’s workmanship, created in Christ Jesus to do good works, which God prepared in advance as our way of life.'
	},
	{
		id: 'ephesians-4-16',
		ref: 'Ephesians 4:16',
		text: 'From Him the whole body, fitted and held together by every supporting ligament, grows and builds itself up in love through the work of each individual part.'
	},
	{
		id: 'ephesians-6-7-8',
		ref: 'Ephesians 6:7-8',
		text: 'Serve with good will, as to the Lord and not to men, because you know that the Lord will reward each one for whatever good he does, whether he is slave or free.'
	},
	{
		id: 'philippians-2-3-4',
		ref: 'Philippians 2:3-4',
		text: 'Do nothing out of selfish ambition or empty pride, but in humility consider others more important than yourselves. Each of you should look not only to your own interests, but also to the interests of others.'
	},
	{
		id: 'philippians-4-13',
		ref: 'Philippians 4:13',
		text: 'I can do all things through Christ who gives me strength.'
	},
	{
		id: 'mark-10-45',
		ref: 'Mark 10:45',
		text: 'For even the Son of Man did not come to be served, but to serve, and to give His life as a ransom for many.'
	},
	{
		id: 'mark-9-35',
		ref: 'Mark 9:35',
		text: 'Sitting down, Jesus called the Twelve and said, “If anyone wants to be first, he must be the last of all and the servant of all.”'
	},
	{
		id: 'john-13-14-15',
		ref: 'John 13:14-15',
		text: 'So if I, your Lord and Teacher, have washed your feet, you also should wash one another’s feet. I have set you an example so that you should do as I have done for you.'
	},
	{
		id: 'matthew-25-21',
		ref: 'Matthew 25:21',
		text: 'His master replied, ‘Well done, good and faithful servant! You have been faithful with a few things; I will put you in charge of many things. Enter into the joy of your master!’'
	},
	{
		id: 'matthew-5-16',
		ref: 'Matthew 5:16',
		text: 'In the same way, let your light shine before men, that they may see your good deeds and glorify your Father in heaven.'
	},
	{
		id: 'luke-16-10',
		ref: 'Luke 16:10',
		text: 'Whoever is faithful with very little will also be faithful with much, and whoever is dishonest with very little will also be dishonest with much.'
	},
	{
		id: '2-corinthians-9-7',
		ref: '2 Corinthians 9:7',
		text: 'Each one should give what he has decided in his heart to give, not out of regret or compulsion. For God loves a cheerful giver.'
	},
	{
		id: '2-corinthians-9-8',
		ref: '2 Corinthians 9:8',
		text: 'And God is able to make all grace abound to you, so that in all things, at all times, having all that you need, you will abound in every good work.'
	},
	{
		id: 'hebrews-6-10',
		ref: 'Hebrews 6:10',
		text: 'For God is not unjust. He will not forget your work and the love you have shown for His name as you have ministered to the saints and continue to do so.'
	},
	{
		id: 'hebrews-10-24',
		ref: 'Hebrews 10:24',
		text: 'And let us consider how to spur one another on to love and good deeds.'
	},
	{
		id: 'hebrews-13-16',
		ref: 'Hebrews 13:16',
		text: 'And do not neglect to do good and to share with others, for with such sacrifices God is pleased.'
	},
	{
		id: 'hebrews-12-1',
		ref: 'Hebrews 12:1',
		text: 'Therefore, since we are surrounded by such a great cloud of witnesses, let us throw off every encumbrance and the sin that so easily entangles, and let us run with endurance the race set out for us.'
	},
	{
		id: '1-corinthians-12-4-6',
		ref: '1 Corinthians 12:4-6',
		text: 'There are different gifts, but the same Spirit. There are different ministries, but the same Lord. There are different ways of working, but the same God works all things in all people.'
	},
	{
		id: '1-corinthians-12-27',
		ref: '1 Corinthians 12:27',
		text: 'Now you are the body of Christ, and each of you is a member of it.'
	},
	{
		id: '1-corinthians-10-31',
		ref: '1 Corinthians 10:31',
		text: 'So whether you eat or drink or whatever you do, do it all to the glory of God.'
	},
	{
		id: '1-corinthians-14-40',
		ref: '1 Corinthians 14:40',
		text: 'But everything must be done in a proper and orderly manner.'
	},
	{ id: '1-corinthians-16-14', ref: '1 Corinthians 16:14', text: 'Do everything in love.' },
	{
		id: 'psalm-90-17',
		ref: 'Psalm 90:17',
		text: 'May the favor of the Lord our God rest upon us; establish for us the work of our hands; yes, establish the work of our hands!'
	},
	{
		id: 'psalm-100-2',
		ref: 'Psalm 100:2',
		text: 'Serve the LORD with gladness; come into His presence with joyful songs.'
	},
	{
		id: 'psalm-33-3',
		ref: 'Psalm 33:3',
		text: 'Sing to Him a new song; play skillfully with a shout of joy.'
	},
	{
		id: 'proverbs-16-3',
		ref: 'Proverbs 16:3',
		text: 'Commit your works to the LORD and your plans will be achieved.'
	},
	{
		id: 'proverbs-22-29',
		ref: 'Proverbs 22:29',
		text: 'Do you see a man skilled in his work? He will be stationed in the presence of kings; he will not stand before obscure men.'
	},
	{
		id: 'nehemiah-4-6',
		ref: 'Nehemiah 4:6',
		text: 'So we rebuilt the wall until all of it was joined together up to half its height, for the people had a mind to work.'
	},
	{
		id: '2-chronicles-15-7',
		ref: '2 Chronicles 15:7',
		text: 'But as for you, be strong; do not be discouraged, for your work will be rewarded.'
	},
	{
		id: 'isaiah-6-8',
		ref: 'Isaiah 6:8',
		text: 'Then I heard the voice of the Lord saying: “Whom shall I send? Who will go for Us?” And I said: “Here am I. Send me!”'
	},
	{
		id: '1-samuel-12-24',
		ref: '1 Samuel 12:24',
		text: 'Above all, fear the LORD and serve Him faithfully with all your heart; consider what great things He has done for you.'
	},
	{
		id: 'micah-6-8',
		ref: 'Micah 6:8',
		text: 'He has shown you, O man, what is good. And what does the LORD require of you but to act justly, to love mercy, and to walk humbly with your God?'
	},
	{
		id: 'acts-20-35',
		ref: 'Acts 20:35',
		text: 'In everything, I showed you that by this kind of hard work we must help the weak, remembering the words of the Lord Jesus Himself: ‘It is more blessed to give than to receive.’'
	},
	{
		id: '2-thessalonians-3-13',
		ref: '2 Thessalonians 3:13',
		text: 'But as for you, brothers, do not grow weary in well-doing.'
	},
	{
		id: '1-thessalonians-5-11',
		ref: '1 Thessalonians 5:11',
		text: 'Therefore encourage and build one another up, just as you are already doing.'
	},
	{
		id: '2-timothy-2-15',
		ref: '2 Timothy 2:15',
		text: 'Make every effort to present yourself approved to God, an unashamed workman who accurately handles the word of truth.'
	},
	{
		id: 'titus-3-14',
		ref: 'Titus 3:14',
		text: 'And our people must also learn to devote themselves to good works in order to meet the pressing needs of others, so that they will not be unfruitful.'
	},
	{
		id: 'james-1-22',
		ref: 'James 1:22',
		text: 'Be doers of the word, and not hearers only. Otherwise, you are deceiving yourselves.'
	},
	{
		id: '1-john-3-18',
		ref: '1 John 3:18',
		text: 'Little children, let us love not in word and speech, but in action and truth.'
	},
	{
		id: 'matthew-5-14',
		ref: 'Matthew 5:14',
		text: 'You are the light of the world. A city on a hill cannot be hidden.'
	},
	{
		id: 'john-12-26',
		ref: 'John 12:26',
		text: 'If anyone serves Me, he must follow Me; and where I am, My servant will be as well. If anyone serves Me, the Father will honor him.'
	},
	{
		id: 'romans-12-1',
		ref: 'Romans 12:1',
		text: 'Therefore I urge you, brothers, on account of God’s mercy, to offer your bodies as living sacrifices, holy and pleasing to God, which is your spiritual service of worship.'
	},
	{
		id: '1-timothy-4-12',
		ref: '1 Timothy 4:12',
		text: 'Let no one despise your youth, but set an example for the believers in speech, in conduct, in love, in faith, in purity.'
	},
	{
		id: 'luke-10-2',
		ref: 'Luke 10:2',
		text: 'And He told them, “The harvest is plentiful, but the workers are few. Ask the Lord of the harvest, therefore, to send out workers into His harvest.”'
	},
	{
		id: 'galatians-6-2',
		ref: 'Galatians 6:2',
		text: 'Carry one another’s burdens, and in this way you will fulfill the law of Christ.'
	},
	{
		id: 'psalm-127-1',
		ref: 'Psalm 127:1',
		text: 'Unless the LORD builds the house, its builders labor in vain; unless the LORD protects the city, its watchmen stand guard in vain.'
	},
	{
		id: '2-timothy-1-7',
		ref: '2 Timothy 1:7',
		text: 'For God has not given us a spirit of fear, but of power, love, and self-control.'
	},
	{
		id: 'isaiah-40-31',
		ref: 'Isaiah 40:31',
		text: 'But those who wait upon the LORD will renew their strength; they will mount up with wings like eagles; they will run and not grow weary, they will walk and not faint.'
	},
	{
		id: 'philippians-1-6',
		ref: 'Philippians 1:6',
		text: 'Being confident of this, that He who began a good work in you will carry it on to completion until the day of Christ Jesus.'
	},
	{
		id: 'ephesians-4-2-3',
		ref: 'Ephesians 4:2-3',
		text: 'With all humility and gentleness, with patience, bearing with one another in love, and with diligence to preserve the unity of the Spirit through the bond of peace.'
	},
	{
		id: '1-corinthians-3-9',
		ref: '1 Corinthians 3:9',
		text: 'For we are God’s fellow workers; you are God’s field, God’s building.'
	},
	{
		id: '1-corinthians-4-2',
		ref: '1 Corinthians 4:2',
		text: 'Now it is required of stewards that they be found faithful.'
	},
	{
		id: 'romans-12-10',
		ref: 'Romans 12:10',
		text: 'Be devoted to one another in brotherly love. Outdo yourselves in honoring one another.'
	},
	{
		id: 'isaiah-41-10',
		ref: 'Isaiah 41:10',
		text: 'Do not fear, for I am with you; do not be afraid, for I am your God. I will strengthen you; I will surely help you; I will uphold you with My righteous right hand.'
	},
	{
		id: 'psalm-37-5',
		ref: 'Psalm 37:5',
		text: 'Commit your way to the LORD; trust in Him, and He will do it.'
	},
	{
		id: 'proverbs-3-27',
		ref: 'Proverbs 3:27',
		text: 'Do not withhold good from the deserving when it is within your power to act.'
	},
	{
		id: 'exodus-4-12',
		ref: 'Exodus 4:12',
		text: 'Now go! I will help you as you speak, and I will teach you what to say.'
	},
	{
		id: 'nehemiah-2-18',
		ref: 'Nehemiah 2:18',
		text: 'I also told them about the gracious hand of my God upon me, and what the king had said to me. “Let us start rebuilding,” they replied, and they set their hands to this good work.'
	}
];

export function defaultVerseItems(): VerseItem[] {
	return DEFAULT_ITEMS.map((i) => ({ ...i }));
}

// ---------- reading and checking a stored list ----------

const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const live = <T extends ListItem>(items: T[]) => items.filter((i) => !i.archived);

/** Keeps only the known keys, trims text, gives every item a permanent id. */
export function cleanVerseItems(raw: unknown): VerseItem[] {
	if (!Array.isArray(raw)) return [];
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_VERSES)
		.map((r) => {
			const it: VerseItem = { id: str(r.id), ref: str(r.ref), text: str(r.text) };
			if (r.archived === true) it.archived = true;
			return it;
		});
	const seen = new Set<string>();
	return assignIds(cleaned).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `verse-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type VerseCheck =
	{ ok: true; items: VerseItem[] } | { ok: false; problems: ListProblems; message: string };

/** The server's check before a save: at least one live verse, every field filled and short. */
export function validateVerseItems(raw: unknown): VerseCheck {
	const items = cleanVerseItems(raw);
	if (!live(items).length)
		return {
			ok: false,
			problems: {},
			message: 'Keep at least one verse. Archive the rest instead of all of them.'
		};
	const problems = validateItems(items, VERSE_FIELDS);
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** A stored list, or null when it is missing or not valid (the reader then uses the default). */
export function readVerseItems(meta: unknown): VerseItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	if (!Array.isArray(raw)) return null;
	const checked = validateVerseItems(raw);
	return checked.ok ? checked.items : null;
}

/** The built-in settings: the BSB needs no credit line. */
export const DEFAULT_SETTINGS: VerseSettings = { version: DEFAULT_VERSION, credit: '' };

/**
 * A stored list's translation and credit. A list saved before these settings existed has no
 * `version` key: its references carry their own, so it reads as no label and no credit.
 */
export function readVerseSettings(meta: unknown): VerseSettings {
	const m = (meta ?? {}) as { version?: unknown; credit?: unknown };
	if (typeof m.version !== 'string') return { version: '', credit: str(m.credit) };
	return {
		version: str(m.version).slice(0, VERSE_LIMITS.version),
		credit: str(m.credit).slice(0, VERSE_LIMITS.credit)
	};
}

export type SettingsCheck =
	| { ok: true; settings: VerseSettings }
	| { ok: false; field: 'version' | 'credit'; message: string };

/** The server's check on the translation and credit line before a save. */
export function validateVerseSettings(raw: { version?: unknown; credit?: unknown }): SettingsCheck {
	const version = str(raw.version);
	const credit = str(raw.credit);
	if (version.length > VERSE_LIMITS.version)
		return {
			ok: false,
			field: 'version',
			message: `Keep it to ${VERSE_LIMITS.version} characters, for example "NIV".`
		};
	if (credit.length > VERSE_LIMITS.credit)
		return { ok: false, field: 'credit', message: `Keep it to ${VERSE_LIMITS.credit} characters.` };
	if (/\bNIV\b/i.test(version) && !/Biblica/i.test(credit))
		return {
			ok: false,
			field: 'credit',
			message: 'The NIV may only be quoted with its credit line. Use "Fill in the NIV credit line".'
		};
	return { ok: true, settings: { version, credit } };
}

/** Items as readers see them: live only, in the editor's order, with the list's settings. */
export function toVerses(items: VerseItem[], settings: VerseSettings = DEFAULT_SETTINGS): Verse[] {
	return live(items)
		.map((i) => ({ id: i.id, ref: str(i.ref), text: str(i.text), ...settings }))
		.filter((v) => v.ref && v.text);
}

/** The published list over the default: never empty. The default always keeps its own BSB label. */
export function resolveVerses(meta: unknown): Verse[] {
	const items = meta === undefined ? null : readVerseItems(meta);
	const settings = readVerseSettings(meta);
	// A list whose settings fail the check (the NIV without its notice) is never shown.
	const fits = validateVerseSettings(settings).ok;
	const verses = items && fits ? toVerses(items, settings) : [];
	return verses.length ? verses : toVerses(defaultVerseItems());
}

/** "Psalm 37:5, NIV": the reference with the list's translation after it. */
export const verseCaption = (v: Pick<Verse, 'ref' | 'version'>) =>
	v.version ? `${v.ref}, ${v.version}` : v.ref;

export const DEFAULT_VERSES: Verse[] = resolveVerses(undefined);

/**
 * Today's verse: the list in order, one a day, by days since 1 January 2026 on the church's
 * date (`YYYY-MM-DD`), so everyone sees the same verse and it never skips at New Year.
 * A bad date falls back to the first verse.
 */
export function verseFor(verses: readonly Verse[], day: string): Verse {
	const list = verses.length ? verses : DEFAULT_VERSES;
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
	if (!m) return list[0];
	const n = Math.floor((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(2026, 0, 1)) / 86_400_000);
	return list[((n % list.length) + list.length) % list.length];
}
