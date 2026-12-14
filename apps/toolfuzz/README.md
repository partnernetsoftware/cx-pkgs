# toolfuzz

A reproducible fuzzer for `apps/cxawk`, `apps/cxsed` and `apps/cxbuild`.

```
toolfuzz --tool awk|sed|make --exe PATH --dir DIR [--ref PATH] [--seed N] [--start N]
         [--cases N] [--time-ms N] [--corpus FILE]... [--diff] [--keep N]
```

## Cases

Case K of seed S is always the same program (awk), script (sed) or makefile (make), the same
input and the same arguments, so `--seed S --start K --cases 1` reruns one case.

- Half of the cases are generated from a small grammar of the tool's language: awk patterns,
  actions, expressions, built-in calls, printf formats, getline forms and EREs; sed addresses,
  commands, `s` flags, labels and branches; make macros of every flavour, rules, recipes with
  prefixes, functions, conditionals, `define`, `eval`, pattern and suffix rules.
- The other half are byte-level mutations of seeds read from the tool's test tables
  (`--corpus FILE`: the program, script or makefile field of each `g_cases` row): byte flips,
  token inserts, deletions, duplications, splices with another seed, truncation, and nesting
  (wrapping a slice in up to 200 brackets or calls, and now and then in 2000 to 30000, past
  the tools' nesting caps).
- Makefiles that mention `MAKE` are skipped (a recursive make would run the fuzzer's tool
  without limits).

## Runs and findings

Each case runs in `DIR/case` through `/bin/sh` with `ulimit -t 10` (CPU seconds),
`ulimit -v 2097152` (KiB of address space) and `ulimit -f 4096` (blocks of output), an empty
environment with `PATH=/nonexistent` (commands that scripts run are not found), and a
wall-clock deadline (`--time-ms`, default 5000) that kills the process group. SIGXFSZ,
SIGXCPU and SIGPIPE get their default actions back first, since an ignored signal stays
ignored across exec.

A finding is:

| Kind | Meaning |
| --- | --- |
| `crash` | ended by a signal other than SIGPIPE (SIGPIPE ends any writer whose reader went away, as for `print \| "cmd"` when `cmd` is not found) |
| `hang` | past the deadline or the CPU limit |
| `output-cap` | past the output limit (SIGXFSZ) |
| `silent-exit` | a non-zero exit with nothing on stderr (not counted when the program holds `exit` or `-q`) |

With `--ref PATH` (for example `/usr/bin/awk`) the same case is run with the reference tool:
a hang or output past the cap is not kept when the reference loops, writes past the cap or
reports memory exhausted too (the script never ends), and a crash where the reference shows
that is marked `ref=exhausted` (the reference ran out of a resource too: memory for a script
that grows without bound, or its parser stack for very deep nesting). `--diff` (awk and sed) records generated cases where both
tools exit 0 with different output (record only, never a failure).

Findings and differences are copied to `DIR/findings/` (`--keep N` of each, default 20) with
the program, the input, the arguments and stderr. Output: `FINDING` and `DIFF` lines, then

```
TOOLFUZZ tool=T seed=S start=I cases=N seeds=K findings=F confirmed-by-ref=R diffs=D setup-errors=E
```

Exit status: 0 without findings, 1 with findings, 2 for a usage or setup error.

## Known open findings

- Memory exhaustion: when a script grows without bound (a `b` loop that queues `a` text or
  doubles the pattern space, an awk string doubled in a loop), the tools end by SIGSEGV instead
  of "out of memory", because the cx prelude `malloc` does not return a null pointer when the
  address-space limit is reached (cx 0.5.127 and 0.5.123). Such crashes are marked
  `ref=exhausted` when the reference tool reports memory exhausted.

## Verification

`cx apps/toolfuzz/tests/check-toolfuzz.cx --` builds the four programs, checks each kind of
finding on stand-in tools (and that SIGPIPE, an error with a message, and a loop that the
reference shares are not findings, and that a case is reproducible), then runs 1000 cases of
seed 21 against each tool and requires no finding. The seed needs no reference, so the check
runs the same without `/usr/bin/awk`, `sed` or `make`.
