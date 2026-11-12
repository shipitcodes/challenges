## Write blobs

You already have `mygit init` and an empty `.git/objects/`. Now you write the first kind of object: the **blob**, which stores the bytes of a file. Its name is not the filename: it is the [SHA-1](ref:sha1 "Hash function that turns any input into 20 bytes") of its content. This is what "content-addressed" means: the same bytes always get the same name, in your repository and in anyone else's.

### Mental model

```mermaid
---
title: From a file to a loose object
---
flowchart LR
  file["file bytes"] --> framed["blob SIZE NUL bytes"]
  framed --> sha["SHA-1"] --> id["40 hex: 3b18e512…"]
  framed --> z["zlib"] --> path[".git/objects/3b/18e512…"]
```

1. **Frame**: the object is the header `blob <size>` followed by a NUL byte (`\0`) and then the content. `<size>` is the number of **bytes** of the content, in decimal ASCII.
2. **Name**: the id is the SHA-1 of the framed bytes (header included), written as 40 lowercase hexadecimal characters.
3. **Store**: the framed bytes are compressed with [zlib](ref:zlib "zlib format: DEFLATE data with a 2-byte header and an Adler-32 checksum") and written to `.git/objects/<first 2 hex>/<remaining 38 hex>`. That file is a _loose object_.

For `hello world\n` (12 bytes) the framed object is `blob 12\0hello world\n` and its id is `3b18e512dba79e4c8300dd08aeb37f8e728b8dad`, exactly what [`git hash-object`](https://git-scm.com/docs/git-hash-object "Computes the object id of a file and optionally stores it") prints.

### Primitives available in every track

zlib and SHA-1 are tools here, not the learning goal. Use:

- **Go**: `compress/zlib` and `crypto/sha1` (plus `encoding/hex`).
- **Python**: `zlib` and `hashlib`.
- **Rust**: the standard library has neither, so the starter ships `src/zlib.rs`, `src/sha1.rs` and `src/hex.rs` (`zlib::compress`, `zlib::decompress`, `sha1::digest`, `hex::encode`, `hex::decode`). They are tested equivalents of the Go and Python modules; do not modify them. Their `compress` writes uncompressed ("stored") DEFLATE blocks, which every zlib reader, including Git, accepts.

### The contract: `mygit hash-object [-w] <file>`

- Reads `<file>` as raw bytes and prints its blob id followed by `\n`.
- Without `-w` it writes nothing and works **outside a repository** too: the id depends only on the bytes.
- With `-w` (always written before the file name) it also stores the object. It requires `./.git`: outside a repository it fails and must not create `.git`.
- Storing is idempotent: if the object file already exists, leave it as it is. Two files with the same content produce one object.
- A missing file is an error (exit code 1, no object written).

### Example

```sh
mygit init
printf 'hello world\n' > hello.txt
mygit hash-object -w hello.txt
find .git/objects -type f | sort
```

```text
Initialized empty Git repository in .git/
3b18e512dba79e4c8300dd08aeb37f8e728b8dad
.git/objects/3b/18e512dba79e4c8300dd08aeb37f8e728b8dad
```

### How the tests check compression

Two correct zlib encoders can produce different bytes (levels, strategies, implementations), so the tests never compare compressed bytes. They check what [RFC 1950](https://www.rfc-editor.org/rfc/rfc1950 "Specification of the zlib format") fixes for every valid stream:

- the first byte is `0x78` (the letter `x`): compression method 8 with a 32 KiB window;
- the last 4 bytes are the big-endian **Adler-32** of the uncompressed data, that is, of the **framed** object.

In the next stage your `cat-file` must also read back what you wrote, and read objects that real Git wrote.

### Edge cases

- The empty file is `blob 0\0` and has the well-known id `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391`.
- Size counts bytes: `mañana\n` is 8 bytes in UTF-8, not 7 characters.
- Binary content (NUL, `\r`, bytes ≥ 0x80) is hashed exactly as it is; never open the file in text mode or translate line endings.
- Files larger than 64 KiB must work (a test uses about 150 KB).

### Implementation direction

- Read the file as bytes; build the header from the byte length; concatenate; hash; hex-encode.
- Compress **the same framed bytes** you hashed, not just the content.
- Create `.git/objects/<2 hex>/` before writing. Writing to a temporary name and renaming avoids half-written objects if the process dies (optional here).

### Test locally

```sh
sh harness/run.sh <<'EOF'
printf 'hello world\n' > hello.txt
mygit hash-object hello.txt
mygit init
mygit hash-object -w hello.txt
find .git/objects -type f | sort
EOF
```

If you have Git installed, compare any file with `git hash-object <file>`.

### Debugging

- **Wrong id**: you hashed only the content, forgot the NUL byte, used the character count, or added a newline.
- **First byte is not `x`**: you wrote raw DEFLATE (for example Go's `compress/flate`) or gzip (`0x1f`). Use the zlib format.
- **`adler32 mismatch`**: you compressed something different from the framed object (for example only the content).
- **Python prints `b'...'` or fails on binary**: work with `bytes` end to end.

### Acceptance criteria

- ✅ Prints the blob id of a text file, even outside a repository.
- ✅ The empty file has id `e69de29…`.
- ✅ The header length counts UTF-8 bytes, not characters.
- ✅ Binary content is hashed byte for byte.
- ✅ Without `-w`, nothing is written to `.git/objects`.
- ✅ With `-w`, the object is stored at `.git/objects/<2 hex>/<38 hex>`.
- ✅ The stored file is a zlib stream: first byte `0x78` and the Adler-32 of the framed object at the end.
- ✅ Writing the same content twice, from two files, leaves one object.
- ✅ A file larger than 64 KiB is hashed and stored.
- ✅ Outside a repository the id is still printed, but `-w` fails with exit code 1 and creates nothing.
- ✅ A missing file fails with exit code 1 and writes no object.
