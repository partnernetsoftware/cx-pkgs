# `pkgs/npu`

Running models on a neural processor (NPU) from cx, through the system's own model runtime.
Experimental (L2): the first step of stage N1 of the plan in
`company-dev-hub/docs/products/cx-gpu-npu-plan.md`. No third-party code, no converter and
nothing linked in: the model file is written by cx itself and the system library is loaded at
run time.

An NPU is not a processor a program can hand arbitrary code to. Each system exposes it only as
"run this model": Core ML on macOS, Windows ML on Windows. So this package is a model runner,
unlike `pkgs/gpu`, which runs computations a program describes.

| Module | What it does |
| --- | --- |
| `npu.mlw` | a small neural network as data (fully connected layers with an optional ReLU, tanh or sigmoid, 32-bit floats), `nw_eval` to compute it on the CPU, and `nw_write_mlmodel` to write it as a Core ML `.mlmodel` file, field by field |
| `npu.coreml` | macOS: loads Core ML and the Objective-C runtime, lets Core ML compile and load a `.mlmodel` file, and runs predictions (`cm_*`). `cm_devices` reports whether Core ML lists a Neural Engine on this machine |
| `npu.rt` | one set of calls over what the system offers: Core ML where it exists, the CPU (`nw_eval`) everywhere else. `nr_open` never fails for lack of a runtime |

```c
#pragma cx use npu.mlw
#pragma cx use npu.coreml

nw_net net;
cm_ctx c;
cm_model m;
nw_begin(&net, 4);
nw_dense(&net, 8, w1, b1, NW_RELU);
nw_dense(&net, 3, w2, b2, NW_NONE);
nw_end(&net);
n = nw_write_mlmodel(&net, bytes, cap);         /* then write `bytes` to net.mlmodel */

cm_open(&c);
cm_load(&c, &m, "net.mlmodel", CM_UNITS_CPU_NPU);
cm_predict(&c, &m, "x", in, 4, "y", out, 3);
cm_unload(&c, &m);
cm_close(&c);
```

Most programs want `npu.rt`, which hides the file and the platform:

```c
#pragma cx use npu.mlw
#pragma cx use npu.rt

nr_ctx c;
nr_model m;
nr_open(&c, 0);                                 /* Core ML on macOS, the CPU elsewhere */
nr_load(&c, &m, &net, NR_ALLOW_NPU);            /* the runtime may use the neural processor */
nr_predict(&c, &m, in, out);
nr_unload(&c, &m);
nr_close(&c);
```

## What is and is not known about where a model ran

`cm_load` takes a permission (`CM_UNITS_CPU`, `CM_UNITS_CPU_GPU`, `CM_UNITS_CPU_NPU`,
`CM_UNITS_ALL`), and Core ML decides layer by layer. A small model can stay on the CPU even
when the Neural Engine is allowed. These calls do not report which processor ran a prediction;
the check prints what the machine has and what was allowed.

The numbers give indirect evidence, and the check prints it (`CHECK_NPU evidence ...`): the
Neural Engine computes in 16-bit floats, the CPU in 32-bit floats, and `CM_UNITS_CPU_NPU` does
not allow the GPU. On an Apple M4 Pro two wider networks (1024 wide with four hidden layers,
2048 wide with three) gave results that differ from the CPU-only ones in all 64 outputs by
about 0.0008 relative, the size of 16-bit rounding, so the Neural Engine computed them; the
small networks gave bit-identical results, so Core ML kept them on the CPU. That is one
machine and one run of CI, not a rule about sizes. Asking Core ML
for its plan (`MLComputePlan`) needs a completion callback on a system thread, which cx code
cannot receive yet.

## Checking

`cx run pkgs/npu/check-npu.cx` from the repository root. The writer and the CPU evaluator are
checked everywhere; the model file is byte for byte what the published format's own encoder
produces for the same network (compared once by hand with the format definitions, not in the
check). The Core ML part runs on macOS only and compares predictions of a small and a larger
network with `nw_eval` within a tolerance, since the Neural Engine computes in 16-bit floats.
Elsewhere the part reports itself as skipped.
