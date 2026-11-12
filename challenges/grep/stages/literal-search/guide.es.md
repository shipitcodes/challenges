## Tu primer filtro Unix

En este proyecto construyes `mygrep`, tu propia versión de
[grep](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/grep.html "Utilidad POSIX que selecciona las líneas de su entrada que coinciden con un patrón").
Al final buscará en archivos y directorios, con banderas combinables, tu propio
motor de patrones, detección de binarios, lectura en flujo y color. En esta
primera etapa haces lo esencial: recibir un patrón como argumento, leer stdin
línea por línea, imprimir las líneas que contienen ese texto y comunicar el
resultado con el código de salida.

### Cómo se ejecuta tu programa

Las pruebas no llaman a una función tuya: ejecutan **escenarios** de shell, como
harías tú en una terminal. El arnés del starter (`harness/run.sh`) pone tu
programa en el `PATH` con el nombre `mygrep`, crea un directorio de trabajo
vacío y ejecuta el escenario con `sh -e`. Este es el primer escenario de la
etapa:

```sh
printf 'sol\nluna\ngirasol\n' | mygrep sol
```

Se comparan byte a byte la salida estándar completa del escenario y su código de
salida. Aquí se espera esto, con código 0:

```text
sol
girasol
```

Tres detalles del entorno que conviene conocer desde ya:

- `LC_ALL=C`: el entorno no interpreta UTF-8. Para `mygrep`, el texto son
  **bytes**, y así lo compararán todas las etapas.
- El stdin de cada comando es `/dev/null`, salvo que el escenario use una
  tubería (`|`) o una redirección (`<`).
- `sh -e` detiene el escenario en el primer comando que falla sin que nadie
  atrape el error. Cuando una prueba espera un código distinto de 0, el
  escenario lo muestra así: `mygrep algo || echo "exit=$?"`.

El starter está incompleto a propósito: escribe `error: implementa mygrep ...`
en stderr y sale con 1, así que todas las pruebas fallan hasta que completes
esta etapa.

### Modelo mental: un filtro de líneas

```mermaid
---
title: mygrep como filtro
---
flowchart LR
  stdin[stdin: bytes] --> split[Cortar en líneas en cada byte 10]
  split --> test{¿La línea contiene el patrón?}
  test -- sí --> out[stdout: línea + salto]
  test -- no --> drop[Se descarta]
  out --> status[Al final: 0 si imprimió algo, 1 si no]
  drop --> status
```

Un filtro no necesita ver toda la entrada para empezar a trabajar: cada línea
se decide sola. Diseña tu lectura así desde el principio; en la etapa de lectura
en flujo habrá entradas infinitas y líneas de 1 MB.

### El contrato de esta etapa

- **Invocación:** `mygrep PATRÓN`. El único argumento es el patrón; la entrada
  llega por stdin.
- **Línea:** la secuencia de bytes hasta un salto de línea (`\n`, byte 10), sin
  incluirlo. Si la entrada termina sin `\n`, los últimos bytes también forman
  una línea. Una entrada vacía tiene cero líneas.
- **Selección:** una línea se selecciona si contiene los bytes del patrón de
  forma contigua, en cualquier posición. Se distinguen mayúsculas y minúsculas.
  El patrón vacío está contenido en cualquier línea, incluso en una vacía.
- **Salida:** cada línea seleccionada, en el orden de entrada y seguida de `\n`,
  aunque en la entrada no lo tuviera. Nada más en stdout.
- **Código de salida:** `0` si seleccionaste al menos una línea; `1` si no.
- **Alcance de los patrones:** en esta etapa solo hay letras, dígitos, espacios
  y signos como `- _ : / = , ;`. Los caracteres `. [ ] * ^ $ \ + ? ( ) { } |`
  tendrán reglas propias en la fase 3; las pruebas de esta etapa no los usan.

### Ejemplos

Orden de entrada y duplicados:

```sh
printf 'b: ok\na: ok\nc: fail\nb: ok\n' | mygrep ok
```

```text
b: ok
a: ok
b: ok
```

Sin coincidencias, stdout queda vacío y el código es 1:

```sh
printf 'uno\ndos\ntres\n' | mygrep cuatro || echo "exit=$?"
```

```text
exit=1
```

La última línea sin salto se imprime con salto:

```sh
printf 'uno\ndos' | mygrep dos
```

```text
dos
```

### Casos límite

- `mygrep algo` sin tubería lee `/dev/null`: cero líneas, código 1.
- `mygrep ''` selecciona todas las líneas, incluidas las vacías.
- `é` en UTF-8 son dos bytes (`303 251` en octal). Buscar `é` es buscar esos dos
  bytes. Si tu lenguaje decodifica texto (Python con `str`), trabaja con bytes.
