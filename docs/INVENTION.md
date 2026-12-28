# The invention engine: progress and measurements

This is the working record. It says what was measured, how, and what isn't done. Numbers are only entered here after a
run, with the command that gives them. Machine: MacBook Air, Apple M3, 16 GB (the brief says M4; this isn't one).

## Rules that were fixed before anything was changed (2026-12-26)

- **Eligible part**: a part in JavaScript, TypeScript, Python, C, C++, Java, Go or Rust that needs no outside package, no web page,
  no Android or other platform library, and none of whose needed inputs is a type only its own project can make.
  Results are always given for all parts and for eligible parts, side by side.
- **Held-out sets** are written by somebody who hasn't read the search or the engine, on repos nothing was tuned on. They're
  scored, not read. Once a miss from one has been looked at, that set counts as practice and a new one is needed.
- **Verdict**: `eval/cases.json` keeps its 31 labels. New labels come from what happened to a repo, not from an opinion.
- **An idea is worth what was proven about it.** The levels are: concept, parts fit, ran on example data, behavior
  tested, matches a reference, ran on real input, reproduced from a clean copy, used by a person.
- People's ratings are never made up. A model's judgment is called a model's judgment.
- Rust isn't run in builds.

## Baseline, commit `10b60dd`

| What | Value | How |
| --- | --- | --- |
| Shelf | 13 repos, 5,027 parts, 28 MB | the owner's |
| Search, one wording, right part in the top five | 27 of 60 | held-out set 2 of 2026-12-25, since looked at |
| Search, with extra wordings | 50 of 60 | same; the wordings were written by the developer |
| One search from the command line | 1.0 s, 173 MB | `/usr/bin/time -l ./repolen shelf "…"` |
| One round of sparks | 1.45 s, 173 MB | `/usr/bin/time -l ./repolen ideas` |
| Parts thought about in a round | at most 400 | `AT_HAND` in `ideas.blood` |
| Verdict on the 31 labeled repos | 26 right, miss cost 6 of 73, no false "use" on an "avoid" | `./repolen eval` |

Found while measuring:

- The list of bricks the inventor gets shows only JavaScript and Python. Bricks in C, C++, Java, Go and Rust take up its room and
  are then left out.
- `seen_ideas` deletes all but the last 30 ideas.

## Done

**The engine** (`core/workshop/engine*.blood`, `twins.blood`). Every part of the shelf takes part, as small numbers. 31
strategies with 74 mechanisms put parts together by what they do, take, give and need; none of them is a prompt. On the
owner's shelf (13 repos, 5,027 parts, M3): 25,865 combinations in 381 ms, the whole command 1.75 s and 265 MB.

**What's alike** (`twins.blood`). Two parts are compared by all words of their names, descriptions and own code, weighed by
how few parts use them. Read by hand, about 20 of the 23 surest pairs on the owner's shelf do the same thing (three LRU
caches, two proxy tunnels, two ADS-B vehicles). One person's reading, not a held-out test. A first version went by single
shared words; most of what it found was chance ("always" joined an eBay agent and a trainer), so it was thrown out.

**The web** (`web.blood`, `repolen web`). Projects, parts, abilities, methods, data, industries, licenses, packages, needs, and past ideas
with their people, problems, rivals and results: 50,865 joins on the owner's shelf. It's spun from the shelf and the memory each time and
never stored. Ways go over likeness and over middle projects only.

**The lab** (`lab.blood`, `repolen lab`). What the owner's projects built twice, what one's code calls for and lacks, and what
joins them. No AI, nothing leaves the Mac.

**The court** (`pitch.blood`, `cli/pitch_run.blood`). One Claude writes the best combinations up as problems of real people; another, told
nothing of where they come from, answers as seven critics and marks 14 things with how unsure it is. Fixed rules choose
at most three, or none.

