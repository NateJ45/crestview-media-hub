// Turn the course drafts into ONE SQL file for `wrangler d1 execute <db> --file <out.sql>`.
//
//   node scripts/course-seed.mjs <draftsDir> <out.sql> [--force]
//
// <draftsDir>/<course-slug>/course.json (slug, title, summary, job, level, order, lessons
// [{id, file, minutes, links, check?: {questions}}], quiz {passMark, draw?, questions}) plus one
// Markdown file per lesson
// (frontmatter: title, summary, check). Questions are {id, type: one|many|order (default one),
// prompt, choices, answer, why, checked}: one = an index, many = a list of indexes, order = no
// answer (the choices are written in the right order). Ids are unique across the whole course;
// a lesson check has 1 to 6 questions; the exam pool up to 60 and `draw` of them are asked per
// try. Old drafts (no type, no checked, no check) still work. Writes, all owned by 'Import':
//   - a guide `learn` (Course lessons) and `learn/<course>` per course, area `course`;
//   - one guide per lesson, `learn/<course>/<lesson id>`, area `course`;
//   - the course document (kind `course`), published, meta = CourseMeta.
// Rows are upserted and only overwrite a row still last edited by Import (unless --force), so
// a coordinator's edits are never lost. Prints counts and check: flags, never lesson text.
// Writing the SQL touches no database. Drafts live outside the repo: never commit them.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { bumpSql } from './data-version-lib.mjs';
import {
	IMPORT_NAME,
	asList,
	pageSql,
	parseFrontmatter,
	sqlNumber,
	sqlString
} from './wiki-seed-lib.mjs';

const args = process.argv.slice(2);
const force = args.includes('--force');
const [draftsDir, outFile] = args.filter((a) => !a.startsWith('--'));
if (!draftsDir || !outFile) {
	console.error('Usage: node scripts/course-seed.mjs <draftsDir> <out.sql> [--force]');
	process.exit(2);
}

const ID = /^[a-z0-9-]{1,40}$/;
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const TYPES = ['one', 'many', 'order'];
// Keep these in step with src/lib/courses.ts.
const MAX_CHOICES = 8;
const MAX_CHECK = 6;
const MAX_QUESTIONS = 60;
const DEFAULT_PASS_MARK = 85;
const META_LIMIT = 100_000;

/** One question as cleanQuestion in src/lib/courses.ts reads it; problems go to `problems`. */
function cleanQuestion(q, where, seenIds) {
	const type = q.type === undefined || q.type === null || q.type === '' ? 'one' : q.type;
	if (!TYPES.includes(type)) problems.push(`${where}: type must be one, many or order`);
	const choices = Array.isArray(q.choices) ? q.choices.map((x) => String(x).trim()) : [];
	if (!ID.test(q.id ?? '') || seenIds.has(q.id))
		problems.push(`${where}: bad or repeated id (ids are unique across the whole course)`);
	seenIds.add(q.id);
	const prompt = String(q.prompt ?? '').trim();
	const why = String(q.why ?? '').trim();
	if (!prompt) problems.push(`${where}: no prompt`);
	if (choices.length < 2 || choices.length > MAX_CHOICES || choices.some((x) => !x))
		problems.push(`${where}: needs 2 to ${MAX_CHOICES} choices`);
	if (prompt.length > 400 || why.length > 400 || choices.some((x) => x.length > 200))
		problems.push(`${where}: too long (prompt and why 400, a choice 200)`);
	const out = { id: q.id, type, prompt, choices, why, checked: q.checked === true };
	const inRange = (n) => Number.isInteger(n) && n >= 0 && n < choices.length;
	if (type === 'one') {
		if (!inRange(q.answer)) problems.push(`${where}: answer is not one of the choices`);
		out.answer = q.answer;
	} else if (type === 'many') {
		const a = Array.isArray(q.answer) ? q.answer : [];
		if (!a.length || new Set(a).size !== a.length || !a.every(inRange))
			problems.push(`${where}: answer must be a list of distinct choice numbers`);
		out.answer = [...a].sort((x, y) => x - y);
	} else if (type === 'order') {
		if (new Set(choices).size !== choices.length)
			problems.push(`${where}: no two choices the same in an order question`);
	}
	return out;
}
const JOBS = ['camera', 'sound', 'pro', 'stream', 'photo', 'video'];
const problems = [];
const flags = [];
const courses = [];
let checkQuestionCount = 0;
let uncheckedCount = 0;

