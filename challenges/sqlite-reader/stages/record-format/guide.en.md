## Decode records

With `.cells` you already read each record's header: its size and its serial types. Now you add `.records N`, which decodes the **values** and prints them the way `sqlite3`'s [list mode](https://www.sqlite.org/cli.html#output_formats "sqlite3's default output mode: values separated by |") does. From here on you can see a page's real data.

### Mental model: serial types

The values follow the header, one per serial type and in the same order. The [serial type](https://www.sqlite.org/fileformat2.html#record_format "Official table of serial types and their sizes") says what each value is and how many bytes it takes:

| Serial type      | Bytes            | Value                                        |
| ---------------- | ---------------- | -------------------------------------------- |
| 0                | 0                | NULL                                         |
| 1, 2, 3, 4, 5, 6 | 1, 2, 3, 4, 6, 8 | signed big-endian integer (two's complement) |
| 7                | 8                | 64-bit IEEE 754 floating point, big-endian   |
| 8, 9             | 0                | the constant integers 0 and 1                |
| 10, 11           | —                | reserved (never in valid files)              |
| N ≥ 12, even     | (N − 12) / 2     | BLOB of that length                          |
| N ≥ 13, odd      | (N − 13) / 2     | text of that length **in bytes** (UTF-8)     |

The 3- and 6-byte integers are where most bugs hide: you must **sign-extend** them. If the high bit of the first byte is 1, the number is negative.

### How each value is printed

A record's values are joined with `|`, without spaces or escaping (a text containing `|` is printed as is):

| Value   | Printed as                                                              | Example                     |
| ------- | ----------------------------------------------------------------------- | --------------------------- |
| NULL    | empty string                                                            | (nothing)                   |
| integer | decimal, with `-` when negative                                         | `-70000`                    |
| real    | 15 significant digits, no trailing zeros; if no point remains, add `.0` | `0.333333333333333`, `12.0` |
| text    | its UTF-8 bytes as they are                                             | `café ñandú`                |
| BLOB    | `X'` + uppercase hexadecimal + `'`                                      | `X'00FF10'`, `X''`          |

The rule for reals is C's `printf("%.15g")`, which SQLite also uses: round to 15 significant digits and drop trailing zeros of the fraction (and the point if it is left alone). Then, if the result has no point, append `.0`. Tests only use reals with magnitude between 0.0001 and 10¹⁵, so exponent notation never appears. Each language has a way to [format with 15 digits](ref:format-float "Format a double with 15 significant digits"); in Java, `BigDecimal` with `MathContext(15, RoundingMode.HALF_EVEN)`, `stripTrailingZeros()` and `toPlainString()` gives the same result.

BLOBs are the only difference from `sqlite3`, which prints them raw: here they are written as an SQL literal so the output is always readable text.

### The `.records N` contract

One line per cell, in pointer-array order, with the record's values joined by `|`.

- **Table leaf:** the record of each row. The rowid is **not** part of the record, so it does not appear (`.cells` already shows it).
- **Index leaf or interior:** the record of each entry: the indexed columns and, last, the row's rowid.
- **Table interior:** its cells have no record → `error: page <N> has no records`.

An `INTEGER PRIMARY KEY` column is an [alias for the rowid](https://www.sqlite.org/lang_createtable.html#rowid "The INTEGER PRIMARY KEY column holds the rowid and the record stores NULL"): the record stores NULL in its place. That is why the first column of `notes` comes out empty:

```sh
mysqlite notes.db '.records 2'
```

```text
|shopping|milk, eggs
|ideas|
|todo|call Ana
```

Table `ints` in `types.db` has one integer of each size, and `reals` several doubles:

```text
null|
zero|0
one|1
int8|-100
int16|1000
int24|-70000
int32|2147483647
int48|-140737488355328
int64|9007199254740993
```

```text
half|2.5
third|0.333333333333333
whole|12.0
negative|-0.125
tiny|0.001
large|123456789.75
```

A record can hold **fewer values** than the table has columns: rows written before an [`ALTER TABLE ADD COLUMN`](https://www.sqlite.org/lang_altertable.html#altertabaddcol "Adding a column does not rewrite existing rows") are not rewritten. `.records` prints only the stored values.

In this stage every record fits on its page. Records that continue on overflow pages come in the "Multi-page B-trees" stage.

### How to implement it

1. Starting from the header (`.cells` already reads it), walk the serial types and advance one position per value using the size from the table.
2. For integers, read `n` big-endian bytes and sign-extend: if the first byte is ≥ 0x80, subtract 2^(8·n).
3. For reals, interpret 8 big-endian bytes as IEEE 754 ([decode a double](ref:decode-float "Turn 8 bytes into a double")).
4. For text, decode the bytes as UTF-8; for BLOBs, convert them to uppercase hexadecimal ([hexadecimal](ref:hex "Turn bytes into hexadecimal text")).
5. Represent values with your own type (NULL, integer, real, text, BLOB): `SELECT` and `WHERE` will reuse it.

### How to test locally

```sh
sqlite3 demo.db "PRAGMA page_size=512; CREATE TABLE t(v); INSERT INTO t VALUES (NULL), (-70000), (2.5), ('ñ'), (x'00ff');"
./.shipcode/mysqlite demo.db '.records 2'
sqlite3 demo.db "SELECT v FROM t"       # compare with sqlite3 (except the BLOB)
sh harness/run.sh < scenario.sh
```

### Debugging

- `int24` comes out as `16707216`: 3-byte integers are not sign-extended (same for 6 bytes).
- `third` comes out as `0.3333333333333333`: you used your language's shortest representation instead of 15 digits.
- `whole` comes out as `12`: a real without a fractional part is missing `.0`.
- Truncated text or extra bytes: the serial type length is in **bytes**, not characters.
- BLOB `x'00ff10'`: the hexadecimal is uppercase.
- Every column shifted after some value: types 8 and 9 take no bytes; do not advance the position.

### Acceptance criteria

- ✅ Shows an empty NULL where the record stores the INTEGER PRIMARY KEY column.
- ✅ Decodes signed 1-, 2-, 3-, 4-, 6- and 8-byte integers and the constants 0 and 1.
- ✅ Decodes IEEE 754 doubles and prints them with 15 significant digits.
- ✅ Decodes UTF-8 text whose length counts bytes.
- ✅ Prints BLOBs as `X'...'` in uppercase hexadecimal.
- ✅ Decodes the schema rows, including one with a NULL `sql`.
- ✅ Decodes index records: key and the rowid at the end.
- ✅ Decodes the key stored in an index interior cell.
- ✅ Shows only the stored values of records written before ADD COLUMN.
- ✅ Rejects `.records` on a table interior page.
