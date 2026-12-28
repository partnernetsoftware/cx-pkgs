# `cxsh`

`cxsh` is a POSIX shell written in pure `cx` from the text of IEEE Std 1003.1-2024 (XCU 2
"Shell Command Language", the `sh` utility page and the pages of the built-in utilities). It is
the shell `cxbuild` recipes can run under (`SHELL=cxsh`, commands run as `cxsh -ec`).

```
cx build apps/cxsh/cxsh.cx -o cxsh
./cxsh [-efimnuvx] [-o option]... [script [arg...]]
./cxsh [-efimnuvx] [-o option]... -c command_string [command_name [arg...]]
./cxsh [-efimnuvx] [-o option]... -s [arg...]
```

**Systems.** cxsh runs on Linux, macOS and Windows. Windows has no fork: utilities start
through `sy_proc_spawn` on the shell's descriptors 0-2 with the redirections applied around the
start (descriptors above 2 are not passed), every subshell re-executes cxsh with a state file
(see Subshells), and job control is the shell's own job table (no terminal groups: `set -m` is accepted, jobs read the console and do not ignore `SIGINT`; `kill -STOP` and `kill -CONT` suspend and resume a process through ntdll; the job table reports the suspended job as Stopped and the resumed one as Running; `^Z` from the console is not delivered yet). `CXSH_SUBSHELL=spawn`
selects the same no-fork path on POSIX, where `check-cxsh-spawn` runs the whole suite on it.
Job control and the terminal handling are tested on Linux; on
macOS they use the same std calls (whose terminal and wait behaviour std checks natively), but
the cxsh suites have not yet run natively there.

## Scope

- **Interactive and non-interactive.** The shell is interactive with `-i`, or when there is no
  `-c` and no script operand and standard input and standard error are terminals.
- **History and a small line editor.** An interactive shell on a terminal keeps a command history list for
  `fc` and reads each command line itself in raw mode: Left/Right/Home/End, Backspace/Delete, `^A ^E ^B ^F ^K ^U ^W ^L`,
  Up/Down through the history (single-line entries), Tab completion of file names (common prefix, then the list),
  `^C` drops the line, `^D` at an empty line ends the input. It writes only `ESC[nC`, `ESC[nD` and `ESC[K`, so it works
  on every terminal and on a Windows console in VT mode; the cursor moves and deletes by whole UTF-8 characters and counts
  two cells for East Asian wide ones (a line that wraps can leave the cursor a cell off until Enter). `TERM=dumb` and a non-terminal input use the plain read. `set -o vi` is refused. Bytes are
  handled in the POSIX locale. `--test-edit` (test only) runs the editor on any standard input.
- **One command at a time.** Input is parsed one complete command, run, then the next is read,
  so `alias` and `set -n` affect what follows. Standard input is read one byte at a time, so a
  utility started by a script read from standard input reads the rest of that input.
- **No other shell.** External utilities are found on `PATH` by cxsh and started with `fork` and
  `execve`. `eval`, `.`, `$( )` and backquotes use cxsh's own parser in the same process or a
  forked copy of it. A file the system cannot execute (`ENOEXEC`) is run as a script by cxsh
  itself (the same executable).

## Language

| Area | Supported |
| --- | --- |
| Quoting | `\`, `'...'`, `"..."`, `$'...'` (2024: `\a \b \e \f \n \r \t \v \\ \' \" \cX \xHH \ooo`), line continuation, `#` comments |
| Here-documents | `<<` and `<<-` (leading tabs removed), quoted delimiters (no expansion), several on one line, inside `$( )` |
| Grammar | simple commands, pipelines, `!`, `&&`, `\|\|`, `;`, `&`, `( )`, `{ }`, `if/elif/else`, `while`, `until`, `for` (with and without `in`), `case` (`;;` and the 2024 `;&`), function definitions with any compound body and redirections |
| Aliases | expanded in command position; a value ending in a blank also checks the next word; no recursion into an alias being expanded |
| Expansions | tilde (`~`, `~/...`, `~login` from `/etc/passwd`, after `=` and `:` in assignments); parameters with `- = ? +` (with and without `:`), `# ## % %%`, `${#x}`, all special parameters; `$( )` and backquotes; `$(( ))`; field splitting by `IFS`; pathname expansion; quote removal |
| Arithmetic | signed 64-bit, C precedence: `( ) + - ~ ! * / % + - << >> < <= > >= == != & ^ \| && \|\| ?:`, `= *= /= %= += -= <<= >>= &= ^= \|=`; decimal, octal (`0`) and hexadecimal (`0x`) constants; variables by name; division by zero is an error |
| Patterns | `* ? [...]` with `!`/`^` negation, ranges and `[:class:]`; quoted characters match themselves; a leading `.` is matched only explicitly in pathnames |
| Redirections | `< > >> >| <& >& <>` with optional descriptor numbers, `n>&-` closes; noclobber (`-C`) refuses to overwrite a regular file |

