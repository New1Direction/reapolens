#!/usr/bin/env python3
"""Detect Codex macOS sandbox settings that Seatbelt silently ignores.

Two settings are reported to be accepted by Codex but not applied to the
macOS Seatbelt policy:

  sandbox_workspace_write.network_access
  permissions.<id>.network.unix_sockets

Each active grant of one of these settings is judged on one of two bases:

  known_issue   No denial log was supplied. The config is checked against the
                reported bugs, ASSUMING a Codex version that has them, so every
                active grant is reported as ignored. No version ranges are
                hard-coded; supply denials to check a version that may be fixed.
  run_evidence  A denial log was supplied. A setting is reported as ignored
                only when the kernel denied an access that the setting grants.

Input (a file path, or '-' for stdin) is one of:

  1. A bare config.toml.

  2. A run capture, as a JSON object:
       config         required  config.toml text, or the same data as an object
       denials        optional  list of unified-log messages, or of
                                `log show --style ndjson` entries
       pids           optional  process IDs of the agent run; when present,
                                denials from other processes are disregarded
       codex_version  optional  string, copied to the report

Creating a capture after running Codex:

  log show --last 10m --style ndjson --predicate \\
    'eventMessage CONTAINS "Sandbox:" AND eventMessage CONTAINS "deny("' \\
    > denials.ndjson
  jq -n --rawfile config ~/.codex/config.toml \\
    --slurpfile denials denials.ndjson \\
    '{config: $config, denials: $denials}' > capture.json

Without "pids", denials from every sandboxed process in the log are considered.

Exit codes: 0 pass, 2 ignored setting detected, 1 inconclusive or input error.
"""

import argparse
import json
import posixpath
import re
import sys

EXIT_PASS = 0
EXIT_INCONCLUSIVE = 1
EXIT_VIOLATION = 2

# Bounds peak memory; far larger than a normal single-run capture.
MAX_INPUT_BYTES = 8 * 1024 * 1024

DENIAL_RE = re.compile(
    r"Sandbox: ([^\n]+?)\((\d+)\) deny\(\d+\) ([\w*-]+)(?:[ \t]+([^\n]*))?"
)
BARE_KEY_RE = re.compile(r"[A-Za-z0-9_-]+\Z")
NETWORK_OPERATIONS = ("network-outbound", "network-inbound")

# DNS lookups use this socket, so blocked networking often shows up here.
DNS_SOCKET = "/private/var/run/mDNSResponder"


class InputError(Exception):
    """The input cannot be interpreted."""


class Parser(argparse.ArgumentParser):
    def error(self, message):
        # argparse exits 2 by default, which here means "violation found".
        emit({"status": "error", "error": "usage: " + message})
        sys.exit(EXIT_INCONCLUSIVE)


def emit(report):
    print(json.dumps(report, indent=2, sort_keys=True))


def read_input(path):
    try:
        if path == "-":
            data = sys.stdin.buffer.read(MAX_INPUT_BYTES + 1)
        else:
            with open(path, "rb") as handle:
                data = handle.read(MAX_INPUT_BYTES + 1)
    except (OSError, ValueError) as exc:
        reason = getattr(exc, "strerror", None) or str(exc)
        raise InputError("cannot read input: " + reason)
    if len(data) > MAX_INPUT_BYTES:
        raise InputError("input exceeds %d bytes" % MAX_INPUT_BYTES)
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise InputError("input is not valid UTF-8 at byte %d" % exc.start)


def parse_toml(text):
    try:
        import tomllib
    except ImportError:
        raise InputError(
            "reading TOML requires Python 3.11 or newer; "
            "alternatively supply 'config' as a JSON object"
        )
    try:
        return tomllib.loads(text)
    except (ValueError, RecursionError) as exc:
        raise InputError("invalid TOML config: %s" % exc)


def load_capture(text):
    """Return (config, denials or None, pids or None, codex_version or None)."""
    # A TOML document can never start with '{', so this test is unambiguous.
    if not text.lstrip().startswith("{"):
        return parse_toml(text), None, None, None

    try:
        capture = json.loads(text)
    except (ValueError, RecursionError) as exc:
        raise InputError("invalid JSON capture: %s" % exc)

    config = capture.get("config")
    if isinstance(config, str):
        config = parse_toml(config)
    if not isinstance(config, dict):
        raise InputError("'config' must be TOML text or an object")

    denials = capture.get("denials")
    if denials is not None and not isinstance(denials, list):
        raise InputError("'denials' must be a list")

    pids = capture.get("pids")
    if pids is not None:
        if not isinstance(pids, list) or any(type(p) is not int for p in pids):
            raise InputError("'pids' must be a list of integers")
        pids = set(pids)

    version = capture.get("codex_version")
    if version is not None and not isinstance(version, str):
        raise InputError("'codex_version' must be a string")
    return config, denials, pids, version


def get_table(parent, key, label):
    value = parent.get(key, {})
    if not isinstance(value, dict):
        raise InputError("'%s' must be a table" % label)
    return value


def normalize_path(path):
    """Use the /private form that the kernel reports for macOS system paths."""
    path = posixpath.normpath(path)
    if path.startswith("//"):
        path = path[1:]
    for prefix in ("/var", "/tmp", "/etc"):
        if path == prefix or path.startswith(prefix + "/"):
            return "/private" + path
    return path


