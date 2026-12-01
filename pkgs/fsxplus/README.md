# `pkgs/fsxplus`

Bounded `stat` wrapper (`fp_stat`, `fp_lstat`) and `max_depth`-pruning directory walker (`fp_walk_open`, `fp_walk_next`, `fp_walk_close`) for `.cx` (`#pragma cx use fsxplus.fsxplus`).

Kept as a separate package (`pkgs/fsxplus`) rather than modifying `pkgs/fsx/fs.cx` so `pkgs/fsx` remains byte-identical with `unisacc/ext/fsx` for MIG-CD pin verification.
