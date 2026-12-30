// Two functions of stablyai/orca (MIT, Copyright (c) 2026 Lovecast Inc.), taken out with ReapoLens. The types are gone, the rest is as it was.
// https://github.com/stablyai/orca/tree/4bac4a0a3134785c367e2b6d6e353560543a3f0a: src/shared/crash-reporting/crash-report-redaction.ts,
// src/shared/connectors/slack-local-paths.ts and slack-local-path-patterns.ts. The license is in THIRD_PARTY_NOTICES.md.
const SECRET_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bglpat-[A-Za-z0-9_-]{20,}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\bxox[baprse]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]{20,}/gi
]
// Run before the assignment rule, which would take only the BEGIN line of `private_key: <key>` and leave the body.
const PRIVATE_KEY_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /-----BEGIN PGP PRIVATE KEY BLOCK-----[\s\S]*?(?:-----END PGP PRIVATE KEY BLOCK-----|$)/g
]
const CREDENTIAL_URL_PATTERN = /\b[A-Za-z0-9._%+-]+:[A-Za-z0-9._%+-]+@(?=[^/\s]+)/g
// An env-style prefix such as NOTION_ in NOTION_TOKEN, where \b alone never matches the key word.
const SECRET_KEY = String.raw`(?:[A-Za-z0-9_]+_)?(?:token|access[_-]?token|refresh[_-]?token|api[_-]?key|client[_-]?secret|secret|password|account[_-]?key|access[_-]?key|private[_-]?key)`
const SECRET_KEY_END = String.raw`(?:\\?["'])?\s*[:=]`
// An escaped quote never carries a value past the next assignment, which keeps its own redaction.
const NEXT_SECRET = String.raw`[\s,;&{]{0,8}\\?["']?\b${SECRET_KEY}${SECRET_KEY_END}`
const BEFORE_NEXT_SECRET = String.raw`(?!${NEXT_SECRET})`
const BEFORE_NEXT_QUOTED_SECRET = String.raw`(?!${NEXT_SECRET}[ \t]*")`
// Unclosed quotes cut at EOL/EOF still redact through line end without eating the newline.
const QUOTED_VALUE_END = String.raw`(?=\r|\n|$)`
const SECRET_ASSIGNMENT_PATTERN = new RegExp(
  String.raw`\b(${SECRET_KEY})${SECRET_KEY_END}\s*(?:\\"(?:${BEFORE_NEXT_SECRET}(?:\\[^"\r\n]|[^"\\\r\n]))*(?:\\"|\\?${QUOTED_VALUE_END}|(?=${NEXT_SECRET}))|"(?:${BEFORE_NEXT_QUOTED_SECRET}(?:\\.|[^"\\\r\n]))*"|"(?:${BEFORE_NEXT_SECRET}(?:\\.|[^"\\\r\n]))*(?:\\?${QUOTED_VALUE_END}|(?=${NEXT_SECRET}))|'[^'\r\n]*(?:'|${QUOTED_VALUE_END})|(?:Bearer[ \t]+)?[^&\s,;]+)`,
  'gi'
)

/** `value` with tokens, keys, credentialed URLs and `password=`-style assignments redacted, and
 *  nothing else touched. */
function redactSecretLike(value) {
  let redacted = value
  for (const pattern of PRIVATE_KEY_PATTERNS) {
    redacted = redacted.replace(pattern, '[redacted-secret]')
  }
  redacted = redacted.replace(CREDENTIAL_URL_PATTERN, '[redacted-credential]@')
  redacted = redacted.replace(
    SECRET_ASSIGNMENT_PATTERN,
    (_match, key) => `${key}=[redacted]`
)
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, '[redacted-secret]')
  }
  return redacted
}

// What Slack text redaction treats as a local path or a whole link reference.