for (const dir of readdirSync(resolve(draftsDir)).sort()) {
	const root = join(resolve(draftsDir), dir);
	if (!statSync(root).isDirectory() || !existsSync(join(root, 'course.json'))) continue;
	let c;
	try {
		c = JSON.parse(readFileSync(join(root, 'course.json'), 'utf8'));
	} catch (e) {
		problems.push(`${dir}/course.json: not valid JSON (${e.message})`);
		continue;
	}
	const slug = String(c.slug ?? dir);
	if (!ID.test(slug))
		problems.push(`${dir}: slug "${slug}" is not lowercase letters, numbers, dashes`);
	if (!String(c.title ?? '').trim()) problems.push(`${dir}: no title`);
	if (!String(c.summary ?? '').trim()) problems.push(`${dir}: no summary`);
	const lessons = [];
	const seen = new Set();
	// Question ids are unique across the whole course: lesson checks first, then the exam pool.
	const qSeen = new Set();
	for (const [i, l] of (c.lessons ?? []).entries()) {
		const where = `${dir} lesson ${i + 1}`;
		if (!ID.test(l.id ?? '') || l.id === 'quiz') problems.push(`${where}: bad id "${l.id}"`);
		if (seen.has(l.id)) problems.push(`${where}: id "${l.id}" used twice`);
		seen.add(l.id);
		const minutes = Number(l.minutes);
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120)
			problems.push(`${where}: minutes must be 1 to 120`);
		const links = Array.isArray(l.links) ? l.links : [];
		if (links.length > 4) problems.push(`${where}: at most 4 links`);
		for (const k of links)
			if (!String(k.label ?? '').trim() || !/^https:\/\/\S+$/.test(String(k.href ?? '')))
				problems.push(`${where}: a link needs a label and an https address`);
		let check;
		if (l.check !== undefined && l.check !== null) {
			const cq = l.check.questions;
			if (!Array.isArray(cq) || cq.length < 1 || cq.length > MAX_CHECK)
				problems.push(`${where}: a check has 1 to ${MAX_CHECK} questions`);
			else
				check = {
					questions: cq.map((q, n) => cleanQuestion(q, `${where} check question ${n + 1}`, qSeen))
				};
		}
		const file = join(root, String(l.file ?? ''));
		if (!l.file || !existsSync(file)) {
			problems.push(`${where}: file "${l.file}" not found`);
			continue;
		}
		const { meta, body } = parseFrontmatter(readFileSync(file, 'utf8'));
		const title = String(meta.title ?? '').trim();
		if (!title) problems.push(`${where}: no title in the frontmatter`);
		for (const f of asList(meta.check)) flags.push(`${slug}/${l.id}: ${f}`);
		lessons.push({
			id: l.id,
			minutes,
			links: links.map((k) => ({ label: String(k.label).trim(), href: String(k.href).trim() })),
			check,
			title,
			summary: String(meta.summary ?? '').trim(),
			body: body.trim()
		});
	}
	if (!lessons.length) problems.push(`${dir}: no lessons`);
	const quiz = c.quiz ?? {};
	const passMark = quiz.passMark ?? DEFAULT_PASS_MARK;
	if (!Number.isInteger(passMark) || passMark < 50 || passMark > 100)
		problems.push(`${dir}: passMark must be 50 to 100`);
	const poolIn = quiz.questions ?? [];
	if (poolIn.length > MAX_QUESTIONS)
		problems.push(`${dir}: the exam pool has at most ${MAX_QUESTIONS} questions`);
	const questions = poolIn.map((q, i) => cleanQuestion(q, `${dir} question ${i + 1}`, qSeen));
	let draw;
	if (quiz.draw !== undefined && quiz.draw !== null) {
		if (!Number.isInteger(quiz.draw) || quiz.draw < 1 || quiz.draw > Math.max(1, questions.length))
			problems.push(`${dir}: draw must be a whole number from 1 to the number of questions`);
		// Drawing every question is the same as no draw.
		else if (quiz.draw < questions.length) draw = quiz.draw;
	}
	const all = [...lessons.flatMap((l) => l.check?.questions ?? []), ...questions];
	checkQuestionCount += lessons.reduce((n, l) => n + (l.check?.questions.length ?? 0), 0);
	uncheckedCount += all.filter((q) => !q.checked).length;
	courses.push({
		slug,
		title: String(c.title ?? '').trim(),
		meta: {
			summary: String(c.summary ?? '').trim(),
			job: JOBS.includes(c.job) ? c.job : null,
			// "team": "worship" puts the course under Worship team and opens it to the worship roles.
			...(c.team === 'worship' ? { team: 'worship' } : {}),
			level: LEVELS.includes(c.level) ? c.level : 'Beginner',
			order: Number.isInteger(c.order) ? c.order : 0,
			lessons: lessons.map((l) => ({
				id: l.id,
				guide: `learn/${slug}/${l.id}`,
				minutes: l.minutes,
				links: l.links,
				...(l.check ? { check: l.check } : {})
			})),
			quiz: { passMark, ...(draw ? { draw } : {}), questions }
		},
		lessons
	});
}

