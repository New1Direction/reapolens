#!/usr/bin/env python3
"""
Optional 100% Offline Local Apple Silicon MLX Inference Adapter for ReapoLens

Supports zero-egress, $0 marginal-cost synthesis and forging on 16 GB Apple Silicon:
  - Enforces Metal cache cap (`2 GB`) via `mlx.core.set_cache_limit` to protect 16 GB unified memory.
  - Uses `mlx_lm` natively when installed + local weights exist (HF_HUB_OFFLINE=1 by default).
  - Supports `--probe` to report exact local Metal GPU, `mlx_lm`, and cached HuggingFace models honestly.
  - Never fabricates outputs when local runner/weights are missing; exits nonzero with clear install steps.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
import time


def probe_env() -> dict:
    info: dict = {
        "schema": "repolen-local-mlx/1",
        "mlx_core_available": False,
        "mlx_device": "",
        "mlx_lm_available": False,
        "cached_hf_models": [],
        "ready_for_offline_inference": False,
    }
    try:
        import mlx.core as mx  # type: ignore
        info["mlx_core_available"] = True
        info["mlx_device"] = str(mx.default_device())
    except Exception:
        pass
    try:
        import mlx_lm  # type: ignore
        _ = mlx_lm
        info["mlx_lm_available"] = True
    except Exception:
        pass
    hub_dir = os.path.expanduser("~/.cache/huggingface/hub")
    if os.path.isdir(hub_dir):
        for entry in sorted(glob.glob(os.path.join(hub_dir, "models--*"))):
            name = os.path.basename(entry).replace("models--", "").replace("--", "/", 1)
            info["cached_hf_models"].append(name)
    info["ready_for_offline_inference"] = bool(info["mlx_core_available"] and info["mlx_lm_available"] and info["cached_hf_models"])
    return info


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Offline Apple Silicon MLX inference adapter for ReapoLens")
    p.add_argument("--probe", action="store_true", help="Inspect local Metal/MLX readiness and cached models")
    p.add_argument("--model", default="", help="Local MLX/HuggingFace model ID or directory path")
    p.add_argument("--system", default="", help="System prompt")
    p.add_argument("--prompt", default="", help="User prompt")
    p.add_argument("--max-tokens", type=int, default=2048)
    p.add_argument("--cache-limit-gb", type=float, default=2.0, help="MLX Metal cache ceiling in GB (default 2.0 for 16 GB Mac)")
    p.add_argument("--allow-download", action="store_true", help="Allow HuggingFace download if model is not cached locally")
    args = p.parse_args(argv)

    if args.probe:
        print(json.dumps(probe_env(), indent=2))
        return 0

    if not args.model or not args.prompt:
        print("repolen-local-mlx: --model and --prompt are required (or pass --probe)", file=sys.stderr)
        return 2

    if not args.allow_download:
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"

    try:
        import mlx.core as mx  # type: ignore
        if hasattr(mx, "set_cache_limit"):
            mx.set_cache_limit(int(args.cache_limit_gb * 1024 * 1024 * 1024))
    except Exception as exc:
        print(f"repolen-local-mlx: mlx.core unavailable ({exc}). Install mlx on Apple Silicon.", file=sys.stderr)
        return 1

    try:
        from mlx_lm import generate, load  # type: ignore
    except Exception:
        print(
            "repolen-local-mlx: Python package `mlx-lm` is not installed yet. "
            "Install it with `pip install mlx-lm` and pre-cache a 4-bit model (e.g. `mlx-community/Qwen2.5-Coder-7B-Instruct-4bit`) "
            "for 100% offline $0 synthesis on 16 GB Apple Silicon.",
            file=sys.stderr,
        )
        return 1

    t0 = time.perf_counter()
    try:
        model, tokenizer = load(args.model)
        messages = []
        if args.system:
            messages.append({"role": "system", "content": args.system})
        messages.append({"role": "user", "content": args.prompt})
        if hasattr(tokenizer, "apply_chat_template"):
            formatted = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        else:
            formatted = f"{args.system}\n\n{args.prompt}"
        t_gen = time.perf_counter()
        text = generate(model, tokenizer, prompt=formatted, max_tokens=args.max_tokens, verbose=False)
        gen_s = max(1e-3, time.perf_counter() - t_gen)
        peak_gb = 0.0
        try:
            import mlx.core as mx  # type: ignore
            if hasattr(mx, "get_peak_memory"):
                peak_gb = round(mx.get_peak_memory() / (1024 * 1024 * 1024), 3)
        except Exception:
            pass
    except Exception as exc:
        print(f"repolen-local-mlx: inference failed for '{args.model}': {exc}", file=sys.stderr)
        return 1

    elapsed_ms = int((time.perf_counter() - t0) * 1000)
    out_tokens = max(1, len(text) // 4)
    approx_tokens = max(1, (len(args.system) + len(args.prompt) + len(text)) // 4)
    print(json.dumps({
        "schema": "repolen-local-mlx/1",
        "model": args.model,
        "text": text,
        "tokens": approx_tokens,
        "output_tokens": out_tokens,
        "tokens_per_sec": round(out_tokens / gen_s, 1),
        "peak_metal_gb": peak_gb,
        "elapsed_ms": elapsed_ms,
        "offline": not args.allow_download,
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
