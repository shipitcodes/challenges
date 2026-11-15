# {{project_name}}

Starter de Shipcode para **key-value-db** en {{track_slug}}: construye `kv`, un motor de almacenamiento clave-valor estilo LSM con write-ahead log, memtable, SSTables con índice disperso y filtro de Bloom, y compactación por niveles.

## Qué recibe tu programa

Tu programa se ejecuta como `kv <dir>`. Cada proceso es una **sesión**: abre (o crea) la base de datos en `<dir>`, lee comandos por stdin, uno por línea (`put <clave> <valor>`, `get <clave>`, `delete <clave>` y los que agregan las etapas siguientes) y escribe una línea de respuesta por comando en stdout. Los errores fatales van a stderr con el prefijo `error:` y código de salida 1. Las guías de cada etapa definen el contrato exacto.

- Punto de entrada: `main.go` (paquete `main`; puedes agregar más archivos `.go` al mismo paquete).
- Requisitos: Go 1.22 o posterior (`go`) y un shell POSIX (`sh`). Linux o macOS.
- Build: `go build -o .shipcode/app .`
- Run: `sh harness/run.sh`

## El arnés de pruebas

`harness/run.sh` es infraestructura de pruebas: **no lo modifiques**. Cada prueba le envía por stdin un escenario, un script POSIX `sh`. El arnés crea un directorio temporal vacío, pone tu programa en el `PATH` con el nombre `kv`, ejecuta el escenario con `sh -e` (se detiene en el primer comando que falla), borra el directorio al terminar y devuelve el código de salida del escenario. Las pruebas comparan la salida estándar del escenario byte a byte.

Para probar un escenario en tu máquina, después del build:

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put language {{track_slug}}
get language
EOF
kv data <<'EOF'
get language
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

Puedes copiar a un archivo el stdin de cualquier prueba que reporte `shipcode test` y reproducirla igual.

## Bibliotecas permitidas

Usa solo la biblioteca estándar de Go. Puedes usar `hash/crc32` (`crc32.ChecksumIEEE`) para los checksums y `hash/fnv` para el filtro de Bloom; no agregues dependencias externas.

## Evaluar y enviar

- `shipcode test` sube tu proyecto y ejecuta las pruebas de la etapa actual y de todas las anteriores.
- `shipcode submit` registra tu resultado cuando pasan.

El starter está incompleto a propósito: al principio cada prueba falla con `error: implementa la sesión de comandos de kv (etapa memory-store)` en stderr y código 1. Empieza por la guía de la etapa memory-store.

---

## English

Shipcode starter for **key-value-db** in {{track_slug}}: build `kv`, an LSM-style key-value storage engine with a write-ahead log, a memtable, SSTables with a sparse index and a Bloom filter, and levelled compaction.

### What your program receives

Your program runs as `kv <dir>`. Each process is one **session**: it opens (or creates) the database in `<dir>`, reads commands from stdin, one per line (`put <key> <value>`, `get <key>`, `delete <key>` and the ones later stages add), and writes one response line per command to stdout. Fatal errors go to stderr with the `error:` prefix and exit code 1. Each stage guide defines the exact contract.

- Entry point: `main.go` (package `main`; you may add more `.go` files to the same package).
- Requirements: Go 1.22 or later (`go`) and a POSIX shell (`sh`). Linux or macOS.
- Build: `go build -o .shipcode/app .`
- Run: `sh harness/run.sh`

### The test harness

`harness/run.sh` is test infrastructure: **do not modify it**. Each test sends it a scenario on stdin, a POSIX `sh` script. The harness creates an empty temporary directory, puts your program on the `PATH` as `kv`, runs the scenario with `sh -e` (it stops at the first failing command), deletes the directory afterwards and returns the scenario's exit code. Tests compare the scenario's stdout byte for byte.

To try a scenario on your machine, after the build:

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put language {{track_slug}}
get language
EOF
kv data <<'EOF'
get language
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

You can copy the stdin of any test reported by `shipcode test` into a file and replay it the same way.

### Allowed libraries

Use only the Go standard library. You may use `hash/crc32` (`crc32.ChecksumIEEE`) for checksums and `hash/fnv` for the Bloom filter; do not add external dependencies.

### Test and submit

- `shipcode test` uploads your project and runs the tests of the current stage and of every earlier stage.
- `shipcode submit` records your result once they pass.

The starter is unfinished on purpose: at first every test fails with `error: implementa la sesión de comandos de kv (etapa memory-store)` on stderr and exit code 1. Start with the memory-store stage guide.
