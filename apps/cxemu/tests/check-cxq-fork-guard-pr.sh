#!/bin/sh
# End-to-end check of the job-started hook against pull_request event payloads (usage: check-cxq-fork-guard-pr.sh GUARD_BINARY).
# Same-repository PR with "pr_same_repo 1": allowed. Fork PR, deleted head repo, other repo's payload, garbled/missing payload,
# no opt-in, pull_request_target: refused (exit 1 or 2). Prints "CHECK_FORK_GUARD_PR failed=N passed=M".
G=${1:?guard binary}; T=$(mktemp -d); trap 'rm -rf $T' EXIT; f=0; p=0
ev() { printf '{"repository":{"full_name":"%s"},"pull_request":{"head":{"repo":%s}}}' "$1" "$2" > "$T/$3"; }
ev a/b '{"full_name":"a/b","fork":false}' same.json
ev a/b '{"full_name":"evil/b","fork":true}' fork.json
ev a/b '{"full_name":"a/b","fork":true}' forksame.json
ev a/b null deleted.json
ev c/d '{"full_name":"a/b","fork":false}' other.json
printf '{broken' > "$T/bad.json"
printf 'repo a/b\nevent push\npr_same_repo 1\n' > "$T/optin"
printf 'repo a/b\nevent push\nevent pull_request\n' > "$T/noopt"
run() { # name want policy event ref payload
  CXQ_POLICY=$T/$3 GITHUB_REPOSITORY=a/b GITHUB_EVENT_NAME=$4 GITHUB_REF=$5 GITHUB_EVENT_PATH=$T/$6 "$G" >"$T/out" 2>&1; rc=$?
  if { [ "$2" = ok ] && [ $rc = 0 ]; } || { [ "$2" = no ] && [ $rc != 0 ]; }; then p=$((p+1)); else f=$((f+1)); echo "FAIL $1 rc=$rc: $(cat $T/out)"; fi
}
PR=refs/pull/7/merge
run same-repo-pr          ok optin pull_request $PR same.json
run fork-pr               no optin pull_request $PR fork.json
run fork-flag-same-name   no optin pull_request $PR forksame.json
run deleted-head-repo     no optin pull_request $PR deleted.json
run payload-of-other-repo no optin pull_request $PR other.json
run garbled-payload       no optin pull_request $PR bad.json
run missing-payload       no optin pull_request $PR nothere.json
run no-optin-same-repo    no noopt  pull_request $PR same.json
run target-event          no optin pull_request_target $PR same.json
run push-still-ok         ok optin push refs/heads/main same.json
run pr-with-branch-ref    no optin pull_request refs/heads/main same.json
echo "CHECK_FORK_GUARD_PR failed=$f passed=$p"; [ $f = 0 ]
