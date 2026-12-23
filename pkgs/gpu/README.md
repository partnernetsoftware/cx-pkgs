# `pkgs/gpu`

GPU compute from cx through the system's own interface. Experimental (L2): the first step of the
plan in `company-dev-hub/docs/products/cx-gpu-npu-plan.md`. No third-party code and nothing
linked in: the system library is loaded at run time and the shader is written by cx itself.

| Module | What it does |
| --- | --- |
| `gpu.spv` | writes a SPIR-V compute module for an element-wise unsigned 32-bit formula, and evaluates the same formula on the CPU |
| `gpu.vk` | loads the system Vulkan library, picks a device and runs a compute shader over one buffer: submit, poll or wait, finish |
| `gpu.msl` | writes the same formula as Metal Shading Language source text |
| `gpu.mtl` | macOS: loads Metal and the Objective-C runtime, lets Metal compile the text, and runs the kernel with the same submit, poll or wait, finish calls (`gm_*`) |
| `gpu.hlsl` | writes the same formula as HLSL source text |
| `gpu.d3d` | Windows: loads Direct3D 12 and the system's shader compiler, picks an adapter (hardware first, the software adapter WARP otherwise), and runs the shader with the same calls (`gd_*`) |
| `gpu.gpu` | one set of calls over the three backends: finds a device (Metal, then Direct3D 12, then Vulkan), and runs on the CPU when there is none. Software devices are not taken unless asked for (`GG_ANY_DEVICE`) |
| `gpu.kern` | describes a kernel as data: up to four typed buffers (u32, i32, f32), eight parameters, arithmetic, comparisons, select, if/else and loops with a fixed upper bound. Every result is defined (wrapping integers, x/0 = 0, shifts masked to 5 bits, saturating float to integer conversion, reads outside a buffer give 0 and writes outside are dropped), and `gk_eval` runs it on the CPU |
| `gpu.ksl` | writes a `gpu.kern` kernel as Metal Shading Language and as HLSL text with those same results |
| `gpu.ksv` | writes a `gpu.kern` kernel as a SPIR-V compute module, word by word, for Vulkan |
| `gpu.gaio` | GPU jobs as operations of a `sys.aio` loop: a job started with `gg_submit` or `gg_kern_submit` is handed to a set, and a callback comes from the loop when the device is done; the loop goes on serving sockets and timers meanwhile |

```c
#pragma cx use gpu.spv
#pragma cx use gpu.vk

sp_op p[3];                       /* out[i] = in[i] * 3 */
unsigned int spv[SP_MAX_WORDS];
long nwords;
gv_ctx c;
gv_job j;
p[0].op = SP_X; p[1].op = SP_K; p[1].k = 3; p[2].op = SP_MUL;
sp_map_u32(p, 3, spv, SP_MAX_WORDS, &nwords);
if (gv_open(&c) == 0) {
    gv_submit(&c, spv, nwords, data, nbytes, (unsigned int)((n + SP_LOCAL - 1) / SP_LOCAL), &j);
    /* gv_poll(&c, &j) is 0 while the device works; other work can run here */
    gv_finish(&c, &j, data, nbytes);
    gv_close(&c);
}
```

The same through the common calls, which choose the backend and fall back to the CPU:

```c
#pragma cx use gpu.spv
#pragma cx use gpu.gpu

gg_ctx c;
gg_job j;
gg_open(&c, 0);                   /* never fails for lack of a device */
gg_submit(&c, p, 3, data, n, &j);
gg_finish(&c, &j, data);
printf("%s on %s\n", gg_backend_name(&c), gg_name(&c));   /* "metal on Apple M4 Pro", "cpu on cpu" */
gg_close(&c);
```

A kernel with several buffers, built once and run wherever `gg_open` landed:

```c
#pragma cx use gpu.kern
#pragma cx use gpu.gpu

static gk_kern k;
gk_args g;
int A, B, i;
gk_begin(&k);
A = gk_buffer(&k, GK_F32, GK_READ);
B = gk_buffer(&k, GK_F32, GK_WRITE);
i = gk_index(&k);
gk_store(&k, B, i, gk_un(&k, GK_SQRT, gk_load(&k, A, i)));   /* b[i] = sqrt(a[i]) */
gk_end(&k);                                                   /* 0, or the first error */

memset(&g, 0, sizeof(g));
g.buf[0] = a; g.len[0] = n;
g.buf[1] = b; g.len[1] = n;
g.count = n;
gg_kern_submit(&c, &k, &g, &j);   /* Metal or Direct3D 12 device, otherwise gk_eval on the CPU */
gg_kern_finish(&c, &j);
```

