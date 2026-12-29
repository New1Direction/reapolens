# The workshop

Every project is made of parts. The workshop takes projects apart, keeps the parts, and helps you put them together in
ways their authors never thought of. It is written in Blood and runs on your computer. Only the inventing uses an AI
model.

    repolen teardown rough-stuff/rough        # a GitHub repo, or a folder on your computer
    repolen shelf "something that draws"
    repolen map rough-stuff/rough
    repolen pieces excalidraw/excalidraw LaserPointer
    repolen bench timeline generator
    repolen try
    repolen run build.json
    repolen share build.json
    repolen ideas
    repolen build timeline generator --name sketch-beat --prove
    repolen shop
    repolen rising
    repolen daily

## 1. Teardown

A **part** is a piece of a project you could use somewhere else. For each one you get:

- what it does, from its own comments, or a guess from its names ("looks like it: draws things")
- its **plugs**: what goes in and what comes out
- what it **needs**: other files, outside packages, and things like a web page, sound or the network
- where it is, to the line
- how hard it is to take out, and why

**A part is one job, not one file.** ReapoLens reads which functions a job really uses, in its own file and in others, and
cuts those out together with the imports, types and values they need. Everything else in those files stays behind. Code
that can't be cut safely, such as files that do something as they load, is taken as whole files.

Some projects make files while they're built. A part that needs one says so, and comes after parts that don't.

**What gets on the list** (at most 400 parts of one project that builds can run, 400 in Rust, Rattle, Go, C++, C and Blood, and 400 in all other languages) is decided by what helps a stranger: plain things going in and
out, code that saves work, little that has to come along, and a place or name that says it's shared. Error types, bare data
and names full of the project's own words go down. No file or folder gets to fill the list.

**A class says the easiest way in.** `QrCode.encodeText(text)` is called on the class itself, so that is what goes in, and
not the raw pieces its constructor wants.

The project is also **inspected**: it gets the same verdict as `repolen owner/repo`. A folder on your computer isn't.

It reads nearly every programming language, each with a reader of its own in Blood: JavaScript, TypeScript, Python, Rust, Go,
C++, C and Blood, and since 2026-12-25 also Rattle and:

| Kind | Languages |
|---|---|
| Apps and servers | Java, Kotlin, Scala, Groovy, Swift, Objective-C, C#, Visual Basic, Dart, PHP, Ruby, Perl, Apex |
| Small and fast | Zig, Nim, D, V, Odin, Crystal, Haxe, Vala, Ada, Pascal, Mojo, Cython |
| Functional | Haskell, Elm, PureScript, OCaml, ReScript, F#, Standard ML, Gleam, Elixir, Erlang, Clojure, Common Lisp, Emacs Lisp, Scheme, Racket, Fennel, Lean, Idris |
| Maths and data | R, Julia, MATLAB, Fortran, SQL, Jupyter notebooks |
| Graphics and chips | GLSL, HLSL, WGSL, Metal, CUDA, OpenCL, Verilog, VHDL |
| Scripts and pages | Shell, PowerShell, Lua, Tcl, Vim script, CoffeeScript, GDScript, Vue, Svelte, Astro |
| Contracts | Solidity, Move, Cairo |

What's left is counted and named, not read: HTML and CSS, assembly, COBOL, Prolog and settings files. Shell and SQL only count
in a repo that's mostly about them, because nearly every repo has a few.

**All of these but Java and Rattle are for reading and copying.** Their parts are whole files with what they bring along; builds run JavaScript,
TypeScript, Python, Java, Go, Rust, Rattle, C and C++ only. ReapoLens doesn't compile or test the others. To use a small one in a build, [make it a brick](#making-a-brick-of-a-part-builds-cant-run). A file that finds others without naming them (Swift, Java and C# do) is linked by the names
it uses, so a link can be missing or one too many.

**Rattle** is Rust with proofs written in between. ReapoLens leaves out what's promised (`requires`, `ensures`, `ghost`) and reads the
rest as Rust. The parts you copy keep all of it, but not the proofs themselves, which are in files of their own (`.antt`).

**C++ and C come out as whole files:** a header together with the sources that finish it, and everything those include. When
one header stands for a whole library, every source becomes a part of its own. Of an `#if` it reads one side. Libraries
somebody copied into the repo (`third_party`, `external`, `vendor`) count as packages, and headers that only the build
writes are named as missing. Heavy macros and templates can still hide something. `try` compiles these parts, and the ones that ran
can go into a build; much C++ only compiles inside its own project.

Tests, examples, docs, a repo's own `scripts` folder and what only ships it (`deploy`, `docker`, `packaging`) aren't taken
for parts. The scripts of an agent's skill are: a `scripts` folder next to a `SKILL.md` is that skill's code.

### The map

`repolen map <repo or folder>` shows how a project works, from the outside in:

- **Assemblies:** the big pieces, each with its job. The *driver* starts things, the *face* is what people see, the *door*
  deals with files, the network and other programs, the *engine* does the thinking.
- **Pieces:** what's inside an assembly.
- **Connections:** who uses whom, and what goes through: "cli gives core text and gets a list back". It comes from the
  calls and types in the code. Where the code doesn't say, the map says it doesn't know.

In the Mac app it's a drawing, under **Shelf > Map**. Projects taken apart before there were maps have a **Draw its map**
button.

### The pieces

A teardown picks the best parts. `repolen pieces <repo or folder>` leaves nothing out: every function, class, type and value
is a piece, and each line of code is in exactly one of them.

- **Features first.** A piece belongs to the one that everything has to go through to reach it. So a piece with all that's
  below it is something you can take out whole. What several pieces share stands beside them. Features that bring little along
  come first: "comes out clean", "brings 160 shared lines", or "tangled".
- **All the way down.** `repolen pieces <repo> LaserPointer` shows what it's made of, what it shares with the rest and its steps.
  Numbers go further in: `LaserPointer 10 5` is the fifth step of its tenth one.
- **Taking one out.** `--take <folder>` copies it with everything it needs and the license. It's on your shelf from then on, too,
  and stays there when the project is cut again. What its author kept to the file is handed out with one extra line that says so.

