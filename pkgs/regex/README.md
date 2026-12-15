# `pkgs/regex`

Linear-time Pike VM regular expression engine for `.cx` (`#pragma cx use regex.regex`).

## Design & Guarantees

- **Algorithm**: Thompson NFA / Pike VM (`O(M * N)` worst-case time, no exponential backtracking; pathological patterns such as `(a*)*b` on long inputs finish in linear time).
- **Bounded memory**: No unbounded recursion (`RX_MAX_DEPTH = 32`, `RX_MAX_REP = 256`, `RX_MAX_GROUPS = 16`). Caller provides `prog` and `work` buffers; `rx_work_size(prog)` reports the exact scratch size required.
- **Linear compile**: compiling takes time linear in the pattern for alternation too (`a|b|...` with any number of alternatives); the alternatives keep their order of preference.
- **Zero libc / zero global state**: Depends only on `mem.bytes`.

## API

- `long rx_compile(const char *pat, long patlen, int flags, void *prog, long progcap, char *err, long errcap)`
  Compiles `pat` into `prog`. Returns bytes used (`> 0`) or a negative error code (`RX_E_SYNTAX`, `RX_E_UNSUP`, `RX_E_NOMEM`, `RX_E_DEPTH`, `RX_E_BADARG`) with `"offset N: reason"` written to `err`.
- `int rx_ngroups(const void *prog)` — number of capturing groups (excluding group 0).
- `long rx_work_size(const void *prog)` — required `work` buffer size in bytes.
- `int rx_match(const void *prog, const char *buf, long len, long *caps, int ncaps, void *work, long workcap)` — full-buffer match (`[0, len)`).
- `int rx_search(const void *prog, const char *buf, long len, long start, long *caps, int ncaps, void *work, long workcap)` — first leftmost match at or after `start`.
- `int rx_find_all(const void *prog, const char *buf, long len, RxSpan *out, int max_out, void *work, long workcap)` — all non-overlapping matches.

## Syntax v1

- Literals and escapes (`\n`, `\r`, `\t`, `\f`, `\v`, `\0`, punctuation escapes)
- `.` (any byte except `\n`)
- Character classes `[abc]`, ranges `[a-z]`, negation `[^...]`, shorthands `\d`, `\D`, `\w`, `\W`, `\s`, `\S`
- Anchors `^` and `$` (with `RX_MULTILINE` matching around `\n`)
- Capturing groups `(...)` and alternation `|`
- Quantifiers `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` and lazy variants `*?`, `+?`, `??`, `{m,n}?`
- Flags: `RX_ICASE` (ASCII case folding), `RX_MULTILINE`
- **Not supported in v1**: Backreferences (`\1`..`\9`) are rejected at compile time with `RX_E_UNSUP`.

## 可选 GNU BRE 字节搜索

`rx_compile_bre(pat, patlen, prog, progcap, err, errcap)` 编译单个模式，后续用 `rx_work_size` 和 `rx_search(prog, bytes, len, 0, 0, 0, work, workcap)` 判定是否匹配。原 `rx_compile` 仍使用旧 Pike 方言。模式和待搜索记录以长度定界，允许 NUL 和高位字节；按 C locale 处理，不传记录分隔 LF。模式内未转义的 LF 是分支。接口不承诺 GNU 捕获区间或最长匹配顺序。

支持 `\(...\)`、`\|`、`*`、`\+`、`\?`、`\{m,n\}`（包括单侧省略）、C locale 命名类、范围、反类及有上下文的 `^`、`$`。未转义的 `()+?|{}` 是普通字节。

外方括号内的 `[.b.]` 和 `[=b=]` 各要求一个非 NUL 原始字节，允许高位字节和 LF。排序元素可作范围任一端点，按无符号字节排序；等价类只贡献一个集合成员，不能作范围端点。先合并成员再整类取反。名称内的连字符和右方括号不会被外层重新解释。空、多字节、含 NUL 的名称或缺闭合的条目报 `RX_E_SYNTAX`，不截断名称；普通 NUL 字节仍可作为成员和范围端点。原始 LF 名称以 GNU diff 的模式语义为准，不模拟 GNU grep `-e` 的 LF 分隔。

