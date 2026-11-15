# {{project_name}}

Starter de Shipcode para construir **tu propio Git** con {{track_slug}}.

## Qué construyes

`mygit`, un programa de línea de comandos que lee y escribe repositorios con el mismo formato que Git: `init`, `hash-object`, `cat-file`, `mktree`, `ls-tree`, `write-tree`, `commit-tree`, `update-ref`, `symbolic-ref`, `rev-parse`, `commit`, `log`, `restore` y `checkout`. Cada etapa agrega comandos; la guía de cada etapa define su contrato exacto.

- Punto de entrada: `src/main.rs` (puedes agregar módulos en `src/`).
- Requisitos: `rustc` (edición 2021; probado con 1.88), y una shell POSIX (`sh`) con las utilidades básicas (`mktemp`, `find`, `sort`, `cat`…) para el arnés. Git es opcional: solo sirve para comparar tu salida.
- Compila con la línea `build` de `shipcode.yml` (solo `rustc`, sin Cargo); el arnés ejecuta `.shipcode/mygit`.

## Cómo se ejecutan las pruebas

`shipcode.yml` declara `run: sh harness/run.sh`. Cada prueba envía por stdin un **escenario**: un script POSIX `sh` que crea archivos con `printf`, ejecuta `mygit …` y revisa el resultado con `cat`, `ls` o `find … | sort`. El arnés:

1. crea un directorio temporal vacío y lo usa como directorio actual;
2. pone tu programa en el `PATH` con el nombre `mygit`;
3. define `LC_ALL=C`, `TZ=UTC` y un `HOME` temporal, y borra las variables `GIT_*` de identidad (los escenarios definen las suyas);
4. ejecuta el escenario con `sh -e` y stdin `/dev/null`;
5. borra el directorio y termina con el código del escenario.

La prueba compara todo el stdout byte por byte y el código de salida. **No modifiques `harness/`**: es infraestructura de pruebas, igual en todos los lenguajes.

Convenciones de `mygit`: la salida correcta va a stdout; un error es una línea `error: …` en stderr, sin nada en stdout, y código de salida 1.

## Probar un escenario en local

Desde la raíz del proyecto (compila antes con `mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/mygit src/main.rs`):

```sh
sh harness/run.sh <<'EOF'
mygit init
find .git | sort
cat .git/HEAD
EOF
```

Al principio esto falla a propósito: el starter responde a todo comando con `error: implementa el comando '…'` y código 1. Cuando tu salida coincida con la de la guía, ejecuta `shipcode test` para evaluar la etapa actual (y todas las anteriores) y `shipcode submit` para registrar el resultado.

## Probar a mano contra Git real (opcional)

El arnés borra su directorio al terminar. Para revisar un repositorio con Git real, define un alias desde la raíz del proyecto y trabaja en un directorio de prueba:

```sh
alias mygit="$PWD/.shipcode/mygit"
mkdir -p /tmp/mygit-demo && cd /tmp/mygit-demo
mygit init
printf 'hello world\n' > hello.txt
mygit hash-object -w hello.txt
git cat-file -p 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
git fsck --strict
```

`mygit` no escribe el índice de Git: antes de `git status`, ejecuta `git reset` para reconstruirlo desde `HEAD`.

## Bibliotecas

Usa solo la biblioteca estándar de Rust y los módulos incluidos. No agregues crates: el entorno de pruebas no tiene internet.

### Módulos incluidos: zlib, SHA-1 y hexadecimal

La biblioteca estándar de Go y la de Python traen zlib y SHA-1; la de Rust no. Para que todos los tracks empiecen con las mismas herramientas, este starter incluye tres módulos que **no son parte del reto** y que no debes modificar:

- `src/zlib.rs`: `zlib::compress(&[u8]) -> Vec<u8>` y `zlib::decompress(&[u8]) -> Result<Vec<u8>, String>`. `decompress` implementa el inflado completo (bloques stored, Huffman fijo y dinámico) y comprueba el Adler-32, así que lee cualquier objeto que escriba Git. `compress` escribe bloques sin comprimir: un flujo zlib válido que Git lee sin problema.
- `src/sha1.rs`: `sha1::digest(&[u8]) -> [u8; 20]` y `sha1::Sha1` (`new`, `update`, `finalize`) para calcularlo por partes.
- `src/hex.rs`: `hex::encode(&[u8]) -> String` y `hex::decode(&str) -> Option<Vec<u8>>`.

