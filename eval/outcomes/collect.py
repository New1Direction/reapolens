#!/usr/bin/env python3
"""Collects the outcome set: repos labeled by what happened to them, not by opinion.

Reads public data only: ecosyste.ms (which packages others depend on), GitHub through a signed-in
`gh`, the package registries, deps.dev and OSV. Standard library only. Nothing it downloads is run.

    python3 -I eval/outcomes/collect.py frame  <work>    packages others depend on, from 8 registries
    python3 -I eval/outcomes/collect.py repos  <work>    what GitHub says about their repos
    python3 -I eval/outcomes/collect.py label  <work>    outcomes, groups and splits -> cases.json
    python3 -I eval/outcomes/collect.py gather <work> <repolen>    evidence, read the way ReapoLens reads it
    python3 -I eval/outcomes/collect.py supplement <work> <repolen>    the 31 older cases, new fields only

<work> is a scratch folder. Only cases.json and evidence.jsonl beside this file belong in git.
The rules that decide a label and a split are constants below. They were fixed before any verdict on
these repos was looked at.
"""
import collections, concurrent.futures, datetime, gzip, hashlib, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
AGENT = "repo-eval-collector/1.0"

# The day the outcomes were read.
TODAY = datetime.date(2026, 12, 26)
SEED = "repolen-outcomes-1"

# ReapoLens looks up packages on the first three, so those are sampled more densely.
DENSE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 18, 22, 27, 33, 40, 50, 60, 75, 90, 110, 135, 165, 200, 250, 300]
SPARSE = [1, 2, 3, 5, 8, 12, 18, 27, 40, 60, 90, 135, 200]
FRAME = {"npmjs.org": DENSE, "pypi.org": DENSE, "crates.io": DENSE, "rubygems.org": SPARSE, "proxy.golang.org": SPARSE,
         "packagist.org": SPARSE, "nuget.org": SPARSE, "repo1.maven.org": SPARSE}

# "Still releasing and widely depended on".
RELEASED_WITHIN = 365
MIN_PACKAGES = 50
MIN_REPOS = 500

# At most this many of each outcome.
PER_LABEL = 600

# The evidence "before" is read as it stood this many days before the owner archived the repo.
BEFORE = 365


def fetch(url, post=None, accept=None, tries=4):
    """(status, text). 0 when nothing answered."""
    for n in range(tries):
        req = urllib.request.Request(url, data=post.encode() if post else None, headers={"User-Agent": AGENT, "Accept-Encoding": "gzip"})
        if accept:
            req.add_header("Accept", accept)
        if post:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.decompress(raw)
                return r.status, raw.decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code in (404, 410, 451, 400, 401, 403) and e.code != 429:
                return e.code, ""
        except Exception:
            pass
        time.sleep(2 * (n + 1))
    return 0, ""


