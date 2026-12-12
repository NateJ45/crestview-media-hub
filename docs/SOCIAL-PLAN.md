# Social plan: a Creative desk for Instagram and Facebook

Status: approved by Nathan with the defaults (2026-12-02); steps 1, 2 and 3 built 2026-12-02 (docs/REFERENCE.md "Social desk").

Answers: (1) any Creative volunteer adds ideas and makes posts, the Creative lead marks Posted;
(2) the preacher's OK on a sermon clip can be given by church staff (pastors sign in as church
staff), coordinators or the Creative lead, through one capability; (3) planner only, no Meta
connection for now; (4) Creative lead is a new grant on the Roles screen.

## Why

The Creative team (Photo and Video) shoots for the church, and one person posts to Instagram and
Facebook. Today the hub stops at the shoot board and the media library: planning what goes out,
writing it and checking it is safe to post all happen outside the hub. The approach we want to
learn from is Pro Church Tools: one sermon feeds a week of posts, every post earns attention in the
first seconds, nothing goes a week without a post, and everything stays Christ-centred rather than
chasing likes. Research notes (our own words, with sources) are in the private drafts folder,
`Media/course-drafts/_research/prochurchtools/`.

## What it is not

- **Not a posting tool.** The poster still publishes in Meta's own apps. The hub plans, drafts,
  checks and records. Connecting to Meta (scheduling, insights) needs a Meta app, business
  verification and stored tokens, and is a separate decision for later.
- **Not a place for numbers that shame.** No streaks, no countdowns, no red for a quiet week, no
  league table of who made what. Same rules as the game layer.
- **No AI writing captions.** AI stays off in the hub unless Nathan switches it on.

## The pieces

### 1. Week planner (`/my/social`, the lead piece)

One board per week, Monday to Sunday, with slots for the formats we use: a sermon quote, two or
three vertical clips, a carousel, a photo dump, a volunteer or ministry spotlight, an event post.
Each slot is a post card:

- format, platform (Instagram, Facebook or both), planned day;
- state in words: Idea, Being made, Ready to post, Posted (moved by buttons, never drag only);
- who is making it (first names only), the media library items it uses, the caption draft and the
  next step (link or keyword);
- the checklist for its format (see 3), ticked as the maker goes.

The person who posts marks Posted by hand. A calm "Posted this week" line on the Creative home
shows yes or not yet, never red. Posts carry over: an unposted card can move to next week.

### 2. Sermon clip picker

On each week's board, a sermon panel: the sermon's link (the stream recording), and a list of clip
marks (start, end, the line that hooks) that anyone on the Creative team can add. A clip mark
becomes a post card in one press. A sermon clip needs the preacher's OK before it can be Ready:
a simple "Preacher OK" tick by whoever is allowed to give it (question 2).

### 3. Checklists, hook bank and caption formulas

Editable lists through the content system (`documents`, `ListEditor`, All content, history):

- per-format checklists: the reel checklist (hook in the first seconds, title, captions on, text in
  the safe zone, framing, clear next step, cover), carousel, photo dump, event post;
- a hook bank of opening lines that connect faith and everyday life;
- caption formulas (hook, one idea, next step) and the team's short list of rules (the policy card).

Coordinators and the Creative lead edit these; makers read them on the post card.

### 4. Safe to post, enforced

A post card cannot move to Ready to post while any media item on it is not cleared for public use
(`isPublicReady`: release ticked, who approved it, and the under-18 hold). The card says which
item and why, in plain words, and links to it in the media library. Captions get a calm reminder
never to name a child. This reuses the rules the public pages already follow.

### 5. Format library and playbook

A small library of post formats (photo dump, encouragement, spotlight, scripture loop, worship
from the crowd, event carousel), each with a recipe, a shot list and a drawn example, plus a
playbook page: who we are speaking to (the congregation, people who do not know us yet, neighbours),
our voice, and the team's rules. A format can ask for a shoot: one press drafts a shoot on the
existing shoot board with the shot list filled in.

