#!/bin/sh
# ub-scan launcher wrapper (U12-H2 follow-up; prepared, not yet run: waits for 2:cc go).
# Installed as ./unisacc.com inside a PRIVATE git-archive tree of unisacc, never in the shared checkout.
# Refuses anything that could reach the shared devsvc, mux or sockets under the real HOME;
# passes everything else to the installed launcher named by UBSCAN_REAL (absolute path).
# The scan driver sets HOME, TMPDIR, XDG_* to private dirs and runs each check under
# setsid with a 60 s deadline, killing the whole process group by PGID.
set -u
real=${UBSCAN_REAL:?UBSCAN_REAL must name the installed unisacc.com}
real_home=${UBSCAN_REAL_HOME:?UBSCAN_REAL_HOME must name the real home to fence off}
log=${UBSCAN_LOG:-/dev/null}
refuse() { printf 'ubscan-wrapper\tREFUSED\t%s\t%s\n' "$1" "$*" >>"$log"; echo "ubscan-wrapper: refused: $1" >&2; exit 97; }
case "$HOME" in "$real_home"|"$real_home"/*) refuse real-home-in-env ;; esac
for a in "$@"; do
  case "$a" in
    *devsvc*) refuse devsvc ;;
    *mux*|*tmux*) refuse mux ;;
    *reaper*) refuse reaper ;;
    *release-*|*publish*) refuse release ;;
    "$real_home"/*) refuse real-home-path ;;
  esac
done
printf 'ubscan-wrapper\tPASS\t%s\n' "$*" >>"$log"
exec /bin/sh "$real" "$@"