`\b` 在左右词属性不同处成立，`\B` 在相同处成立；`\<`、`\>` 分别要求从非词到词、从词到非词。词字节只有 ASCII 字母、数字和下划线；记录外侧、NUL 和高位字节均为非词。因此空记录只满足 `\B`。断言不消费字节；`\w`、`\W`、`\s`、`\S` 是消费一个字节的类。方括号内不启用这些转义。搜索起点只限制从哪个位置开始查找，断言仍读取完整记录中紧邻该位置的字节。

反引号转义 ``\` `` 和单引号转义 `\'` 分别匹配完整记录的绝对起点和终点。二者都不消费字节；空记录在同一位置满足两者，非零搜索起点不会重设记录起点。NUL 不终止记录，输入中若含 LF，它也不会建立新的记录边缘。方括号内仍按普通字符处理。这两个断言在单模式、联合模式以及反向引用后端中含义一致。

普通单字节、点和字节类允许连续使用 `*`、`\+`、`\?`。两次 `\+` 归为 `\+`，两次 `\?` 归为 `\?`，其余相邻组合归为 `*`；整条短链只发一次重复。没有反向引用时，也可按原次序展开有限后缀链，例如 `[ab]\{2\}\{2,3\}` 允许长度 4 和 6，不允许长度 5。显式分组的有限嵌套使用相同的容量预检。新加的有限链不支持无界组合或可空捕获重入，不新增捕获跨度保证。含反向引用的模式不支持新加的有限链，既有反向引用规则不变。

有限嵌套发码前核算展开中指令峰值、类和程序头。逻辑展开预算为 64 KiB，超限用 `RX_E_LIMIT`；预算内但调用者实际指令区或类区不足用 `RX_E_NOMEM`。校验仍使用原始模式和字节坐标。

非法模式用 `RX_E_SYNTAX`。直接在词断言或绝对边缘断言后写量词仍拒绝：固定 GNU diff 3.8 会把 ``\`*x`` 中的 `*` 当字面字符，且与 GNU grep 3.7 对 `x\'*` 匹配 `x*` 的结果不同。给断言加组再量化仍受现有分组规则约束。预算超限用 `RX_E_LIMIT`：模式最多 65536 字节、显式重复计数最多 256、最多 15 个捕获组；编译或执行缓冲不足用 `RX_E_NOMEM`。`rx_compile_bre` 使用有界 Pike VM，不做回溯。

`rx_compile_bre` 仍拒绝反向引用；下文提供独立布尔入口。非 C locale 或 GNU grep 的多模式策略不在本包的 GNU 合同内；不作为切换 `diff -I` 或 `grep` 默认方言的依据。`cx pkgs/regex/check-regex.cx --` 跑离线检查；附绝对证据目录、固定 GNU diff 与 GNU grep 路径，可核两臂的匹配与拒绝，并保留原始输出。非零搜索起点用库的实际 `start` 参数验证；两个参考命令以固定前缀把断言约束到同一绝对位置。

### C/POSIX 无引用大小写折叠

`int rx_validate_bre_flags(RxBreSpan span, int flags, RxBreDiag *diag)` 和
`long rx_compile_bre_flags(const char *pat, long patlen, int flags, void *prog, long progcap, char *err, long errcap)`
接受 `0` 或 `RX_ICASE`，其它位返回 `RX_E_BADARG`。`0` 等价于原单模式入口，保留诊断和程序格式；`RX_ICASE` 仅按 C/POSIX 的 ASCII 字母等价关系工作。字面、字符类、命名类及单字节排序和等价元素的正成员先取大小写闭包，再整体取反。高位字节、NUL、词边缘、绝对位置以及输出区间都按原始字节解释，不预折叠输入。

区间仅接受同一 ASCII 大写段、同一小写段或完全不含 ASCII 字母的连续字节段。跨段区间和合法反向引用返回 `RX_E_UNSUP`，不会发布程序；支持域内的非法语法仍报 `RX_E_SYNTAX`。GNU grep 3.7 的普通输出与 `-o` 对 `[A-z]`、`[B-d]` 等可能不同，`[Z-a]` 与 `[a-Z]` 的合法性也受折叠影响，首批不模拟这些歧义。程序头布局不变，复用 Pike 已有标志位、工作区和计费；不改引用后端、DIFF_JOIN 或端口。

## GNU diff 多模式语法诊断