Kernels go to the device on Metal, Direct3D 12 and Vulkan, and to `gk_eval` when the context
is the CPU (`gg_kern_on_device` says which). Each backend keeps the last eight compiled kernels of a
context, so only the first job of a kernel pays for compiling it (`gg_kern_reused` counts the
jobs that did not). Integer results are the same bit for bit on every backend; float
results are computed with the device's own single-precision arithmetic (Metal's fast-math is
turned off for kernels) and the check allows a relative 1e-5. One difference is allowed and
counted by the check: a device may treat a float below the smallest normal magnitude as zero
(Direct3D requires it), where the CPU keeps it.

Results are 0 or `-errno`; `gv_open` returns `-ENOENT` when the machine has no Vulkan library and
`-ENODEV` when it has no usable device, so a caller can fall back to `sp_eval_u32` on the CPU.

## Platforms

| Target | Interface | State |
| --- | --- | --- |
| macOS arm64 | Metal (`gpu.mtl`) | **run on a real GPU**: Apple M4 Pro, in CI (`CHECK_GPU metal name=Apple M4 Pro`) |
| macOS x86_64 | Metal (`gpu.mtl`) | built and run in CI since the floor moved to cx 0.5.151 (0.5.147 left the stack misaligned for the call into the Objective-C runtime); the checks print which device the hosted Intel Mac offers, and it is not counted as a GPU result here |
| Windows x86_64, arm64 | Direct3D 12 (`gpu.d3d`) | software adapter only (WARP, on CI runners): proves the path, **not yet run on a GPU** |
| Windows x86_64, arm64 | Vulkan (`gpu.vk`) | second choice on Windows; run only under Wine on a CPU device, **not yet run on a GPU** |
| Linux x86_64 | Vulkan (`gpu.vk`) | both backends; Mesa lavapipe only (a CPU Vulkan device), **not yet run on a GPU** |
| Linux arm64 | Vulkan (`gpu.vk`) | `--via-tape` only: the default backend writes no dynamic ELF (`CXM-dynamic-elf-target`); not run |

A software device executes the same shader through the same calls on the CPU. It shows that the
interface is driven correctly; it says nothing about a GPU driver or about speed. The only
hardware result so far is Metal on the M4 Pro. `gv_open` returns `-ENOENT` on macOS unless the
user installed a Vulkan layer as `libvulkan.1.dylib`; `gd_open` and `gm_open` return `-ENOENT`
off their own system.

Limits: one storage buffer per job, host-visible memory (the data is copied in and out), one
context per thread, a pipeline is built for every job. The formula language covers
`+ - * & | ^ << >>` on unsigned 32-bit values; it exists to prove the path, the plan replaces it
with code generated from cx functions.

## Checks

`cx run pkgs/gpu/check-gpu.cx` from the repository root. Part 1 (the SPIR-V writer) runs
everywhere. Part 2 runs three formulas over 100000 elements on the device and compares every
element with the CPU, keeps two jobs in flight, and checks refusals; without a Vulkan device it
prints `CHECK_GPU SKIP device` and stays green. Part 3 (the MSL writer) runs everywhere; part 4
repeats part 2 on the Metal device and checks that a shader that does not compile is refused with
Metal's message, or prints `CHECK_GPU SKIP metal`. `--need-device` fails unless part 2, 4 or 6
ran on a device. Part 5 (the HLSL writer) runs everywhere; part 6 repeats part 4 through
Direct3D 12 and prints `CHECK_GPU d3d12 name=... software=0|1`, or `CHECK_GPU SKIP d3d12`.
Part 7 runs the common calls three times (forced to the CPU, the default search, software
devices allowed) and prints `CHECK_GPU front <label> backend=... software=... name=...`.
`cx run pkgs/gpu/check-kern.cx` covers kernels: builder refusals, three kernels (integer edge
cases, floats with NaN and infinities, nested loops with out-of-range stores) compared with the
same computation written directly in C, the two shader texts, and the same kernels through
`gg_kern_submit` forced to the CPU, on the default device and with software devices allowed. It
prints `CHECK_KERN run <label> backend=... on_device=0|1` and how many floats were bit-exact.
It ends with timings of the float kernel over 1024 to 2097152 elements (`CHECK_KERN time n=...
device_ms=... again_ms=... c_ms=... eval_ms=...`): the device call from submit to finish, twice,
against the same computation in C compiled by cx on one thread and against `gk_eval`.
Before the timings it builds sixteen random integer kernels from fixed seeds (every operator
with its edge cases, casts, selects, loads and stores inside and outside the buffers, nested
`if` / `else` and loops) and requires the device result to equal `gk_eval` bit for bit:
`CHECK_KERN random kernels=16 built=... same=... backend=...`. Random float kernels are not
compared: without a fixed error bound a difference would say nothing.

