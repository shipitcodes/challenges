## El motor que vas a construir

En las siguientes etapas construirás `kv`, un motor de almacenamiento clave-valor embebido al estilo de LevelDB y RocksDB: un write-ahead log, una memtable ordenada, SSTables inmutables con índice disperso y filtro de Bloom, y compactación por niveles. Cada etapa agrega un mecanismo y todas las pruebas anteriores se siguen ejecutando, así que el motor solo crece.

Esta primera etapa fija la interfaz que ya no cambia: una **sesión de comandos**. Tu programa recibe comandos por stdin, uno por línea, y responde cada uno por stdout. En esta etapa los datos viven solo en memoria, durante una sesión.

## Cómo ejecutan las pruebas tu programa

El `shipcode.yml` del starter tiene dos comandos:

- `build` compila tu programa en `.shipcode/app`.
- `run` es `sh harness/run.sh`, el arnés de pruebas que trae el starter. No lo modifiques.

Cada prueba le envía al arnés un **escenario** corto: un script POSIX `sh`. El arnés crea un espacio de trabajo temporal vacío, pone tu programa en el `PATH` con el nombre `kv`, ejecuta el escenario con `sh -e` (se detiene en el primer comando que falla) y compara la salida estándar y el código de salida del escenario con los esperados. Un escenario típico se ve así:

```sh
kv data <<'EOF'
put language go
get language
EOF
```

`kv data` inicia una sesión sobre el directorio `data`, y el [heredoc](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html#tag_19_07_04 "Envía las líneas siguientes al stdin del comando, hasta la palabra de cierre") `<<'EOF' … EOF` se convierte en su stdin. Salida esperada:

```text
ok
value go
```

### El contrato de la sesión

- Tu programa se invoca como `kv <dir>`. El directorio guardará los archivos de la base a partir de la etapa write-ahead-log; **en esta etapa puedes ignorarlo**.
- Lee stdin hasta el final del archivo. Cada línea (terminada en `\n`) es un comando.
- Escribe exactamente una línea de respuesta por comando, en el mismo orden, cada una terminada en `\n`.
- Al llegar al final de la entrada, termina con código 0.
- No mezcles diagnósticos en stdout: las pruebas lo comparan byte a byte.

## Comandos de esta etapa

- `put <clave> <valor>` guarda el valor de la clave, reemplazando el anterior si existía, y responde `ok`.
- `get <clave>` responde `value <valor>` (la palabra `value`, un espacio y los bytes guardados) o `not_found`.
- `delete <clave>` elimina la clave y responde `ok`; borrar una clave inexistente no es un error.

Una clave es uno o más bytes sin espacios; el valor es todo lo que sigue al espacio posterior a la clave. La siguiente etapa fija la gramática completa (espacios dentro del valor, valores vacíos, líneas mal formadas). Las pruebas de esta etapa solo usan palabras simples.

`delete` siempre responde `ok`: como en un motor LSM real, es una _escritura ciega_ que no revisa antes si la clave existe. Esa decisión cobra importancia cuando los borrados tengan que viajar a disco como tombstones.

## Modelo mental

```mermaid
---
title: Una sesión de kv
---
flowchart LR
  stdin[líneas de stdin] --> parse[interpretar comando]
  parse --> engine[motor de almacenamiento]
  engine --> resp[una línea de respuesta]
  resp --> stdout[stdout]
```

Separa el **ciclo de la sesión** (leer una línea, interpretarla, imprimir la respuesta) del **motor** (put, get, delete). En etapas posteriores el motor ganará un log, una memtable y archivos en disco, pero el ciclo de la sesión y estos tres comandos conservan exactamente el mismo comportamiento. Una frontera limpia ahora te ahorra reescribir después.

## Cómo implementarlo

- Lee stdin como **bytes**, no como texto. Etapas posteriores envían claves que no son UTF-8 válido. Funciona bien un [lector de líneas con búfer](ref:line-reader "Lee la entrada hasta un byte delimitador y devuelve los bytes intactos"): `ReadBytes('\n')` sobre un `bufio.Reader` en Go, `read_until(b'\n', …)` en Rust (no `lines()`, que exige UTF-8).
- Quita solo el `\n` final de cada línea.
- Por ahora basta con un [mapa hash](ref:map "Tabla clave-valor sin orden con búsquedas en tiempo constante") de bytes de clave a bytes de valor: `map[string][]byte` en Go, `HashMap<Vec<u8>, Vec<u8>>` en Rust.
- Usa un búfer para stdout y vacíalo antes de terminar. Un writer con búfer que nunca se vacía pierde el final de la transcripción.

## Casos límite que cubren las pruebas

- `get` antes de cualquier `put` de esa clave responde `not_found`.
- Un segundo `put` reemplaza el valor.
- `delete` de una clave ausente responde `ok`; un `get` posterior responde `not_found`.
- Una clave se puede escribir otra vez después de borrarla.
- Las claves distinguen mayúsculas: `Key`, `key` y `KEY` son tres claves distintas.
- Diez claves en una sesión conviven sin interferir.

## Cómo probar en tu máquina

Compila con el comando `build` de tu `shipcode.yml` y luego pásale un escenario al arnés:

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
kv data <<'EOF'
put language go
get language
get missing
EOF
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

Puedes copiar el stdin de cualquier prueba que reporte `shipcode test` a un archivo y reproducirla igual. Cuando la etapa pase en tu máquina, ejecuta `shipcode test` y después `shipcode submit`.

## Pistas de depuración

- `error: implementa la sesión de comandos de kv`: sigues ejecutando el starter sin terminar (falla todas las pruebas a propósito) o no se ejecutó el build.
- Faltan las últimas respuestas: nunca vaciaste el búfer de stdout.
- Aparecen líneas vacías entre respuestas: conservaste el `\n` de la línea y luego imprimiste otro.
- La prueba agota el tiempo: tu programa espera algo distinto al final de la entrada.

## Criterios de aceptación

- `put` guarda un valor y `get` lo devuelve como `value <valor>`.
- `get` de una clave ausente responde `not_found`.
- Una clave no existe antes de su `put` y existe después.
- Un segundo `put` reemplaza el valor.
- `delete` deja la clave ausente.
- Borrar una clave inexistente también responde `ok`.
- Una clave se puede escribir de nuevo tras borrarla.
- Las claves distinguen mayúsculas y minúsculas.
- Diez claves conviven y se leen de vuelta.