`rx_validate_bre(RxBreSpan, diag)` 检查一个显式长度的 C locale BRE 字节跨度。`rx_validate_bre_diff_join(spans, count, scratch, cap, diag)` 按次序逐条验证；首条错误停止。多条均有效时，将原字节用两个字节 `\|` 隔开再验证，不分割实际 LF、不改分组或编号。没有模式和一条空模式分别到达 `RX_BRE_NONE` 和 `RX_BRE_INDIVIDUAL`；单条不需要 `scratch`。多个模式时由调用方提供不与输入重叠的缓冲，最多 1024 条、联合长度最多 65536 字节；若空间足够，缓冲保留原样联合字节，不附 NUL 终止符。

验证不分配、不输出程序，沿用前述语法支持范围与组、重复限量。仅在完成语法检查且发现有效反向引用时返回 `RX_NEEDS_BACKREF`，与 `RX_OK`、`RX_E_SYNTAX`、`RX_E_UNSUP`、`RX_E_LIMIT` 和 `RX_E_NOMEM` 区分。`RxBreDiag` 可省略；它含阶段、从零开始的模式索引、阶段字节偏移、模式内偏移及静态诊断原因；无对应位置记 `-1`，例如联合的合成分隔符没有模式索引或局部偏移。调用方需要先于后续选项诊断时可单独调用验证接口，库本身不读取 argv。GNU grep 多个 `-e` 或实际 LF 可分隔反向引用作用域，不能用本接口模拟。

`rx_compile_bre_diff_join(spans, count, scratch, scratchcap, prog, progcap, &kind, diag)` 先做逐条语法校验，再从最终字节选择后端。单条借用原跨度，多条只在 `scratch` 拼接一次；程序编译后不引用源或 `scratch`。结果为正时是程序字节数，`kind` 为 `RX_BRE_EXEC_PIKE` 或 `RX_BRE_EXEC_BACKREF`。零模式返回 0、不写程序；单条空模式会编译成能匹配空串的 Pike 程序。错误返回负值、不发布后端，并使非零模式调用中可写的旧程序标记失效。`kind` 必需；各输出、`scratch`、输入和程序缓冲不得重叠。

可选的 `RxBreJoinDiag` 用 `step` 区分准备、语法校验和后端编译，并用 `source` 保留逐条或联合的位置。成功时没有错误阶段。Pike 程序用 `rx_work_size` 和 `rx_search`（不请求捕获），其执行不套用反向引用的预算；慢路径使用下节接口及预算。联合重编号可能改变反向引用的目标，只有最终模式才检查后端能否执行。此入口不实现 grep 多模式列表、区间选择或端口行为。

## 单记录 GNU BRE 反向引用布尔搜索

`rx_compile_bre_backref(pat, len, prog, cap, err, errcap)` 生成显式后端程序，不改变普通 Pike 或 `rx_compile_bre`。沿用 C locale BRE 字节语法，支持 `\1` 到 `\9`。未参与的组不能匹配反向引用；非重入的空组参与后可匹配零字节。编译诊断通过 `err` 返回；程序缓冲容量最高 65536 字节。

被引用组重入仅支持一层精确次数 `\{n\}` 或 `\{n,n\}`：每次重复必定消费至少一字节，被引用组一旦参与便有可证明的固定正宽，且重复体内没有反向引用。真正进入组时打开新捕获，闭合后才覆盖旧区间；跳过该组或走其兄弟分支时，保留之前的闭合值。无界、可变次数、可空、宽度未证、多层重入和体内引用不属于此合同，编译时返回 `RX_E_UNSUP`。

`rx_bre_backref_work_size(state_cap)` 返回工作区所需字节数或负错误码。`rx_bre_backref_test(prog, bytes, len, start, work, workcap, state_cap, work_limit)` 搜索单条长度显式的记录，不含记录分隔 LF。`start` 是绝对字节偏移，`^` 仍指记录开头。程序和工作区由调用方提供，按 `int` 对齐，且调用期间不得与其他输入重叠。最大记录长度 65536 字节；每个起点最多 4096 个状态，整次搜索最多 4194304 个工作单位，两项配额可下调。工作单位包括初始化、起点扫描、状态扩展、哈希和键比较；引用比较在开始前按完整字节数扣费。

返回 1 表示找到见证，0 表示穷尽全部路径无匹配。`RX_E_STATES`、`RX_E_WORK` 分别表示状态容量或整次搜索的工作预算耗尽；`RX_E_NOMEM` 表示调用方缓冲不足，`RX_E_LIMIT` 表示参数超硬上限。没有宿主工具回退，不返回整体或捕获区间，不执行联合模式。

