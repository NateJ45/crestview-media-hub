// Turn the course drafts into ONE SQL file for `wrangler d1 execute <db> --file <out.sql>`.
//
//   node scripts/course-seed.mjs <draftsDir> <out.sql> [--force]
//
// <draftsDir>/<course-slug>/course.json (slug, title, summary, job, level, order, lessons
// [{id, file, minutes, links}], quiz {passMark, questions}) plus one Markdown file per lesson
// (frontmatter: title, summary, check). Writes, all owned by 'Import':
//   - a guide `learn` (Course lessons) and `learn/<course>` per course, area `course`;
//   - one guide per lesson, `learn/<course>/<lesson id>`, area `course`;
//   - the course document (kind `course`), published, meta = CourseMeta.
// Rows are upserted and only overwrite a row still last edited by Import (unless --force), so
// a coordinator's edits are never lost. Prints counts and check: flags, never lesson text.
// Writing the SQL touches no database. Drafts live outside the repo: never commit them.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
const JOBS = ['camera', 'sound', 'pro', 'stream', 'photo', 'video'];
const problems = [];
const flags = [];
const courses = [];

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
			title,
			summary: String(meta.summary ?? '').trim(),
			body: body.trim()
		});
	}
	if (!lessons.length) problems.push(`${dir}: no lessons`);
	const quiz = c.quiz ?? {};
	const passMark = quiz.passMark ?? 80;
	if (!Number.isInteger(passMark) || passMark < 50 || passMark > 100)
		problems.push(`${dir}: passMark must be 50 to 100`);
	const questions = [];
	const qSeen = new Set();
	for (const [i, q] of (quiz.questions ?? []).entries()) {
		const where = `${dir} question ${i + 1}`;
		const choices = Array.isArray(q.choices) ? q.choices.map((x) => String(x).trim()) : [];
		if (!ID.test(q.id ?? '') || qSeen.has(q.id)) problems.push(`${where}: bad or repeated id`);
		qSeen.add(q.id);
		if (!String(q.prompt ?? '').trim()) problems.push(`${where}: no prompt`);
		if (choices.length < 2 || choices.length > 6 || choices.some((x) => !x))
			problems.push(`${where}: needs 2 to 6 choices`);
		if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= choices.length)
			problems.push(`${where}: answer is not one of the choices`);
		questions.push({
			id: q.id,
			prompt: String(q.prompt ?? '').trim(),
			choices,
			answer: q.answer,
			why: String(q.why ?? '').trim()
		});
	}
	courses.push({
		slug,
		title: String(c.title ?? '').trim(),
		meta: {
			summary: String(c.summary ?? '').trim(),
			job: JOBS.includes(c.job) ? c.job : null,
			// "team": "worship" puts the course under Worship team and opens it to the worship roles.
			...(c.team === 'worship' ? { team: 'worship' } : {}),
			level: c.level === 'Intermediate' ? 'Intermediate' : 'Beginner',
			order: Number.isInteger(c.order) ? c.order : 0,
			lessons: lessons.map((l) => ({
				id: l.id,
				guide: `learn/${slug}/${l.id}`,
				minutes: l.minutes,
				links: l.links
			})),
			quiz: { passMark, questions }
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
	if (meta.length > 20_000) {
		console.error(`${c.slug}: the course details are over 20,000 characters. Shorten the quiz.`);
		process.exit(1);
	}
	const where = force ? '' : ` WHERE documents.updated_by = ${s(IMPORT_NAME)}`;
	sql.push(
		`INSERT INTO documents (id, kind, slug, status, title, body, meta, published_title, published_body, published_meta, published_at, published_by, created_at, created_by, updated_at, updated_by) VALUES (lower(hex(randomblob(16))), 'course', ${s(c.slug)}, 'published', ${s(c.title)}, '', ${s(meta)}, ${s(c.title)}, '', ${s(meta)}, ${s(now)}, ${s(IMPORT_NAME)}, ${s(now)}, ${s(IMPORT_NAME)}, ${s(now)}, ${s(IMPORT_NAME)}) ON CONFLICT(kind, slug) DO UPDATE SET status = 'published', title = excluded.title, meta = excluded.meta, published_title = excluded.published_title, published_body = excluded.published_body, published_meta = excluded.published_meta, published_at = excluded.published_at, published_by = excluded.published_by, updated_at = excluded.updated_at, updated_by = excluded.updated_by${where};`,
		`INSERT INTO document_revisions (document_id, action, title, body, meta, note, edited_by, edited_at) SELECT id, 'publish', title, body, meta, 'Imported course', ${s(IMPORT_NAME)}, ${s(now)} FROM documents WHERE kind = 'course' AND slug = ${s(c.slug)} AND updated_at = ${s(now)} AND updated_by = ${s(IMPORT_NAME)} AND length(meta) = ${sqlNumber([...meta].length)};`
	);
}

writeFileSync(outFile, sql.join('\n') + '\n');
const lessonCount = courses.reduce((n, c) => n + c.lessons.length, 0);
const questionCount = courses.reduce((n, c) => n + c.meta.quiz.questions.length, 0);
console.log(`Wrote ${outFile}`);
console.log(
	`  ${courses.length} courses, ${lessonCount} lessons, ${questionCount} questions${force ? ', --force' : ''}`
);
if (flags.length) {
	console.log(`  check: flags (${flags.length}):`);
	for (const f of flags) console.log(`    - ${f}`);
}
console.log(`Run: npx wrangler d1 execute <database> --remote --file ${outFile}`);
