# tests/modsys: legacy fixtures (not run)

These are the M01-M50 module-system fixtures from the unisacc era. `cases.tsv` lists
them for "cx.com, unisacc, gcc+plugin, clang+plugin" and `gen-modsys-cases.cx` writes them.

They are **kept for history only**. No workflow or tool in cx-pkgs runs them, and they do
not compile on current cx (checked with v0.5.138):

- `#pragma cx module demo.x` in a file `x.cx` is refused: the module name must be the file
  stem (`module demo.fs is not the file stem fs`).
- `#pragma cx pub NAME` is gone (`unknown unisa pragma pub`).
- The item and module aliases in M08, M09, M18, M19, M33, M34 and M40
  (`#pragma cx use mod (a as b)`, `#pragma cx use mod as m`) are deprecated in v0.5.138
  (`CXM-pragma-use-trailing`, a warning) and refused from v0.5.139.

The live module-system and pragma tests, including the m8/m9 refusals, are in the cx
repository. The files stay here because cx-pkgs never deletes test lines
(`tools/check-no-test-shrink.cx`).