A script whose first line names `bash` is read as a whole before anything runs, and a form cxsh does
not have stops it there. This differs from bash on purpose: with `x` set, `echo before; echo ${x@Z}`
on two lines prints "before" in bash and then fails at the bad substitution with status 1, while cxsh
refuses the whole script before running any of it, with status 2. `printf %a` writes the C form of a
double (`0x1p+0`) on every system; bash on x86_64 spells the same value `0x8p-3`.

`declare -f NAME` prints a function in the words it was defined with, not reformatted as bash does; the text defines
the same function.

## Built-in utilities

- **Special:** `:` `.` `break` `continue` `eval` `exec` `exit` `export` `readonly` `return` `set`
  `shift` `trap` `unset`. Assignments before them stay in effect; a redirection or usage error in
  one makes a non-interactive shell exit.
- **Regular:** `alias` `bg` `cd` `command` `echo` `false` `fc` `fg` `getopts` `jobs` `kill` `printf`
  `pwd` `read` `test` `[` `true` `type` `ulimit` `umask` `unalias` `wait`.
- **Extension to POSIX:** `local [-] [name[=value]...]`, as in the dash and ash manuals (BusyBox
  scripts depend on it). Inside a function each name becomes local: its value and export
  attribute are saved and restored when the function returns, and functions it calls see the
  local value (dynamic scope). `local x` without a value keeps the current value; `local -` is
  accepted and does nothing. Outside a function `local` is an error (status 2).
- **Notes.**
  - `echo` takes `-n` as its first operand and interprets the XSI escapes (`\c` ends output).
  - `printf` supports `%s %b %c %d %i %o %u %x %X %%` with flags, width, precision and `*`;
    floating-point conversions are not supported.
  - `test` adds `-O` and `-G` (owned by the effective user/group), which real scripts use.
  - `read` supports `-r` and `-d delim`.
  - `cd` supports `-L`/`-P`, `-` and `CDPATH`, and keeps `PWD`/`OLDPWD`.
  - `umask` takes octal and symbolic modes, `-S` prints symbolically.
  - `command` supports `-p -v -V`; `-v` writes absolute pathnames (a relative `PATH` entry is
    resolved against the working directory), and `-p` with `-v`/`-V` searches the default path.
  - `getopts` restarts its scan whenever `OPTIND` is assigned by anything but `getopts`; an
    invalid variable name is an error (status 2).
  - `jobs [-l|-p] [job_id...]`: `[n] c state command`, states `Running`, `Done`, `Done(code)`,
    `Stopped (SIGTSTP)` (or the stopping signal), and `Killed (SIGname)` for a job ended by a
    signal; `-l` adds the process group, `-p` prints only it.
  - `fg [job_id]` writes the command and waits for the job in the foreground; `bg [job_id...]`
    writes `[n] command` and continues the jobs in the background. Both need job control.
  - `kill [-s name | -name | -number] pid|-pgid|job_id...` and `kill -l [exit_status]`. A job
    that is signalled with `TERM` or `HUP` is also sent `CONT`, so that a stopped job acts on it.
  - `wait [pid|job_id...]` waits until the processes terminate (also through stops); a trapped
    signal interrupts it with status 128 + n. Unknown pids and jobs give 127.
  - `ulimit [-H|-S] [-a|-c|-d|-f|-n|-s|-t|-v] [limit|unlimited]`: units of 512 bytes for `-c`
    and `-f`, KiB for `-d`, `-s`, `-v`, seconds for `-t`; the default is `-f`. A new limit without
    `-H`/`-S` sets both; a report without them shows the soft limit.

## Options

