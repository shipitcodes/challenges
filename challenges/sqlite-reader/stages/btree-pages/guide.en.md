## Multi-page B-trees

So far everything fit on one page: a table leaf, the schema on page 1, short records. Real databases do not: a table with thousands of rows spans many leaves joined by interior pages, and a long text does not fit in its cell. In this stage you walk **whole B-trees** and reassemble **payloads that continue on overflow pages**. With that you answer your first SQL query: `SELECT COUNT(*) FROM table`.

### Mental model: walking a table B-tree

A table interior page has `(left child, key)` cells and a right-most pointer. Every row with rowid ≤ key lives under that child; rows greater than the last key live under the right-most pointer. That is why an **in-order walk** visits the leaves in rowid order:

```text
walk(page):
    if leaf: yield its cells in order
    if interior:
        for each cell: walk(left child)
        walk(right-most pointer)
```

The tree can be any depth. `deep.db` has three levels: 45 rows, one per leaf.

```mermaid
---
title: The three levels of table readings in deep.db
---
flowchart TD
  root["page 2: interior, 1 cell"] --> left["page 38: interior, 17 cells"]
  root --> right["page 39: interior, 26 cells"]
  left --> l1["18 leaves: pages 3 to 20"]
  right --> l2["27 leaves: pages 21 to 37 and 40 to 49"]
```

`sqlite_schema` is a table B-tree too, rooted at page 1. With many tables, page 1 becomes an interior page and the schema spreads over several leaves: `.tables`, `.schema` and table lookups must walk it the same way.

### Mental model: overflow pages

When a payload is too large, the cell keeps only part of it ("local") and the rest continues on a chain of [overflow pages](https://www.sqlite.org/fileformat2.html#cell_payload_overflow_pages "How a large payload is split between the cell and a chain of pages"). The split is exact and depends on the **usable size** `U = page size − reserved bytes` (all divisions are integer divisions):

```text
X = U − 35                          (table leaf)
X = (U − 12) × 64 / 255 − 23        (index pages)
M = (U − 12) × 32 / 255 − 23
if P ≤ X: the whole payload is in the cell
otherwise:
    K = M + (P − M) mod (U − 4)
    local = K if K ≤ X, else M
```

After the `local` bytes, the cell holds 4 bytes with the number of the first overflow page. Each overflow page starts with 4 bytes giving the next one (0 = last) followed by up to `U − 4` bytes of payload. The record header always stays in the local part.

Real examples from the tests:

| Database   | U   | Payload P | X   | M   | K                       | Local | Overflow              |
| ---------- | --- | --------- | --- | --- | ----------------------- | ----- | --------------------- |
| archive.db | 512 | 589       | 477 | 39  | 39 + 550 mod 508 = 81   | 81    | 508 bytes on 1 page   |
| archive.db | 512 | 1517      | 477 | 39  | 39 + 1478 mod 508 = 501 | 39    | 508 + 508 + 462 bytes |
| vault.db   | 504 | 658       | 469 | 38  | 38 + 620 mod 500 = 158  | 158   | 500 bytes on 1 page   |

### This stage's contract

**`SELECT COUNT(*) FROM <table>`** prints the table's number of rows on one line. For now it is the only SQL form you accept:

- Keywords and the table name ignore case (`select count(*) from PLANTS`). Spaces or line breaks may appear between elements, and a final `;` is optional.
- The table is looked up in `sqlite_schema` among rows whose `type` is `table`, comparing names case-insensitively.
- If it does not exist: `error: no such table: <name as written>`.

```sh
mysqlite pantry.db 'SELECT COUNT(*) FROM items'
mysqlite deep.db 'SELECT COUNT(*) FROM readings'
```

```text
70
45
```

You do not need to decode records to count: adding up the cell count of every leaf is enough.

Earlier commands now work with multi-page data:

- `.tables` and `.schema` walk the whole `sqlite_schema` B-tree.
- `.records` and `.schema` print complete values even when they continue on overflow pages.
- `.cells` does not change: `payload=` was already the total size.

### How to implement it

1. Write a table B-tree walk that yields `(rowid, payload)` for every row in order. Use it for the schema, for `COUNT(*)` and, in the next stages, for `SELECT`.
2. Write a function that, given a cell, returns its complete payload: compute the local part with the formulas and follow the overflow chain.
3. Start the SQL parser with a tokenizer: words (letters, digits and `_`), numbers, single-quoted strings, and the symbols `* ( ) , = ; -`. This stage only needs `SELECT COUNT ( * ) FROM name`; the next one generalizes it.

### How to test locally

```sh
python3 -c "
import sqlite3
c = sqlite3.connect('big.db'); c.execute('PRAGMA page_size=512')
c.execute('CREATE TABLE t(id INTEGER PRIMARY KEY, body TEXT)')
c.executemany('INSERT INTO t(body) VALUES (?)', [('x' * (i * 7),) for i in range(300)])
c.commit()"
./.shipcode/mysqlite big.db 'SELECT COUNT(*) FROM t'      # 300
./.shipcode/mysqlite big.db '.page 2'                      # interior root
sh harness/run.sh < scenario.sh
```

### Debugging

- `COUNT(*)` returns the root's cell count: you do not descend to the leaves.
- Two levels work but three do not: your walk is not recursive.
- The last part of the table is missing: you forgot the right-most pointer.
- `.tables` on `atlas.db` lists only some tables: you do not walk the schema when page 1 is interior.
- Long text truncated or garbled: check `X`, `M` and `K`; use the **usable** size, not the page size, and skip the 4 link bytes on every overflow page.

### Acceptance criteria

- ✅ Counts the rows of a one-page table.
- ✅ Counts rows below an interior root (two levels).
- ✅ Counts rows in a three-level tree.
- ✅ Counts 0 in an empty table.
- ✅ Accepts keywords and names in any case, and a final `;`.
- ✅ Reports `error: no such table`.
- ✅ Lists tables from a schema spread over several pages.
- ✅ Finds a table defined in the last schema leaf.
- ✅ Reassembles payloads continued on one and on three overflow pages.
- ✅ Computes overflow with the usable size (without reserved bytes).
- ✅ Prints a CREATE statement that does not fit on page 1.