const SEGMENT = String.raw`[^\s\\/()<>\[\]{}\x60"'|*]+`
// A root ends at a separator, the end, a non-word character, or a sentence's full stop.
const END = String.raw`(?=[\\/]|$|[^\p{L}\p{N}_.-]|\.(?![\p{L}\p{N}_-]))`
const FLAG_LOOKBEHIND = String.raw`(?<=(?:^|[\s"'\x60(\[{,;])-[A-Za-z][A-Za-z0-9_-]{0,15})`
const BARE_BOUNDARY = String.raw`(?:(?<![\w./:~$%-])|${FLAG_LOOKBEHIND})`
const FILE_SCHEME = String.raw`[fF][iI][lL][eE]:`
const LOCALHOST = String.raw`[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt]`
const FILE_ROOT = String.raw`${FILE_SCHEME}(?:\/\/(?:${LOCALHOST})?)?(?:\/(?=[A-Za-z]:))?`
const URL_SCHEME = String.raw`[A-Za-z][A-Za-z0-9+.-]{0,31}:\/\/`
const USERS = String.raw`[Uu][Ss][Ee][Rr][Ss]`
const HOME_DIR = String.raw`[Hh][Oo][Mm][Ee]`
const ROOT_DIR = String.raw`[Rr][Oo][Oo][Tt]`
const DOCS_AND_SETTINGS = String.raw`[Dd][Oo][Cc][Uu][Mm][Ee][Nn][Tt][Ss] [Aa][Nn][Dd] [Ss][Ee][Tt][Tt][Ii][Nn][Gg][Ss]`
const WSL_DISTRO = String.raw`(?:\\\\|\/\/|${FILE_SCHEME}\/\/(?:\/\/)?)[wW][sS][lL](?:\$|\.[lL][oO][cC][aA][lL][hH][oO][sS][tT])[\\/]${SEGMENT}`
const UNC_HOST = String.raw`[A-Za-z0-9][A-Za-z0-9._$-]{0,255}`
const UNC_ROOT = String.raw`(?:\\\\${UNC_HOST}\\${SEGMENT}|${FILE_SCHEME}\/\/${UNC_HOST}\/${SEGMENT}(?=\/))`
// Forward-slash UNC applies only to bare text so protocol-relative URLs in links and images stay intact.
const UNC_SLASH_BARE = String.raw`\/\/${UNC_HOST}\/${SEGMENT}(?=\/)`
const PROTOCOL_RELATIVE = String.raw`\/\/(?![wW][sS][lL](?:\$|\.[lL][oO][cC][aA][lL][hH][oO][sS][tT])[\\/])(?=[A-Za-z0-9\[])`
const TILDE_USER = String.raw`(?:(?<![\p{L}\p{N}])|${FLAG_LOOKBEHIND})~[A-Za-z_][A-Za-z0-9._-]{0,63}(?=[\\/])`
const HOME = String.raw`(?:${TILDE_USER}|~|\$HOME|\/${ROOT_DIR}|\/(?:${USERS}|${HOME_DIR})\/${SEGMENT}|\/(?:mnt|cygdrive)\/[A-Za-z]\/${USERS}\/${SEGMENT}|\/[A-Za-z]\/${USERS}\/${SEGMENT}|[A-Za-z]:[\\/](?:${USERS}|${DOCS_AND_SETTINGS})[\\/]${SEGMENT}|${WSL_DISTRO}[\\/](?:${HOME_DIR}[\\/]${SEGMENT}|${ROOT_DIR}))`
const LOCAL_ROOT = String.raw`(?:${FILE_ROOT})?(?:${HOME}|\/(?:${USERS}|${HOME_DIR}|tmp|private|opt|srv|[Vv]olumes|var\/(?:folders|tmp|www|log|lib|run))|\/(?:mnt|cygdrive)\/[A-Za-z](?=\/)|\/[A-Za-z]\/${USERS}|[A-Za-z]:(?=\\|\/(?!\/)))|${UNC_ROOT}`
// Windows folder names often hold spaces: a spaced word still belongs to the path when a separator follows it.
const WSL_PART = String.raw`[^\s,<>\[\]{}\x60"'|*]{1,4096}`
const WSL_PATH = String.raw`${WSL_DISTRO}${END}(?:[\\/]${WSL_PART}(?: {1,64}(?!${URL_SCHEME})${WSL_PART}(?=[\\/]))*)*[\\/]?`
const PATH_CHARS = String.raw`[^\s()<>\[\]{}\x60"'|*]{0,4096}`
// CommonMark-style: one level of balanced brackets in a label (with backslash escapes), parentheses in a destination.
const LABEL_ATOM = String.raw`(?:\\[^\n]|[^\\[\]\n])`
const LABEL = String.raw`(?:${LABEL_ATOM}|\[${LABEL_ATOM}{0,1000}\]){0,1000}`
const DESTINATION = String.raw`(?:[^()\n]|\([^()\n]{0,4096}\)){0,4096}`
// Whole references first; remote URL targets are skipped before looking for another reference.
const REFERENCE = new RegExp(
  [
    String.raw`(?<markdown>!?\[(?<markdownLabel>${LABEL})\]\(\s{0,4096}(?<markdownScheme>(?:(?!${FILE_SCHEME})${URL_SCHEME}|${PROTOCOL_RELATIVE})))`,
    String.raw`!\[(?<alt>${LABEL})\]\((?<image>${DESTINATION})(?<!\\)\)`,
    String.raw`\[(?<label>${LABEL})\]\((?<link>${DESTINATION})(?<!\\)\)`,
    String.raw`<(?<slack>[^<>|\n]{1,4096})(?:\|(?<slackLabel>[^<>\n]{0,1000}))?>`,
    String.raw`(?<remote>(?<![\w.+-])(?!${FILE_SCHEME})${URL_SCHEME})`,
    String.raw`(?<bare>${BARE_BOUNDARY}(?:${WSL_PATH}|(?:${LOCAL_ROOT}|${UNC_SLASH_BARE})${END}${PATH_CHARS}))`
  ].join('|'),
  'gu'
)
const STARTS_LOCAL = new RegExp(String.raw`^(?:${LOCAL_ROOT}|${WSL_DISTRO})${END}`, 'u')
const HOME_PREFIX = new RegExp(String.raw`^(?:${FILE_ROOT})?${HOME}(?=[\\/]|$)`, 'u')