`-a` allexport, `-C` noclobber, `-e` errexit, `-f` noglob, `-m` monitor (job control), `-n`
noexec, `-u` nounset, `-v` verbose (input lines are written to standard error as they are read),
`-x` xtrace (`PS4`, default `+ `), and with `-o`: those names plus `pipefail` (2024). `-b`, `-h`,
`ignoreeof` and `nolog` are accepted and have no effect. `vi` is refused (no line editing).

`-e` follows XCU 2.8.1 and `set`: a failing simple command, subshell or pipeline ends the shell,
except in an `if`/`while`/`until` condition, after `!`, and in any `&&`/`||` element but the last.
Command substitutions inherit `-e`.

`-n` reads and parses commands and executes none of them, whatever construct holds them; an
interactive shell ignores it.

**Known issue, fixed.** In the cxsh of cx-pkgs commits 99c6855 to daf9461 (M1 and M2), `-n` only
skipped simple commands: `if`/`while`/`until` conditions counted as successful, so loop and branch
bodies ran (`while :` never ended), and redirections on compound commands were performed.
Do not use `-n` from those commits on untrusted scripts.

**Known issues, fixed (M3a compatibility run).** Measured in the cxsh of cx-pkgs commits 99c6855
(M1), dfff407 (M2) and f7d1fcc:
- `shift 0` (also `shift $(($OPTIND - 1))` after `getopts` found no options) with no positional
  parameters crashed the shell (status 139); `savelog`, `which` and the xfs tools hit it.
- Error messages after a function call, command substitution, here-document or compound command
  named a wrong line.
- `PPID` was not set.
- `exit` without an operand at the end of a trap action used the status of the last command in
  the action instead of the status from before the action (for example the exit status of
  `xzmore`).
- With `-e`, a failing command inside a trap action did not end the shell, and when `-e` fired
  on a function's `return n` the `EXIT` action stopped at its first compound command.

