# `pkgs/fsxplus`

Bounded `stat` wrapper (`fp_stat`, `fp_lstat`) and `max_depth`-pruning directory walker (`fp_walk_open`, `fp_walk_next`, `fp_walk_close`) for `.cx` (`#pragma cx use fsxplus.fsxplus`).

A separate package (`pkgs/fsxplus`): new filesystem capabilities go here rather than into `pkgs/fsx/fs.cx`, which keeps the shape it had when it came from the retired `unisacc`.