def graphql(query):
    for n in range(5):
        r = subprocess.run(["gh", "api", "graphql", "-F", "query=@-"], input=query, capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
            if d.get("data"):
                return d["data"]
        except ValueError:
            pass
        time.sleep(4 * (n + 1))
    return {}


def slug_of(url):
    m = re.search(r"github\.com[/:]([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", url or "")
    if not m:
        return ""
    name = m.group(2)
    return f"{m.group(1)}/{name[:-4] if name.endswith('.git') else name}"


def order(text):
    return hashlib.sha256(f"{SEED}:{text}".encode()).hexdigest()


def rows(path):
    with open(path) as f:
        return [json.loads(l) for l in f if l.strip()]


def write_rows(path, items):
    with open(path, "w") as f:
        for i in items:
            f.write(json.dumps(i, sort_keys=True, ensure_ascii=False) + "\n")


# ── 1. packages that others depend on ──────────────────────────────────────────────────────────

def frame(work):
    out = []
    for reg, pages in FRAME.items():
        for page in pages:
            status, text = fetch(f"https://packages.ecosyste.ms/api/v1/registries/{reg}/packages?per_page=100&page={page}&sort=dependent_packages_count&order=desc")
            got = json.loads(text) if status == 200 else []
            for at, p in enumerate(got):
                slug = slug_of(p.get("repository_url"))
                if not slug:
                    continue
                out.append({"registry": reg, "name": p["name"], "slug": slug, "rank": (page - 1) * 100 + at + 1,
                            "packages": p.get("dependent_packages_count") or 0, "repos": p.get("dependent_repos_count") or 0,
                            "released": (p.get("latest_release_published_at") or "")[:10], "status": p.get("status") or ""})
            print(reg, page, status, len(got), flush=True)
            time.sleep(0.5)
    write_rows(f"{work}/frame.jsonl", out)
    print(len(out), "packages with a GitHub repo")


# ── 2. their repos ─────────────────────────────────────────────────────────────────────────────

REPO = """nameWithOwner isArchived archivedAt isFork parent{nameWithOwner} isMirror createdAt pushedAt stargazerCount forkCount
licenseInfo{spdxId} primaryLanguage{name} description homepageUrl defaultBranchRef{name}
issues(states:OPEN){totalCount} pullRequests(states:OPEN){totalCount}"""


def ask_repos(slugs, fields):
    parts = []
    for i, s in enumerate(slugs):
        o, n = s.split("/")
        parts.append(f'r{i}: repository(owner:{json.dumps(o)}, name:{json.dumps(n)}, followRenames:true) {{ {fields} }}')
    d = graphql("query { " + "\n".join(parts) + " }")
    return [d.get(f"r{i}") for i in range(len(slugs))]


def repos(work):
    slugs = sorted({r["slug"].lower(): r["slug"] for r in rows(f"{work}/frame.jsonl")}.values(), key=order)
    chunks = [slugs[i:i + 60] for i in range(0, len(slugs), 60)]
    out = []
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for chunk, got in zip(chunks, pool.map(lambda c: ask_repos(c, REPO), chunks)):
            out += [{"asked": s, "repo": g} for s, g in zip(chunk, got) if g]
            print(len(out), "of", len(slugs), flush=True)
    write_rows(f"{work}/repos.jsonl", out)


# ── 3. outcomes, groups and splits ─────────────────────────────────────────────────────────────

OSV_NAME = {"npmjs.org": "npm", "pypi.org": "PyPI", "crates.io": "crates.io", "rubygems.org": "RubyGems", "proxy.golang.org": "Go",
            "packagist.org": "Packagist", "nuget.org": "NuGet", "repo1.maven.org": "Maven"}


def malware(packages):
    """Which (registry, name) pairs are on OSV's malware list."""
    out = {}
    packages = sorted(packages)
    for i in range(0, len(packages), 500):
        part = packages[i:i + 500]
        status, text = fetch("https://api.osv.dev/v1/querybatch", json.dumps({"queries": [{"package": {"ecosystem": OSV_NAME[r], "name": n}} for r, n in part]}))
        for key, r in zip(part, json.loads(text)["results"] if status == 200 else []):
            ids = [v["id"] for v in r.get("vulns", []) if v["id"].startswith("MAL-")]
            if ids:
                out[key] = ids
    return out


def still_malware(reg, name):
    """Whether the version people get today is on the list. Many a package was hijacked once and
    has had a clean release since."""
    url = {"npmjs.org": f"https://registry.npmjs.org/{name.replace('/', '%2F')}/latest", "pypi.org": f"https://pypi.org/pypi/{urllib.parse.quote(name)}/json",
           "crates.io": f"https://crates.io/api/v1/crates/{urllib.parse.quote(name)}"}.get(reg)
    status, text = fetch(url) if url else (0, "")
    if status != 200:
        return True
    d = json.loads(text)
    version = (d.get("crate") or {}).get("max_stable_version") or (d.get("info") or d).get("version") or ""
    status, text = fetch("https://api.osv.dev/v1/query", json.dumps({"version": version, "package": {"ecosystem": OSV_NAME[reg], "name": name}}))
    return any(v["id"].startswith("MAL-") for v in (json.loads(text).get("vulns") or [])) if status == 200 else True


def registry_says(reg, name, listed):
    """What the registry itself says is wrong with a package now: "", "deprecated" or "yanked"."""
    if reg == "npmjs.org":
        status, text = fetch(f"https://registry.npmjs.org/{name.replace('/', '%2F')}/latest")
        d = json.loads(text) if status == 200 else {}
        return "deprecated" if isinstance(d.get("deprecated"), str) and d["deprecated"] else ""
    if reg == "pypi.org":
        status, text = fetch(f"https://pypi.org/pypi/{urllib.parse.quote(name)}/json")
        d = json.loads(text) if status == 200 else {}
        if (d.get("info") or {}).get("yanked"):
            return "yanked"
        if "Development Status :: 7 - Inactive" in ((d.get("info") or {}).get("classifiers") or []):
            return "deprecated"
        status, text = fetch(f"https://pypi.org/simple/{urllib.parse.quote(name)}/", accept="application/vnd.pypi.simple.v1+json")
        d = json.loads(text) if status == 200 else {}
        return "deprecated" if (d.get("project-status") or {}).get("status") in ("deprecated", "archived", "quarantined") else ""
    if reg == "crates.io" and listed:
        time.sleep(1)
        status, text = fetch(f"https://crates.io/api/v1/crates/{urllib.parse.quote(name)}")
        v = json.loads(text).get("versions") if status == 200 else []
        return "yanked" if v and all(x["yanked"] for x in v) else ""
    # The other registries aren't asked: ecosyste.ms keeps their notices.
    return "deprecated" if listed in ("deprecated", "abandoned") else ""


def label(work):
    known = json.load(open(f"{HERE}/../cases.json"))["cases"]
    tuned = {c["slug"].split("/")[0].lower() for c in known} | {"react", "left-pad", "fastapi"}
    mine = collections.defaultdict(list)
    for p in rows(f"{work}/frame.jsonl"):
        mine[p["slug"].lower()].append(p)
    homes = {}
    for r in rows(f"{work}/repos.jsonl"):
        g = r["repo"]
        h = homes.setdefault(g["nameWithOwner"].lower(), {"repo": g, "packages": []})
        h["packages"] += mine[r["asked"].lower()]
    all_ = []
    for h in homes.values():
        h["packages"].sort(key=lambda p: (-p["packages"], p["registry"], p["name"]))
        if h["packages"] and h["repo"]["nameWithOwner"].split("/")[0].lower() not in tuned:
            all_.append(h)
    print(len(homes), "repos,", len(all_), "after leaving out owners of the 31 cases")

    recent = (TODAY - datetime.timedelta(days=RELEASED_WITHIN)).isoformat()
    bad_list = malware({(p["registry"], p["name"]) for h in all_ for p in h["packages"]})

    def releasing(h):
        return any(p["released"] >= recent for p in h["packages"])

    # Only packages that stopped releasing are asked whether they are deprecated here; the healthy
    # ones are asked below, once picked.
    quiet = [h for h in all_ if not h["repo"]["isArchived"] and not releasing(h)]
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        said = list(pool.map(lambda h: registry_says(h["packages"][0]["registry"], h["packages"][0]["name"], h["packages"][0]["status"]), quiet))
    for h, s in zip(quiet, said):
        h["registry"] = s

    bad, good, none = [], [], collections.Counter()
    for h in all_:
        g, main = h["repo"], h["packages"][0]
        hit = sorted({i for p in h["packages"] for i in bad_list.get((p["registry"], p["name"]), [])})
        why = ""
        if g["isArchived"]:
            why = f"archived {g['archivedAt'][:10]}" if g["archivedAt"] else "archived"
        elif h.get("registry"):
            why = f"{h['registry']} on {OSV_NAME[main['registry']]}, no release in a year"
        elif hit and still_malware(main["registry"], main["name"]):
            why = f"its latest version is malware ({hit[0]})"
        if why:
            bad.append((h, why, bool(hit)))
        elif hit:
            none["malware once, clean since"] += 1
        elif not releasing(h):
            none["no release in a year, but nobody said it is over"] += 1
        elif main["packages"] < MIN_PACKAGES and main["repos"] < MIN_REPOS:
            none["releasing, but few depend on it"] += 1
        else:
            good.append(h)
    print(len(bad), "over,", len(good), "alive and widely used, no clear outcome:", dict(none))

    key = lambda h: order(h["repo"]["nameWithOwner"].lower())
    bad.sort(key=lambda b: key(b[0]))
    bad = bad[:PER_LABEL]
    # One healthy repo for each, from the same registry and about as many dependents.
    pool = collections.defaultdict(list)
    for h in sorted(good, key=key):
        pool[h["packages"][0]["registry"]].append(h)
    picked = []
    for h, _, _ in bad:
        reg, n = h["packages"][0]["registry"], h["packages"][0]["packages"]
        for _ in range(20):
            left = pool[reg]
            if not left:
                break
            best = min(left, key=lambda g: (abs(g["packages"][0]["packages"].bit_length() - n.bit_length()), key(g)))
            left.remove(best)
            m = best["packages"][0]
            if registry_says(m["registry"], m["name"], m["status"]) == "":
                picked.append(best)
                break

    parent = {}

    def root(x):
        while parent.setdefault(x, x) != x:
            x = parent[x]
        return x

    for h in [b[0] for b in bad] + picked:
        g = h["repo"]
        mine_ = root(g["nameWithOwner"].split("/")[0].lower())
        for other in {p["slug"].split("/")[0].lower() for p in h["packages"]} | ({g["parent"]["nameWithOwner"].split("/")[0].lower()} if g["parent"] else set()):
            parent[root(other)] = mine_

    def case(h, production, prototype, why):
        g, m = h["repo"], h["packages"][0]
        group = root(g["nameWithOwner"].split("/")[0].lower())
        n = int(order(f"split:{group}")[:8], 16) % 100
        return {"slug": g["nameWithOwner"], "production": production, "prototype": prototype, "why": why, "group": group,
                "split": "train" if n < 60 else "validation" if n < 80 else "test", "registry": OSV_NAME[m["registry"]], "package": m["name"], "dependents": m["packages"]}

    cases = [case(h, "avoid", "avoid" if m else "", why) for h, why, m in bad]
    cases += [case(h, "use", "use", f"released {h['packages'][0]['released']}, {h['packages'][0]['packages']} packages depend on it") for h in picked]

    # The day the evidence "before" is read on: a year before the archiving. A healthy repo gets the
    # day of an archived one in its own split, so the day itself says nothing.
    born = {h["repo"]["nameWithOwner"]: h["repo"]["createdAt"][:10] for h in [b[0] for b in bad] + picked}
    days = collections.defaultdict(list)
    for c in cases:
        if c["why"].startswith("archived 2"):
            c["before"] = (datetime.date.fromisoformat(c["why"][9:19]) - datetime.timedelta(days=BEFORE)).isoformat()
            days[c["split"]].append(c["before"])
    for c in cases:
        if c["production"] == "use":
            fits = [d for d in sorted(days[c["split"]], key=lambda d: order(c["slug"] + d)) if d > born[c["slug"]]]
            c["before"] = fits[0] if fits else ""
        c.setdefault("before", "")
        if c["before"] and c["before"] <= born[c["slug"]]:
            c["before"] = ""
    cases.sort(key=lambda c: c["slug"].lower())
    with open(f"{HERE}/cases.json", "w") as f:
        f.write('{\n  "today": "%s",\n  "cases": [\n    ' % TODAY + ",\n    ".join(json.dumps(c, ensure_ascii=False) for c in cases) + "\n  ]\n}\n")
    print(collections.Counter((c["split"], c["production"]) for c in cases))
    print(collections.Counter((c["registry"], c["production"]) for c in cases))
    print("with a day before:", collections.Counter((c["split"], c["production"]) for c in cases if c["before"]))
    print("reasons:", collections.Counter(re.sub(r"[\d-]+.*", "", c["why"]) for c in cases))


# ── 4. the evidence, read the way ReapoLens reads it ─────────────────────────────────────────────

READMES = ["README.md", "readme.md", "Readme.md", "README.rst", "README", "README.markdown", "README.txt", "README.adoc", "README.rdoc", "README.org",
           ".github/README.md", "docs/README.md"]
ROOTS = ["package.json", "pyproject.toml", "Cargo.toml", "setup.cfg", "setup.py"]

HISTORY = """nameWithOwner isArchived isFork createdAt pushedAt stargazerCount forkCount licenseInfo{spdxId} primaryLanguage{name}
releases(first:40, orderBy:{field:CREATED_AT, direction:DESC}){nodes{publishedAt isDraft}}
defaultBranchRef{target{... on Commit{history(first:50%s){nodes{oid committedDate author{name date user{login}} committer{name date}}}}}}"""


class Store:
    """Answers kept in the scratch folder, so a run can stop and go on."""

    def __init__(self, path):
        import sqlite3, threading
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.execute("create table if not exists kept (key text primary key, status int, body blob)")
        self.lock = threading.Lock()

    def get(self, key):
        with self.lock:
            r = self.db.execute("select status, body from kept where key = ?", (key,)).fetchone()
        return (r[0], gzip.decompress(r[1]).decode()) if r else None

    def put(self, key, status, body):
        with self.lock:
            self.db.execute("insert or replace into kept values (?, ?, ?)", (key, status, gzip.compress(body.encode("utf-8", "replace"))))
            self.db.commit()


def rest(path):
    """GitHub's REST API, through the signed-in `gh`."""
    r = subprocess.run(["gh", "api", "-i", path], capture_output=True, text=True)
    m = re.match(r"HTTP/\S+ (\d+)", r.stdout)
    body = r.stdout.split("\n\n", 1)[1] if "\n\n" in r.stdout else r.stdout.split("\r\n\r\n", 1)[-1]
    return (int(m.group(1)) if m else 0), body


def crate_only(text):
    d = json.loads(text)
    c = d.get("crate") or {}
    return json.dumps({"crate": {k: c.get(k) for k in ("max_stable_version", "newest_version", "repository", "homepage")},
                       "versions": [{k: v.get(k) for k in ("num", "created_at", "yanked")} for v in d.get("versions") or []]})


def number(version):
    return tuple(int(n) for n in re.findall(r"\d+", version)[:4])


def as_of(reg, name, day):
    """The highest plain version a package had on a day, from deps.dev's list. Not the one that came
    out last: that is often a fix for an old line."""
    status, text = fetch(f"https://api.deps.dev/v3/systems/{reg}/packages/{urllib.parse.quote(name, safe='')}")
    if status != 200:
        return ""
    old = [v["versionKey"]["version"] for v in json.loads(text).get("versions") or [] if (v.get("publishedAt") or "9")[:10] <= day]
    plain = [v for v in old if re.fullmatch(r"v?\d+(\.\d+)*", v)]
    return max(plain or old, key=number) if old else ""


def ask_registry(url, day):
    """A registry's entry: today's, or the one of the newest version on that day, without notices
    added since."""
    m = re.match(r"https://(registry\.npmjs\.org|pypi\.org/pypi|crates\.io/api/v1/crates)/([^/]+)", url)
    site, name = m.group(1), urllib.parse.unquote(m.group(2))
    if site.startswith("crates"):
        time.sleep(0.5)
        status, text = fetch(url)
        if status != 200:
            return status, ""
        d = json.loads(crate_only(text))
        if day:
            d["versions"] = [dict(v, yanked=False) for v in d["versions"] if (v["created_at"] or "")[:10] <= day]
            plain = [v for v in d["versions"] if re.fullmatch(r"\d+\.\d+\.\d+", v["num"])]
            if not d["versions"]:
                return 404, ""
            d["crate"]["max_stable_version"] = max((v["num"] for v in plain or d["versions"]), key=number)
        return 200, json.dumps(d)
    if day:
        version = as_of("npm" if "npmjs" in site else "pypi", name, day)
        if not version:
            return 404, ""
        url = f"https://registry.npmjs.org/{name.replace('/', '%2F')}/{version}" if "npmjs" in site else f"https://pypi.org/pypi/{urllib.parse.quote(name)}/{version}/json"
    status, text = fetch(url)
    if status != 200:
        return status, ""
    d = json.loads(text)
    d.pop("releases", None)
    if day:
        d.pop("deprecated", None)
        if "info" in d:
            d["info"]["yanked"] = False
            d["info"]["classifiers"] = [c for c in d["info"].get("classifiers") or [] if "Inactive" not in c]
    return 200, json.dumps(d)


def ask_osv(post, day):
    status, text = fetch("https://api.osv.dev/v1/query", post)
    if status != 200:
        return status, ""
    keep = ("id", "summary", "details", "published", "database_specific")
    vulns = [{k: v[k] for k in keep if k in v} for v in json.loads(text).get("vulns") or [] if not v.get("withdrawn")]
    if day:
        vulns = [v for v in vulns if (v.get("published") or "")[:10] <= day]
    for v in vulns:
        v["details"] = (v.get("details") or "")[:3000]
    return 200, json.dumps({"vulns": vulns})


def github_page(slug, day, store):
    """What GitHub's API would have said about a repo, on a day or now."""
    key = f"page {slug} {day}"
    kept = store.get(key)
    return json.loads(kept[1]) if kept else None


def read_pages(jobs, store):
    """Fetches repo, commits, releases and root files for (slug, day) pairs, several at a time."""
    todo = [j for j in jobs if not store.get(f"page {j[0]} {j[1]}")]
    until = lambda day: f', until:"{day}T23:59:59Z"' if day else ""

    def one(part):
        body = []
        for i, (slug, day) in enumerate(part):
            o, n = slug.split("/")
            body.append(f"r{i}: repository(owner:{json.dumps(o)}, name:{json.dumps(n)}, followRenames:true) {{ {HISTORY % until(day)} }}")
        d = graphql("query { " + "\n".join(body) + " }")
        if not d and len(part) > 1:
            return one(part[:len(part) // 2]) + one(part[len(part) // 2:])
        got = [(j, d.get(f"r{i}")) for i, j in enumerate(part)]
        # The files, at the newest commit of that day.
        body = []
        for i, (j, g) in enumerate(got):
            nodes = ((((g or {}).get("defaultBranchRef") or {}).get("target") or {}).get("history") or {}).get("nodes") or []
            if g and nodes:
                o, n = g["nameWithOwner"].split("/")
                files = " ".join(f'f{k}: object(expression:{json.dumps(nodes[0]["oid"] + ":" + f)}){{... on Blob{{text isTruncated}}}}' for k, f in enumerate(READMES + ROOTS))
                body.append(f"r{i}: repository(owner:{json.dumps(o)}, name:{json.dumps(n)}) {{ {files} }}")
        f = graphql("query { " + "\n".join(body) + " }") if body else {}
        if body and not f and len(part) > 1:
            return one(part[:len(part) // 2]) + one(part[len(part) // 2:])
        out = []
        for i, (j, g) in enumerate(got):
            blobs = f.get(f"r{i}") or {}
            out.append((j, g, {name: (blobs.get(f"f{k}") or {}).get("text") for k, name in enumerate(READMES + ROOTS)}))
        return out

    parts = [todo[i:i + 8] for i in range(0, len(todo), 8)]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for got in pool.map(one, parts):
            for (slug, day), g, files in got:
                if g:
                    store.put(f"page {slug} {day}", 200, json.dumps({"repo": g, "files": files}))


def answer(url, post, case, page, store):
    """(status, body) for one address ReapoLens wants to read."""
    day, g = case["day_text"], page["repo"]
    api = re.match(r"https://api\.github\.com/repos/[^/]+/[^/?]+(.*)", url)
    raw = re.match(r"https://raw\.githubusercontent\.com/[^/]+/[^/]+/HEAD/(.+)", url)
    nodes = (((g.get("defaultBranchRef") or {}).get("target") or {}).get("history") or {}).get("nodes") or []
    if api:
        rest_of = api.group(1)
        if rest_of == "":
            pushed = nodes[0]["committedDate"] if day and nodes else g["pushedAt"]
            return 200, json.dumps({"full_name": g["nameWithOwner"], "stargazers_count": g["stargazerCount"], "forks_count": g["forkCount"],
                                    "license": {"spdx_id": g["licenseInfo"]["spdxId"]} if g["licenseInfo"] else None,
                                    "language": (g["primaryLanguage"] or {}).get("name"), "archived": g["isArchived"] and not day,
                                    "fork": g["isFork"], "pushed_at": pushed, "created_at": g["createdAt"]})
        if rest_of == "/readme":
            for f in READMES:
                if page["files"].get(f) is not None:
                    return 200, page["files"][f]
            return 404, ""
        if rest_of.startswith("/commits"):
            return 200, json.dumps([{"commit": {"author": {"name": c["author"]["name"], "date": c["author"]["date"]},
                                                "committer": {"name": c["committer"]["name"], "date": c["committedDate"]}},
                                     "author": {"login": c["author"]["user"]["login"]} if c["author"]["user"] else None} for c in nodes])
        if rest_of.startswith("/releases"):
            out = [r["publishedAt"] for r in g["releases"]["nodes"] if r["publishedAt"] and not r["isDraft"] and (not day or r["publishedAt"][:10] <= day)]
            return 200, json.dumps([{"published_at": out[0]}] if out else [])
        if rest_of.startswith("/contributors") and day:
            # Their totals can't be had for a day in the past.
            return 404, ""
    if raw and raw.group(1) in ROOTS:
        text = page["files"].get(raw.group(1))
        return (200, text) if text is not None else (404, "")
    key = f"{day if not raw else ''} {url} {post}" if not raw else f"{nodes[0]['oid'] if nodes else 'HEAD'} {url}"
    kept = store.get(key)
    if kept:
        return kept
    if api:
        path = url[len("https://api.github.com/"):]
        if "/contents/" in path and day and nodes:
            path += f"?ref={nodes[0]['oid']}"
        status, body = rest(path)
        if status == 200 and "/contributors" in path:
            body = json.dumps([{k: c.get(k) for k in ("login", "type", "contributions")} for c in json.loads(body)])
        if status == 200 and "/contents/" in path:
            body = json.dumps([{k: c.get(k) for k in ("name", "type")} for c in json.loads(body)] if body.startswith("[") else [])
    elif raw:
        status, body = fetch(url.replace("/HEAD/", f"/{nodes[0]['oid']}/") if nodes else url)
    elif "api.osv.dev" in url:
        status, body = ask_osv(post, day)
    else:
        status, body = ask_registry(url, day)
    if status in (200, 404):
        store.put(key, status, body)
    return status, body


def gather(work, repolen, first=None):
    """`first`: only this many cases, to try it."""
    cases = json.load(open(f"{HERE}/cases.json"))["cases"][:int(first) if first else None]
    jobs = [{"slug": c["slug"], "world": "now", "day_text": ""} for c in cases]
    jobs += [{"slug": c["slug"], "world": "before", "day_text": c["before"]} for c in cases if c["before"]]
    done, failed = read_all(jobs, work, repolen)
    done.sort(key=lambda l: (json.loads(l)["slug"].lower(), json.loads(l)["world"]))
    with open(f"{HERE}/evidence.jsonl", "w") as f:
        # Nobody's address belongs in here.
        f.write("".join(re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+", "somebody", l) + "\n" for l in done))
    print("\n".join(failed))


def supplement(work, repolen):
    """Adds what ReapoLens reads since then to the 31 saved cases, as of the day they were saved. What
    was read on that day stays as it is; only the malware count is redone, because its rule changed."""
    snaps = f"{HERE}/../snapshots"
    day = (datetime.date(1970, 1, 1) + datetime.timedelta(days=int(open(f"{snaps}/DAY").read()))).isoformat()
    cases = json.load(open(f"{HERE}/../cases.json"))["cases"]
    done, failed = read_all([{"slug": c["slug"], "world": "before", "day_text": day} for c in cases], work, repolen)
    for line in done:
        d = json.loads(line)
        path = f"{snaps}/{d['slug'].replace('/', '__')}.evidence.json"
        old, new = json.load(open(path)), d["evidence"]
        for k in ("commits_read", "commits_back_to", "commits_all", "last_publish_days", "direct_deps", "install_script", "package_folder", "many_packages"):
            old[k] = new[k]
        if not old["package"]:
            for k in ("ecosystem", "package", "version", "vulns_current", "malicious_ever", "malware_now"):
                old[k] = new[k]
        elif new["package"] == old["package"] and new["malicious_ever"] >= 0:
            old["malicious_ever"] = new["malicious_ever"]
        with open(path, "w") as f:
            f.write(json.dumps(old, ensure_ascii=False, separators=(",", ":")))
    print(len(done), "supplemented", failed)


def read_all(jobs, work, repolen):
    """ReapoLens's own reading loop for each job, with this script as its network."""
    day0 = datetime.date(1970, 1, 1)
    store = Store(f"{work}/kept.sqlite")
    done, failed = [], []
    for i in range(0, len(jobs), 48):
        part = jobs[i:i + 48]
        read_pages([(j["slug"], j["day_text"]) for j in part], store)
        open_ = []
        for j in part:
            page = github_page(j["slug"], j["day_text"], store)
            if page and j["day_text"] and not (((page["repo"]["defaultBranchRef"] or {}).get("target") or {}).get("history") or {}).get("nodes"):
                failed.append(f"{j['slug']} before: no commits by {j['day_text']}")
            elif page:
                j["day"] = ((datetime.date.fromisoformat(j["day_text"]) if j["day_text"] else TODAY) - day0).days
                j["replies"] = []
                open_.append((j, page))
            else:
                failed.append(f"{j['slug']} {j['world']}: GitHub gave nothing")
        for _ in range(12):
            if not open_:
                break
            write_rows(f"{work}/in.jsonl", [{k: j[k] for k in ("slug", "world", "day", "replies")} for j, _ in open_])
            subprocess.run([repolen, "eval", "--outcomes", "--read", f"{work}/in.jsonl", f"{work}/out.jsonl"], check=True, cwd=os.path.dirname(os.path.dirname(HERE)))
            left, asks = [], []
            for (j, page), out in zip(open_, open(f"{work}/out.jsonl").read().splitlines()):
                d = json.loads(out)
                assert d["slug"] == j["slug"] and d["world"] == j["world"]
                if "ask" in d:
                    left.append((j, page))
                    asks += [(j, page, a) for a in d["ask"]]
                elif "failed" in d:
                    failed.append(f"{j['slug']} {j['world']}: {d['failed']}")
                else:
                    done.append(out)
            with concurrent.futures.ThreadPoolExecutor(8) as pool:
                for (j, _, a), (status, body) in zip(asks, pool.map(lambda x: answer(x[2]["url"], x[2]["post"], x[0], x[1], store), asks)):
                    j["replies"].append({"url": a["url"], "post": a["post"], "status": status, "body": body})
            open_ = left
        failed += [f"{j['slug']} {j['world']}: never ended" for j, _ in open_]
        for j in part:
            j.pop("replies", None)
        print(len(done), "read,", len(failed), "failed of", len(jobs), flush=True)
    return done, failed


if __name__ == "__main__":
    {"frame": frame, "repos": repos, "label": label, "gather": gather, "supplement": supplement}[sys.argv[1]](*sys.argv[2:])
