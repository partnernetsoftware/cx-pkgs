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

Results are 0 or `-errno`; `gv_open` returns `-ENOENT` when the machine has no Vulkan library and
`-ENODEV` when it has no usable device, so a caller can fall back to `sp_eval_u32` on the CPU.

## Platforms

| Target | Interface | State |
| --- | --- | --- |
| macOS arm64 | Metal (`gpu.mtl`) | **run on a real GPU**: Apple M4 Pro, in CI (`CHECK_GPU metal name=Apple M4 Pro`) |
| macOS x86_64 | Metal (`gpu.mtl`) | known break on the 0.5.147 floor (that compiler leaves the stack misaligned for the call into the Objective-C runtime); fixed in cx 0.5.150, not yet run |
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
`--emit FILE` writes a module for `spirv-val`. To get a device on a Linux machine without a GPU,
install Mesa's lavapipe (`mesa-vulkan-drivers` on Debian and Ubuntu).