**Hard tests** (`hard.blood`, `cli/hard_run.blood`). A Claude that sees only the promise writes 20 tests. ReapoLens runs them in the
sandbox, takes the parts out one at a time to see whether they matter, and runs every test that held once more in a fresh folder, comparing
the whole results. A test with an expectation ReapoLens can't read is thrown away, and a result that was too long to be handed over whole never
counts as proof that something is missing or the same.

**Repairs** (`mend.blood`, `repolen hard <idea> --fix`, "Repair it" in the app). A Claude that sees only the build and a few of the tests that
fell mends the pieces the idea brought itself. About half of the fallen tests are kept from it (none when only one fell), and twenty fresh ones
decide: the new version stays only if it holds more of them than the old one. Once for real: old tests 16 → 19 of 20, fresh tests 17 → 18 of 20. A small gain.

**Who has this problem?** (`evidence.blood`, `repolen who <idea>`, a button on the idea). Looks in the titles of GitHub issues, one voice per
person, programs left out, with links and dates, kept apart from what an AI guessed. Only on a click. A title can mean something else, so it
says so. Not a count of how many have the problem, and people who aren't on GitHub aren't in it.

**What you ask for counts** (`parts_for_wish`, `with_surprises`). What somebody types now steers the combinations and reaches the critics; an idea
that does something else stays out. Before, only the first Claude saw it.

**A kept index** (`index*.blood`, `cli/shelf_cache.blood`). One search on the owner's shelf from the command line: 1,025 → 10 ms, 173 → 14 MB. Made-up shelves,
`repolen shelf --bench-scale`: 1,000 projects with 100,000 parts 42 ms a command, warm p95 4.4 ms; 10,000 projects with 120,000 parts 74 ms, warm
p95 4.7 ms, first load 2.4 to 4.7 s, 340 MB at most.

**Your own folders stay here** (`may_show`, `may_mention`). In "What can I make?" and `repolen invent --ask`, parts from folders on this Mac, and ideas, builds
and notes about them, reach Claude only in a round about them ("My projects"). When nobody can tell what a round was about, it counts as one of
those. Two places are different, because there you ask Claude about your shelf yourself: the chat, whose search covers the whole shelf, and
`repolen ideas --ai`. Testing or repairing an idea about your own projects sends Claude its promise or its code, and says so next to the button.
A private GitHub repo that was opened with a token isn't told apart from a public one yet.

**The first minute.** An empty shelf offers two small projects with one press: 129 parts, most of which run, in 6 seconds.

**The memory** (`memory.blood`). What was shown, liked, turned down, broke, held or fell. Nothing is deleted by itself.

## Real rounds on the owner's shelf (2026-12-26)

| Round | Combinations | Handed on | Pitched | Turned away | Built and ran | Claude |
| --- | --- | --- | --- | --- | --- | --- |
| quick, up to the choice | 11,117 | 60 | 3 | 2 | (not built) | 21k tokens, 51 s |
| deep, from the app's button | 27,612 | 200 | 5 | 2 | 2 of 3 | 4 min 39 s in all |

| Idea | Hard tests it held |
| --- | --- |
| Plan progress lights (from the old way) | 20 of 20, twice |
| Read installer first (from the old way) | 16 of 20 |
| Which keys leaked (new) | 18 of 20 |
| Clean logs, still readable (new) | 19 of 20 |

## A round that builds what it picks (2026-12-26, after `6f6a91c`)

One round on a copy of the owner's shelf (5,027 parts), without a wish: five pitches, three chosen, two built and one left as an idea because its parts
don't run yet. 52,579 tokens up to the choice, 4 min 48 s with the building. Then each was tested hard and repaired once:

| Build | first 20 tests | repaired, on 20 new tests | the old version on those new tests |
| --- | --- | --- | --- |
| Goat slipping early: whose milk is slowly falling behind the herd | 14 | 19 | 14 |
| Where my playing stumbles: the passages where a piano player keeps breaking off | 11 | 17 | 8 |