## 跨记录工作额度

`rx_bre_test_budgeted(prog, bytes, len, start, work, workcap, state_cap, &budget)` 按已编译程序的类型执行布尔搜索。调用者以 `RxWorkBudget { unsigned long long remaining; }` 初始化命令额度，可跨模式、记录或文件复用，不传给并发调用，不与程序、记录或工作区重叠。搜索位置仍按完整记录的字节偏移解释；单记录最多 `RX_BRE_BUDGET_MAX_RECORD` 字节。

Pike 在参数和工作区检查通过后，从指令数、捕获槽数、剩余记录长度推导上界，一次预扣，再调用原 `rx_search`；不按工作区容量收费，不退提前命中的多扣额度。Pike 的工作区大小由 `rx_work_size` 给出，不使用 `state_cap`。严格预扣可能远大于实际搜索，不能作 GNU 兼容承诺。

反向引用程序沿用 `rx_bre_backref_work_size(state_cap)` 和单条工作上限，提交 `remaining` 与单条上限的较小值；只扣本条已执行的收费，命中、未匹配、工作或状态耗尽均不退已用额度。参数、硬上限或工作区预检失败不扣额度。返回 `1` 为命中，`0` 为穷尽仍未匹配；`RX_E_WORK`、`RX_E_STATES`、`RX_E_NOMEM` 分别表示工作、状态、空间不足。调用方应把负值当作错误，不得当作未匹配或继续用复位的额度再试。此入口不处理目录输出暂存，也未接入端口。

`rx_bre_test_metered` 是独立的选择性入口；参数与预算入口相同，另在 `&budget` 前传单记录 `unsigned long long record_work`。在参数和空间验证通过后，按单次额度、共享余额和后端硬上限三者的最小值执行，只扣已执行的工作。Pike 硬上限 `RX_BRE_PIKE_MAX_WORK` 为 4194304 单位，反向引用仍用 `RX_BACKREF_MAX_WORK`。Pike 在初始化、推进位置、检查线程、处理闭包和保存匹配结果前扣费；这些单位不是机器指令或时间。一次扣费不足不会欠扣，也不把中断当成未匹配。沿用原 Pike 的匹配终止策略；旧 `rx_search`、`rx_match` 和预扣入口仍用不含计费的执行版本。两种限额耗尽均报 `RX_E_WORK`；其它错误和空间约定同上。

`rx_bre_test_full_metered(prog, bytes, len, work, workcap, state_cap, record_work, &budget)` 是仅用于 GNU BRE 的整记录布尔入口。它只从绝对偏移 0 开始，只在 `len` 接受；短备择到达接受点不会淘汰仍可能覆盖整记录的备择。普通 Pike 程序若非 BRE 返回 `RX_E_UNSUP`，合法的 BRE 反向引用程序可用。此入口不改模式、捕获编号或程序，也不返回区间。`len` 是原字节长度，CR、LF 和 NUL 不会被库剥离或用作隐式分隔；例如点仍不匹配 LF。记录、空间、状态及工作限制和实际计费与计费入口一致，未匹配为 0，任何错误均为负值。固定 GNU grep 对拍只用 argv 可传且可作为单条输入记录的用例；含原始 LF 的跨度与含 NUL 的模式另由库检查覆盖。

## 最左最长整体区间

`rx_bre_find_longest_metered(prog, bytes, len, start, work, workcap, record_work, &budget, &out)` 只接受无反向引用的 GNU BRE Pike 程序。返回 `1` 时写绝对半开区间 `out.start..out.end`，起点最小且同起点终点最大，允许空区间。返回 `0` 表示穷尽且未命中。失败或未命中均将非空 `out` 置为 `{-1,-1}`；不提供子捕获范围。

`start` 不重置记录边缘。记录由显式长度定界，可含 NUL；工作区由 `rx_work_size` 定尺。输入、程序、工作区、额度和输出不重叠。沿用单记录硬限制及精确事件账本：每次提交单记录剩余额度，实际工作由命令共享余额扣除；晚耗尽也不会发布未证实的候选。`RX_E_WORK`、`RX_E_NOMEM`、`RX_E_LIMIT` 与未匹配分开，反向引用及旧 Pike 方言程序返回 `RX_E_UNSUP`。