**`-e` in an interactive shell.** The `set -e` text has no exception for interactive shells: "when
any command fails (for any of the reasons listed in Section 2.8.1 or by returning an exit status
greater than zero), the shell immediately shall exit". cxsh follows it: with `-e` an interactive
shell exits on a failing command and also on the shell errors of 2.8.1, which without `-e` only
abandon the current command (the "shall not exit" column of 2.8.1's table). Other shells differ
here; the test suite records them only as information.

## Interactive use

**Windows programs.** A drive path typed bare at the prompt (`C:\dir\file`, also after `=`) keeps its
backslashes; scripts and `-c` follow the shell rules, so quote it there or use `/`. The one string given
to `cmd /c` reaches cmd as written. A `.bat` or `.cmd` file runs through cmd, and an argument cmd would
read as syntax is refused. A `.ps1` file named as a command runs under PowerShell.
An SSH server passes `--typed` instead of `-c` for a command a person sent: it follows the prompt's rule for
drive paths. There and at the prompt, `dir del erase copy move ver md rd ren rename start cls
assoc call color ftype mklink title vol` run through cmd, as in cmd.exe also when a program of that name is on
`PATH` (`/` in their paths becomes `\`; a function, an alias or a path such as `./dir` still wins), and
`type FILE` shows a file. `date`, `time` and `path` are not cmd's here. `set` is the shell's; `where` is `where.exe`.
Output ends lines with LF on every system, as programs reading it over SSH expect; `findstr /x` on it matches
nothing, so match without `/x`.

- Prompts: `PS1` (default `$ `, `# ` for the superuser) before each command and `PS2` (default
  `> `) before each continuation line, written to standard error. Both are parameter-expanded
  (command substitution and arithmetic expansion are also performed); in `PS1` each `!` becomes
  the history number of the next command (1 in a shell without history), and `!!` a `!`.
- Start-up: `ENV`, when the real and effective user and group ids are equal, is
  parameter-expanded and the file it names is read with `.`.
- History (XCU `fc`, "Command History List"): an interactive shell reading commands enters
  each complete command as typed, one entry per command including its continuation lines and
  here-document text, before running it. Blank and comment-only lines are not entered; a
  command with a syntax error is. Scripts, `-c` strings and `.` files enter nothing, and `fc`
  outside an interactive shell is an error (status 2).
  - Numbers start at 1 and wrap after 32767 to 1; `-N` and ranges follow the order of the list,
    not the numbers.
  - `HISTSIZE` is the number of entries kept: default 128, at most 32767; an empty,
    non-numeric or 0 value means the default. It is read before every new entry, so a change
    takes effect at once.
  - The history file is `HISTFILE`, read once, just after the `ENV` file. When `HISTFILE` is
    unset it is `$HOME/.cxsh_history`. This is not `.sh_history`: other shells use that name
    with another format, so sharing it would corrupt both. A superuser without `HISTFILE` and
    an empty `HISTFILE` get no file. The file is created with mode 0600.
  - Format: each entry followed by a NUL byte, so commands keep their newlines. Each command is
    appended with one write to a file opened with `O_APPEND`, after it has run (so `exit` and
    `exec` lines are kept too). When the file holds more than twice `HISTSIZE` entries, the
    next shell to start rewrites it with the newest `HISTSIZE` entries: it writes a temporary
    file and then renames it over the history file.
  - A `HISTFILE` that exists but is not in this format (its last byte is not NUL) is loaded
    line by line, read only: new commands are not saved to it, and one notice says so. A file
    that cannot be opened leaves the history in memory only, with one notice.
- `fc [-r] [-e editor] [first [last]]`, `fc -l [-nr] [first [last]]`, `fc -s [old=new] [first]`:
  - `first`/`last` are `[+]number`, `-number` (`-1` is the command before `fc`) or a string
    (the newest entry beginning with it). The defaults follow XCU fc: `-l` lists the previous
    16, editing takes the previous command, and a first newer than last reverses the order.
    In a range, numbers outside the list are replaced by the oldest or newest entry.
  - `-N` operands are taken as numbers, not options.
  - Editing writes the commands to a new mode-0600 file in `TMPDIR` (else `/tmp`), runs
    `-e editor`, else `FCEDIT`, else `ed` on it, then runs the result in the current shell; the
    file is removed afterwards. A non-zero editor status runs and enters nothing.
  - `-s` re-runs without an editor. `old=new` replaces the first occurrence of `old`; when `old`
    does not occur, the command runs unchanged.
  - The commands about to run are written to standard error (XCU fc only gives `fc`'s standard
    output a format for listings). They replace the `fc` command in the history list.
    Redirections and assignments on `fc` apply to them too, and the status is theirs.
- Errors (XCU 2.8.1): a syntax error, an expansion error, an error in a special built-in or an
  assignment error abandons the current command, including the rest of its input line, and the
  shell reads the next one with `$?` set (2, or 1 for redirection and assignment errors).
  Redirections, functions, loops and `.` scripts that were active are left as when they end.
- The interactive shell ignores `SIGINT`, `SIGQUIT` and `SIGTERM`; utilities it starts get the
  default actions (unless they were ignored when the shell started or by `trap ''`).
- End of input (`^D` at the start of a line) ends the shell with the last status.

## Job control (`set -m`)

On by default in an interactive shell with a controlling terminal (XCU 2.11). The shell waits until
it is in the terminal's foreground, puts itself in its own process group, and ignores `SIGTSTP`,
`SIGTTIN` and `SIGTTOU`.

- Every pipeline, subshell and external command run in the foreground is a process group that
  owns the terminal while it runs; the shell takes the terminal back afterwards. A job that
  finishes keeps the terminal modes it set (`stty`); a stopped job's modes are saved and restored
  by `fg`, and the shell's are put back.
- A foreground job stopped by `^Z` (or `SIGSTOP`, `SIGTTIN`, `SIGTTOU`) becomes a suspended job,
  reported on standard error as with `jobs`; the rest of the command it was part of is not run.
- An asynchronous list is a job in its own process group (it does not ignore `SIGINT` and reads
  the terminal); an interactive shell writes `[n] pid` to standard error.
- Before each `PS1` the shell reports jobs that stopped or finished since the last report;
  finished jobs then leave the job list.
- Without job control (non-interactive, or `set +m`), asynchronous lists ignore `SIGINT` and
  `SIGQUIT` and read standard input from `/dev/null`; jobs are still listed by `jobs`, and `%n`
  works in `kill` and `wait`.
- Job ids: `%%`, `%+`, `%-`, `%n`, `%string` (prefix), `%?string` (substring). The current job
  (`+`) is the most recently suspended job, else the most recent one; `-` the one before it.
- A subshell (including `$( )`) lists its parent's jobs with `jobs`, e.g. `$(jobs -p)`.

## Exit status

- The status of the last command.
- 127 when a utility is not found, 126 when it is found but cannot be executed.
- 128 + n when a command is ended by signal n.
- 2 for a syntax error or an expansion error (`${x?}`, unset with `-u`, bad arithmetic); a
  non-interactive shell exits.
- A failed redirection gives 1 for that command (a non-interactive shell exits for special
  built-ins).

## Traps and signals

- `trap action condition...` with `EXIT`/`0` and signal names (with or without `SIG`) or numbers.
  Names and numbers are those of the running system (std `sys.sysinfo`, generated from the
  standard's signal table).
- An action runs between commands, never inside a signal handler (the handler only records the
  signal). A signal that arrives while a foreground utility runs is handled after it finishes.
- `trap '' sig` ignores the signal and the ignoring is inherited by utilities; `trap - sig`
  restores the default. Subshells reset traps that have actions. `KILL` and `STOP` cannot be
  trapped. The `EXIT` action runs once, with `$?` the exit status, also when the shell exits
  because of an error.
- `set -e` also applies inside trap actions: a failing command there ends the shell with its
  status (after the `EXIT` action, when the failing action is a signal's).
- Without job control, asynchronous lists ignore `SIGINT` and `SIGQUIT` and read standard input
  from `/dev/null`.

## Subshells

On POSIX a subshell (`( )`, `$( )`, each element of a multi-command pipeline, `&`) is a fork.
With `CXSH_SUBSHELL=reexec` in the environment every subshell instead starts a new cxsh as
`cxsh --subshell FILE`, the way the Windows port will. FILE is a private temporary file (in
`TMPDIR`, else `/tmp`, created exclusively, mode 0600) that holds the shell state and the
command; the new shell removes it after reading it. The state is variables with their flags,
options, positional parameters, `$0`, `$$` (the parent's value), `$?`, `$!`, functions,
aliases, traps (reset in the subshell as after a fork), the job list, the history list,
the working directory and the umask. Open descriptors are inherited. A state file of another
version, with an unknown record, a bad field or without its `end` record is refused with
status 2; if the state cannot be written the command fails with status 2.
`--subshell` is internal and not listed by `--help`.

## Windows rules

On Windows these rules are always on. `--test-win-rules` (first option, test-only, not listed
by `--help`) turns them on elsewhere so they can be tested on Linux:

- `\r\n` is read as `\n` in a script file, `-c` text, a `.` file and standard input; a lone `\r`
  stays.
- No PATH search for a command name with `/`, `\` (so `\\?\` names) or a drive prefix (`C:`).
- `PATH` is split at `;`. A name that does not already end with one of the `PATHEXT` extensions
  (default `.COM;.EXE;.BAT;.CMD`, recognised case-insensitively) is tried with each extension in
  order, in each PATH directory in turn; the name without an extension is not tried.
- A `.bat` or `.cmd` file runs as `%COMSPEC% /d /c FILE ARGS` (`cmd.exe` when `COMSPEC` is
  unset). `cmd.exe` parses that line again, so an argument (or the file name) holding
  `" % ^ & | < > ( ) !` or a line break is refused with status 126 and nothing runs.

## Windows POSIX layer

cxsh does not answer "not supported" for Unix features on Windows; it implements them. Done:

- `#!` scripts: cxsh reads the first bytes, runs `sh`/`bash`/`dash` itself, and resolves `env prog` and other interpreters on PATH. A bare name with `#!` is found on PATH.
- POSIX-style PATH (`:` separated), `/dev/null`, shell-held umask, `pwd` with `/`, `test -r/-w/-x`, `$PPID`.
- Signals: `kill` ends a process with status 128+SIG and the job table reports `Killed (SIGKILL)`; other cxsh processes get catchable signals through a mailbox in the temp directory (`cxsh-sig/`), which runs their traps.
- `ulimit`: soft and hard limits kept by the shell; `-v` and `-t` are enforced on children through a Job Object.
- Symbolic links through the native link call.
- Ordinary commands: when `PATH` has no program of that name, the shell runs the `cxbox` applet of that name (`seq wc head tail tr cut uniq cp mv env xargs date od diff cmp stat which mktemp tac rev uname nl paste comm expr fold sha256sum base64 timeout realpath ...`), or the tool of this repository that does the job (`grep egrep sed find sort awk tar pax` = `cxgrep cxsed cxfind cxsort cxawk cxpax`), found beside the shell or on `PATH`. This holds on every system, so a script gives the same output on a bare Windows machine; a program on `PATH` always wins.
- FIFOs: the `mkfifo` builtin makes a marker file, and redirects to it meet on a named pipe (reader listens, writer connects). `[ -p ]` and FIFOs shared with other programs are still open.

Known breaks, each with its plan (std or pkgs, base gaps go to the base team):

| case | plan |
|---|---|
| `umask-applies` | the mode layer exists (bits in the NTFS stream `cxmode`, set by the `chmod` builtin, honoured by `test -x` and PATH lookup); files created by the shell and the system `ls -l` do not use it yet: needs a creation hook and an `ls` that reads the layer |
| `test-owner-extension` | map the owner SID to uid/gid for `-O` and `-G` |
| `tilde-user` | a POSIX user database view (`/etc/passwd`, `~root`) |
| `command-pv-default-path` | a virtual `/usr/bin` namespace so `command -p -v sh` prints an absolute path |

### `^Z` on Windows

The console sends no signal for `^Z`, and a foreground child shares the console input with the shell. After
`set -m` (asked for; the monitor option an interactive shell has by itself is not enough) on a terminal, a foreground utility therefore runs on its own pseudo console and the
shell moves the bytes: keys to the pseudo console, output to standard output, the console switched to raw
input meanwhile. A `^Z` (0x1A) in the input suspends the utility (the `kill -STOP` path), turns it into a
Stopped job, reports it, and gives the prompt back; `fg` and `bg` resume it with `SIGCONT`. The job keeps its pseudo console: `fg`
pumps it again (keys in, output out, `^Z` again suspends it), and a job resumed with `bg` has its output copied
to standard output whenever the shell next polls its jobs (at each prompt and `jobs`, `wait`, `fg`, `bg`), not while
the shell is blocked in another foreground command. The size of the console is read on every pump turn and passed
on with `ResizePseudoConsole` when it changes. `--test-fg-pty` (test only) uses the pump with any standard input
and `--test-fg-size=ROWSxCOLS` sets the size to forward, so that `check-cxsh-platform` tests it with a pipe.

## Limits

- Parser nesting: 6000 grammar levels (over 1000 nested compound commands); deeper input is refused
  as "nesting too deep" with status 2.
- Function and `.` nesting: 1000 levels.
- 64 saved descriptors per redirection scope.
- 512 processes per job are tracked; 4096 nested redirection scopes are restored after an
  interactive error.
- History: 32767 entries at most (`HISTSIZE`), 64 KiB per entry (longer commands are stored
  truncated), history files up to 64 MiB (a larger file is not loaded).
- `hash [-r] [utility...]` remembers the path PATH finds for each utility (an assignment to PATH or `hash -r` empties it);
  `LINENO` is the line of the command being run; `times` prints the shell's and its waited-for children's user and system time from std `sy_proc_times`
  (getrusage; GetProcessTimes on Windows, with reaped children added up by std).
- Not implemented: vi/emacs editing modes, and detecting signals ignored when the
  shell started.

## Verification

`cx apps/cxsh/tests/check-cxsh.cx --` builds cxsh and runs a table of cases whose expected output
comes from the standard's text, plus generated cases (a script read from standard input, script
file operands, deep nesting and the nesting cap, a 60-stage pipeline, a 200 KB here-document, a
5000-iteration loop, an interactive shell reading a pipe with `-i`). When `/bin/dash` exists the
table also runs with it and differences are printed as `RECORD` lines only.
The table is run in three programs so that each stays under 45 s on the slowest CI cell:
`check-cxsh.cx` (default `--part core`), `check-cxsh-jobs.cx` (`--part jobs`, the background
`kill`/`jobs` rows) and `check-cxsh-wait.cx` (`--part wait`, the `wait` and asynchronous-list
rows). `--part all` runs the whole table in one process, as `check-cxsh-spawn` and
`check-cxsh-reexec` do.

`apps/cxsh/compat/cxsh-compat.cx` compares cxsh with a reference shell over real scripts
(`--mode parse`: `-n` only; `--mode run`: exit status, standard output and the names of files
created in a scratch directory). It runs only inside a sandbox it checks itself: a fresh user,
network and PID namespace, a private temporary directory, an empty `HOME`, and read-only system
and home directories; anywhere else it refuses with status 2 and `SANDBOX_REFUSE reason=...`.
Run mode also refuses (status 2, `RUN_REFUSE reason=parse-only-tree`) a list with any path under a
directory named `moltbaby` or `bbt-zgrid`: those trees are only ever parsed.
The recipe is in its header; `apps/cxsh/compat/report.md` holds the last report.
`cx apps/cxsh/tests/check-cxsh-compat.cx --` checks its refusals and its comparison.

`cx apps/cxsh/tests/check-cxsh-state.cx --` checks the subshell state file: every global of the
shell is either written or listed as transient with a reason; a state file read back and written
again is byte-equal; malformed files are refused; a table of scripts gives byte-equal output,
errors and status with `CXSH_SUBSHELL=fork` and `CXSH_SUBSHELL=reexec`.
`cx apps/cxsh/tests/check-cxsh-reexec.cx --` runs the whole `check-cxsh` suite with
`CXSH_SUBSHELL=reexec` (its own CI shard, `cxsh-reexec`).

`cx apps/cxsh/tests/check-cxsh-win-rules.cx --` checks the Windows rules with
`--test-win-rules`, each with a control run without it.

`cx apps/cxsh/tests/check-cxsh-pty.cx --` starts cxsh as the leader of a new session on a fresh
pseudo-terminal and types to it: interactive detection and `-m` by default, `PS1`/`PS2`, errors
returning to the prompt, `^D`, `^Z` with `jobs`/`bg`/`fg` and the terminal's foreground group,
`kill %1` on a stopped job with `wait %1`, `^C` reaching the job and not the shell, a background
write stopped by `SIGTTOU` under `stty tostop`, and `-e` ending an interactive shell.

### POSIX path names on Windows (`pkgs/posixns`)

On Windows cxsh installs the posixns mount table on the std path hook: `/tmp` is the temp directory, `/c/x` is
`C:\x`, `/dev/null` is `NUL`, in every path the shell itself uses (redirections, `cd`, `test`, `source`...). A
utility started by the shell is a native Windows program and gets Windows paths: an argument that is a mount
path whose directory exists (`cat /tmp/x`, `ls /c/work`) is passed in its Windows form; `argv[0]`, options,
anything after `--`, `//host` and `\\?\` forms and names under no mount are passed as written. `CX_POSIXNS=off`
in the environment of the shell turns the namespace off. `/etc`, `/usr/bin`, mode bits and owners follow in
later steps (docs/POSIX-PATH-NAMESPACE.md).

`/etc` is a generated directory (`<LOCALAPPDATA>\cx\posix\etc`, rewritten only when its content changes):
`passwd` has `root` (home `<SystemDrive>\Users\Administrator`, shown as `/c/Users/Administrator`) and the current
Windows account (uid and gid 1000 until the owner mapping of step 3), `group` has `root` and `users`, `shells`
lists `/bin/sh`. So `~root`, `grep root /etc/passwd` and `getent`-style scripts see the same file everywhere.

Step 3 (mode and owner, `pkgs/posixns` + cxsh): a file the shell creates through a redirection gets mode `0666 & ~umask`
in its `cxmode` stream whenever the umask is not the default `022` (with `022` the synthetic bits already match, so no
stream is written); `test -w` and `test -x` read it. `test -O` and `test -G` compare the file's owner and group
security identifiers with those of a file created by the shell's own process (for an administrator Windows gives the
Administrators group). Mode bits are for compatibility only: they do not stop another account from reading a file
(the cx cache check keeps using the real Windows ACL). Still open: `ls -l` of a native Windows `ls` shows its own bits,
not `cxmode` (`umask-applies` stays a known-break until `/usr/bin` provides a mode-aware `ls`, step 4).

Step 4 (`/usr/bin`, `/bin`): `px_bin_add(name, exe)` mounts both on `<LOCALAPPDATA>\cx\posix\bin` and keeps a copy of the
executable there as `NAME.exe` (refreshed when its size differs). cxsh provides itself as `sh`, so `command -p -v sh` prints
`/usr/bin/sh.exe` and `/bin/sh -c ...` runs. The other standard utilities (`ls`, `cat`, ...) are the next entries here; the case
`command-pv-default-path` is covered by `windows-usr-bin-sh` in `check-cxsh-platform.cx`.