### Memory that stays on the device

`gg_kern_submit` copies every buffer to the device and the written ones back. For data that
several jobs work on, or large data, allocate it once with `gg_mem_new(&c, elements, &m)`, fill
it through `gg_mem_ptr(&m)` and submit with `gg_kern_submit_mem(&c, &k, &g, mems, &j)`; finish
with `gg_kern_finish` as before and read the results through `gg_mem_ptr`. On Metal and Vulkan
the device works on that memory itself (`gg_mem_inplace` is 1) and a job copies nothing. On
D3D12 the same holds on an adapter that shares its memory with the CPU (integrated graphics,
the WARP software device): the buffer sits on a custom heap the CPU can map. An adapter with
memory of its own refuses such a heap; there the memory is ordinary memory and each job still
copies (`gg_mem_inplace` is 0). On the CPU nothing is copied either way. Leave the memory alone while a job that uses
it runs. check-kern prints both ways side by side: `CHECK_KERN mem n=... copy_ms=... mem_ms=...`.

### Small jobs

A device costs a fixed amount per job, so small jobs are faster on the CPU. `gg_small(&c, n)`
keeps kernel jobs of fewer than `n` elements on the CPU (`gk_eval`) even when the context has a
device; `gg_small(&c, 0)`, the state after `gg_open`, sends everything to the device.
`GG_SMALL_DEFAULT` is 256: the CPU side is the interpreter `gk_eval`, about a microsecond per
element for a kernel of forty operations on an Apple M4 Pro, and a device job there costs about
0.2 ms before the first element, so the device wins from a few hundred elements. Against the
same computation written in C the point is about 16 thousand elements with copied buffers;
that comparison will matter once kernels can be compiled for the CPU as well.
`--emit FILE` writes a module for `spirv-val`. To get a device on a Linux machine without a GPU,
install Mesa's lavapipe (`mesa-vulkan-drivers` on Debian and Ubuntu).

## Waiting on Direct3D 12

`gg_wait`, `gg_finish` and `gg_kern_finish` ask the fence again and again for the first two
milliseconds and then block on the fence's event (`ID3D12Fence::SetEventOnCompletion`), so the
call returns when the queue reaches the fence. A sleep of one millisecond would return at the
next tick of the Windows timer instead, 15.6 ms later by default. `gg_event_waits` counts the
waits that ended this way.

## Jobs in an event loop

`gpu.gaio` puts GPU jobs next to sockets and timers in one `sys.aio` loop, so a program never
blocks in `gg_wait`:

```c
#pragma cx use gpu.gpu
#pragma cx use gpu.gaio
#pragma cx use sys.aio

static void done(ga_set *s, ga_job *a, int res, void *ctx) {
    /* res 0: the writable buffers hold the result; -ECANCELED; or the device's error.
       The job is released already: buffers, kernel and records are yours again. */
}

ga_open(&set, L, &c, 0);
gg_kern_submit(&c, &kern, &args, &job);
ga_start_kern(&set, &a, &job, done, 0);
sy_aio_run(L);                    /* serves everything else while the device works */
ga_close(&set);
```

A cancelled job (`ga_cancel`, or `sy_aio_cancel` on its record) is reported with `-ECANCELED`
only when the device is done with it: a dispatch cannot be recalled on Vulkan, Metal or
Direct3D 12, and it writes into the buffers when it ends, so the buffers are not free earlier.

While a set has jobs the loop asks them "done yet?" in every pass and sleeps at most 200
microseconds at a time (an idle source of `sys.aio`); a set without jobs costs nothing. That is
the single-thread form. When `sys.aio` can be woken from another thread, a waiting thread
replaces the polling behind the same calls.

`cx run pkgs/gpu/check-gaio.cx` runs a TCP exchange over loopback, a repeating timer, a formula
job and eight kernel jobs in one loop, on the device and on a CPU context, and checks the cancel
rules. Like the other checks it says which backend it ran on; only Metal on an Apple M4 Pro is
GPU hardware so far.