// Slack readers cannot open private host paths; reduce recognized targets without file I/O.

const URL_STOP = /[\s<>"'\x60]/
const MARKDOWN_URL_STOP = /\s/
const TRAILING_PUNCTUATION = /[.,;:!?]/
const MAX_MARKDOWN_TARGET_CHARS = 4096

function stripMarkdownTitle(target) {
  const close = target.at(-1)
  const open = close === '"' ? '"' : close === "'" ? "'" : close === ')' ? '(' : null
  if (open === null || escapedAt(target, target.length - 1)) {
    return target
  }
  for (let index = target.length - 2; index >= 1; index--) {
    const char = target[index]
    if ((char === open || char === close) && !escapedAt(target, index)) {
      return char === open && MARKDOWN_URL_STOP.test(target[index - 1])
        ? target.slice(0, index).trimEnd()
        : target
    }
  }
  return target
}

function targetOf(raw) {
  const trimmed = stripMarkdownTitle(raw.trim())
  return trimmed.startsWith('<') && trimmed.endsWith('>') ? trimmed.slice(1, -1) : trimmed
}

/** A local path's file name; the home folder itself is `~`. Never empty. */
function nameOf(path) {
  const home = HOME_PREFIX.exec(path)?.[0]
  if (home !== undefined && /^[\\/]*$/.test(path.slice(home.length))) {
    return '~'
  }
  return path.split(/[\\/]+/).findLast(Boolean) ?? '~'
}

const isLocal = (target)=> STARTS_LOCAL.test(target)

function isMarkdownEscape(text, index) {
  const code = text.charCodeAt(index + 1)
  return (
    (code >= 0x21 && code <= 0x2f) ||
    (code >= 0x3a && code <= 0x40) ||
    (code >= 0x5b && code <= 0x60) ||
    (code >= 0x7b && code <= 0x7e)
)
}

function isInvalidMarkdownUriChar(char) {
  const code = char.charCodeAt(0)
  return code < 0x20 || code === 0x7f || /[<>"\x60]/.test(char)
}

// Index delimiters once so rejected titles cannot repeatedly walk overlapping suffixes.
function indexMarkdownDelimiters(text) {
  const ends = new Int32Array(text.length)
  const uriStops = new Int32Array(text.length)
  const openings = new Int32Array(Math.min(text.length, MAX_MARKDOWN_TARGET_CHARS))
  let first = 0
  let count = 0
  let singleQuote = -1
  let doubleQuote = -1
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\' && isMarkdownEscape(text, index)) {
      index++
      continue
    }
    if (MARKDOWN_URL_STOP.test(char)) {
      const start = index
      while (index < text.length && MARKDOWN_URL_STOP.test(text[index])) {
        uriStops[index++] = 1
      }
      for (let space = start; space < index; space++) {
        ends[space] = index + 1
      }
      index--
      continue
    }
    if (isInvalidMarkdownUriChar(char)) {
      uriStops[index] = 1
    }
    if (char === '(') {
      if (count === openings.length) {
        first = (first + 1) % openings.length
        count--
      }
      openings[(first + count) % openings.length] = index
      count++
    } else if (char === ')' && count > 0) {
      count--
      const opening = openings[(first + count) % openings.length]
      if (index - opening < MAX_MARKDOWN_TARGET_CHARS) {
        ends[opening] = index + 1
      }
    } else if (char === "'") {
      if (singleQuote >= 0) {
        ends[singleQuote] = index + 1
      }
      singleQuote = index
    } else if (char === '"') {
      if (doubleQuote >= 0) {
        ends[doubleQuote] = index + 1
      }
      doubleQuote = index
    }
  }
  let nextStop = text.length
  for (let index = text.length - 1; index >= 0; index--) {
    if (uriStops[index] === 1) {
      nextStop = index
    }
    uriStops[index] = nextStop
  }
  return { ends, uriStops }
}

