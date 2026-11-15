## Read objects

You can already write blobs with `hash-object -w`. Now you read any loose object back by its id: find the file, inflate it, split the header from the content. [`git cat-file`](https://git-scm.com/docs/git-cat-file "Shows the type, size or content of a repository object") is the tool Git developers use to look inside the store, and from now on it will also be your main debugging tool.

### Mental model

Every object, whatever its type, has the same envelope:

```text
<type> SP <size> NUL <content>
```

- `<type>` is `blob`, `tree`, `commit` (or `tag`, the fourth Git type, which this project does not create).
- `<size>` is the length of `<content>` in bytes, in decimal.
- The whole envelope is zlib-compressed in `.git/objects/<2 hex>/<38 hex>`.

So reading is the mirror of writing: path from the id → read bytes → [inflate](ref:zlib "Decompresses a zlib stream") → find the first NUL → parse the header → the rest is the content. The type and size come from the header, so `-t` and `-s` work for **every** object type from this stage on, even before you can pretty-print trees and commits.

### The contract: `mygit cat-file (-p | -t | -s) <id>`

- `<id>` is a full 40-character lowercase hex id.
- `-t` prints the type and `\n`.
- `-s` prints the content size in bytes and `\n`.
- `-p` prints the content of a **blob** exactly as stored, without adding anything (no final newline if the content has none). Trees and commits get `-p` support in later stages.
- Errors (exit code 1, nothing on stdout): no object with that id, a file that is not a valid zlib stream or has no valid header, a missing id, or an option other than `-p`, `-t`, `-s`.

### Example

The test writes an object that **real Git** compressed, byte for byte, with `printf` octal escapes, and then asks your program to read it:

```sh
mygit init
mkdir -p .git/objects/3b
printf 'x\001K\312\311OR04b\310H\315\311\311W\050\317\057\312I\341\002\000D\021\006\211' > .git/objects/3b/18e512dba79e4c8300dd08aeb37f8e728b8dad
mygit cat-file -t 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
mygit cat-file -s 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
mygit cat-file -p 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
```

```text
Initialized empty Git repository in .git/
blob
12
hello world
```

Those 28 bytes are exactly the file real Git wrote: `x\001` is the zlib header and `D\021\006\211` the Adler-32 you already met in the previous stage. Longer objects in the tests are split over several `printf … >>` lines.

### Objects written by Git

The tests embed objects that real Git compressed in the three ways DEFLATE allows: a short blob (fixed Huffman codes), a 4 KB blob (dynamic Huffman codes) and a blob written with `core.compression=0` (stored blocks). Go's `compress/zlib`, Python's `zlib` and the Rust starter's `zlib::decompress` handle all three; if one fails, the problem is in how you read the file or split the header.

### Edge cases

- Write blob content to stdout as **bytes**: binary content (NUL, `\r`, bytes ≥ 0x80) must come out unchanged. In Python use [sys.stdout.buffer](ref:binary-stdout "Writes raw bytes to standard output"); in Go and Rust write the byte slice directly.
- Never add a newline after a blob. A test prints `|` right after the content to make that visible: `no trailing newline|`.
- The size in the header is the content size, not the compressed size or the size including the header. Checking that it matches the content length is a cheap way to detect corrupt objects.
- Objects written by your own `hash-object -w` (including the 150 KB file) must read back identical.

### Implementation direction

- Write one function that returns `(type, content)` for an id; every later command reads objects through it.
- Split at the **first** NUL only: the content may contain more NUL bytes.
- Turn "file not found" and "inflate failed" into your `error:` path.

### Test locally

```sh
sh harness/run.sh <<'EOF'
mygit init
printf 'hello world\n' > hello.txt
id=$(mygit hash-object -w hello.txt)
mygit cat-file -t "$id"
mygit cat-file -s "$id"
mygit cat-file -p "$id"
EOF
```

With Git installed, create objects in a scratch repository (`git hash-object -w`) and compare `git cat-file` with yours.

### Debugging

- **Inflate error on Git's objects but not on yours**: you are reading the file in text mode, or you pass the wrong slice to the decompressor.
- **Extra newline**: you used a "print line" function for blob content.
- **Garbled binary output**: the content was decoded as text somewhere.
- **`-s` is too large**: you counted the header too.

### Acceptance criteria

- ✅ `cat-file -p` prints a blob that real Git wrote (fixed Huffman).
- ✅ `-t` prints `blob` and `-s` prints the content size in bytes.
- ✅ `-t` and `-s` read the header of any object: a tree and a commit written by Git.
- ✅ `-p` prints the content exactly, without adding a final newline.
- ✅ A binary blob comes out byte for byte.
- ✅ Inflates a larger object Git compressed with dynamic Huffman blocks.
- ✅ Inflates an object written with `core.compression=0` (stored blocks).
- ✅ Objects written by your `hash-object -w` (150 KB) read back identical.
- ✅ An id without an object fails with exit code 1.
- ✅ An object file that is not a zlib stream fails with exit code 1 and prints nothing.
- ✅ A missing id or an unknown option fails with exit code 1.