每个位置的线程按起点递增，闭包继承起点，新的搜索种子最后加入。无引用时同位置同指令的后续可行性不依赖捕获历史，因此最早起点可以支配其它起点；同起点的其它指令仍可延长已知命中。独立的计费执行策略复用闭包与字符推进，现有 `rx_search`、`rx_match`、`rx_find_all` 和布尔入口保持原判定和热循环。本批不接端口。

`rx_bre_find_word_longest_metered` 的参数、工作区、返回值和清槽规则与最长整体区间入口相同，但只比较两侧外邻均非词字节的候选。词字节为 ASCII `[A-Za-z0-9_]`，记录边缘视为非词，允许候选内容是标点或空串。`start` 不截断记录或改写绝对锚；原始 LF、CR 和 NUL 仍是字节。

只让左侧合格的起点进入闭包去重，无引用时同位置同指令仍可保留最早起点。右侧不合格的接受点不更新候选，也不剪掉其它路径；边缘检查在执行前计费，耗尽不发布未证区间。旧最长和布尔入口不增加整词策略分支。本入口不提供反向引用区间、非 ASCII locale 或 GNU grep 的输出呈现兼容，不接端口。

`rx_bre_test_word_metered` 沿 `rx_bre_test_metered` 的签名与额度合同，仅接受 GNU BRE 程序。它验证同样的原记录外邻和绝对 `start`，但首个边缘合格的匹配即可返回 `1`，无需证明最长，也不返回区间。普通 Pike 不保存捕获；现有可执行的反向引用程序复用其有界捕获，保留编号和锚，只新增整词判定。穷尽才返回 `0`；空间、状态、工作及其它错误仍为负值，已执行工作不退。旧布尔、整记录与区间不使用这个提前停机策略，不扩大折叠反向引用、反向引用区间或 locale。

## POSIX ERE (awk)

- `long rx_compile_ere(const char *pat, long patlen, int flags, void *prog, long progcap, char *err, long errcap)`
  compiles the `rx_compile` syntax with POSIX additions. Bracket expressions take `[:class:]`
  names (the twelve C-locale classes), `[.c.]` and `[=c=]` entries, and `.` matches every
  byte including LF. `flags` is 0 or `RX_ICASE`; anything else is `RX_E_BADARG`. The result is
  an ordinary Pike program: `rx_search`, `rx_match` and `rx_work_size` work on it unchanged.
- `int rx_ere_find_longest(const void *prog, const char *bytes, long len, long start, void *work, long workcap, RxSpan *out)`
  returns the leftmost-longest whole span at or after `start`, with the record edges at 0 and
  `len`: 1 with `*out` set, 0 for no match, or a negative code. It needs a `rx_compile_ere`
  program (other programs give `RX_E_UNSUP`) and a work buffer of `rx_work_size(prog)`
  bytes. There is no work budget.
- The plain `rx_compile` dialect is unchanged: `.` stops at LF and `[[:alpha:]]` is an
  ordinary bracket expression.
- Builds with cx 0.5.123 and 0.5.127: the Pike thread macros take at most 8 parameters (the
  0.5.123 preprocessor refuses more and `__VA_ARGS__`), and the backreference work table is
  located from the work buffer's byte address (0.5.127 rejects
  `(T *)(run.queue + state_cap)` on a member pointer).

`cx pkgs/regex/check-regex-ere.cx --` runs the offline ERE checks (leftmost-longest spans,
classes, `.` and LF, argument errors, the unchanged Pike dialect).

## Spans and groups (sed)

- `RX_DOTALL` (flag 4) is accepted by `rx_compile_bre_flags` and
  `rx_compile_bre_backref_spans`: `.` also matches LF. ERE programs always match LF with
  `.`; the plain `rx_compile` dialect is unchanged.
- `rx_ere_find_longest` also accepts `rx_compile_bre`/`rx_compile_bre_flags` programs and
  returns their leftmost-longest whole span.
- `int rx_match_span(const void *prog, const char *buf, long len, long start, long end, long *caps, int ncaps, void *work, long workcap)`
  fills group spans (as `rx_search` does) for a match known to cover `[start, end)`, with
  the record edges still at 0 and `len`. Paths are taken in priority order. It returns 0
  when no path covers exactly that span.