function afterMarkdownSpace(text, index, delimiters) {
  return MARKDOWN_URL_STOP.test(text[index] ?? '') ? delimiters.ends[index] - 1 : index
}

function markdownTitleEnd(
  text,
  start,
  limit,
  delimiters
) {
  const index = afterMarkdownSpace(text, start, delimiters)
  if (index >= limit) {
    return undefined
  }
  if (text[index] === ')') {
    return index + 1
  }
  const opening = text[index]
  if (opening !== '"' && opening !== "'" && opening !== '(') {
    return undefined
  }
  const closing = delimiters.ends[index] - 1
  if (closing <= index || closing >= limit) {
    return undefined
  }
  const end = afterMarkdownSpace(text, closing + 1, delimiters)
  return end < limit && text[end] === ')' ? end + 1 : undefined
}

function markdownReferenceEnd(
  text,
  start,
  targetStart,
  validation
) {
  const limit = Math.min(text.length, targetStart + MAX_MARKDOWN_TARGET_CHARS)
  for (let index = start; index < limit; index++) {
    const char = text[index]
    if (char === '\\' && isMarkdownEscape(text, index)) {
      index++
      continue
    }
    if (MARKDOWN_URL_STOP.test(char)) {
      const delimiters = (validation.delimiters ??= indexMarkdownDelimiters(text))
      const end = markdownTitleEnd(text, index, limit, delimiters)
      return end === undefined ? undefined : { end, titleStart: index }
    }
    if (isInvalidMarkdownUriChar(char)) {
      return undefined
    }
    if (char === '(') {
      const delimiters = (validation.delimiters ??= indexMarkdownDelimiters(text))
      const stop = delimiters.uriStops[index] ?? text.length
      const closing = delimiters.ends[index] - 1
      if (closing <= index || closing >= limit || closing >= stop) {
        return undefined
      }
      index = closing
    } else if (char === ')') {
      return { end: index + 1 }
    }
  }
  return undefined
}

function remoteUrlEnd(text, start) {
  for (let index = start; index < text.length; index++) {
    if (URL_STOP.test(text[index])) {
      return index
    }
  }
  return text.length
}