### 6. Month look-back (later in the build)

Once a month the poster can note the posts that did best (typed in by hand from Meta's own
insights: views, not likes, as the main number) and mark them "worth reposting". The repost list
feeds next month's planner. Hand-typed until a Meta connection is decided.

### 7. Academy: a Social media track

Courses at Beginner, Intermediate and Advanced (strategy and audiences, formats, short video,
captions and design, phone photography, planning a week from a sermon, consent and children,
looking back), written in our own words from the research, with lesson checks and a pooled final
exam like the other courses, plus two or three practice drills (pick the stronger hook, spot what
breaks the safe zone, which photo is safe to post). Our own consent lesson is written from the
hub's rules, since the research barely covers it.

## Youth account

Built 2026-12-02 behind the hub setting "Youth account" (default off; migration 0117). A separate
youth Instagram and TikTok account on the same desk: creators (students) and approvers (adults)
by grant, a youth board and card with a check-and-approve flow (Ask for a check, People checked,
Ready to post, Needs a change, Posted, Taken down), three youth lists (checklist, hooks and
"Something worrying?") and a local sample in the dev seed. docs/REFERENCE.md "Youth account" has the detail.

Follow-ups **built 2026-12-02** (migration 0124; docs/REFERENCE.md "Youth account"):

1. The Youth OK-to-post list (`/my/social/ok-list`): first name and a hub reference per young
   person who is not a hub user, guardian permission on file, ended never deleted; approvers pick
   who can be recognised on each youth card, and an ended entry undoes "People checked".
2. Location stripping on every media library upload path (`strip-location.ts`): JPEG, PNG, WebP
   and MP4, so nothing is refused.
3. Approver rows in For you (`youth-check`) and Needs you (waiting for a check, and a posted
   post showing someone who left the list). Never pushed.
4. The term review (`/my/social/term`): counts from the cards beside a written part stored as a
   `documents` row (`youth-term`).
5. The youth courses, Social media 101 and the church photo rules open for youth grants.

Still open: person-keyed under-18 records for the youth creators themselves (they sign in as
guests and cannot be marked under 18 today).

## Who can do what

New capabilities in the one map: `social.read` (Creative volunteers and coordinators: see the
board, add ideas and clip marks, make posts), `social.manage` (the Creative lead, coordinators,
admins: edit lists and playbook, mark Posted, move weeks), and whoever is allowed to give the
preacher's OK (question 2). Never the worship-only roles or church staff unless Nathan says so.

## Build order

1. Planner, post cards, safe-to-post check, checklists and hook bank (one session). **Built 2026-12-02:** `/my/social`, `/my/social/<id>`, `/admin/content/social`, the Creative lead grant, `social.read`, `social.manage` and `clips.approve`. Cards already carry `clip_id` and `format_key` for steps 2 and 3.
2. Sermon clip picker and the shoot-board link (one session, after 1). **Built 2026-12-02:** the Sermon panel on `/my/social`, clip marks, the preacher's OK (`clips.approve`, guarding Ready), "Make a post", "Ask for a shoot" on the post card, and `/admin/content/social/clips` for church staff (migration 0114; `/admin/clips` since 2026-12-12).
3. Format library, playbook, month look-back (one session, after 1). **Built 2026-12-02:** `/my/social/formats`, `/my/social/playbook`, `/my/social/look-back` (migration 0115), the "Worth reposting" panel on the board, the social courses on the Creative shelf.
4. Social media course track and drills (content session in parallel with 1; drills in the hub).

All D1 and documents; nothing touches the rota Sheet; nothing is emailed or pushed.

## Questions for Nathan

1. Who plans posts with Jess: any Creative volunteer adds ideas and makes posts, with Jess marking
   Posted (proposed)?
2. Sermon clips: who gives the preacher's OK (the preacher themselves through a church staff
   sign-in, Leslie, or Jess)?
3. A Meta connection (auto-scheduling and insights) later, or keep the hub as planner only?
4. Should the Creative lead role be a new grant (so the lead need not be a coordinator)?
