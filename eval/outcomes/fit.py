#!/usr/bin/env python3
"""Fits the verdict's weights to the outcome set's train part and compares them with the hand-set
ones on its validation part. Standard library only.

    repolen eval --outcomes --factors <work>/factors.jsonl     (train and validation, never test)
    python3 -I eval/outcomes/fit.py <work>/factors.jsonl

Weights are fitted on the evidence as it stood a year before. Today's evidence gives the label away:
"good" means released in the last year, and whoever released also pushed. (The first fits used both;
they looked much better than they were.)

The rule for using fitted weights: on validation they must cost less than the hand-set ones as it
stood a year before and rank no worse, and neither may get worse on today's evidence.
"""
import collections, json, math, sys

PRIOR = {"abandonment": -1.75, "security": -3.5, "legal": -3.5, "immaturity": -2.2, "obsolescence": -2.5}
# Being archived or deprecated is what the abandonment signals are about. The set has no tiny or
# brand-new repos, so it can't say what immaturity weighs; it says nothing about licenses either. A
# first fit over immaturity too scored better here, but only by making "has a README" worth -2.4,
# which is a lower base risk for everything and not something these repos can show.
FIT = {"abandonment"}
# These weigh as much as the part of a year that was seen.
SCALED = {"people_1": 1.2, "people_0": 0.6}
# A verdict shows each signal as good or bad news. Without this, loose fits made "1,000 stars" bad
# news, to make up for the same stars counting twice.
GOOD_NEWS = {"push_30", "push_180", "people_2", "people_5", "top_35", "stars_1000", "release_365", "commits_20"}
# Statements, not measurements: too few of them, and what they mean isn't in question.
KEEP = {"archived", "deprecated", "yanked", "readme_over", "readme_kept", "readme_early", "license_none", "license_other"}
VIEWS = ("View.Hidden", "View.Before")
# Half of the set ended badly, which is far more than in life. Repos are weighted so that a third
# did: the risk the hand-set model starts from before it sees any evidence.
BAD_SHARE = 1 / 3


def sigmoid(x):
    return 1 / (1 + math.exp(-x))


def extra(r):
    """Signals ReapoLens reads but gives no weight yet. They start at 0."""
    out = []
    if 0 <= r["released"] <= 365:
        out.append(("release_365", "abandonment"))
    if r["commits"] >= 20:
        out.append(("commits_20", "abandonment"))
    return out


def load(path, more):
    out = []
    for line in open(path):
        r = json.loads(line)
        if r["view"] not in VIEWS:
            continue
        fs = [(i, h, w) for i, h, w in r["factors"]] + ([(i, h, 0.0) for i, h in extra(r)] if more else [])
        out.append({"split": r["split"], "view": r["view"], "bad": r["want"] == "avoid", "factors": fs})
    return out


def part(i, own):
    return own / SCALED[i] if i in SCALED else 1


def risk(r, w):
    z = dict(PRIOR)
    for i, h, own in r["factors"]:
        z[h] += w[(i, h)] * part(i, own) if (i, h) in w else own
    s = {h: sigmoid(v) for h, v in z.items()}
    ok = 1.0
    for v in s.values():
        ok *= 1 - v
    return 1 - ok, s


def call(p):
    use, caution, avoid = 3 * p, 0.5 + p, 2 * (1 - p)
    return "avoid" if avoid <= caution and avoid <= use else "caution" if caution <= use else "use"


def score(rs, w):
    cost = 0
    right = collections.Counter()
    n = collections.Counter()
    ps = {True: [], False: []}
    false_use = 0
    for r in rs:
        p = round(risk(r, w)[0] * 100) / 100
        c = call(risk(r, w)[0])
        ps[r["bad"]].append(p)
        n[r["bad"]] += 1
        right[r["bad"]] += c == ("avoid" if r["bad"] else "use")
        cost += {"use": 3, "caution": 1, "avoid": 0}[c] if r["bad"] else {"use": 0, "caution": 1, "avoid": 2}[c]
        false_use += r["bad"] and c == "use"
    wins = sum((b > g) + (b == g) / 2 for b in ps[True] for g in ps[False])
    return {"cost": cost, "balanced": round(50 * (right[True] / n[True] + right[False] / n[False]), 1), "rank": round(wins / (n[True] * n[False]), 3), "bad called use": false_use}


def fit(rs, pull, steps=1500, rate=1.0):
    hand = {}
    for r in rs:
        for i, h, own in r["factors"]:
            if h in FIT and i not in KEEP:
                hand[(i, h)] = SCALED.get(i, own)
    w = dict(hand)
    rs = [r for r in rs if r["view"] == "View.Before"]
    n = {v: collections.Counter(r["bad"] for r in rs if r["view"] == v) for v in VIEWS}
    share = {True: BAD_SHARE, False: 1 - BAD_SHARE}
    for _ in range(steps):
        g = {k: pull * (w[k] - hand[k]) for k in w}
        for r in rs:
            p, s = risk(r, w)
            p = min(max(p, 1e-6), 1 - 1e-6)
            weight = share[r["bad"]] / n[r["view"]][r["bad"]]
            slope = -(1 / p) if r["bad"] else 1 / (1 - p)
            for i, h, own in r["factors"]:
                if (i, h) in g:
                    g[(i, h)] += weight * slope * (1 - p) * s[h] * part(i, own)
        for k in w:
            w[k] -= rate * g[k]
            w[k] = min(w[k], 0.0) if k[0] in GOOD_NEWS else max(w[k], 0.0)
    return hand, w


def main(path):
    costs = []
    for more in (False, True):
        rs = load(path, more)
        train = [r for r in rs if r["split"] == "train"]
        print("\nwith signals that have no weight yet" if more else "same signals as now")
        for name, w in [("hand-set", {})] + [(f"pull {p}", fit(train, p)[1]) for p in (0.1, 0.03, 0.01, 0.003, 0.001)]:
            print(f"  {name}")
            for sp in ("train", "validation"):
                for v in VIEWS:
                    print(f"    {sp:<11}{v[5:]:<8}", score([r for r in rs if r["split"] == sp and r["view"] == v], w))
            costs.append((sum(score([r for r in rs if r["split"] == "validation" and r["view"] == v], w)["cost"] for v in VIEWS), name, more))
            if w:
                print("     ", ", ".join(f"{i} {x:+.2f}" for (i, h), x in sorted(w.items())))

    print("\nvalidation cost, both views together:")
    for cost, name, more in sorted(costs):
        print(f"  {cost}  {name}{', new signals too' if more else ''}")


main(sys.argv[1])
