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

Results are 0 or `-errno`; `gv_open` returns `-ENOENT` when the machine has no Vulkan library and
`-ENODEV` when it has no usable device, so a caller can fall back to `sp_eval_u32` on the CPU.

## Platforms

| Target | State |
| --- | --- |
| Linux x86_64 | runs on both backends; verified on Mesa lavapipe (a CPU Vulkan device), not yet on GPU hardware |
| Linux arm64 | `--via-tape` only: the default backend writes no dynamic ELF (`CXM-dynamic-elf-target`) |
| Windows x86_64, arm64 | builds; calls go through `sys.winbridge`; not yet run on a machine with `vulkan-1.dll` |
| macOS arm64, x86_64 | `gpu.mtl` through Metal (CI prints `CHECK_GPU metal name=...` when the runner has a Metal device). `gv_open` returns `-ENOENT` there unless the user installed a Vulkan layer as `libvulkan.1.dylib` |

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
Metal's message, or prints `CHECK_GPU SKIP metal`. `--need-device` fails unless part 2 or part 4
ran on a device.
`--emit FILE` writes a module for `spirv-val`. To get a device on a Linux machine without a GPU,
install Mesa's lavapipe (`mesa-vulkan-drivers` on Debian and Ubuntu).
