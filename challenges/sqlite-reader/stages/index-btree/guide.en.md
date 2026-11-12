## Searching with an index B-tree

Your `WHERE` already works, but it walks the whole table. With millions of rows that is slow even when only one matches. An **index** solves exactly that: it is another B-tree, ordered by the indexed column, where the key can be **searched** instead of walking everything. In this stage, when a suitable index exists, your query uses it and reads from the table only the rows it found.

### Mental model: what an index stores

An [index](https://www.sqlite.org/fileformat2.html#representation_of_sql_indices "Every entry is a record: the indexed columns and, last, the rowid") is a B-tree whose entries are records `(indexed columns…, rowid)`, ordered by the [record sort order](https://www.sqlite.org/fileformat2.html#record_sort_order "Column-by-column comparison: NULL, numbers, text, BLOB"): records are compared column by column, and within a column

```text
NULL  <  integers and reals (by numeric value)  <  text (by bytes)  <  BLOB (by bytes)
```

Two texts are compared byte by byte; if one is a prefix of the other, the shorter one comes first. With `.records` you can already see the entries: leaf 6 of `shop.db` starts with `|7` and `|20` (two customers without a city) and continues with `Bogota|3`.

Unlike a table B-tree, **an index's interior cells are entries too**. Each entry appears exactly once in the whole tree: in a leaf or in an interior cell. A cell's left subtree holds entries smaller than the cell, and the right-most pointer holds those larger than the last cell.

```mermaid
---
title: Index idx_customers_city in shop.db
---
flowchart TD
  root["page 5, interior: the entry (Quito, 38)"] --> left["page 6, leaf: 41 entries, from NULL to (Quito, 30)"]
  root --> right["page 7, leaf: (Quito, 46) and the Rosario entries"]
```

Searching `city = 'Quito'` requires all three pages: four entries at the end of the left leaf, the interior cell, and the first entry of the right leaf.

### When an index is used

For a query with `WHERE column = literal`:

1. If the column is `rowid` or the `INTEGER PRIMARY KEY` alias, no index is used (that comes in the last stage).
2. Otherwise, look in `sqlite_schema` for rows whose `type` is `index`, whose `tbl_name` is the queried table, and whose `sql` is **not** NULL. Automatic indexes behind `UNIQUE` or `PRIMARY KEY` are ignored.
3. Get each index's columns from its `sql` (`CREATE INDEX name ON table(col1, col2, …)`). It is suitable if its **first** column is the `WHERE` column (case-insensitive).
4. If several are suitable, use the last one in schema order. If none is, do the previous stage's scan.

An index on `(customer_id, sku)` is suitable for `WHERE customer_id = 9`, but not for `WHERE sku = 103`.

### How the search works

Compare the literal with the **first column** of each entry only:

- On a leaf, entries are sorted: those equal to the literal are adjacent.
- On an interior page, the left subtree of cell `i` can only contain the key if the previous cell's first column is ≤ literal and cell `i`'s is ≥ literal. The right-most pointer can only contain it if the last cell is ≤ literal. Do not descend into the others.
- Visit in order: left subtree, then the cell itself if it is equal, then the next one. That gives you the rowids in **index order**.

Then, for each rowid found, **look the row up in the table B-tree** by descending from the root: on each interior page go to the first cell whose key is ≥ rowid (or to the right-most pointer), and on the leaf take the cell with that rowid. This is the [lookup by index](https://www.sqlite.org/queryplanner.html#_lookup_by_index "How SQLite uses an index and then fetches each row by rowid") SQLite describes. Do not walk the table.

### The contract

- With an index, rows come in **index order**: by the indexed column, then by the index's other columns, and finally by rowid. For a single-column index and an equality, that matches rowid order; for a multi-column index it does not always, just as in SQLite without `ORDER BY`.
- `COUNT(*)` with a `WHERE` that uses an index counts the entries found.
- Without a suitable index, everything works as in the previous stage.

```sh
mysqlite shop.db "SELECT id, name FROM customers WHERE city = 'Quito'"
mysqlite shop.db "SELECT id, sku, qty FROM orders WHERE customer_id = 9"
```

```text
6|Fabian
14|Nicolas
22|Vera
30|Dalia
38|Lucia
46|Ursula
20|101|1
8|104|1
```

Order 20 comes before order 8 because the index is sorted by `(customer_id, sku)` and its `sku` is smaller.

### How the tests check that you use the index

In a healthy database, the index and the scan return the same rows: that is the point of an index. To tell them apart from outside, one of the test databases is a **deliberately altered copy** (`shop.db` with the comment "Deliberately inconsistent copy"): in the table, customer 23 says `Bogota`, but its index entry still says `Puebla`; and order 13 says `customer_id` 9 in the table but 8 in the index. Real SQLite, using the index, does **not** return customer 23 for `city = 'Bogota'`; a scan does. Your program must answer like SQLite. You do not need to re-check the `WHERE` on the row you read.

### How to test locally

```sh
python3 -c "
import sqlite3
c = sqlite3.connect('idx.db'); c.execute('PRAGMA page_size=512')
c.execute('CREATE TABLE p(id INTEGER PRIMARY KEY, color TEXT, n INTEGER)')
c.executemany('INSERT INTO p(color, n) VALUES (?, ?)', [(['red', 'blue', 'green'][i % 3], i) for i in range(200)])
c.execute('CREATE INDEX idx_p_color ON p(color)'); c.commit()"
./.shipcode/mysqlite idx.db .schema
./.shipcode/mysqlite idx.db "SELECT COUNT(*) FROM p WHERE color = 'blue'"
./.shipcode/mysqlite idx.db '.records 1'       # the fourth column is each object's root page
sh harness/run.sh < scenario.sh
```

### Debugging

- `38|Lucia` is missing from the `Quito` search: you ignore entries stored in interior cells.
- `46|Ursula` is missing: you do not descend into the right-most pointer when the last cell equals the literal.
- `23|Walter` shows up in the `Bogota` search: you still scan, or you use the index only to decide and then walk the table.
- `8|104|1` comes before `20|101|1`: you sorted by rowid instead of keeping index order.
- A failure when comparing with the NULL entries at the start: NULL is smaller than any text.
- `stores` returns garbage: you used the `customers` index; filter by `tbl_name`.

### Acceptance criteria

- ✅ Answers from the index: misses the row only a scan would find.
- ✅ Finds entries in a leaf, in an interior cell and in the next leaf.
- ✅ Finds a key that only lives in the right-most leaf.
- ✅ Skips NULL keys, which sort before any text.
- ✅ Returns no rows for a missing key between two existing ones.
- ✅ Uses the first column of a two-column index and keeps the index order.
- ✅ Counts through the index, not with a scan.
- ✅ Does not use another table's index on a same-named column.
