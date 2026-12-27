# Benchmarks

ReapoLens against the RepoLens it was ported from (3.3.0, `4e8bb00`), measured on 2026-12-23 on a MacBook Air
(M3, 16 GB, Node 22.22.2, Blood 0.0.20). Both versions take turns in the same run, and each number is a median.
None of this uses the internet or a real model.

**In short:** the command line and the MCP server start almost at once and use a fraction of the memory. The
extension got slower and bigger: its pages open 7 to 30 ms later, and it takes 6 MB more memory per page.

## Whole programs

| What | JavaScript | Blood |
| --- | ---: | ---: |
| Library with 100 repos: open until its content shows | 25 ms | 36 ms |
| Library with 100 repos: memory (JavaScript and WebAssembly) | 1.6 MB | 7.7 MB |
| Analysis page: open until its content shows | 17 ms | 25 ms |
| Analysis page: memory (JavaScript and WebAssembly) | 1.7 MB | 7.6 MB |
| Settings: open until its content shows | 16 ms | 29 ms |
| Settings: memory (JavaScript and WebAssembly) | 1.3 MB | 7.5 MB |
| Library with 1000 repos: open until its content shows | 51 ms | 82 ms |
| Library with 1000 repos: memory (JavaScript and WebAssembly) | 1.8 MB | 7.9 MB |
| MCP server: start and shake hands | 82 ms | 2.0 ms |
| MCP server: list the tools | 0.1 ms | 0.2 ms |
| MCP server: refuse a bad request | 0.1 ms | 0.1 ms |
| MCP server: `scan_repo`, instant network and model | 1.5 ms | 1.9 ms |
| MCP server: memory when idle | 72.3 MB | 3.6 MB |
| MCP server: memory after 10 scans | 100.0 MB | 6.1 MB |
| Command line: start and print help | – | 1.5 ms |
| Command line: judge the 31 saved evaluation repos | – | 9.1 ms |
| Extension, zipped the same way | 0.4 MB | 1.5 MB |
| Blood core (WebAssembly) | – | 2.4 MB |
| `repolen`: command line and MCP server in one file | – | 2.9 MB |
| npm packages the MCP server needs, besides Node | 27.8 MB | 0.0 MB |

"Zipped the same way" compares both extensions with the same tool and settings. The original has no command
line, so those cells are empty.

## Single functions

Each call sends its arguments to the Blood core as JSON and gets JSON back. For small jobs that trip costs more
than the job itself, so the ratio looks bad while the time stays far below anything you can notice.

| Work | JavaScript | Blood | Blood ÷ JS |
| --- | ---: | ---: | ---: |
| start: import and first call | 0.84 ms | 16 ms | 19.3× |
| escape one label | 0.3 µs | 1.0 µs | 3.2× |
| fit of one repo | 0.1 µs | 2.7 µs | 23.2× |
| read a scan reply | 12.9 µs | 84.4 µs | 6.5× |
| library rows, 500 repos | 24.8 µs | 2.11 ms | 84.8× |
| sort 500 rows | 27.7 µs | 1.23 ms | 44.4× |
| filter 500 rows | 67.5 µs | 2.21 ms | 32.8× |
| search 2,000 repos | 8.83 ms | 11 ms | 1.3× |
| combinations of 40 repos | 29 ms | 41 ms | 1.4× |
| blueprint scene, 40 atoms | 0.6 µs | 6.4 µs | 11.4× |
| layout, 60 nodes | 0.25 ms | 0.21 ms | 0.8× |
| canvas SVG, 60 nodes | 51.3 µs | 0.33 ms | 6.5× |
| canvas SVG, 5,000 nodes | 4.82 ms | 27 ms | 5.5× |
| Markdown report | 0.7 µs | 11.9 µs | 16.3× |
| HTML report | 8.2 µs | 54.7 µs | 6.6× |
| check a backup, 2,000 repos | 0.65 ms | 31 ms | 47.8× |

## What we did about it

- **Fewer trips.** Opening a Library of 1,000 repos made 2,023 calls into the core. It now makes 28, because the
  per-repo questions go in one call. That saved about 5 ms.
- **Building for speed instead of size** makes calls about 20% faster, but the core grows from 2.4 MB to between
  3.2 and 4.0 MB and takes 4 to 8 ms longer to start. We kept the small build.
- **What's left** is mostly reading fields out of JSON. No single function stands out in a profile.

The slowest case we know: drawing a canvas with a million parts takes 1.8 s, against 0.8 s in the original. Real
maps have a few dozen.

## Run them

    node extension/tools/bench.mjs           # single functions
    node extension/tools/bench-system.mjs    # whole programs

The second one needs `./dev.sh build`, `./mcp/tests/build.sh`, Chrome for Testing, and the original's `mcp/`
folder with its npm packages (`MCP_ORACLE`).