function escapedAt(text, index) {
  let backslashes = 0
  while (index > 0 && text[--index] === '\\') {
    backslashes++
  }
  return backslashes % 2 !== 0
}

// Sentence punctuation and closing parens the path never opened belong to the surrounding prose.
function bareTargetEnd(path) {
  let unopened = 0
  for (const char of path) {
    unopened += char === ')' ? 1 : char === '(' ? -1 : 0
  }
  let end = path.length
  for (; end > 0; end--) {
    if (path[end - 1] === ')' && unopened > 0) {
      unopened--
    } else if (!TRAILING_PUNCTUATION.test(path[end - 1])) {
      break
    }
  }
  return end
}

// Read a label as it sits before its `]`, so a trailing escape of that bracket survives.
const redactLabel = (label)=> redactLocalPaths(`${label}]`).slice(0, -1)

function localReferenceText(whole, groups) {
  if (groups.image !== undefined) {
    const target = targetOf(groups.image)
    const alt = groups.alt ?? ''
    return isLocal(target)
      ? redactLocalPaths(alt).trim() || nameOf(target)
      : `![${redactLabel(alt)}](${redactLocalPaths(groups.image)})`
  }
  if (groups.link !== undefined) {
    const target = targetOf(groups.link)
    const label = groups.label ?? ''
    return isLocal(target)
      ? redactLocalPaths(label).trim() || nameOf(target)
      : `[${redactLabel(label)}](${redactLocalPaths(groups.link)})`
  }
  if (groups.slack !== undefined) {
    const target = groups.slack.trim()
    const label = groups.slackLabel === undefined ? undefined : redactLocalPaths(groups.slackLabel)
    if (isLocal(target)) {
      return label?.trim() || nameOf(target)
    }
    return label === undefined ? whole : `<${groups.slack}|${label}>`
  }
  if (groups.bare !== undefined) {
    const end = bareTargetEnd(whole)
    return nameOf(whole.slice(0, end)) + whole.slice(end)
  }
  return whole
}

/** Recognized local targets become names or labels; excluded and relative targets stay as written. */
function redactLocalPaths(text) {
  if (!text) {
    return text
  }
  const scan = new RegExp(REFERENCE)
  const parts= []
  let copied = 0
  const validation= {}
  for (let match = scan.exec(text); match; match = scan.exec(text)) {
    const groups = match.groups ?? {}
    if (groups.markdown !== undefined) {
      const label = groups.markdownLabel ?? ''
      const labelStart = match.index + (match[0].startsWith('!') ? 2 : 1)
      const replacement = redactLabel(label)
      if (replacement !== label) {
        parts.push(text.slice(copied, labelStart), replacement)
        copied = labelStart + label.length
      }
      const reference =
        escapedAt(text, labelStart - 1) || escapedAt(label, label.length)
          ? undefined
          : markdownReferenceEnd(
              text,
              scan.lastIndex,
              scan.lastIndex - (groups.markdownScheme?.length ?? 0),
              validation
)
      if (reference?.titleStart !== undefined) {
        const title = text.slice(reference.titleStart, reference.end)
        const redactedTitle = redactLocalPaths(title)
        if (title !== redactedTitle) {
          parts.push(text.slice(copied, reference.titleStart), redactedTitle)
          copied = reference.end
        }
      }
      scan.lastIndex = reference?.end ?? remoteUrlEnd(text, scan.lastIndex)
      continue
    }
    if (groups.remote !== undefined) {
      scan.lastIndex = remoteUrlEnd(text, scan.lastIndex)
      continue
    }
    let end = scan.lastIndex
    if (groups.bare !== undefined && text[end - 1] === '\\' && isMarkdownEscape(text, end - 1)) {
      while (text[end - 1] === '\\') {
        end--
      }
    }
    const whole = text.slice(match.index, end)
    const replacement = localReferenceText(whole, groups)
    if (replacement !== whole) {
      parts.push(text.slice(copied, match.index), replacement)
      copied = end
    }
  }
  return copied === 0 ? text : parts.join('') + text.slice(copied)
}
