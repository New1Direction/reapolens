# Shared Project Glossary: Apple Silicon Local RL Watchdog

Original external quotations (`EV-*`) are preserved verbatim even when their wording differs from canonical project terminology.

## Terminology

| Canonical Term | Definition | Aliases | Deprecated Terms | Context |
| --- | --- | --- | --- | --- |
| fallback event | A PyTorch MPS operator execution silently routed to CPU on Apple Silicon. | cpu fallback, mps fallback | silent slowdown | global |
| memory ceiling | The configured unified memory cap on the host Apple Silicon device (e.g. 16 GB). | ram cap | vram limit | global |