The hard test also found that the goat build's filter from PX4 does nothing there: without it, every result is the same. The idea of adding up small shortfalls
over time comes from the same project; the code for it was written new.

### The same with the shelf's real record

The copy of the shelf that all rounds above ran on lacked the owner's `tried` folder, the record of which parts run: 1,390 of 5,027 do. Without it the
builder had five bricks to use. That's why every idea the new engine built up to here borrows nothing and rests on one brick that was written again.
It was a mistake in the test setup, not in the engine. All three sealed runs below had shelves with their record. The
practice tasks didn't.

One more round, with the record: 10,424 combinations, 60 handed on, five pitches, two chosen, both built, 52,470 tokens up to the choice, 3 min 16 s in all.
Both rest on borrowed parts that nobody would have looked for there:

| Build | Borrowed | first 20 tests |
| --- | --- | --- |
| Old tape, right speed: how far off speed a copied cassette is, from the hum of the mains in it | the median filter of the PX4 drone autopilot (C++), twice | 17, after one repair 20 of 20 new ones (the version before: 18) |
| Which milking unit limps: which unit's beat is uneven, changed or unlike the others | TensorFlow's robust statistics (C++), twice | 17, and 18 of 20 new ones; a repair held no more of those, so it was dropped |

## Is it better than simply asking? (`repolen duel`)

The same task goes to the workshop and to two plain ways: Claude with the projects' descriptions ("alone"), and Claude with the whole list of
parts ("list"). Same model, same effort. The answers are shuffled, and a Claude that isn't told whose is whose puts them in order. The judge
is an AI, not a person. Six practice tasks written by the developer (three needs, three open ones), looked at and tuned on, so they
prove nothing; they show a direction.

| Workshop | against "alone" | against "list" | Claude per task |
| --- | --- | --- | --- |
| combinations first (as built) | 0 of 6 | 0 of 6 | 23k tokens, 60 s |
| people first, whole shelf in view | 2 of 6 | 0 of 6 | 43k tokens, 75 s |
| the same, and the task's direction is passed on (open tasks only) | 3 of 3 | 2 of 3 | about the same |

### On sealed tasks, first time: it lost all of them

Six tasks from the sealed set (50 needs and 10 open tasks, written by somebody who never saw the engine), fixed in writing before the run: 5,
15, 25, 35, 52 and 57, with commit `f0cbe0a`. Only totals were read. The workshop came last in all 5 that it answered (useful 5.8, against 7.4 for both
plain ways) and refused the sixth, because that shelf was too small for combinations. What looked level on the practice tasks wasn't.

Why: it asked for six ideas with sixteen fields each, where the plain ways put everything into one idea with three. And what the critics
found was used to choose, never to make the idea better.

### The simpler round

Lean ideas with five fields; critics who put them in order; then one last step that reworks only the winners with what the critics said, and
fills in their cards. Small shelves are answered, too. Nine practice tasks (six needs, three open; three of the needs are new):

| | checks met | useful | new | doable | Claude per task |
| --- | --- | --- | --- | --- | --- |
| Claude with descriptions | 34 of 36 | 6.4 | 5.0 | 5.7 | 2k tokens, 6 s |
| Claude with every part's line | 35 of 36 | 7.4 | 6.0 | 6.6 | 41k tokens, 6 s |
| the workshop | 30 of 36 | 7.6 | 6.4 | 6.1 | 49k tokens, 77 s |

The workshop was put before "descriptions" in 7 of 9 and before "every part's line" in 3 of 9. Practice tasks again.

### On sealed tasks, second time: behind again, and a mistake in the measuring

Six fresh tasks, fixed in writing before the run (0, 10, 20, 40, 51, 54), commit `afe55d2`, only totals read:

