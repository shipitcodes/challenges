## Varints and cells

You already decode any page's header and its pointer array. Each pointer leads to a **cell**: the data the page stores. Now you add `.cells N`, which decodes the structure of every cell. Almost everything in a cell is a **varint**, SQLite's variable-length integer, so this stage is about reading them right.

### Mental model: SQLite's varint

A [varint](https://www.sqlite.org/fileformat2.html#varint "A 1- to 9-byte big-endian integer with a continuation bit") takes 1 to 9 bytes and is big-endian:

- Bytes 1 to 8 contribute their low 7 bits; the high bit (`0x80`) says another byte follows.
- If the **ninth** byte is reached, all **8 of its bits** are used and the varint ends there.
- The result is a 64-bit integer. Rowids are **signed** 64-bit integers (two's complement): a negative rowid always takes 9 bytes.

Real examples from `types.db`:

| Bytes                        | Computation                 | Value                    |
| ---------------------------- | --------------------------- | ------------------------ |
| `09`                         | 9                           | 9                        |
| `82 2C`                      | (0x02 << 7) + 0x2C          | 300                      |
| `81 37`                      | (0x01 << 7) + 0x37          | 183                      |
| `FF FF FF FF FF FF FF FF FF` | 8 × 7 one-bits + 8 one-bits | 2⁶⁴ − 1 → **−1** signed  |
| `C0 80 80 80 80 80 80 80 00` | 0x40 followed by zeros      | **−9223372036854775808** |

### Mental model: the four cell formats

The [cell format](https://www.sqlite.org/fileformat2.html#b_tree_pages "Official table of the fields in each cell type") depends on the page type:

| Page               | Cell contents, in order                                  |
| ------------------ | -------------------------------------------------------- |
| table leaf (13)    | varint payload size · varint rowid · payload             |
| table interior (5) | 4 bytes: left child page · varint rowid (the key)        |
| index leaf (10)    | varint payload size · payload                            |
| index interior (2) | 4 bytes: left child page · varint payload size · payload |

The **payload** is a [record](https://www.sqlite.org/fileformat2.html#record_format "A header of serial types followed by the values"). It starts with its header: a varint holding the **header size** (counting itself), followed by one varint per column, the **serial type**. In this stage you only read that header; the values come next.

On a table interior page, cell `i` says: "rows with rowid ≤ key live under the child page". Rows larger than the last key are under the right-most pointer you already print with `.page`.

### The `.cells N` contract

One line per cell, in pointer-array order, numbered from 0. Fields are separated by one space and written as `name=value`:

| Page           | Line                                                             |
| -------------- | ---------------------------------------------------------------- |
| table leaf     | `cell <i>: rowid=<r> payload=<P> header=<H> types=<t1>,<t2>,...` |
| table interior | `cell <i>: child=<page> rowid=<r>`                               |
| index leaf     | `cell <i>: payload=<P> header=<H> types=<t1>,<t2>,...`           |
| index interior | `cell <i>: child=<page> payload=<P> header=<H> types=<t1>,...`   |

`payload` is the **total** payload size given by the varint, `header` is the record header size, and `types` are the serial types separated by commas without spaces. A page without cells prints nothing. Examples:

```sh
mysqlite notes.db '.cells 2'
```

```text
cell 0: rowid=1 payload=22 header=4 types=0,29,33
cell 1: rowid=2 payload=9 header=4 types=0,23,0
cell 2: rowid=3 payload=16 header=4 types=0,21,29
```

```sh
mysqlite deep.db '.cells 2'       # interior root of a three-level tree
```

```text
cell 0: child=38 rowid=1152921504606864976
```

```sh
mysqlite garden.db '.cells 4'     # leaf of index idx_plants_bed
```

```text
cell 0: payload=3 header=3 types=9,9
cell 1: payload=4 header=3 types=9,1
cell 2: payload=5 header=3 types=1,1
cell 3: payload=5 header=3 types=1,1
```

The errors are the same as for `.page`: `error: invalid page number` and `error: page <N> is not a b-tree page`.

### How to implement it

1. Write `varint(bytes, pos)` returning the value and the next position. Accumulate with 7-bit shifts and handle the ninth byte separately.
2. Convert the result to a signed 64-bit integer for rowids ([64-bit integers](ref:int64 "How to view an unsigned 64-bit value as a signed integer in your language")). In Go, `int64(u)`; in Java a `long` already is two's complement; in Python, subtract 2⁶⁴ when the value is ≥ 2⁶³.
3. For each pointer, walk the fields according to the page type. The left child page is a 4-byte big-endian integer, not a varint.
4. Read the record header: the first varint is its size `H`; keep reading types until `H` bytes from the start of the payload are consumed.

```text
value = 0
for k in 0..7:
    b = bytes[pos + k]
    value = (value << 7) | (b & 0x7F)
    if b < 0x80: return value, pos + k + 1
value = (value << 8) | bytes[pos + 8]
```

### How to test locally

```sh
sqlite3 demo.db "PRAGMA page_size=512; CREATE TABLE t(id INTEGER PRIMARY KEY, x); INSERT INTO t VALUES (300, 'a'), (-1, NULL);"
./.shipcode/mysqlite demo.db '.cells 2'
sh harness/run.sh < scenario.sh
```

### Debugging

- Huge rowids where you expected `-1`: the signed conversion is missing.
- The 9-byte rowid is wrong: you treat the ninth byte like the others (7 bits only).
- Negative values in short varints in Java: convert each byte with `& 0xFF` before using it.
- `types=` has one type too many or too few: the header size includes its own varint.
- Absurd `child` on interior pages: it is 4 fixed bytes before the varint, not a varint.

### Acceptance criteria

- ✅ Decodes rowid, payload and types of a table leaf.
- ✅ Decodes rowids of 1 to 9 bytes, including negatives.
- ✅ Decodes a two-byte payload size and serial type.
- ✅ Decodes the schema cells on page 1.
- ✅ Decodes left children and 9-byte rowid keys on an interior page.
- ✅ Decodes index leaf cells, which have no rowid varint.
- ✅ Decodes index interior cells: child plus key payload.
- ✅ Prints nothing for a page without cells.
- ✅ Rejects `.cells` on a freelist page.
