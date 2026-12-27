# Blood issues met along the way

Compiler and library problems in Blood that shaped this code, each with a small program that shows it. Found in 0.0.20, and still there in
0.0.22 (checked 2026-12-24).

## `std.io.StdinLineReader` never gets past a line that is too long

With a size limit, `next_line` fails with `TooLong` and leaves the line in its buffer, so every later call
fails the same way. A server that reads one message per line can't skip the bad one and go on.

```blood
namespace repro

pub fn main() -> u8 needs { std.sys.Host } {
    let input = std.io.StdinLineReader.new(std.io.Options.bounded(8))
    for _ in 0..4u64 {
        let line: Option<str> = input.next_line() catch {
            std.io.TooLong { .. } => {
                std.sys.Stdio.eprintln("too long")
                continue
            },
            _ => return 1,
        }
        std.sys.Stdio.eprintln(line ?? "end")
    }
    0
}
```

    $ printf 'a line that is too long\nok\n' | ./repro
    too long
    too long
    too long
    too long

Expected: `too long`, `ok`, `end`, `end`.

What ReapoLens does instead: `Lines` in `cli/mcp_server.blood` reads standard input itself and drops the rest of
a message over 16 MB. Covered by "survives absurd input" in `mcp/tests/server.test.js`.

## `caps: []` doesn't restrict a workspace member

`blood guide packages` says that for a workspace dependency "your `caps` and its `Dep.caps` must both cover what it
declares and passes on". Both can be empty and the dependency still gets the clock and the environment.

```blood
// workspace.blood
Workspace { members: ["lib", "app"] }

// lib/package.blood
Package {
    name: "lib"
    caps: []
}

// lib/lib.blood
namespace lib

pub fn when() -> i64 needs { std.sys.Clock } { std.time.wall_ns() }

// app/package.blood
Package {
    name: "app"
    entry: "app.main"
    deps: [
        Dep { name: "lib", source: .Path { path: "../lib" }, caps: [] }
    ]
}

// app/main.blood
namespace app

pub fn main() -> u8 needs { std.sys.Host } {
    std.sys.Stdio.eprintln("${lib.when() > 0}")
    0
}
```

    $ blood check
    ok: check
    $ blood build app.main -o ./demo && ./demo
    true

Expected: a refusal, because `lib` declares `std.sys.Clock` and may use nothing.

What ReapoLens does instead: it relies on the rule that does hold, that a function without `needs` can't use a
service. No function in `core/` has one, and `./dev.sh check` fails if that changes.
