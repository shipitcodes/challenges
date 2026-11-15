## Locate and decode a page

You already validate the header and know the page size, the reserved bytes and the page count. Now you add `.page N`: find page N inside the file and decode its **B-tree header** and its **cell pointer array**. Everything else builds on this: tables, indexes and the schema itself live in B-tree pages.

### Mental model: pages numbered from 1

Pages are numbered from **1**. Page N starts at byte `(N - 1) × page size`. Page 1 is special: it starts at byte 0, but its first 100 bytes are the file header, so its B-tree header is at **byte 100**.

Almost every page belongs to a [B-tree](https://www.sqlite.org/fileformat2.html#b_tree_pages "Layout of B-tree pages: header, pointers and cells"). Its first byte gives the type:

| Byte | Type           | Name in `.page`  |
| ---: | -------------- | ---------------- |
|    2 | index interior | `index interior` |
|    5 | table interior | `table interior` |
|   10 | index leaf     | `index leaf`     |
|   13 | table leaf     | `table leaf`     |

Leaves hold the data; interior pages hold pointers to child pages. Other pages (those on the [freelist](https://www.sqlite.org/fileformat2.html#the_freelist "Unused pages SQLite keeps for reuse") or overflow pages) have **no** B-tree header.

The B-tree header is 8 bytes on leaves and 12 on interior pages. Every integer is unsigned big-endian:

| Offset | Bytes | Field                                               | `.page` line            |
| -----: | ----: | --------------------------------------------------- | ----------------------- |
|      0 |     1 | page type                                           | `type`                  |
|      1 |     2 | offset of the first freeblock, 0 if none            | `first freeblock`       |
|      3 |     2 | number of cells                                     | `cell count`            |
|      5 |     2 | start of the cell content area; **0 means 65536**   | `cell content area`     |
|      7 |     1 | fragmented free bytes                               | `fragmented free bytes` |
|      8 |     4 | right-most child page pointer (interior pages only) | `right-most pointer`    |

Right after the header comes the **cell pointer array**: one 2-byte integer per cell, in key order (not physical order). Each pointer is an offset **from the start of the page**, on page 1 too.

![B-tree page layout](assets/btree-page-layout-en.svg "Regions of a page: header, pointers, free space, cells and reserved bytes")

### The `.page N` contract

`.page N` prints these lines, in this order, as `name: value`:

```text
page: <N>
offset: <(N - 1) × page size>
type: <table leaf | table interior | index leaf | index interior>
first freeblock: <number>
cell count: <number>
cell content area: <number; 65536 when the field is 0>
fragmented free bytes: <number>
right-most pointer: <number>          ← interior pages only
cell pointers: <p0> <p1> ...
```

In `cell pointers:` every pointer is preceded by one space, in array order. When the page has no cells, the line is exactly `cell pointers:`. For the leaf of `notes.db` (4096-byte pages):

```sh
mysqlite notes.db '.page 2'
```

```text
page: 2
offset: 4096
type: table leaf
first freeblock: 0
cell count: 3
cell content area: 4043
fragmented free bytes: 0
cell pointers: 4072 4061 4043
```

And for the interior root of table `items` in `pantry.db` (512-byte pages, with deleted rows):

```text
page: 2
offset: 512
type: table interior
first freeblock: 497
cell count: 4
cell content area: 487
fragmented free bytes: 0
right-most pointer: 8
cell pointers: 507 502 492 487
```

### Errors

| Situation                                                    | stderr contains                        |
| ------------------------------------------------------------ | -------------------------------------- |
| N is not an integer between 1 and the page count             | `error: invalid page number`           |
| the first byte is not 2, 5, 10 or 13 (freelist, overflow, …) | `error: page <N> is not a b-tree page` |

Use the page count you computed in the previous stage, including its fallback rule.

### How to implement it

1. Write a function that returns the bytes of page N and the offset where its B-tree header starts (100 on page 1, 0 elsewhere).
2. Decode the header and validate the type. The pointer array starts at `header start + 8` on leaves and `+ 12` on interior pages.
3. Keep the decoded page in your own structure (type, cells, pointers, right-most pointer): `.cells`, `.records` and queries will reuse it.

```text
header   = 100 if N == 1 else 0
pointers = header + (12 if interior else 8)
pointer i = u16(page, pointers + 2 × i)
```

### How to test locally

```sh
sqlite3 demo.db "PRAGMA page_size=512; CREATE TABLE t(x); INSERT INTO t VALUES ('one'), ('two');"
./.shipcode/mysqlite demo.db '.page 1'    # Python: python3 main.py demo.db '.page 1'
./.shipcode/mysqlite demo.db '.page 2'
sh harness/run.sh < scenario.sh           # to repeat one specific test
```

### Debugging

- `.page 1` ends in `is not a b-tree page`: you read the type at byte 0 instead of byte 100.
- An interior page's pointers are shifted: its header is 12 bytes, not 8.
- `offset: 8192` for page 2 of `notes.db`: numbering starts at 1, use `N - 1`.
- `cell content area: 0` on the 65536-byte page: the special case is missing.
- You added 100 to page 1's pointers: they are already relative to the page start.

### Acceptance criteria

- ✅ Reads the page 1 header after the 100-byte file header.
- ✅ Locates a table leaf at offset (N-1) × page size.
- ✅ Decodes a table interior page and its right-most pointer.
- ✅ Decodes page 1 when it is interior (12-byte header at offset 100).
- ✅ Recognizes an index leaf page.
- ✅ Recognizes an index interior page.
- ✅ Shows the first freeblock left by deleted rows.
- ✅ Interprets a cell content area of 0 as 65536 on an empty page.
- ✅ Rejects a page number greater than the page count.
- ✅ Rejects page 0: numbering starts at 1.
- ✅ Rejects a freelist page: it is not a B-tree page.