| | checks met | useful | new | doable | Claude per task |
| --- | --- | --- | --- | --- | --- |
| Claude with descriptions | 21 of 26 | 7.0 | 5.5 | 7.8 | 2k tokens, 5 s |
| Claude with every part's line | 21 of 26 | 7.2 | 5.5 | 7.5 | 16k tokens, 5 s |
| the workshop | 16 of 26 | 6.8 | 6.2 | 6.0 | 32k tokens, 72 s |

It was put before "descriptions" in 2 of 6 and before "every part's line" in 1 of 6.

Looking for the reason turned up a mistake: the workshop's plans were cut at 400 letters, and those of the plain ways at 600. Five of the six
sealed answers of the workshop ended in the middle of a sentence, and none of the others did. The builder in the app got the same cut plans.
Now everybody has the same room (1,200), which no answer has reached. The numbers above stay as they were measured.

### Whole plans

The nine practice tasks once more, with the same plain answers as before. Since the table before this one, a typed need also gets a first step
of its own, without sparks and old ideas. That alone changed nothing (7 of 9 and 2 of 9); whole plans did:

| | checks met | useful | new | doable | Claude per task |
| --- | --- | --- | --- | --- | --- |
| Claude with descriptions | 34 of 36 | 6.6 | 5.3 | 6.0 | 2k tokens, 6 s |
| Claude with every part's line | 35 of 36 | 7.2 | 5.9 | 6.4 | 41k tokens, 6 s |
| the workshop | 32 of 36 | 7.7 | 6.0 | 7.1 | 49k tokens, 53 s |

The workshop was put before each of the plain ways in 7 of 9. Practice tasks: they show a direction and prove nothing.

### On sealed tasks, third time: ahead

Six fresh tasks again, fixed in writing before the run (2, 12, 22, 32, 50, 55), commit `6f6a91c`, only totals read:

| | checks met | useful | new | doable | Claude per task |
| --- | --- | --- | --- | --- | --- |
| Claude with descriptions | 23 of 28 | 7.0 | 4.8 | 7.7 | 1k tokens, 4 s |
| Claude with every part's line | 22 of 28 | 7.0 | 4.5 | 7.5 | 17k tokens, 5 s |
| the workshop | 24 of 28 | 7.3 | 5.8 | 7.3 | 28k tokens, 49 s |

It was put before "descriptions" in 6 of 6 (the true share is between 61% and 100%) and before "every part's line" in 4 of 6 (between 30% and
90%). Six tasks can't show that it's better than the parts list, and an AI judged them. It takes ten times as long as asking.

## Somebody else read the code (2026-12-26, after `6f6a91c`)

A Claude that hadn't written any of it reviewed the branch and found 15 problems. All were real, and all are fixed, most of them with a test of
their own. The ones that mattered most:

- Names of the owner's own parts, builds and ideas could still reach Claude in rounds that weren't about them, in four ways.
- "Twice, with the same result" was said after rerunning at most five tests and comparing the first 1,200 letters.
- A check that couldn't be read was dropped, and its test counted as held.
- A repair that was no better on new tests stayed anyway, and the card kept showing what the old version gave.
- Pressing Stop during a repair could be lost, and "Who has this problem?" failed for every idea with parts from the shelf.

While checking the fixes, one more turned up: two tests at the same time wrote into the same folder and made each other fail (17 of 20 became 10).
Tests now have a folder of their own.

The saved tests of six ideas were run again under the stricter rules (`repolen hard <idea> --again`, no Claude). The numbers stayed: 20, 19, 19, 18, 18 and
17 of 20, and each gave the same results a second time. Checks that had been dropped as unreadable before that weren't kept, so they can't be counted
any more.

## Search and verdicts on sets nobody tuned on