Tienen pruebas propias (vectores de FIPS 180-4, flujos generados por zlib real). Para ejecutarlas:

```sh
mkdir -p .shipcode && rustc --edition 2021 --test -o .shipcode/unit-tests src/main.rs && ./.shipcode/unit-tests
```

---

## English

Shipcode starter to build **your own Git** with {{track_slug}}.

### What you build

`mygit`, a command-line program that reads and writes repositories in the same format as Git: `init`, `hash-object`, `cat-file`, `mktree`, `ls-tree`, `write-tree`, `commit-tree`, `update-ref`, `symbolic-ref`, `rev-parse`, `commit`, `log`, `restore` and `checkout`. Each stage adds commands; each stage guide defines their exact contract.

- Entry point: `src/main.rs` (you may add modules under `src/`).
- Requirements: `rustc` (2021 edition; tested with 1.88), and a POSIX shell (`sh`) with the basic utilities (`mktemp`, `find`, `sort`, `cat`…) for the harness. Git is optional: it is only useful to compare your output.
- Build with the `build` line of `shipcode.yml` (plain `rustc`, no Cargo); the harness runs `.shipcode/mygit`.

### How tests run

`shipcode.yml` declares `run: sh harness/run.sh`. Each test sends a **scenario** on stdin: a POSIX `sh` script that creates files with `printf`, runs `mygit …` and checks the result with `cat`, `ls` or `find … | sort`. The harness:

1. creates an empty temporary directory and uses it as the current directory;
2. puts your program on the `PATH` as `mygit`;
3. sets `LC_ALL=C`, `TZ=UTC` and a temporary `HOME`, and clears the `GIT_*` identity variables (scenarios set their own);
4. runs the scenario with `sh -e` and stdin `/dev/null`;
5. deletes the directory and exits with the scenario's status.

The test compares the whole stdout byte for byte and the exit code. **Do not modify `harness/`**: it is test infrastructure, identical in every language.

`mygit` conventions: successful output goes to stdout; an error is one `error: …` line on stderr, nothing on stdout, and exit code 1.

### Run one scenario locally

From the project root (build first with `mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/mygit src/main.rs`):

```sh
sh harness/run.sh <<'EOF'
mygit init
find .git | sort
cat .git/HEAD
EOF
```

At first this fails on purpose: the starter answers every command with `error: implementa el comando '…'` and exit code 1. When your output matches the guide, run `shipcode test` to evaluate the current stage (and every earlier one) and `shipcode submit` to record the result.

### Check by hand against real Git (optional)

The harness deletes its directory when it finishes. To inspect a repository with real Git, define an alias from the project root and work in a scratch directory:

```sh
alias mygit="$PWD/.shipcode/mygit"
mkdir -p /tmp/mygit-demo && cd /tmp/mygit-demo
mygit init
printf 'hello world\n' > hello.txt
mygit hash-object -w hello.txt
git cat-file -p 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
git fsck --strict
```

`mygit` does not write Git's index: before `git status`, run `git reset` to rebuild it from `HEAD`.

### Libraries

Use only Rust's standard library and the bundled modules. Do not add crates: the test environment has no internet access.

### Bundled modules: zlib, SHA-1 and hexadecimal

Go's and Python's standard libraries include zlib and SHA-1; Rust's does not. So that every track starts with the same tools, this starter includes three modules that are **not part of the challenge** and that you should not modify:

- `src/zlib.rs`: `zlib::compress(&[u8]) -> Vec<u8>` and `zlib::decompress(&[u8]) -> Result<Vec<u8>, String>`. `decompress` implements full inflate (stored, fixed and dynamic Huffman blocks) and checks the Adler-32, so it reads any object Git writes. `compress` writes uncompressed blocks: a valid zlib stream that Git reads without trouble.
- `src/sha1.rs`: `sha1::digest(&[u8]) -> [u8; 20]` and `sha1::Sha1` (`new`, `update`, `finalize`) to hash in pieces.
- `src/hex.rs`: `hex::encode(&[u8]) -> String` and `hex::decode(&str) -> Option<Vec<u8>>`.

They come with their own tests (FIPS 180-4 vectors, streams produced by real zlib). To run them:

```sh
mkdir -p .shipcode && rustc --edition 2021 --test -o .shipcode/unit-tests src/main.rs && ./.shipcode/unit-tests
```
