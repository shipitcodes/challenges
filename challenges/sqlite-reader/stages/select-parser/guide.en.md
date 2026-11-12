## SELECT with columns

You already walk whole tables and answer `SELECT COUNT(*)`. Now you add the queries that return rows: `SELECT *` and `SELECT column, column FROM table`. That needs two new pieces: a slightly more general `SELECT` parser, and knowing **which column is which** by reading the `CREATE TABLE` statement stored in the schema.

### The grammar you accept

```text
query   := SELECT result FROM name [;]
result  := * | COUNT(*) | name {, name}
name    := a letter or _ followed by letters, digits or _
```

- Keywords and table and column names **ignore case**.
- Spaces or line breaks may appear between elements.
- There are no aliases, expressions, double-quoted names or `ORDER BY`: they belong to a [full SELECT](https://www.sqlite.org/lang_select.html "SQLite's full SELECT syntax"), not to this project.

### Mental model: columns from CREATE TABLE

The record stores values **by position**: column 0, 1, 2… The name of each position only appears in the schema's `sql`. To get the column list:

1. Take the text between the first `(` and its matching `)`.
2. Split it at **top-level** commas: ignore commas inside parentheses (`DECIMAL(6,2)`, `CHECK (pages > 0)`) or quotes.
3. Every part starting with `CONSTRAINT`, `PRIMARY`, `UNIQUE`, `CHECK` or `FOREIGN` is a table constraint, not a column.
4. In the others, the first word is the column name. Its position in this list is its position in the record.

For example, in `books`:

```sql
CREATE TABLE books(
  isbn TEXT PRIMARY KEY,
  Title TEXT NOT NULL,
  price DECIMAL(6,2) DEFAULT 0,
  pages INT CHECK (pages > 0),
  UNIQUE (Title, isbn)
)
```

the columns are `isbn` (0), `Title` (1), `price` (2) and `pages` (3).

### Mental model: the rowid and its alias

Every row has a **rowid**, the key of its B-tree. A column whose declared type is exactly `INTEGER` and that has `PRIMARY KEY` in its definition is an [alias for the rowid](https://www.sqlite.org/lang_createtable.html#rowid "Only INTEGER PRIMARY KEY becomes a rowid alias; INT PRIMARY KEY does not"): the record stores NULL and the real value is the rowid. The declared type is the words between the name and the first constraint word (`PRIMARY`, `NOT`, `NULL`, `UNIQUE`, `CHECK`, `DEFAULT`, `COLLATE`, `REFERENCES`, `CONSTRAINT`, `GENERATED`, `AS`). Careful: `id INT PRIMARY KEY` is **not** an alias; its value is in the record.

A column's value in a row is obtained like this:

| Requested column                    | Value                                          |
| ----------------------------------- | ---------------------------------------------- |
| the `INTEGER PRIMARY KEY` alias     | the rowid                                      |
| `rowid`, if no column has that name | the rowid                                      |
| any other column at position k      | the record's value k, or NULL if it is missing |

The last case covers rows written before an `ALTER TABLE ADD COLUMN`: their record is shorter and the missing columns are NULL.

### The contract

- One line per row, in **rowid order** (the walk order), with values joined by `|` and formatted as in the "Record format" stage.
- `SELECT *` returns every column in `CREATE TABLE` order; the alias column shows the rowid.
- A table without rows prints nothing.
- Errors: `error: no such table: <name>`, `error: no such column: <name as written>` and, when the query does not follow the grammar, a message starting with `error: syntax error`.

```sh
mysqlite notes.db 'SELECT * FROM notes'
mysqlite garden.db 'SELECT rowid, name FROM plants'
mysqlite library.db 'SELECT id, name, phone FROM members'
mysqlite library.db 'SELECT id, isbn, member FROM loans'
```

```text
1|shopping|milk, eggs
2|ideas|
3|todo|call Ana
1|tomato
2|basil
3|mint
4|chili
3|Rosa|
8|Tomas|
21|O'Hara|
34|Vera|555-0134
7|978-8437|8
9|978-0307|21
12|978-8437|34
```

### How to implement it

1. Extend the previous stage's parser to produce a structure `{columns or * or COUNT, table}`.
2. Look the table up in the schema (you already do it for `COUNT(*)`) and get its columns from `sql`, with the alias flag.
3. Resolve every requested name to "rowid" or "position k" **before** walking the table, so `no such column` is reported without printing rows.
4. Walk the table with the previous stage's function, decode each record and project.

### How to test locally

```sh
sqlite3 demo.db "CREATE TABLE t(id INTEGER PRIMARY KEY, a TEXT, b DECIMAL(6,2)); INSERT INTO t VALUES (10, 'x', 1.5);"
./.shipcode/mysqlite demo.db 'SELECT b, id, a FROM t'
sqlite3 demo.db 'SELECT b, id, a FROM t'      # same result in list mode
sh harness/run.sh < scenario.sh
```

### Debugging

- Column `id` comes out empty: you did not map the `INTEGER PRIMARY KEY` alias to the rowid.
- `loans` shows `1|…`, `2|…`: you treated `INT PRIMARY KEY` as an alias.
- In `books`, `pages` shows the price: you split at the comma inside `DECIMAL(6,2)`.
- A `UNIQUE` column shows up: you did not skip the table constraint.
- An error or crash on `members`: the record has fewer values than columns; return NULL.

### Acceptance criteria

- ✅ `SELECT *` prints every column in rowid order.
- ✅ Projects columns in the requested order across several leaves.
- ✅ The INTEGER PRIMARY KEY column returns the rowid.
- ✅ INT PRIMARY KEY is not a rowid alias: its value is in the record.
- ✅ Selects `rowid` from a table without an alias.
- ✅ Columns added later read as NULL in older rows.
- ✅ Handles types with parentheses, constraints and table constraints.
- ✅ Resolves column and table names regardless of case.
- ✅ Prints REAL, BLOB, NULL and a stored INT key.
- ✅ Walks every row of a three-level tree in order.
- ✅ Reports `error: no such column`.
- ✅ Reports `error: syntax error` for a SELECT without columns.