In the Mac app, click a repo on the **Shelf** and press **Open it all the way**, or **Look inside** on one thing. Agents have
`open_up`. With a TypeSafe key [Jev](../mcp/README.md#jev-the-judge) picks
the pieces when you look for something.

What it can't do: a tangled piece brings half the project, and one that reads settings its project puts in while building
won't run without them. In languages ReapoLens can't cut yet, a piece comes with its whole file.

### The basics

`repolen explain <repo>` takes a repo back to first principles. In the app it's **Shelf > Basics**. It answers five questions
about it, and names what it comes down to:

- **What** it is, in its author's words. **When** you'd want it. **Why** it's worth your time: how many of its parts you can
  take, how many run, and how many pass their author's own tests. **Who** made it and what the license lets you do.
  **Where** it runs, and what it reaches for: files, the network, other programs.
- **What it comes down to:** the few pieces, five at most, that it couldn't be itself without. A piece counts for more when
  its words are the ones the project uses about itself, when many others need it, and when it does work of its own. Loggers,
  settings and helpers count for less: every project has those.
- **How it's laid out:** which assemblies start things, which get things in and out, which do the work.

Every part on the shelf answers the same five questions. All of it is worked out from the code, the license and the map. No AI
is asked, and nothing is guessed. Two buttons go further and ask your AI, which
reads those pieces first. **5 Whys** goes from why the repo exists down to the one thing it all rests on. **Teach me** explains it
in plain words and ends with three cards: think of your answer, turn the card over. Get two of three and the repo counts as
understood. Both are also among the questions for any repo you pick in the chat.

## 2. Shelf

Parts from every project you took apart, in `~/.repolen/shelf` (one file per project; delete it to forget the
project). Search it by what a part should do, in your own words: "shorten text to fit" also finds what's called `clip` or
`truncate`. The words of a part's own code count too, for less than its name and what it does. When nothing does all of what
you asked, it says so and shows the few that come closest.

In the Mac app the **Shelf** is one box, "What do you need?", with your repos under it. An answer is at most five things, those
that can go into a project first. A repo shows the six things most worth taking. What they do is said in plain words by your own
AI, once for each: it reads the name, the description and the first lines of those found, or of at most 14 it chooses from in a repo, and what it says is
kept in `~/.repolen/plain.json`. Without an AI you see what the author wrote. The wall with every part, and how a part plugs in,
are put away: "show all parts" and "show the details of parts" in the chat bring them back.

**Pick your project** there, once, and the Shelf looks for that project: at most three things on it that would help, each with what's
wrong or missing in your code now and what it's like afterwards. A repo you open shows the same instead of its six things ("What else is
in it?" brings those), and an answer says when it would help. Often nothing does, and then it says that. Your AI reads the
README and code of the project, looks for pieces that fit, and then reads those pieces and your file closely before it says anything. It
can still be wrong, so the button tries a part in a copy first, as always. Only JavaScript, TypeScript and Python projects can be picked,
because only those can take parts. What came of it is kept in `~/.repolen/projects.json`, and "Look again" asks once more.

You can name a part by its full id (`Tonejs/Tone.js#timeline`), a short one (`Tone.js#timeline`) or its name, if only
one part has it.

### Finding a part

You search by what a part should do, in plain words. What counts, in this order: the part's name, what's written about it,
what it offers, its code, and where it lives. Rare words count for more than common ones, and a list of 227 things people
ask for in other words than code does ("smooth a noisy sensor" is a low-pass, median or Kalman filter) fills in the rest.
A part's own name, typed in any spelling, comes first.

When no part has about two thirds of what you asked, the shelf says so and shows the few that come closest. **Ask in the
chat** then lets the agent look. It searches in several wordings at once, and so does Claude Code: in
`find_parts` it names up to twelve `pieces` at a time, each in up to four wordings. That helps more than anything else here.

How good is it? On 60 questions about a shelf of 5,027 parts, written by a separate AI agent, with the answers unseen
while the search was made:

| | Right part first | In the first five | Says it fits, but nothing right is shown |
|---|---|---|---|
| Search before | 13 | 21 | 15 |
| Now, one wording | 15 | 27 | 9 |
| Now, with three more wordings | 34 | 50 | 6 |

The extra wordings were written by Claude without seeing the answers. On 120 newer questions that nobody tuned on, it does
worse: the right part is in the first five for 39 of them with one wording (33%) and for 62 with four (52%). So typed by
hand, in one wording, it misses more than half: try another word, the way a programmer would say it, or ask in the chat.

**With Jev it's a different search.** Give ReapoLens a TypeSafe key, in Settings or with `pbpaste | repolen jev key`, and a small model
judges the 50 parts that the words found. On the same 120 questions in four wordings the right part then comes first 91 times instead
of 34, and is in the first five 97 times (81%). It works in `find_parts`, in the chat and in `repolen shelf "..."`. The app's own search
box still goes by words. What it sends, and what never leaves your Mac, is in [the MCP server's README](../mcp/README.md#jev-the-judge).

### Finding a part by an example

Type what should happen instead of what it's called: `a-b -> aB`. ReapoLens then runs the parts with `a-b` and shows the ones
that really give `aB`, whatever they're called and whatever is written about them. In the app, ask for "all parts" in the chat, type it
into the search box there and press **Run every part with it**. In the terminal it's `repolen like "a-b -> aB"`, and an AI passes `examples` to
`find_parts`. Values are written as in JSON; plain words count as text.

One example fits many parts by chance. A second one, with something odd in it, sorts most of them out. Only functions that take a
few plain values can be asked this way, in the languages builds run. A part that needs a class to be set up first isn't.

### Links between parts

`repolen links`, or **Find links** with "all parts" shown on the Shelf, gives every function that takes one plain value the same ten values and
compares what comes back. From that it says three things, each with the values that show it:

- **does the same as**: the same answer every time, from two different projects.
- **does nearly the same as**: mostly the same answer, and where the two differ.
- **is undone by**: what one makes, the other turns back.

On a shelf of 192 projects it asked 10,191 functions in a bit over two minutes and found 44 that undo another, 278 that do the
same and 182 that nearly do. Ten values prove nothing about the eleventh, so read it as "looks the same", with the example next to
it. A part's page shows its links, and an AI gets them with the part.

### Cutting it again

    repolen recut                       # everything on the shelf
    repolen recut Thysrael/Horizon      # only this project

When ReapoLens gets better at taking things apart, this brings that to what's on your shelf already. Each project stays at the
version it has and keeps its verdict, and the parts your builds use stay on the shelf. It never runs by itself.

### Which parts work

    repolen try                         # every part on the shelf that wasn't tried yet
    repolen try Thysrael/Horizon        # only this project
    repolen try --offline               # without fetching the repo or its packages again

`try` (**Try the parts** in the app) loads every JavaScript, Python, Java, Go, Rust, Rattle, C and C++ part in the sandbox, without network and without your
files, and calls what it offers with made-up example input. After that the shelf says how each one did, with the call that
worked, and parts that ran come first when you or the agent pick bricks.

**"Runs" is a small promise:** one function of the part took example input and gave something back. It doesn't say the
answer was right, or that the rest of the part works.

**"Does what it says" is a bigger one.** For JavaScript, TypeScript and Python, `try` also looks for the tests the part's author
wrote, and for examples in its comments. It takes out those that call this part, runs them on the part alone, and counts how
many hold. A part is **proven** when at least one holds and none fails. When a test needs the rest of the project, or stops
inside somebody else's package, it says nothing about the part and isn't counted either way. A test that checks nothing
isn't counted at all. It's still the author's word: what they didn't test, nobody checked.

On five projects (26 December 2026; 1,087 parts), 291 parts had such tests. 1,038 tests held, and 182 parts are proven. None
was shown to be wrong. 17 tests had first looked as if they failed. Each had stopped inside a package, which led to the rule
above; on the two projects where that happened, nothing fails since.

How many run? On thirteen projects (25 December 2026), 1,015 of 2,099 parts did.
The others wanted something of their own project's (574), ran without giving anything back (259), needed packages that
couldn't be fetched (125), only run in a web page, in Bun or where they may write files (96), or didn't load outside their
project (30). C and C++ are compiled first, which takes a second or two for each part, so a big project takes minutes. On eight projects with
C and C++ in them, 371 of 1,540 such parts ran; most of the others need libraries or build files of their own project. Parts
in other languages aren't tried.

**Java** needs a JDK (17 or newer) on this Mac, and **Go** needs Go 1.22 or newer. ReapoLens finds them where Homebrew and their own
installers put them. The first Go part takes longer: Go's own library is compiled once and kept in `~/Library/Caches/ReapoLens`
(about 120 MB, safe to throw away). On five projects 105 of 442 Java parts ran; 370 of those parts are one Android app's. On six
Go libraries 28 of 41 did. What doesn't run:

- Java that uses Android, or a library in C that the project brings along.
- Java, Go and Rust parts that need outside packages. ReapoLens doesn't fetch those yet.
- Go that embeds files (`go:embed`), calls C or comes with assembly.

A Go part brings the whole folder it's in, because Go compiles folders and not files.

## 3. Bench

Lay parts side by side and see how they connect. Plugs are matched by **shape**: text, a number, a list, sound, a page
element. There are four outcomes:

- they fit, though you should check that both mean the same thing by it
- one hands itself to the other, which wants a function
- they fit with an **adapter**, one line that turns one shape into the other
- **nothing fits**, which tells you what the missing piece is

It also works out which license the new project can have, and warns when a part comes from a project that didn't pass
its inspection.

## 4. Ideas

Nine ways of thinking, run on your whole shelf:

| `--strategy` | What it does | Where it comes from |
| --- | --- | --- |
| `move` | Takes a part to a field it was never made for | TRIZ |
| `swap` | Trades two parts that do the same job in different worlds | SCAMPER |
| `chain` | Plugs three strangers into a row | combining |
| `fight` | Takes away what a part can't do without | TRIZ |
| `missing` | Finds the small part that doesn't exist and would join the most others | looking for the gap |
| `heart` | Removes the part a project leans on most | SCAMPER |
| `back` | Runs a part backwards | reversal |
| `po` | Forces two strangers together | Edward de Bono |
| `grid` | One part that takes in, one that works, one that shows | Zwicky's box |

These make **sparks**: parts that plug together, with a question. Matching plugs says what fits, not what is worth
building, so an AI model does the inventing. It gets your whole shelf and has to start from somebody's real problem,
throw out toys and demos, and keep at most three ideas, or none. There are two ways:

- **Claude Code, no key:** `claude mcp add repolen -- /absolute/path/to/repolen mcp`, then ask it for ideas.
- **An API key:** with `ANTHROPIC_API_KEY` set, `repolen ideas` asks the model. That costs what one request costs.

Both send the names and descriptions of your parts to the model, also those from folders on your computer. `--no-ai`
keeps everything here and shows the raw sparks.

- `--again 2` gives other ideas, and `timeline` after `ideas` keeps that part in all of them.
- `--look` searches GitHub for projects that mention the same ones together. Finding none is a good sign, not proof.
- `--wish "less time lost on failing builds"` says what you're after. Your own projects on the shelf help most.

### Real problems

    repolen problems                    # what people asked for in public and didn't get
    repolen problems subtitles          # about one topic
    repolen problems --raw              # only the questions, without Claude

An idea is a guess about people. This starts with somebody who already asked. **Find real problems** on the Build page does the
same as the command:

1. It reads questions from three places: Software Recommendations (a site where people ask for a program), Hacker News, and
   a board on GitHub where people describe programs they'd like. GitHub's own search is only used with a topic, because
   without one it mostly finds bug reports.
2. ReapoLens sorts them: recent, clearly described, unanswered, and something a small program can do with text and data. One
   question a person, and those it showed Claude before come last.
3. Claude reads the first 30 and picks up to six that can be built here. It has to back every need with words from the
   question. ReapoLens looks for those words, and **a need nobody wrote is dropped**.
4. Each card says who asked, when, where and why, what they need, what can't be done here, and links to the question.
5. **Build it** first looks whether it exists already (see below). If building makes sense, it builds it from your parts. Then a Claude that hasn't seen the build writes tests from the person's own
   words, and the card shows a mark for each need: met, not met, or not tested.

It runs only when you press it, on your Claude plan. Without a topic nothing about you is sent to those sites; with one, only its
words are. Claude gets the questions without the names of who asked, and the names and descriptions of your public parts.
Nothing is posted and nobody is contacted: whether it helps, only the person who asked can say.

### Does it exist already?

    repolen research https://github.com/open-source-ideas/ideas/issues/414
    repolen research "count sheep in a photo"

Nothing is built before this was looked up. ReapoLens reads the whole discussion with its comments and links, searches GitHub, npm, crates.io,
Hacker News, Stack Overflow and OpenAlex, and reads what the closest five projects can really do. For each need it shows yes, partly or no, with
the words and the page they're from. In the app, Claude (on your plan) is asked first which programs it knows that do this, those get looked up and read as well, and then it goes over the same pages as a second reader.

It ends with one decision. **"Use what exists" is a good one**: it saves you the work. "Build it" needs a gap that both readers saw, somebody it's for,
a plan, a measure, and research from the last two weeks without holes: every search answered, every comment read, every program that was named looked up. Projects that sound like it and weren't read are only a warning, with their names. Often the answer is "can't tell yet", and then nothing is built by itself.

- **Build it anyway** goes past the answer. It counts for that idea and three hours, and the card says "Experiment, not validated".
- Repairs ask the same question first. On the command line it's `repolen hard <idea> --fix --anyway`.
- Ideas made from your own projects are never looked up, because their words would go out. Only "Build it anyway" builds those.
- A repo is public only when GitHub says so. Private names never go into a search.
- What you build yourself or ask for in the chat isn't checked.

### Ways to think

**Think**, on the Shelf, shows seven known ways to get to an idea: first principles, SCAMPER with its seven moves, sideways
(lateral thinking), against the rule, both at once, fill the grid, and like nature. Each goes in three steps, once with something
from everyday life and once with a part of yours, and a click moves both on. What's said about your part is only what is known: what
goes in and comes out, what it needs, and the links found by running it. Everything else is a question, and nobody has answered
it. No AI is asked, until you press **Think it through**. In the terminal: `repolen think`, `repolen think reverse --with <part>`.

An earlier version let the computer combine parts by these rules and present the result as ideas. Most were nonsense, so that was
thrown out.

## 5. Build

Copies the parts into a new folder:

    parts/<project>/      the code, unchanged, with everything it needs and its license
    src/main.ts           a first draft that connects them, with a note where you have to decide something
    NOTICE.md             where every file came from
    check.mjs             tries every part, your code in src/ and your tests in tests/

Index files are cut down to what came along. Python projects get `main.py` and `check.py`. Rust, Rattle, Go, Java, C++, C and Blood parts
are copied with their licenses, but there is no draft and no check for them yet.

`--prove` runs the check. That runs the project's code, so it happens in a sandbox: no network, nothing written, no other
program started, and nothing in your home folder readable but the project. It works on macOS only. A part that needs
outside packages can't load until you install them, and the check says which ones.

**Loading isn't working.** A fresh build is a draft: its parts load, and the rest still has to be written. ReapoLens only
says a project works when nothing in it fails, nothing says `todo` any more, and its tests pass and use the project's own
code. In the Mac app, the chat's agent can take it that far. And tests only prove what they ask: a page can pass them all
and still look wrong.

### Building with bricks

The other way to build is with **bricks**. A brick is one function or class from a part, one of fifteen plain ones (a web
page, a file, sort, fill in a text and so on), or a few lines written for this build. The first brick gives something,
the next one takes it, and so on. Each connector has a shape, and only what fits is offered.

    repolen run build.json              # in the sandbox: no network, nothing on your Mac readable
    repolen run build.json --online     # the same, with the network open
    repolen run build.json --packages   # first get the npm or pip packages its parts need
    repolen run build.json --with notes.txt   # hand it the text it wants pasted
    repolen run build.json --out my-project

- **You see what came out of every brick,** or which one broke and why. What really came out also teaches ReapoLens the
  shape of that connector, so the next build fits better.
- **A list can go in one by one.** If a brick takes one thing and gets a list, it runs for each item.
- **It is ordinary code.** A build is one readable file, `src/flow.js` or `wiring/flow.py`, with one line per brick. `--out` or
  **Make it a project** gives you that file with the parts and their licenses. It doesn't need ReapoLens to run.
- **It never goes online by itself.** An offline run can't. With the network open it still can't read your files, apart
  from a file you named yourself.
- Packages come from npm or PyPI, inside the sandbox, and their install scripts don't run.
- A build that only waits for a text has **Paste and run** in the app: it takes the text from the clipboard, straight into the
  sandbox. What you paste is written to no file, and **Copy it** puts the result back on the clipboard.
- What runs ends with ReapoLens. Stop it, quit ReapoLens or have it crash: nothing it started keeps running.

One build has up to 40 bricks in JavaScript (with TypeScript), Python, Java, Go, Rust, Rattle, C and C++, also mixed. Bricks in a second language run in a program of their own next to the build, in a sandbox like its own. C and C++ need Apple's command line tools: ReapoLens compiles the part together with one line of C++ for everything it offers, in a sandbox that may only write to the build's folder, and offers what can be called: what gave something back in `try` comes first, and what only wanted better input than made-up numbers is there too. Memory errors end with a message instead of a wrong answer. A function that leans on code the part didn't bring says which code when it's called. A function that wants another C function as an argument can't be called, because a build has none to give. Java and Go are compiled the same way, with the JDK and the Go that are on this Mac. Go's generic functions work with any value, text, numbers and whole numbers; ReapoLens picks what fits. When a Java or Go function changes its input instead of giving something back, that's what comes out. **Rust becomes WebAssembly**, with the Rust that's on this Mac: a brick in it has no files, no network, no other programs and no clock to reach for, whatever its code says. A function that needs one of those says so when it's called. ReapoLens compiles the whole crate as it is, with the switches that are on by themselves, and writes a line for everything it offers; what Rust doesn't take is left out. Rattle runs the same way, without its proofs. A build with Java, Go, Rust, C or C++ in it can't be kept as a project yet. Plain data goes between them; a class or an open connection stays with the bricks of its language. Parts that need a web page,
or that only run in Bun or Deno, can be laid out but not run.

### Plugins: builds that others use

A build that says what it's given is a plugin: a tool for your coding agent, a command for you, and a brick for other plugins.
Agents make them with [`make_plugin`](../mcp/README.md#plugins-tools-an-agent-makes-itself), and you can, too:

```sh
repolen plugin loud.json              # make one: {"name", "about", "part", "use", "example"} or with "takes" and "bricks"
repolen plugins                       # what's there
repolen plugin loud text="it works"   # run it
repolen plugin loud --show            # how it's made; also --undo and --remove
```

They only work on what they're handed. Bricks that start by themselves, read a file, show a page or go on the internet don't fit in one.

### Making a brick of a part builds can't run

**Make it a brick**, next to a part on the Shelf that builds can't run, has your own Claude Code write that one piece again in
JavaScript, or in Python when the build you're working on is in Python. You can also ask for it in the chat.

- **ReapoLens decides, not Claude.** The brick comes with at least three checks: what goes in and what has to come out.
  ReapoLens puts only the inputs into it, twice, in the offline sandbox, and compares the answers itself. One wrong answer, an answer
  that changes the second time, a changed input or a run that never ends, and nothing is kept. Claude then gets to
  hear what came out, up to 8 times in 12 minutes.
- **The original can't be run,** so the checks are what counts. Where the original has tests, Claude takes examples from
  them, and ReapoLens makes sure that the lines it quotes are really in there. Whether they were read right, nobody checks but
  you. The Shelf says how many of the checks are from those tests and how many Claude wrote.
- **What it's good for:** one small job that turns data into data, such as a filter, a parser or a bit of maths. Screens, drivers and
  whole systems can't be bricks, and Claude is told to say so instead of faking one. Parts with more than 700 lines or
  without a license don't get the button.
- **What it leaves out** stands with the brick. State that the original keeps between calls goes in as a list instead.
- **The license comes along.** It's in the brick, in every build and project that uses it, and in builds you share. Some, such as
  the GPL, also ask you to put what you make with it under the same license; ReapoLens says so.
- Bricks are kept in `bricks` next to the shelf, so taking the repo apart again doesn't lose them. Each press is one part, on
  your Claude plan, and none starts by itself.

### Sharing a build

**Share** on the Build page, or `repolen share build.json`, writes a build into one small `.repolen` file in
`~/ReapoLens Projects/Shared builds`. ReapoLens sends it nowhere: you pass it on yourself. Whoever gets it picks **Open a shared build**, presses
**Get the parts**, and has the same bricks. In the terminal that's `repolen run news.repolen --parts`. A C, C++, Java, Go or Rust part is compiled there on the first run, and whether it runs on that Mac shows then.

- **What's in it:** the bricks, how they're plugged, what you typed into them, the code of the build's own pieces, and which version of which repo each
  part is from. The parts themselves aren't copied in.
- **What's left out:** the files you picked, whether your Wi-Fi may see the page, folders on your Mac, and anything that
  looks like a key or password. ReapoLens says what it left out. It can't know everything that's private, so read through what you
  typed before you send it. A build with a key in its own code, or with a part from a folder on your Mac, isn't shared until you change that.
- **Opening one runs nothing.** Getting the parts is one click and running it is another. A stranger's build runs in the
  same sandbox as yours, but read its own code before you run it online.

### Builds that stay on

A build runs once, unless one of these bricks is in it. Then it stays on, and goes through again each time:

| Brick | Goes off when |
|---|---|
| **Coding agents** | a Claude Code session on this Mac starts working, waits for you, or finishes |
| **Every so often** | so many minutes have passed (15, unless you say otherwise) |
| **File changes** | the file you named is saved |
| **Web request** | a program opens the build's address. What the last brick gives is the answer |

**Screen** shows what it gets on a page that keeps itself up to date.

In the app, press **Start** (**Start online** if it goes on the internet), then **Open the page**. `repolen run` does the
same in the terminal until you press Ctrl-C.

- **Nothing starts by itself,** also not the next time you open ReapoLens. A build stops when you press **Stop**, change it,
  or close the app. Up to four can be on at once.
- **The desk light** is the ready-made one: Coding agents, then Screen. Amber means someone is waiting for you, and since
  when. It sees Claude Code only, not other agents, and needs no hook: Claude Code keeps a small status file for each session in
  `~/.claude/sessions`. The build can read those, and nothing else of yours.
- **The page is only on this Mac,** unless you set **on my Wi-Fi** to yes on the Screen brick. Then the app also shows an
  address with a secret code in it, for a phone or tablet on the same network. The page isn't encrypted, so use it at home
  and not on public Wi-Fi. The Mac's firewall can refuse visitors: on the Mac this
  was tested on, a JavaScript build could be reached and a Python one couldn't.
- A round that breaks says why, and the next one gets its chance.

## 6. Shop

`repolen shop` writes your shelf as one page, `~/.repolen/shop.html`, and opens it (`--no-open` doesn't). Search and
filter parts, put them on the bench, flip through ideas, and copy the command that builds the project. It works
without a network and can't make connections.

## 7. Rising: find them before they trend

`repolen rising` looks for projects that are taking off but aren't on GitHub's trending page yet.

    repolen rising                       what's climbing right now, and why it's on the list
    repolen rising --take 3              take the best three apart and put their parts on your shelf
    repolen rising --language rust --show 20

It runs only when you ask. Each time it:

1. collects names: new projects from GitHub's search, links posted on Hacker News, and stars in the last few hours of
   GitHub's public events ([GH Archive](https://www.gharchive.org)). The last one also finds old projects that wake up.
   These days that archive holds only a small sample of the stars, so ReapoLens uses it for names, never for counts.
2. leaves out forks, archived projects, link lists, spam, fake repos and everything that's on the trending page already.
3. reads GitHub's star history of the most promising ones, and the last hours of the best of those.
4. leaves out bought stars: many accounts made in the last three weeks, or a row of stars and nobody who forks, asks or
   pushes anything. So are hundreds of stars on one day for a repo that sat there for weeks and never got an issue. Rushes
   that are over go too.

"Still small" means no day with a hundred stars yet. Those are the ones to look at first. `~/.repolen/rising.json`
remembers star counts (no names of people), so the next run also knows what a project gained since you last looked.

**Rising stars** is the slower list: projects between a week and a year old that gained many stars in four weeks while
somebody kept working on them, at most three in four of those stars on one day. The best twelve are shown. It needs a GitHub
login.

    repolen underrated                   small projects that many people use and few have starred
    repolen underrated --language rust --show 30

**Underrated** counts people. Somebody who isn't on the team and still reports a problem or sends code is a real user, and
so is a download. Each look searches a dozen stretches of time for projects with 20 to 800 stars that were worked on this
month, and asks GitHub about the 120 liveliest: how many strangers got involved in the last three months ("lately" on the page), and how often
the latest releases were downloaded. Companies with more than 40 projects, lists, lessons and copied scripts are left out,
and add-ons for games get one place in six. The next look goes through other months, so it finds others. Without a GitHub login
it can only guess from forks and open issues, and says so.

    repolen devs                         GitHub's trending developers (--since weekly, --language rust)
    repolen person sindresorhus          somebody's year, repos and latest stars
    repolen habits sharkdp/bat           what a project does well, and in which file (--text: as a list for an AI)

### What people suddenly build

`repolen trends`, and the row on top of **Rising**, name what far more new repos are about than three months ago. It reads about 900
repos from the last three weeks and 900 that were as young three months earlier, and counts their topics and the words of their
descriptions. A theme needs at least six different owners, twice the share it had before, and a difference that chance rarely makes.
No AI is asked. A click shows the repos behind it, and **What's still missing?** has your AI read a few of them.

On 2026-12-28 it named Skydive (27 new repos, none before), Blood (17, 2), WebAssembly (14, 2), Rattle (9, 0), WebGPU (16, 4),
Blender (24, 9), formal verification (10, 1), GTA VI (7, 0) and Ollama (16, 5).

How often is it wrong? Splitting the older repos in two halves at random, where nothing can be new, it still named 7 themes in 12
tries. So about one in fifteen on the page is chance. It says what people build, not whether anybody uses it.

### Fakes

On the same day, 426 of the 600 most starred repos from the last two weeks were fakes: "Synthogy Ivory 3" or "Autodesk Mudbox 2026"
with about 640 bought stars each, made to be found by people who look for a paid program. ReapoLens leaves out a young repo when three
or more of its topics are its own name with "download", "course", "portable" or a year added. It does so in Rising, in trends and in the search. Of 2,098
other repos it left out one, and that was a fake CCleaner. Fakes that look different still get through.

### How good are Rising stars and Underrated?

Rising stars was tested on the past. From 3,000 projects drawn at random, those with 30 to 1,000 stars on 27 September 2026
were judged by what could be seen that day, then followed for 90 days. Of all 2,411, 2.2% doubled and gained at least 100
stars. Of those the rule picked, 27% did (17% to 35% when the days are mixed 300 times). So about one in four, and three in
four don't. With the projects split into two halves it was 30% and 20%, so expect the lower end. Having many stars predicts
nothing. The real list draws from projects somebody noticed already and leaves out bought stars, which the test didn't, so it
may do better or worse.

Underrated can't be tested like that, because "better than its stars" isn't a number. One check that is: of 120 projects in
one look, the 40 picked only by how many strangers write in had 17 downloads per star in the middle, against 1.8 for
projects drawn at random (counting those with files to download, 19 and 40). It says that people use them, not that
the code is good. For that, take one apart.

### How good is Rising?

The order comes from a test on GitHub's star data from May to September 2025: stand at a moment in the past, look only
at what was visible then, pick ten small projects, and see what happened in the next two days.

| How the ten were picked | got 100+ stars in a day | got 200+ |
|---|---|---|
| At random | about 2 in 100 | under 1 in 100 |
| Most stars in the last 24 hours | 29 in 100 | 11 in 100 |
| Last three hours count eight times, plus the last 24 (used here) | 44 in 100 | 12 in 100 |
| The same rule on four dates it wasn't chosen on | 38 in 100 | 10 in 100 |

The feed of repo.ing, an older project, was put to the same test on the same twelve moments. Its score (stars, forks,
commits, contributors, releases, Hacker News) got 8 in 100 of its top ten right, and 12 in 100 on the four dates kept
apart; its points for GitHub's trending page couldn't be replayed. Adding its signs to the rule used here didn't help
either. What it did better was saying why a project is listed, so every row now shows a fresh release, people at work
and Hacker News points. They explain the pick; they don't change the order.

So about four in ten have a big day soon, and most never blow up. Things that sounded clever didn't help: people who
found earlier hits early, how fast growth speeds up, the owner's record. The test saw every star on GitHub. The live
command sees fewer projects, and the check for bought stars is newer than the test, so expect somewhat different results.

Which projects get a closer look matters as much as the order. Two things went wrong at first (24 December 2026):

- Picking the ones with the most stars per day hardly met a small one, because those had their big day behind them.
  Now it asks for few stars, made in the last days, touched just now.
- That afternoon hundreds of fake repos named after audio plugins and AI tools appeared, each with some 150 stars from
  new accounts. They took 58 of the 60 best places. None had a fork, so new projects now need two of them. With that, 22
  of the first 25 places went to small projects that were really climbing. A project nobody has forked yet is missed,
  unless Hacker News or the public events bring it in.

Without `GITHUB_TOKEN`, GitHub allows 60 requests an hour. That is one run of some 40 closer looks; a second one within the
hour has to wait, and says for how long. With a token a run takes 300 closer looks.

## 8. The daily round

`repolen daily` takes 3 trending projects, 3 rising ones and the next 2 from the all-time top list apart, inspects them
and puts their parts on your shelf. Ideas then have fresh material. It runs when you type it, not by itself.

    repolen daily --trending 10 --rising 5 --top 0 --language rust --since weekly

- Lists of links, projects without code it can read and downloads over 120 MB are left out, and it moves on to the next.
- The top list covers languages the workshop reads. Each round continues where the last one stopped.
- It keeps up to 40 parts per project. A find leaves the shelf after 30 days (`--keep 60` for longer). What you took apart
  yourself never leaves, so `repolen teardown <repo>` is how you keep a find.
- The latest round is in `~/.repolen/today.txt`. `daily.json` next to it remembers what came by.
- Without `GITHUB_TOKEN`, GitHub's 60 requests an hour are enough for one round of eight.
- If you ever want it every day: `repolen daily --schedule 9:00` (Mac), and `repolen daily --stop` to end it. That adds
  one file, `~/Library/LaunchAgents/com.repolen.daily.plist`, and nothing else turns it on. A scheduled round runs without
  your token, because ReapoLens won't write it into a file.

## The Mac app

`./dev.sh app` makes `ReapoLens.app`: the same workshop in a window, on the same shelf. It has four pages: **Chat**,
**Discover** (Trending and Rising), **Shelf** (say what you need, or take something from your repos) and **Build**.

Underrated, Swipe, Forecasts, All parts, the details of parts, Map, Basics, Think, the ideas on Build and the numbers next to the
pages are put away, so that there's less to look at. They work as described here once you ask for them in the chat: "bring the map back". "Put the map away" hides it again.

- **Chat** is the first page. Send a repo, or ask for anything in the shop, and an agent does it with ReapoLens's own
  tools: search GitHub, read its trending list, read a repo's README and code, take apart, search the shelf, read a part's
  code, read a map, find bricks that fit, make and run a build, build and finish a project, look for rising repos, inspect.
  The window goes along: parts show up as cards, and what it builds is on your Build page.
- **An answer is a job sheet:** a headline, up to five short rows, the parts it names drawn as pieces, and up to four
  buttons for what to do next. A button sends its words right away and leaves what you were typing alone. Long rows show
  their start, with **More** for the rest. Under **steps** is everything the agent did. Only the last two jobs stay open;
  click an older one to see it again.
- **The app changes when you ask for it.** Say in the chat *make it look like a rainy night*, or *put a widget on my board that shows
  what languages rising repos are written in*. Colors, widgets, your own buttons on the first page, the words above them, and pages you
  don't need: it's there at once, and **Undo** takes it back. Claude Code can do the same from outside, with
  [`change_app`](../mcp/README.md#changing-the-app-itself).
- **Board** is there once you have a widget. Each shows what a [plugin](#plugins-builds-that-others-use) gives, from what you type into it
  or from what the app already knows. It's worked out when you open the page, type, or press its arrow, and never asks the network.
- **Ask hundreds of projects at once**, with a TypeSafe key: *what video downloaders are out there, and what do people wish for?* The table on
  your Board has a column for each question. Click one, or several, to keep only the projects that say yes to all; click a project for
  its README, or a wish for its issue. Its arrow asks everything again, for a few cents; nothing else does. How it works and what a yes
  is worth is in [the MCP server's README](../mcp/README.md#asking-hundreds-of-projects-at-once).
- **Discover** has four lists: **Trending** (GitHub's own page, for today, this week or this month, and by language),
  **Rising** and **Underrated** (section 7), and the results of the search at the top. The search takes plain words, `owner/repo` or an
  address, and sorts by best match, most stars, new, or hidden gems: 15 to 800 stars, and worked on in the last two months. Click a
  repo for its README.
- **Underrated** looks by itself when you go there and its list is over a day old. **Rising** does after six hours, if GitHub is
  connected. The arrow gets a fresh list. Nothing looks while you're elsewhere.
- **Developers**, a switch on Trending, shows GitHub's trending developers instead of the repos. Click one for their page.
- **Best practices**, next to the README of every repo, says what the project does well, why that helps, and in which file
  to see it. No AI is asked: it reads the list of files and up to nine settings files, so it finds habits (tested changes, locked
  versions, decisions written down) and not good code. **Copy as a to-do for your AI** hands the list to the AI of your choice.
- **Swipe** (new, still an experiment) shows one repo at a time as a big card, with the picture from its README. It mixes
  what trends with rising and underrated repos, and says on the card which it is and why. Pull it to
  the right to keep it, to the left to never see it again, and go down for the next one: with the mouse, two fingers or the
  arrow keys. What you keep waits under **Kept**, in `~/.repolen/kept.json` on this Mac. The star button gives the repo a star
  on GitHub, and **Star what I keep** does that for everything you keep. That's off until you turn it on, because stars are public.
- **A mark on each repo** says what its code is good for before you take it apart: *fits builds* for JavaScript, TypeScript
  and Python, *some fits builds* for Java, Go, Rust, Rattle, C and C++, *not for builds* for the other languages you can take apart and read (section 1), and *can't read it* for the rest.
  It goes by the main language, so it's a first guess. Click the repo and it says what else is in there: TensorFlow is mostly
  C++, but a quarter of it is Python that builds can use. On your shelf the mark is the number of parts that ran.
- **Add to chat** picks a repo, up to six. Then choose a question (the rundown, what to take, what to learn, where
  it's going, more like it, or compare them) or write your own. Picking sends nothing; asking does. The agent gets
  the names and descriptions, and reads the repos itself.
- **Your GitHub**, above Settings, is your own page: your year as drips of blood (one a week, longer for more work), your
  repos, your stars, and **From people you follow**: what they starred in the last 60 days, most shared first. Anybody else has
  the same page: click a repo's owner, or type a name into **Find somebody**. It shows public repos only. Without a GitHub login
  you see others' repos and stars, but not their year.
- **Forecasts**, beside Rising, keeps what was predicted about where repos are going, and how much of it came true. See below.
- Trending costs none of GitHub's 60 requests an hour. Searching has its own limit of 10 a minute without a token. The
  last trending list, and the owners' pictures, are kept next to the shelf.
- The chat runs on your own Claude Code and counts toward your plan. It gets those tools and nothing else: it can't
  browse other websites or run anything outside the sandbox. It opens a folder on this Mac only if you wrote its whole path in
  that chat.
- **Building.** Say what you want in the chat or on the Build page, and the agent lays the bricks and tries them. It can't
  go online with a build, get packages, or open a file on your Mac that you didn't name: those are your buttons. Only you can start a build that stays on.
- **Make it a brick** on the Shelf writes a part that builds can't run again in JavaScript or Python. Section 5 says how it's checked.
- **What can I make?** on the Build page asks for up to three ideas made of parts on your shelf that already ran. What's
  in the field above it gives them a direction. The agent gets a list of those parts and has to start from somebody's
  real problem. First ReapoLens goes through thousands of combinations by itself, then Claude proposes ideas with your whole
  shelf in view, critics put them in order, and the best get reworked and built. ReapoLens runs each build in the offline
  sandbox, and one counts as built only when every brick did something. The card shows what goes in, what came out, and what
  is still missing when only the core works. An idea that was picked but not built stays as "Just an idea", with a **Build it**
  button. **Test it hard** has another Claude write 20 tests from the promise alone, without seeing the build; **Repair it**
  fixes what fell and checks the repair on 20 new ones. **Who has this?** looks on GitHub for people with that problem. Bricks that go online, open a file or wait for something get example data
  for that, and the card says so: it's not a run on the real thing. **Use it** makes the idea a build of yours. Each press is
  one round of up to 12 tries and 15 minutes, on your Claude plan. Parts that need packages are left out. Ideas are kept in
  `made` next to the shelf; the repos fetched for a round are thrown away when it ends.
- **Finishing a project.** For things bricks can't do, ask for a project. The agent
  writes the missing code and its tests, tries them in the sandbox, and fixes what breaks, up to 12 failed tries per
  answer. ReapoLens decides whether it works, not the agent. It writes only in projects ReapoLens made, in that chat or named by you, and
  only their own code: `src/`, `tests/`, `main.py`, `index.html` and the README. The parts, the packages and the check stay
  as they are. If you changed a file yourself, it has to read yours first, and your version is kept in `.repolen/yours`.
- It finishes JavaScript, TypeScript and Python. The sandbox has no web page, so how a page looks is for you to check.
  Parts that need outside packages can only be tried after you ran `npm install` in the project's folder.
- Chats are kept in `chats` next to the shelf, as plain files on this Mac. **Stop** ends an answer, and so does closing
  the app. What you write, and the code the agent reads, goes to Anthropic, as in Claude Code.
- A part is drawn as a piece with its plugs. The shape and color say what goes through: a circle for text, a square for
  data, a triangle for numbers. An open plug takes something in, a filled one gives something out.
- **On the Build page,** click a brick or a plug to change it, and the right side shows what fits there. **Run** tries
  the whole build, and each brick shows what came out. Builds are kept in `builds` next to the shelf.
- **On the map,** click an assembly to see what it gives and gets, and **Look inside** for its pieces.
- Big repos are often big because of models, videos or data. When a download passes 24 MB, ReapoLens asks GitHub for the list of files (one request)
  and fetches only the code. Over 1,500 code files it takes the whole repo instead, up to 200 MB. When that's too big as well,
  it fetches up to 6,000 code files one by one, which takes a minute or so. If there are more, it leaves out the tests first,
  then the languages that are only for reading, and the C++ and C last.
- **Take apart** downloads a public repo and inspects it. **Look** under Rising uses about 40 of the 60 requests an hour GitHub allows
  without a token, which leaves enough to inspect three repos after it. So expect one look an hour.
- **Make it a project** puts the new project in `~/ReapoLens Projects`. It never overwrites a folder. The sandbox check runs when
  you click **Test it**, or while the agent finishes a project you asked for.

| Variable | Does |
| --- | --- |
| `REPOLEN_HOME` | Where the shelf lives |
| `REPOLEN_PROJECTS` | Where new projects go |
| `REPOLEN_CLAUDE` | Which `claude` to use, if it isn't found by itself |

### Put it in my project

A piece of JavaScript, TypeScript or Python has the button **Put it in my project**, and so has a part on the shelf. You pick
the folder (or it goes to the project you picked on the Shelf), and the AI of the app does the rest. You can also say it: "put `owner/repo#part` into /Users/me/my-app".

1. ReapoLens copies your project next to its shelf, without `.git`, `.env` files, keys and databases. On a Mac's disk the copy
   takes no room. The project's own tests run there once, so that it's known what failed before.
2. The part goes into `vendor` (or `src/vendor`), with its license and where it's from in `NOTICE.md`. Where a project has no
   TypeScript, a TypeScript part is turned into plain JavaScript.
3. The AI looks for the place that gets something from it, connects it, and writes a test that goes through your code.
4. It counts as working only when the new test passes, the same test fails with the part taken away, TypeScript has no new
   errors, and every test that passed before still passes. A test that fails is run twice, because some fail now and then.
5. Only then the changed files go into your project. If you changed one of them in the meantime, nothing goes in.

**Undo** under the answer puts everything back. Files you changed since stay as you left them, and it tells you which.

If it doesn't work, or no place for it makes sense, your project stays as it was and you're told why. ReapoLens installs no
packages and changes no `package.json`, lock files, settings or scripts; when a part needs a package, you get the line to run.

### Where is it going?

On the Shelf, choose **Where's it going?** under the search box and type a repo, a link or only an idea, like "voice agents". Typing
`sktpg voice agents` does the same, on Discover too, and results of a search there have the button as well. For an idea it looks at two or three
repos on GitHub that show where it's heading; it can't read the news.

**Where's it going?** asks the agent what a repo is becoming, whether it's real or hype, what could kill it and what to do
now. The way of thinking comes from the SKTPG skill ("skate where the puck is going"): look for motion, not attention;
ask who is forced to move; ask what they get stuck on next.

- **It starts from evidence.** GitHub's star history, releases, contributors and the last hundred commits on the main
  branch. Commits by bots don't count, and neither do pushes to other branches. That costs 5 of GitHub's 60 requests an
  hour, and nothing more for the next hour.
- **It starts from what usually happens.** Before it predicts anything, it's told how repos like this one did. For a
  day-old repo with 97 stars: "going by 1,938 repos that were as young, small and fast, there's an even chance of 138 stars
  after 30 days".
- **It has to commit itself.** A forecast is one to five predictions about things GitHub counts (stars, code on the main branch, a
  release), each with a day and a chance. If a chance is far from what usually happens, it has to say why.
- **ReapoLens settles them, not the agent.** Press **Check them** and ReapoLens asks GitHub. It never checks by itself.
  The page then shows how many came true, how many Claude expected, and how many you'd have got right by just betting on
  what usually happens. If Claude doesn't beat that last number, its forecasts add nothing.
- **What gets stuck next** is the useful part: a problem people will have if the repo works out. **Build for this** puts it
  in the message box. The latest of them also go to the agent when you ask for ideas.
- Forecasts are plain files in `forecasts` next to the shelf. Removing one moves it to `forecasts/removed`.

**How the odds were counted.** From GitHub's public events (GH Archive): every repo that got 10 stars or more in the 30
days before five dates between May 2023 and May 2024, and what became of it in the year after. Repos with hardly any
people behind their stars were left out, because those stars are mostly bought. That leaves 231,164 cases, sorted by age,
size and whether the stars were speeding up.

**How good they are.** Counted without the last of the five dates and then tried on it (47,905 repos):

| It said | 20% | 35% | 58% | 84% | 95% |
| --- | --- | --- | --- | --- | --- |
| It happened (stars, after 30 days) | 20% | 36% | 57% | 84% | 97% |

After a year it's a little too hopeful: 15% was 12%, and 35% was 31%. "Still worked on" was within 8 points, and mostly
within 3. A small check on 178 cases from summer 2026 mostly agreed, but unlikely things happened more often there than
the odds said. The odds know nothing about what a project is. That's the agent's part, and only the scoreboard can tell
whether it's any good at it.

## What it can't do

- It reads code with small scanners of its own, not with each language's compiler. Unusual code can fool it.
- JavaScript without types says little about its plugs. Those show as `unknown`, or with a `?` when guessed from a name.
- "Looks like it" is a guess from words. It can be wrong.
- Files over 1.5 MB are skipped, and so are generated and packed ones. A project shows its 400 most useful parts for builds, 400 in Rust, Rattle, Go, C++, C and Blood, and 400 in all other languages.
- Forecasts are only about stars, code and releases. Whether people really use something, GitHub doesn't count.
- A brick made of a part in another language passed its checks. That isn't proof that it does all the original does.
- Two plugs of the same shape can still mean different things. A run shows whether they fit, not whether the answer is right.
- It isn't in the Chrome extension yet.