- El código de salida es parte de la interfaz: `if printf 'ready\n' | mygrep ready`
  ejecuta la rama `then` solo si sales con 0.

### Cómo implementarlo

1. Toma el patrón del primer argumento después del nombre del programa
   ([argumentos del proceso](ref:program-args "Lista de argumentos con los que se invocó el programa")).
2. Lee stdin por líneas con un lector con búfer
   ([lectura con búfer](ref:read-lines "Lector que entrega datos por bloques o hasta un delimitador")).
   Quita el `\n` final antes de comparar y recuerda que la última línea puede no
   tenerlo.
3. Para comparar puedes usar la búsqueda de subcadenas de tu lenguaje
   (`bytes.Contains`, `in`, `std.mem.indexOf`). Es texto fijo, no un motor de
   expresiones regulares; en la fase 3 escribirás tu propio motor.
4. Escribe la salida con búfer y vacíalo antes de terminar; luego sal con el
   código correcto ([terminar el proceso](ref:process-exit "Termina el programa con un código de salida")).

Fragmentos de entrada y salida, sin la lógica de la etapa:

```go
in := bufio.NewReader(os.Stdin)
out := bufio.NewWriter(os.Stdout)
line, err := in.ReadBytes('\n') // incluye '\n', salvo en una última línea sin él
// ... err == io.EOF cuando ya no hay más datos
out.Flush() // os.Exit no ejecuta los defer: vacía antes de salir
os.Exit(code)
```

```python
out = sys.stdout.buffer
for line in sys.stdin.buffer:  # bytes; termina en b"\n" salvo quizá la última
    ...
out.flush()
sys.exit(code)
```

```zig
var in_buf: [64 * 1024]u8 = undefined;
var stdin_reader = std.fs.File.stdin().readerStreaming(&in_buf);
const in = &stdin_reader.interface;
var line = std.Io.Writer.Allocating.init(allocator);
// por cada línea:
line.clearRetainingCapacity();
_ = try in.streamDelimiterEnding(&line.writer, '\n'); // copia hasta '\n', sin incluirlo
const had_newline = if (in.takeByte()) |_| true else |err| switch (err) {
    error.EndOfStream => false,
    else => return err,
};
// line.written() es la línea; sin salto y vacía significa fin de la entrada
```

### Pruébalo en local

Guarda un escenario y pásalo al arnés desde la raíz del proyecto (en Go y Zig,
ejecuta antes el comando `build` de `shipcode.yml`):

```sh
cat > s1.sh <<'EOF'
printf 'sol\nluna\ngirasol\n' | mygrep sol
printf 'uno\ndos\n' | mygrep tres || echo "exit=$?"
EOF
sh harness/run.sh < s1.sh; echo "escenario: $?"
```

Esperado: `sol`, `girasol`, `exit=1` y `escenario: 0`. Después ejecuta
`shipcode test` y, cuando pase, `shipcode submit`.

### Si una prueba falla

- **Falta la última línea:** descartaste una línea final sin `\n`.
- **Sobra una línea vacía al final:** dividiste por `\n` y conservaste el trozo
  vacío que queda después del último salto.
- **No aparece la salida aunque el código sea correcto:** no vaciaste el búfer
  de stdout antes de salir. En Go, `os.Exit` no ejecuta los `defer`.
- **El escenario se corta antes de tiempo:** saliste con un código distinto de 0
  aunque imprimiste líneas.
- **Falla solo la prueba con `é`:** estás comparando caracteres decodificados en
  lugar de bytes.

### Criterios de aceptación

- `selects-matching-lines`: imprime las líneas de stdin que contienen el patrón.
- `substring-anywhere-in-line`: la coincidencia puede estar al inicio, en medio
  o al final de la línea.
- `keeps-order-and-duplicates`: conserva el orden y repite las líneas duplicadas.
- `no-match-exits-1`: sale con 0 si selecciona líneas; sin ninguna no imprime
  nada y sale con 1.
- `case-sensitive-by-default`: distingue mayúsculas de minúsculas.
- `last-line-without-newline`: imprime con `\n` una última línea que no lo tenía.
- `empty-input`: `/dev/null` y una entrada vacía no seleccionan nada (código 1).
- `empty-pattern-selects-every-line`: `''` selecciona todas las líneas.
- `spaces-and-punctuation`: un patrón con espacios es un solo argumento.
- `bytes-beyond-ascii`: compara los bytes UTF-8 tal cual.
- `pipeline-of-two-filters`: funciona encadenado con otro `mygrep`.
- `exit-status-drives-shell-logic`: el código de salida decide un `if` del shell.
