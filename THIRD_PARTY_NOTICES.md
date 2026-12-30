# Third-Party Notices and Upstream Attributions

ReapoLens's invention workshop incorporates mechanisms, validation discipline, and
research strategies studied from the following open-source repositories. All
upstream projects are MIT-licensed; their commit hashes and license notices are
recorded below.

## 1. seihon (`MaryCache/seihon`)

- **Repository**: https://github.com/MaryCache/seihon.git
- **Upstream Commit**: `fef7c30f42d0a656a6a579685d5819f13e239cd8`
- **Mechanisms adapted**:
  - Separation of WHY / WHAT / HOW / PROOF specification boundaries and the
    "still true after delivery?" rule for durable specifications.
  - Bilingual heading matching with canonical names, aliases, exclusions, and
    H2–H6 scoping.
  - Shared project glossary with bounded-context isolation, hybrid ASCII/CJK
    word-boundary matching, and non-prose masking.
  - Deterministic structural/vocabulary checks paired with qualitative rubrics
    requiring verbatim excerpts.
  - Extended in ReapoLens to validate actual cross-document ID existence/types,
    forbid required skipped checks from counting as passed, add English vague-AC
    rules, and generate only complexity-justified documents.

```text
MIT License

Copyright (c) 2026 MaryCache

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. imozuru-x (`MaryCache/imozuru-x`)

- **Repository**: https://github.com/MaryCache/imozuru-x.git
- **Upstream Commit**: `47c964dcad4cc9fd972c9a8a4d2d0f7f50c81751` (`v1.0.1`)
- **Mechanisms adapted**:
  - Seven snowball research strategies (`seed`, `origin`, `quote`, `thread`,
    `critique`, `author`, `source`) generalized across ReapoLens's public sources.
  - Zero-auth X oEmbed verification state machine (`VERIFIED`, `REPOST`,
    `HANDLE_MISMATCH`, `TEXT_MISMATCH`, `DELETED_OR_PRIVATE`, `UNREACHABLE`,
    `INVALID_URL`) with `REPOST`-before-`HANDLE_MISMATCH` isolation (`repost_of`).
  - Strict endpoint allowlisting and bidi/control-character sanitization.
  - Extended in ReapoLens to replace loose fuzzy quote verification with exact
    normalized matching, enforce numeric/unit/currency preservation, detect
    negation/polarity/qualifier inversions, check English and CJK quotation
    marks consistently, and enforce monotonic ellipsis grounding.

```text
MIT License

Copyright (c) 2026 MaryCache

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 3. last30days-skill (`mvanhorn/last30days-skill`)

- **Repository**: https://github.com/mvanhorn/last30days-skill.git
- **Upstream Commit**: `d95277f2d684b4004383158cd71772e82dfd5cdb` (`v5.1.2`)
- **Mechanisms adapted**:
  - Multi-source discovery architecture with typed source health states,
    graceful offline/degraded fallback, and strict envelope boundary for
    optional Python adapters.
  - Absolute log-reference cross-platform engagement normalization and
    mode-aware freshness decay.
  - Two-pass deduplication (canonical URL normalization + hybrid token/3-gram
    shingle Jaccard similarity) and discovery confidence floor.
  - Budgeted requests, rate-limit header handling, and offline frozen-fixture
    evaluation discipline.

```text
MIT License

Copyright (c) 2026 Matt Van Horn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 4. orca (`stablyai/orca`)

- **Repository**: https://github.com/stablyai/orca.git
- **Upstream Commit**: `4bac4a0a3134785c367e2b6d6e353560543a3f0a`
- **Code used**: `redactSecretLike` (`src/shared/crash-reporting/crash-report-redaction.ts`) and
  `redactLocalPaths` (`src/shared/connectors/slack-local-paths.ts`, `slack-local-path-patterns.ts`), without their
  types, in the *Safe to share* page and plugin (`web/safe/orca.js`).

```text
MIT License

Copyright (c) 2026 Lovecast Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
