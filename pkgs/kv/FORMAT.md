# kv file format, version 1

A store is one file made of 4096-byte pages, numbered from 0. Integers are little-endian.
Checksums are CRC-32C (Castagnoli, reflected polynomial 0x82F63B78, initial value and final
XOR 0xFFFFFFFF; the check value of "123456789" is 0xE3069283).

## Meta pages (pages 0 and 1)

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 4 | magic `CXKV` (bytes 0x43 0x58 0x4B 0x56) |
| 4 | 4 | format version, 1 |
| 8 | 4 | page size, 4096 |
| 12 | 4 | flags, 0 |
| 16 | 8 | txid: the number of the commit that wrote this meta page |
| 24 | 8 | root page of the B+ tree, 0 for an empty store |
| 32 | 8 | first page of the freelist chain, 0 for none |
| 40 | 8 | npages: pages in use by this state (pages 0 .. npages-1); the file may be longer |
| 48 | 8 | number of keys |
| 56 | 4 | reserved, 0 |
| 60 | 4 | CRC-32C of bytes 0..59 |

The rest of the page is zero. A meta page is valid when the magic, the checksum, the version
and the page size match and its fields are in range. On open the valid meta page with the
higher txid is the committed state; when neither is valid the file is refused. Commit txid T
writes its meta page into page T mod 2, so the newest valid state is never overwritten by
the commit that follows it.

A new store has both meta pages with txid 0, root 0, freelist 0, npages 2 and no keys; the
file is synced, then its directory. A file shorter than two pages is (re)initialised only when
it is empty or starts with the magic (a creation that was cut off); any other file is refused.

## Page header (every other page)

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 1 | type: 1 branch, 2 leaf, 3 overflow, 4 freelist |
| 1 | 1 | 0 |
| 2 | 2 | n: cells (branch, leaf), data bytes (overflow), entries (freelist) |
| 4 | 4 | CRC-32C of the whole page with this field read as zero |
| 8 | 8 | txid of the commit that wrote the page |
| 16 | 8 | next page (overflow and freelist chains), else 0 |

Data starts at offset 24 (4072 bytes per page).

## Leaf cells (type 2)

Cells follow the header in strictly increasing key order (bytewise, a shorter key before its
extensions):

| Size | Field |
| --- | --- |
| 2 | key length, 1..1024 |
| 1 | flags: bit 0 set when the value is in overflow pages |
| 1 | 0 |
| 4 | value length, 0..67108864 |
| klen | key |
| vlen or 8 | the value, or the first overflow page |

A value is stored inline when 8 + key length + value length is at most 1040 bytes, else in
overflow pages. Every cell is therefore at most 1040 bytes, and a node that is over a page
always splits into two that fit.

## Branch cells (type 1)

| Size | Field |
| --- | --- |
| 2 | key length |
| 6 | 0 |
| 8 | child page |
| klen | separator key |

A branch with cells (k0, c0) ... (kn-1, cn-1) sends key K to the child ci with the largest
i >= 1 such that ki <= K, else to c0. k0 is never compared (it may be empty). Every
key in the subtree of ci is >= ki (i >= 1) and < ki+1. All leaves are at one depth.

## Overflow pages (type 3)

n data bytes at offset 24, then the next page of the chain in the header; the last page has
next 0. The chain holds exactly the value's length.

## Freelist pages (type 4)

n entries of 16 bytes at offset 24, up to 254 per page: the txid of the commit that freed
the page (0: never part of a committed state), then the page number. The chain is rewritten
by every commit.

## Commits

A write transaction copies every node it changes (copy-on-write); nothing reachable from the
committed meta page is written. Commit T:

1. writes the changed nodes bottom-up and any new overflow pages to free pages or past the end;
2. frees the pages it replaced (the old nodes, overflow chains of replaced or deleted values,
   the previous freelist pages) with txid T, and writes the new freelist chain;
3. syncs the file;
4. writes meta page T mod 2 and syncs the file again.

A page freed by commit F is reused only when F is not newer than the committed state and not
newer than the snapshot of any open read transaction, so no page of a state that a reader or a
crash may still need is overwritten. A crash before step 4 completes leaves the previous meta
page as the newest valid one; a crash after it leaves the new one.

## Accounting

Every page from 2 to npages-1 is exactly one of: a tree page, an overflow page, a freelist
page, or a free page listed in the freelist. `kv_check` (and `cxkv FILE check`) verifies this
together with the checksums, cell bounds, key order, separator bounds, leaf depth, the key
count, and the overflow chain lengths.
