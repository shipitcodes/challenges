## The header: the first 100 bytes

In this project you build `mysqlite`, a command-line tool that reads real [SQLite 3](https://www.sqlite.org/fileformat2.html "Official specification of the SQLite file format") files without any SQLite library. By the end it lists tables, runs `SELECT` with `WHERE`, and uses indexes. In this first stage you open the file, check that it really is a SQLite database, and print its header fields with `.dbinfo`.

### How your program runs

Your program receives exactly **two arguments**:

```text
mysqlite <database-file> <command>
```

`<command>` is **a single argument**: a dot command (`.dbinfo`, `.page 2`, …) or an SQL statement (`SELECT COUNT(*) FROM notes`). As with `sqlite3`, a command containing spaces is quoted: `mysqlite notes.db '.page 2'`.

Tests do not hand you a file: each test sends a **scenario**, a POSIX `sh` script that writes the bytes of a real database with `printf` (octal escapes such as `\000`) and then runs your program. The databases were generated with Python's `sqlite3` module; the `z` function writes runs of zero bytes with `dd` to keep scenarios short. This is how the first test starts:

```sh
z() { dd if=/dev/zero bs="$1" count=1 2>/dev/null; }
# notes.db: 2 pages of 4096 bytes, made with Python's sqlite3 (SQLite 3.45.1)
#   notes(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT): 3 rows
{
printf 'SQLite format 3\000\020\000\001\001\000@  \000\000\000\004\000\000\000'
printf '\002\000\000\000\000\000\000\000\000\000\000\000\001\000\000\000\004\000'
...
z 3887
...
} > notes.db
mysqlite notes.db .dbinfo
```

Your starter's `harness/run.sh` creates an empty temporary directory, puts your program on `PATH` as `mysqlite`, sets `LC_ALL=C`, runs the scenario with `sh -e` (it stops at the first failing command), and deletes the directory afterwards. The test compares what the scenario writes to stdout byte for byte, looks for a text in stderr, and checks the exit code. Do not modify the harness.

The starter already reads both arguments, loads the file into memory, reports `error: usage: …`, `error: cannot open …` and `error: unknown command: …`, and dispatches each command to an empty function that fails with `error: implementa …`. That is why **every test that expects output fails at first**: this is intentional.

### Rules for the whole project

- Every output line ends in `\n`; no trailing spaces, no extra lines.
- On an error: one line `error: <message>` on **stderr**, **nothing** on stdout, and exit code **1**. Without errors, exit code **0**.
- Checks happen in this order: argument count → open the file → validate the header → run the command.
- Output is UTF-8. Test commands use ASCII characters only; database contents may hold any UTF-8 text.
- Standard library only. Do not use SQLite drivers or libraries (in Python, not the `sqlite3` module either): the goal is to decode the format yourself.

### Mental model: a file made of pages

A SQLite file is a sequence of equally sized **pages**. Page 1 starts at byte 0, and its first 100 bytes are the [database header](https://www.sqlite.org/fileformat2.html#the_database_header "Official table of the 100 header bytes and their meaning"). Every header integer is **big-endian and unsigned**: the most significant byte comes first.

| Offset | Bytes | Field                                      | `.dbinfo` line              |
| -----: | ----: | ------------------------------------------ | --------------------------- |
|      0 |    16 | signature `SQLite format 3` and a `0` byte | (validation)                |
|     16 |     2 | page size; the value 1 means 65536         | `page size`                 |
|     18 |     1 | write version (1 rollback, 2 WAL)          | `write format`              |
|     19 |     1 | read version                               | `read format`               |
|     20 |     1 | bytes reserved at the end of every page    | `reserved bytes`            |
|     24 |     4 | file change counter                        | `file change counter`       |
|     28 |     4 | database size in pages                     | `page count` (see below)    |
|     32 |     4 | first freelist trunk page                  | `first freelist trunk page` |
|     36 |     4 | total freelist pages                       | `freelist pages`            |
|     40 |     4 | schema cookie                              | `schema cookie`             |
|     44 |     4 | schema format number                       | `schema format`             |
|     56 |     4 | text encoding: 1, 2 or 3                   | `text encoding`             |
|     60 |     4 | user version (`PRAGMA user_version`)       | `user version`              |
|     68 |     4 | application id (`PRAGMA application_id`)   | `application id`            |
|     92 |     4 | "version-valid-for" number                 | (`page count` rule)         |
|     96 |     4 | SQLite version that wrote the file         | `sqlite version`            |

Two fields need a rule:

- **Page size.** It is a power of two between 512 and 32768, or the special value `1`, which means [65536](https://www.sqlite.org/fileformat2.html#page_size "65536 does not fit in the 2-byte field, so 1 is stored").
- **Page count.** The value at bytes 28–31 is [only valid](https://www.sqlite.org/fileformat2.html#in_header_database_size "When the size stored in the header can be trusted") when it is nonzero **and** the change counter (24–27) equals "version-valid-for" (92–95). Otherwise the page count is `file size / page size` (integer division).

### The `.dbinfo` contract

`.dbinfo` prints these 14 lines, in this order, as `name: value` (a colon and one space). Numbers are decimal without leading zeros. For `notes.db`:

```text
page size: 4096
write format: 1
read format: 1
reserved bytes: 0
file change counter: 4
page count: 2
first freelist trunk page: 0
freelist pages: 0
schema cookie: 1
schema format: 4
text encoding: utf-8
user version: 0
application id: 0
sqlite version: 3045001
```

`text encoding` shows `utf-8` for 1, `utf-16le` for 2 and `utf-16be` for 3 ([encoding](https://www.sqlite.org/fileformat2.html#text_encoding "Encoding of all text in the database")). `sqlite version` is the number as stored: `3045001` is SQLite 3.45.1.

### Validation and errors in this stage

| Situation                                                  | stderr contains                                    |
| ---------------------------------------------------------- | -------------------------------------------------- |
| fewer than 100 bytes or a different signature              | `error: file is not a database`                    |
| page size that is not a power of two between 512 and 65536 | `error: file is not a database`                    |
| the file does not exist or cannot be read                  | `error: cannot open <file>`                        |
| unknown dot command                                        | `error: unknown command: <command>`                |
| not exactly two arguments                                  | `error: usage: mysqlite <database-file> <command>` |

Validate the header for **every** command, not only `.dbinfo`: later stages rely on those values.

### How to implement it

1. Write two helpers that read unsigned big-endian integers of 1, 2 and 4 bytes at an offset ([big-endian decoding](ref:big-endian "Your language's functions for reading integers in a given byte order")). In Java, `byte` is signed: use `b & 0xFF` and keep 4-byte fields in a `long`.
2. Validate length, signature and page size; translate `1` to 65536.
3. Keep what later stages need in your own structure: page size, reserved bytes (each page's **usable size** is `size - reserved`), and page count.
4. Build the 14 lines and return them; the starter already prints them.

The starter reads the whole file with [your language's function](ref:read-file "Read a whole binary file into memory"). Test databases are small; a real reader would read only the pages it needs, but that is not required here.

### How to test locally

Create your own database with the `sqlite3` CLI or with Python, and run your program directly:

```sh
sqlite3 demo.db "PRAGMA page_size=1024; CREATE TABLE t(x); INSERT INTO t VALUES (1);"
# or: python3 -c "import sqlite3; c=sqlite3.connect('demo.db'); c.execute('PRAGMA page_size=1024'); c.execute('CREATE TABLE t(x)'); c.commit()"

./.shipcode/mysqlite demo.db .dbinfo                 # Go, after go build -o .shipcode/mysqlite .
python3 main.py demo.db .dbinfo                      # Python
java -cp .shipcode/build Main demo.db .dbinfo        # Java, after javac -d .shipcode/build src/*.java
```

To repeat a test, copy its scenario into `scenario.sh` and run it through the harness from the project root (after building): `sh harness/run.sh < scenario.sh`. To keep the scenario's database and inspect it, drop the lines that call your program:

```sh
mkdir -p scratch && sed '/^mysqlite/d' scenario.sh > scratch/fixture.sh && (cd scratch && sh fixture.sh)
```

Then run `shipcode test`; once it passes, `shipcode submit`.

### Debugging

- `page size: 16` instead of `4096`: you are reading a single byte or reading little-endian.
- `page size: 1` in the 65536 test: the special case is missing.
- `page count: 999` in the fallback test: you used bytes 28–31 without checking the change counter.
- Negative or huge numbers in Java: a `byte` was widened with its sign; mask it with `& 0xFF`.
- `error: implementa .dbinfo`: you have not replaced the starter function yet.

### Acceptance criteria

- ✅ Prints the header of a database with 4096-byte pages.
- ✅ Reads WAL formats, `user_version` and `application_id` at their offsets.
- ✅ Interprets page size value 1 as 65536.
- ✅ Reports the first freelist trunk page and the freelist count.
- ✅ Names the UTF-16le text encoding.
- ✅ Reports the reserved bytes at the end of each page.
- ✅ Computes the page count from the file size when the header value is not valid.
- ✅ Rejects a text file with `error: file is not a database`.
- ✅ Rejects a file shorter than 100 bytes.
- ✅ Rejects a page size that is not a power of two.
- ✅ Reports `error: cannot open missing.db` when the file does not exist.
- ✅ Rejects an unknown dot command.
- ✅ Requires exactly two arguments and prints the usage.
