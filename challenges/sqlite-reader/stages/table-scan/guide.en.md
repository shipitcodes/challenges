## Scan and filter with WHERE

You already project columns from any table. Now you add the most common filter: `WHERE column = literal`. In this stage you solve it with a **full scan**: walk every row and keep the matching ones. In the next two stages you will avoid that walk with indexes and with the rowid.

### The grammar you accept

```text
query   := SELECT result FROM name [WHERE name = literal] [;]
literal := 'text' | integer
integer := [-] digits              (fits in a signed 64-bit integer)
```

- Inside a text, two consecutive quotes `''` stand for one quote: `'O''Hara'` is `O'Hara`.
- The `WHERE` column can be any column of the table, the `INTEGER PRIMARY KEY` alias, or `rowid`. It does not have to be in the result.
- `SELECT COUNT(*) FROM t WHERE …` counts the matching rows.

### Mental model: when two values are equal

SQLite compares values according to their [storage class](https://www.sqlite.org/datatype3.html#comparisons "Comparison rules between storage classes"). This project uses this simplified version:

| Row value             | Text literal                 | Integer literal                |
| --------------------- | ---------------------------- | ------------------------------ |
| NULL or missing value | never equal                  | never equal                    |
| text                  | equal if the **bytes** match | never equal                    |
| integer               | never equal                  | equal if it is the same value  |
| real                  | never equal                  | equal if it is the same number |
| BLOB                  | never equal                  | never equal                    |

Text comparison is case-sensitive (`'lima'` is not `'Lima'`), like SQLite's `BINARY` collation. Integers are compared as 64-bit integers, not as reals: `9007199254740993` and `9007199254740992` are different.

Tests only compare text columns with text literals and integer columns (or the rowid) with integer literals. In mixed comparisons SQLite applies the column's [type affinity](https://www.sqlite.org/datatype3.html#type_affinity "The conversion SQLite applies based on the column's declared type") (for example, `'31' = 31` can be true), and this project does not implement it.

### The contract

- Matching rows are printed as in the previous stage, in **rowid order**, which is the scan order. The "Index B-tree" stage explains when an index changes that order.
- If no row matches, nothing is printed (exit code 0).
- Errors: `error: no such column: <name>` for the `WHERE` column too, and `error: syntax error…` when the `=` or the literal is missing.

```sh
mysqlite shop.db "SELECT id, name FROM customers WHERE city = 'Lima'"
```

```text
1|Ana
9|Ines
17|Quique
25|Yolanda
33|Gael
41|Oscar
```

```sh
mysqlite library.db "SELECT id, phone FROM members WHERE name = 'O''Hara'"
mysqlite library.db "SELECT id, name FROM members WHERE phone = '555-0134'"
```

```text
21|
34|Vera
```

The scenario uses shell double quotes so the query can contain single quotes.

### How to implement it

1. Extend the tokenizer with strings (`'…'`, with `''` as the escape) and signed integers. Convert the literal to text or to a 64-bit integer.
2. Resolve the `WHERE` column the same way as result columns: rowid or position k.
3. During the walk, compute that column's value in each row (NULL when the record is short) and apply the equality table.
4. Keep "choosing rows" separate from "printing them": in the next stage you will change how rows are chosen without touching how they are printed.

### How to test locally

```sh
sqlite3 demo.db "CREATE TABLE t(a TEXT, n INTEGER); INSERT INTO t VALUES ('x', 1), ('X', -5), (NULL, 1);"
./.shipcode/mysqlite demo.db "SELECT a FROM t WHERE n = 1"
./.shipcode/mysqlite demo.db "SELECT n FROM t WHERE a = 'x'"
sqlite3 demo.db "SELECT n FROM t WHERE a = 'x'"
sh harness/run.sh < scenario.sh
```

### Debugging

- Rows with NULL show up: your comparison treats NULL as an empty string or as 0.
- `'lima'` finds `Lima`: you compare case-insensitively.
- `O''Hara` finds nothing: the tokenizer does not turn `''` into a quote.
- The 64-bit literal finds two rows or none: you convert it to a real.
- `-70000` does not find `int24`: check the sign extension of 3-byte integers.
- `WHERE id = 12` on `loans` fails: `INT PRIMARY KEY` is not an alias; compare the record's value.

### Acceptance criteria

- ✅ Filters by text equality across several leaves.
- ✅ Filters by integer equality.
- ✅ Prints nothing when no row matches.
- ✅ Compares text byte for byte: `'lima'` is not `'Lima'`.
- ✅ Understands a doubled `''` quote inside a literal.
- ✅ NULL or missing values never equal a literal.
- ✅ Filters on the INTEGER PRIMARY KEY column (the rowid).
- ✅ Filters by `rowid` on a table without an alias.
- ✅ Compares a negative literal with a 24-bit integer.
- ✅ Compares a literal above 2^53 exactly.
- ✅ Filters on an INT PRIMARY KEY stored in the record.
- ✅ Counts only the rows that match the WHERE.
- ✅ Reports `error: no such column` in the WHERE.