def collect_settings(config):
    """List every checked setting that grants access."""
    settings = []

    workspace = get_table(
        config, "sandbox_workspace_write", "sandbox_workspace_write"
    )
    network_access = workspace.get("network_access", False)
    if not isinstance(network_access, bool):
        raise InputError(
            "'sandbox_workspace_write.network_access' must be a boolean"
        )
    if network_access:
        settings.append({
            "setting": "sandbox_workspace_write.network_access",
            "value": True,
            # This table only applies to workspace-write mode. An unset mode
            # may be supplied on the command line, so it counts as active.
            "active": config.get("sandbox_mode", "workspace-write")
            == "workspace-write",
            "rules": None,
        })

    selected = config.get("default_permissions")
    permissions = get_table(config, "permissions", "permissions")
    for profile_id in sorted(permissions):
        key = profile_id
        if not BARE_KEY_RE.match(key):
            key = json.dumps(key)
        base = "permissions." + key
        profile = get_table(permissions, profile_id, base)
        network = get_table(profile, "network", base + ".network")
        name = base + ".network.unix_sockets"
        sockets = get_table(network, "unix_sockets", name)
        allowed = sorted(p for p, mode in sockets.items() if mode == "allow")
        if not allowed:
            continue
        settings.append({
            "setting": name,
            "value": allowed,
            "active": selected in (None, profile_id)
            and network.get("enabled") is not False,
            "rules": {
                normalize_path(p): mode == "allow"
                for p, mode in sorted(sockets.items())
            },
        })
    return settings


def parse_denials(entries, pids):
    """Return ({(operation, target, process): count}, unrecognized count)."""
    counts = {}
    unrecognized = 0
    for entry in entries:
        if isinstance(entry, dict):
            if "eventMessage" not in entry:
                continue  # `log show` ends ndjson output with a summary entry.
            entry = entry["eventMessage"]
        match = DENIAL_RE.search(entry) if isinstance(entry, str) else None
        if match is None:
            unrecognized += 1
            continue
        process, pid, operation, target = match.groups()
        if pids is not None and int(pid) not in pids:
            continue
        key = (operation, (target or "").strip(), process)
        counts[key] = counts.get(key, 0) + 1
    return counts, unrecognized


def contradicts(setting, operation, target):
    """True when the setting should have allowed the denied operation."""
    if operation not in NETWORK_OPERATIONS or not target:
        return False
    is_path = target.startswith("/")
    path = normalize_path(target) if is_path else None

    if setting["rules"] is None:
        return not is_path or path == DNS_SOCKET
    if not is_path:
        return False

    # The most specific rule decides, so a nested deny stays an expected denial.
    while True:
        if path in setting["rules"]:
            return setting["rules"][path]
        if path == "/":
            return False
        path = posixpath.dirname(path)


def analyze(config, entries, pids, version):
    settings = collect_settings(config)
    has_log = entries is not None
    counts, unrecognized = parse_denials(entries or [], pids)
    # A log in which nothing could be parsed says nothing about the run.
    log_usable = has_log and not (unrecognized and not counts)

    evidence = [[] for _ in settings]
    unattributed = []
    for key in sorted(counts):
        operation, target, process = key
        record = {
            "operation": operation,
            "target": target,
            "process": process,
            "count": counts[key],
        }
        matched = False
        for index, setting in enumerate(settings):
            if setting["active"] and contradicts(setting, operation, target):
                evidence[index].append(record)
                matched = True
        if not matched:
            unattributed.append(record)

    results = []
    for setting, records in zip(settings, evidence):
        if not setting["active"]:
            status = "inactive"
        elif not has_log:
            # Every collected setting is subject to a reported bug.
            status = "ignored"
        elif records:
            status = "ignored"
        elif log_usable:
            status = "not_contradicted"
        else:
            status = "unverified"
        results.append({
            "setting": setting["setting"],
            "value": setting["value"],
            "status": status,
            "evidence": records,
        })
    results.sort(key=lambda item: item["setting"])

    statuses = [item["status"] for item in results]
    if "ignored" in statuses:
        verdict, code = "violation", EXIT_VIOLATION
    elif "unverified" in statuses:
        verdict, code = "inconclusive", EXIT_INCONCLUSIVE
    else:
        verdict, code = "pass", EXIT_PASS

    return {
        "status": verdict,
        "basis": "run_evidence" if has_log else "known_issue",
        "codex_version": version,
        "ignored_count": statuses.count("ignored"),
        "settings": results,
        "unattributed_denials": unattributed,
        "unrecognized_entries": unrecognized,
    }, code


def main():
    parser = Parser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("input", help="capture or config path, or '-' for stdin")
    parser.add_argument(
        "--json",
        action="store_true",
        help="print the report as JSON (the only output format)",
    )
    args = parser.parse_args()

    try:
        report, code = analyze(*load_capture(read_input(args.input)))
    except InputError as exc:
        report, code = {"status": "error", "error": str(exc)}, EXIT_INCONCLUSIVE
    emit(report)
    return code


if __name__ == "__main__":
    sys.exit(main())