- `long rx_compile_bre_backref_spans(const char *pat, long patlen, int flags, void *prog, long progcap, char *err, long errcap)`
  compiles a BRE with back-references like `rx_compile_bre_backref`, but keeps the
  registers of every group 1..9. `flags` is 0 or `RX_DOTALL`.
- `int rx_bre_backref_find_longest(const void *prog, const char *buf, long len, long start, long *caps, int ncaps, void *work, long workcap, int state_cap, long work_limit)`
  returns the leftmost start and the longest end at or after `start`, with the group spans
  of that path (`caps[2g]`, `caps[2g+1]`; -1 when a group took no part). The limits, work
  size and error codes are those of `rx_bre_backref_test`.

`cx pkgs/regex/check-regex-spans.cx --` runs the offline checks.

## Required-literal prefilter

Every Pike program (`rx_compile`, `rx_compile_ere`, `rx_compile_bre`,
`rx_compile_bre_flags`) carries a literal of up to 32 bytes that every match contains, when
there is one:

- The literal is the longest run of `CHAR` instructions that every path from the start to
  `MATCH` passes through (no alternation, optional part or possibly empty repeat can avoid
  them), consecutive in the program with only zero-width steps (group marks, anchors, word
  edges) between them. Under `RX_ICASE` it is stored in lowercase and searched without case.
- `rx_search`, `rx_match`, `rx_find_all` and `rx_ere_find_longest` first look for it in the
  record from the start position: no occurrence means no match, without running the engine.
- When every match starts with the literal, the search starts at its first occurrence. When
  the pattern is exactly the literal (no groups, anchors or other atoms), its first occurrence
  is the match.