| What | Before | Now | Wanted |
| --- | --- | --- | --- |
| Search, one wording: right part first / in the top five | 16 / 34 of 120 | 19 / 39 of 120 (33% in the top five) | 90% in the top five |
| Search, four wordings: first / top five | 28 / 56 of 120 | 34 / 62 of 120 (52% in the top five) | 95% |
| Verdict a year ahead on what became of a repo, balanced accuracy | 59% | 60% | 90% |
| "avoid": right when said / found | | 82% / 59% | |
| "use" given to repos that were later abandoned | | 14 of 94 | none |

## A real problem, from the question to real data (2026-12-26, after `f820b0b`)

One round of **Find real problems** on a copy of the owner's shelf. It read 172 questions from three sites in under a minute, showed
Claude the first 30, and got five problems back, each need with words from the question behind it (24k tokens).

The first one was built: [a check for wrongly written `Co-authored-by` lines](https://github.com/open-source-ideas/ideas/issues/414), asked for on GitHub in
March 2025. It uses one part from the shelf and three pieces that Claude wrote. Then a Claude that hadn't seen it wrote 20 tests from the
person's words. One couldn't be fed in. Of the other 19 it held 18, and every one of the five needs is covered. What fell: when GitHub sends
an error in place of commits, it stops with a message.

On real data: the last 100 commits of JabRef, a project the asker works on. It read 113 such lines and listed 25. A separate count with a
script of its own, bot accounts left out, gives the same 25. Nobody told the asker, and whether it helps them only they can say.

What it doesn't show: that the part from the shelf matters. None of the tests came out differently without it, because none had
several people in one line, which is what it's for. And it lists; it can't comment on GitHub or stop a pull request.

**It shouldn't have been built.** A comment under that same question links [coauthorcheck](https://github.com/simoncraf/coauthorcheck), which does most of it, and there's a second such tool.
ReapoLens had read the question and not its comments. Since then nothing is built before it was looked up.

What broke on the way, all fixed:

- The tests ran right after the build and ended without a word. The app threw the reason away. Now it's on the card.
- One test with cut-off data, which can't get past the brick that reads it, stopped the other 19.
- Taking out a brick to see whether it matters left another one waiting for an input, and that stopped everything after the tests had run.
- The report said "it isn't needed" about whatever no test had touched. It now says that no test came out differently.

## What went wrong, and what it taught

- **Starting from code gives ideas for people who write code.** Thousands of pairs of functions led to proxy checkers. Starting from
  lives, with the shelf in view, led to a finder of quiet gaps between planes for people who record outdoors. The benchmark found this; reading
  the rounds one by one hadn't.
- Critics that don't know what was asked for pick the best idea for somebody else.

- Claude never answered when it was asked through the launcher that guards other programs: that hands its question over by a
  pipe with a name, and Claude Code never sees the end of it. The effort setting was blamed first, wrongly.
- **It ran here, so it seemed to run everywhere.** Opening the two builds with C++ parts on an empty shelf, with nothing but the shared file, failed: compiled parts
  only became bricks after a tryout on that Mac. No test had ever opened a build somewhere it wasn't made. Fixed, and both run there now.
- Hard tests written by an AI can be wrong too. What fell is shown with the reason, so it can be read.

## Not done

- **The big comparison.** 50 needs and 10 open tasks were planned; 18 were run in three rounds of six, and only the last six with the engine as
  it is now. Two ways are missing: Claude that can open the repos' source, and the workshop as it was before this branch.
- **People.** Nobody but AI judges has compared the ideas. No idea was tried by somebody who has the problem. One was asked for by a real person, who doesn't know yet.
- **The targets for search** (90% and 95%), **for verdicts** (90%) and **for running parts** (85%, C and C++ 70%) are missed or weren't measured on new repos.
- **Card fields.** There's no diagram of how the parts are connected on the card itself (the build shows it), and no estimate of effort.
- **Real data.** All builds but one ran on examples that Claude wrote. No goat farmer's list and no piano recording has been through them.
- An idea is left unbuilt when the parts it needs haven't been made to run, even if Claude could write that code itself.
- The speed targets were for a base M4. Everything was measured on an M3.