if (!courses.length) problems.push(`No <course>/course.json folders under ${draftsDir}`);
if (problems.length) {
	console.error('Not written. Fix these first:');
	for (const p of problems) console.error(`  - ${p}`);
	process.exit(1);
}

const now = new Date().toISOString();
const s = sqlString;
const sql = [`-- course import ${now}${force ? ' (FORCE: overwrites edited rows)' : ''}`];
const page = (slug, parentSlug, position, title, summary, body) =>
	pageSql(
		{
			slug,
			parentSlug,
			position,
			title,
			summary,
			area: 'course',
			jobs: [],
			symptoms: [],
			ask: '',
			body
		},
		now,
		force
	);

sql.push(
	...page(
		'learn',
		null,
		900,
		'Course lessons',
		'The text of each lesson in the courses on Learn. Edit a lesson here; the course page shows it.',
		'Each page below is one lesson in a course. Volunteers read them from **Learn**, in course order, with a quiz at the end.'
	)
);
for (const c of courses) {
	sql.push(
		...page(`learn/${c.slug}`, 'learn', c.meta.order, c.title, c.meta.summary, c.meta.summary)
	);
	for (const [i, l] of c.lessons.entries())
		sql.push(
			...page(`learn/${c.slug}/${l.id}`, `learn/${c.slug}`, i + 1, l.title, l.summary, l.body)
		);

	const meta = JSON.stringify(c.meta);
	if (meta.length > META_LIMIT) {
		console.error(
			`${c.slug}: the course details are over ${META_LIMIT.toLocaleString('en-US')} characters. Shorten the questions.`
		);
		process.exit(1);
	}
	const where = force ? '' : ` WHERE documents.updated_by = ${s(IMPORT_NAME)}`;
	sql.push(
		`INSERT INTO documents (id, kind, slug, status, title, body, meta, published_title, published_body, published_meta, published_at, published_by, created_at, created_by, updated_at, updated_by) VALUES (lower(hex(randomblob(16))), 'course', ${s(c.slug)}, 'published', ${s(c.title)}, '', ${s(meta)}, ${s(c.title)}, '', ${s(meta)}, ${s(now)}, ${s(IMPORT_NAME)}, ${s(now)}, ${s(IMPORT_NAME)}, ${s(now)}, ${s(IMPORT_NAME)}) ON CONFLICT(kind, slug) DO UPDATE SET status = 'published', title = excluded.title, meta = excluded.meta, published_title = excluded.published_title, published_body = excluded.published_body, published_meta = excluded.published_meta, published_at = excluded.published_at, published_by = excluded.published_by, updated_at = excluded.updated_at, updated_by = excluded.updated_by${where};`,
		`INSERT INTO document_revisions (document_id, action, title, body, meta, note, edited_by, edited_at) SELECT id, 'publish', title, body, meta, 'Imported course', ${s(IMPORT_NAME)}, ${s(now)} FROM documents WHERE kind = 'course' AND slug = ${s(c.slug)} AND updated_at = ${s(now)} AND updated_by = ${s(IMPORT_NAME)} AND length(meta) = ${sqlNumber([...meta].length)};`
	);
}

// Courses are documents, which the Workers keep between requests (data-version-lib.mjs).
sql.push(...bumpSql('documents', 'wiki_pages'));
writeFileSync(outFile, sql.join('\n') + '\n');
const lessonCount = courses.reduce((n, c) => n + c.lessons.length, 0);
const questionCount = courses.reduce((n, c) => n + c.meta.quiz.questions.length, 0);
console.log(`Wrote ${outFile}`);
console.log(
	`  ${courses.length} courses, ${lessonCount} lessons, ${questionCount} questions, ${checkQuestionCount} check questions${force ? ', --force' : ''}`
);
console.log(`  ${uncheckedCount} questions not checked by a person yet`);
if (flags.length) {
	console.log(`  check: flags (${flags.length}):`);
	for (const f of flags) console.log(`    - ${f}`);
}
console.log(`Run: npx wrangler d1 execute <database> --remote --file ${outFile}`);