- First-byte set: when every match is non-empty and the first byte it reads comes from a
  known set (no anchor, word edge or back-reference before it), the program carries that set
  (a bit per byte, computed with the engine's own test of each instruction).
  - `rx_search`, `rx_match` and `rx_ere_find_longest` start at the first byte of the set.
  - While no thread is alive, the engine skips bytes outside the set.
  - A pattern that is one byte of the set and nothing else (`[0-9]`, `.`, `x`, with no groups
    or anchors) matches that byte directly, without the engine.
- Not analysed (no prefilter): programs over 512 instructions and back-reference programs.
  The metered and budgeted BRE searches (`rx_bre_*_metered`, `rx_bre_test_budgeted`) do not
  use it, so their work accounting is unchanged.
- Results are the same with and without it: `check-regex-prefilter.cx` compares every search
  entry point on random patterns with the prefilter on and off.

API:

- `int rx_prefilter_literal(const void *prog, const unsigned char **lit)` returns the
  literal's length (0 for none) and, with `lit`, its bytes.
- `int rx_prefilter_kind(const void *prog)` returns `0` (inside the match), `1` (every match
  starts with it) or `2` (the pattern is the literal).
- `int rx_prefilter_first(const void *prog, unsigned char *set)` returns `0` (no first-byte
  set), `1` (a set) or `2` (the pattern is one byte of the set); with `set` (32 bytes), the set
  (bit `b & 7` of byte `b >> 3`).
- `void rx_prefilter_disable(void *prog)` turns the prefilter (literal and first-byte set) of
  one compiled program off (for differential tests; there is no global switch).
- `int rx_prefilter_set(const void *prog, unsigned char *out, int *lens)` gives the literal set
  of a program that has no literal, such as `while` and `switch` for `while|switch`. Every match
  contains at least one of the literals.
  - **Return value:** the number of literals, at most `RX_LITSET_MAX` = 8, or 0 for none.
  - **Output:** literal k is written to `out + k * RX_LITSET_LEN`, its first `RX_LITSET_LEN` =
    16 bytes at most, in lowercase under `RX_ICASE`, and its length to `lens[k]`.
  - **Computation:** done on each call from the program (runs of characters that no jump enters
    in the middle, and that together cut every path to a match; runs are dropped, shortest
    first, while the rest still cut). It is not stored in the program, whose layout is
    unchanged. The searches do not use it; callers such as cxgrep search for the literals
    themselves.

`cx pkgs/regex/check-regex-prefilter.cx -- [--cases N] [--seed S]` checks the extraction, the
first-byte sets and the literal sets on hand-picked patterns, and runs the on/off differential
(default 3000 patterns of seed 1). For the generated patterns that have a literal set, the first
match and the leftmost-longest match from every start must hold one of its literals.

## Lazy DFA

For programs without back-references (every Pike program), a lazy DFA answers two questions without the Pike engine:
- does a record match;
- where is the first line that matches.

Whether a match exists does not depend on the engine's priorities, so these answers are exact. Spans stay with the Pike engine (`rx_search` captures, `rx_ere_find_longest`, `rx_match_span`); callers use the DFA to skip records that cannot match.

### Construction
- **Byte classes:** the 256 bytes are split into classes that no consuming instruction tells apart. Word bytes and `'\n'` are kept apart too, for the assertions.
- **States:** a state is a sorted set of program counters before their closure, plus the left context. The left context is one of:
  - the start of the record;
  - after `'\n'`;
  - after a word byte;
  - after another byte.
- **Transitions:** a transition on a class, or on the end of the record, takes the closure. Its assertions use the Pike rules:
  - `^` at the start, or after `'\n'` under `RX_MULTILINE`;
  - `$` at the end, or before `'\n'` under `RX_MULTILINE`;
  - word edges, from the word-ness of the bytes on each side.

  If `MATCH` is in the closure, a match ends there; the consuming instructions then step.
- **Search mode:** program counter 0 joins every state.
- **`RX_DFA_LINES`:** `'\n'` ends a record, and the next line starts from the start state.
- **On demand:** states and transitions are built when first needed, in the caller's memory.
- **Skipping:** in search mode, when every match is non-empty and starts with a byte of the first-byte set, a state with nothing under way skips to the next such byte. With up to three bytes in the set, 8-byte words are tested at once.

### Limits (going past them is an error code, never growth)

| Limit | Value |
| --- | --- |
| States of one DFA | the caller's `max_states`, at most `RX_DFA_MAX_STATES` = 65536 |
| Memory of one DFA | `rx_dfa_size(prog, max_states)`, at most `RX_DFA_MAX_BYTES` = 256 MiB (else `RX_E_LIMIT`) |
| When the next state does not fit | `RX_E_STATES`; the DFA stays failed (later calls answer `RX_E_STATES` at once) and the caller goes back to the Pike engine |
| Back-reference programs | `RX_E_UNSUP` |

### API
- `long rx_dfa_size(const void *prog, int max_states)` returns the bytes for a DFA of `prog` with that state limit, or `RX_E_LIMIT`, `RX_E_UNSUP` or `RX_E_BADARG`.
- `int rx_dfa_init(const void *prog, int mode, int max_states, void *dfa, long cap)` builds the DFA in `dfa`. `mode` is `RX_DFA_SEARCH` (a match anywhere, as `rx_search`) or `RX_DFA_FULL` (the whole record, as `rx_match`), optionally with `| RX_DFA_LINES`. `prog` must stay alive while `dfa` is used.
- `int rx_dfa_test(void *dfa, const char *buf, long len)`: `buf` is one record. Returns 1 (it matches), 0 or `RX_E_STATES`.
- `long rx_dfa_find_line(void *dfa, const char *buf, long len, long start)`, in LINES mode: `start` is a line start. Returns a position inside the first line at or after `start` that matches (it may be that line's `'\n'`, or `len` for a last line without one), -1 for none, or `RX_E_STATES`.

`cx pkgs/regex/check-regex-dfa.cx --` compares the DFA with the Pike engine, in every mode:
- **Hand-picked patterns** in every dialect, with `RX_ICASE`, `RX_MULTILINE`, anchors and word edges, on every string up to length 6 over the six bytes `a b B _` space and newline.
- **Generated patterns:** 160, from a fixed seed, on every string up to length 4.
- **Long subjects** at every alignment, for the skip.
- **Limits:** the state cap and its failure state, the size limits, and back-reference programs.

## Library / Tooling Gaps Observed

1. **Worktree `cxroot.tsv` resolution**: Running `cx` inside `.claude/worktrees/<name>` fails with `cxroot.tsv: bad DIR` because `cxroot.tsv` entries pointing to `../unisacc/...` assume checkout root depth and `cxroot.tsv` rejects absolute paths.
2. **Legacy `#pragma unisa` warnings in `std/`**: Importing `mem.bytes`, `mem.heap`, and `text.text` still emits `#pragma unisa is deprecated` warnings until the v0.1.17 pragma respell lands.
3. **No `std` integer-to-decimal buffer helper without `text.fmt`**: Formatting `"offset N: reason"` inside a zero-dep `mem.bytes`-only module required a small local decimal formatter.
