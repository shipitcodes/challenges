## The sqlite_schema table

You already decode records on any page. The first records a reader truly needs are the **schema**: the list of tables, indexes and triggers, with each one's root page. Now you add `.tables` and `.schema`, which read it.

### Mental model: the schema is a table too

The schema lives in a special table, [`sqlite_schema`](https://www.sqlite.org/fileformat2.html#storage_of_the_sql_database_schema "Internal table with one row per table, index, view and trigger") (formerly `sqlite_master`), whose B-tree always starts at **page 1**. Each row has five columns:

| Column     | Contents                                                     |
| ---------- | ------------------------------------------------------------ |
| `type`     | `table`, `index`, `view` or `trigger`                        |
| `name`     | the object's name                                            |
| `tbl_name` | the table it belongs to (for an index or trigger, its table) |
| `rootpage` | root page of its B-tree; 0 for views and triggers            |
| `sql`      | the `CREATE` statement as it was written, or NULL            |

You can see it with what you already have: `mysqlite tasks.db '.records 1'` prints

```text
table|tasks|tasks|2|CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, what TEXT)
table|sqlite_sequence|sqlite_sequence|3|CREATE TABLE sqlite_sequence(name,seq)
table|Tags|Tags|4|CREATE TABLE Tags(name TEXT UNIQUE)
index|sqlite_autoindex_Tags_1|Tags|5|
table|archive|archive|6|CREATE TABLE archive(task_id INTEGER, done_on TEXT)
```

Two details matter:

- Names starting with `sqlite_` are [internal objects](https://www.sqlite.org/fileformat2.html#internal_schema_objects "Tables and indexes SQLite creates on its own"): `sqlite_sequence` (created by `AUTOINCREMENT`) or the automatic indexes behind `UNIQUE` and `PRIMARY KEY`.
- Automatic indexes have a **NULL** `sql`: there is no `CREATE INDEX` statement to show.

In this stage the schema fits on page 1, which is a leaf. In the next one you will read it when it spans several pages.

### The `.tables` contract

Print, one per line, the `name` of every row whose `type` is `table` and whose name does **not** start with `sqlite_`, sorted by their **bytes** (uppercase before lowercase). Unlike `sqlite3`, it includes no views and does not arrange names in columns.

```sh
mysqlite tasks.db .tables
```

```text
Tags
archive
tasks
```

### The `.schema` contract

Print the `sql` of every row whose `sql` is not NULL, **in `sqlite_schema` order**, followed by `;`. The text is copied unchanged, including its line breaks. It includes `sqlite_sequence` because its `sql` is not NULL.

```sh
mysqlite garden.db .schema
```

```text
CREATE TABLE plants(
  name TEXT,
  bed INTEGER
);
CREATE TABLE beds(id INTEGER PRIMARY KEY, sun TEXT);
CREATE INDEX idx_plants_bed ON plants(bed);
CREATE TRIGGER plants_need_bed BEFORE INSERT ON plants WHEN NEW.bed IS NULL BEGIN SELECT RAISE(ABORT, 'bed?'); END;
```

When there are no tables, neither command prints anything (exit code 0).

### How to implement it

1. Write a function that returns the schema rows: decode each cell of page 1 with what you built for `.records`. If a record has fewer than five values, pad it with NULL.
2. For `.tables`, filter and sort by bytes ([sorting strings](ref:sort-strings "Sorting strings by comparing their bytes or code points")). For ASCII names, ordinary string comparison is enough.
3. For `.schema`, keep cell order.
4. Keep the function: `SELECT` queries will use it to find a table's root page.

### How to test locally

```sh
sqlite3 demo.db "CREATE TABLE b(x); CREATE TABLE A(y UNIQUE); CREATE INDEX ib ON b(x);"
./.shipcode/mysqlite demo.db .tables
./.shipcode/mysqlite demo.db .schema
sqlite3 demo.db .schema               # same information in sqlite3's format
sh harness/run.sh < scenario.sh
```

### Debugging

- A lone `;` line appears: you printed the NULL `sql` of an automatic index.
- `sqlite_sequence` shows up in `.tables`: `sqlite_` names are not excluded.
- `archive` before `Tags`: you sorted case-insensitively; sort by bytes.
- Indexes or triggers in `.tables`: filter by `type`, not by `rootpage`.

### Acceptance criteria

- ✅ Lists the database's only table.
- ✅ Sorts the tables and skips indexes and triggers.
- ✅ Sorts by bytes (uppercase first) and hides `sqlite_sequence`.
- ✅ Prints the CREATE statement followed by `;`.
- ✅ Prints tables, index and trigger in schema order, keeping multi-line SQL intact.
- ✅ Skips automatic indexes, whose `sql` is NULL.
- ✅ Prints nothing for `.tables` or `.schema` when there are no tables.
