# Problem and Evidence Brief: Apple Silicon Local RL Watchdog

Layer: **WHY** (Problem, verified evidence, and intended outcome)

## Problem

### PROB-1: Undetected MPS CPU fallback, unified memory exhaustion, and step-time throttling

- **Statement**: Developers training RL agents locally on 16 GB Apple Silicon hit silent MPS-to-CPU dispatch, unified memory swap cliffs, and step-time throttling while heavy profilers distort training throughput.
- **Intended Outcome**: Detect fallback events, unified memory ceiling pressure, and sustained step-time drift offline in <=50 ms with <32 MB peak RSS.
- **Evidence IDs**: EV-001, EV-002

## Non-Goals

- Hosted SaaS experiment tracking dashboard
- Custom Metal kernel compilation

## Supporting Evidence (Original Quotations Preserved Verbatim)

- **EV-001** (GitHub, 2026-12-01, verified; quotation establishes what was said, not underlying factual truth):
  > PyTorch MPS causes a silent slowdown when ops fall back to CPU on 16 GB M4 and slows PPO rollouts by 8x.
  Source: https://github.com/pytorch/pytorch/issues/14011
- **EV-002** (Reddit, 2026-12-05, verified; quotation establishes what was said, not underlying factual truth):
  > Training Gymnasium agents locally on M4 16GB silently swaps until macOS kills the process; existing profilers add 30% overhead.
  Source: https://reddit.com/r/reinforcementlearning/comments/mps1
