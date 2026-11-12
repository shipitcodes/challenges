## Query plan

Your reader now has three ways to reach rows: the full scan, the index search, and the lookup of one row by rowid (you use it after every index entry). In this last stage the rowid lookup becomes a path of its own for `WHERE id = …`, and you add `EXPLAIN QUERY PLAN`, which shows the path your planner chose without running the query.

### Mental model: the planner

A [query planner](https://www.sqlite.org/queryplanner.html "How SQLite decides between scanning and searching") picks the cheapest way to answer. Yours follows these rules, in order:

```mermaid
---
title: mysqlite planner rules
---
flowchart TD
  q["SELECT ... FROM t [WHERE col = literal]"] --> w{"is there a WHERE?"}
  w -- no --> scan["SCAN t"]
  w -- yes --> r{"is col the rowid or the INTEGER PRIMARY KEY alias?"}
  r -- yes --> rowid["SEARCH t USING INTEGER PRIMARY KEY (rowid=?)"]
  r -- no --> i{"does an index of t start with col?"}
  i -- yes --> idx["SEARCH t USING INDEX index (col=?)"]
  i -- no --> scan
```

The index rule is the one from the previous stage: only indexes of the same table with a non-NULL `sql`; if several are suitable, the last one in the schema.

The [rowid lookup](https://www.sqlite.org/queryplanner.html#_lookup_by_rowid "Descend the table B-tree by comparing rowid keys") descends **a single path** of the table B-tree: on each interior page, the first cell whose key is ≥ the wanted rowid (or the right-most pointer), and on the leaf, the cell with that rowid. It returns zero or one row. As in the "Scan and filter" stage, the rowid is compared with integer literals.

### The `EXPLAIN QUERY PLAN` contract

`EXPLAIN QUERY PLAN <query>` accepts any query from the previous stages (keywords ignore case), resolves the table and columns as if it were going to run it, and instead of the rows prints **one line**:

| Plan         | Line                                                 |
| ------------ | ---------------------------------------------------- |
| full scan    | `SCAN <table>`                                       |
| rowid lookup | `SEARCH <table> USING INTEGER PRIMARY KEY (rowid=?)` |
| index search | `SEARCH <table> USING INDEX <index> (<column>=?)`    |

- `<table>` is written **as it appears in the query**; `<index>`, as stored in `sqlite_schema`; `<column>`, as declared in `CREATE TABLE`. That is what [SQLite's EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html#table_and_index_scans "Format of the SCAN and SEARCH lines") does.
- Errors are those of a normal query: `error: no such table: …`, `error: no such column: …`.

```sh
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT name FROM customers"
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT name FROM customers WHERE city = 'Lima'"
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT name FROM customers WHERE id = 7"
mysqlite shop.db "EXPLAIN QUERY PLAN SELECT qty FROM orders WHERE sku = 103"
mysqlite shop.db "explain query plan select NAME from CUSTOMERS where CITY = 'Lima'"
```

```text
SCAN customers
SEARCH customers USING INDEX idx_customers_city (city=?)
SEARCH customers USING INTEGER PRIMARY KEY (rowid=?)
SCAN orders
SEARCH CUSTOMERS USING INDEX idx_customers_city (city=?)
```

Deliberate differences from SQLite, which the tests avoid:

- The `sqlite3` CLI adds a `QUERY PLAN` heading and tree prefixes; here only the plan line is printed.
- SQLite writes `USING COVERING INDEX` when the index alone answers the query (for example, when you only ask for indexed columns or the rowid), and it may walk an index instead of the table for a `COUNT(*)` without `WHERE`. Your planner always reads the table and never writes `COVERING`.
- SQLite also uses the automatic indexes behind `UNIQUE` and `PRIMARY KEY`; yours ignores them.

### The execution contract

Queries run with the chosen plan. For a `WHERE` on the rowid, that means a lookup: the test uses a copy of `deep.db` **altered on purpose** where the leaf of row `s03` also claims the id of `s40`. SQLite, descending a single path, returns one row; a scan would find two.

```sh
mysqlite deep.db "SELECT id, sensor FROM readings WHERE id = 1152921504606886976"
```

```text
1152921504606886976|s40
```

### How to implement it

1. Split a query into three phases: parse, **plan** (returns the path and, when it applies, the index) and execute. `EXPLAIN QUERY PLAN` only does the first two.
2. Reuse the previous stage's rowid lookup as a complete path.
3. Keep the table name exactly as written in the query for the plan line.

### How to test locally

```sh
sqlite3 demo.db "CREATE TABLE t(id INTEGER PRIMARY KEY, a, b); CREATE INDEX t_a ON t(a);"
./.shipcode/mysqlite demo.db "EXPLAIN QUERY PLAN SELECT b FROM t WHERE a = 1"
sqlite3 demo.db "EXPLAIN QUERY PLAN SELECT b FROM t WHERE a = 1"    # compare the plan line
sh harness/run.sh < scenario.sh
```

### Debugging

- `SEARCH customers USING INDEX … (rowid=?)` for `WHERE id = 7`: apply the rowid rule before the index rule.
- `SEARCH orders USING INDEX …` for `WHERE sku = 103`: an index is only suitable if it starts with that column.
- Lowercase `SEARCH customers` for a query written `CUSTOMERS`: use the query's name, not the schema's.
- `(CITY=?)`: the column is written as declared in the table.
- Two rows with the same id in `deep.db`: you still scan the table for the rowid.

### Acceptance criteria

- ✅ Without WHERE the plan is SCAN.
- ✅ An indexed column produces `SEARCH ... USING INDEX`.
- ✅ The INTEGER PRIMARY KEY column produces a rowid search.
- ✅ `WHERE rowid = N` produces a rowid search.
- ✅ A column without an index produces SCAN.
- ✅ The second column of an index cannot be searched: SCAN.
- ✅ The first column of a two-column index can be searched.
- ✅ Ignores other tables' indexes.
- ✅ Writes the table as in the query and the column as declared.
- ✅ `EXPLAIN QUERY PLAN` also reports `error: no such table`.
- ✅ Searches by rowid down a single path: never sees the leaf that repeats it.
- ✅ Counts with the rowid search.
- ✅ Returns no rows for absent rowids, between and below existing ones.

### What you built

`mysqlite` now reads real SQLite files: header, pages, varints, records, overflow, schema, table and index B-trees, and a planner with three paths. If you want to keep going: ranges (`<`, `>`, `BETWEEN`) on indexes, `AND`, an `ORDER BY` that takes advantage of an index, covering indexes, or `WITHOUT ROWID` tables.
