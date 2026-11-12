## Archivos, stdin y códigos de salida

Ya tienes un filtro que lee stdin. Ahora `mygrep` recibe archivos como
argumentos, distingue de dónde viene cada línea y, sobre todo, informa los
problemas como lo hace una herramienta Unix: un mensaje en stderr y el código
de salida `2`.

### Modelo mental: operandos

Después del patrón vienen los **operandos**: rutas de archivos. `mygrep` los
procesa uno por uno, en el orden en que aparecen. Si no hay operandos, la
entrada es stdin, como en la etapa anterior. El operando `-` también significa
stdin. Un error en un operando no detiene a los demás: se informa y se continúa.

Al terminar hay tres resultados posibles, y el shell los distingue:

| Código | Significado                                                  |
| ------ | ------------------------------------------------------------ |
| `0`    | Se seleccionó al menos una línea y no hubo errores.          |
| `1`    | No se seleccionó ninguna línea y no hubo errores.            |
| `2`    | Hubo un error (aunque también se hayan seleccionado líneas). |

Este es el contrato de [grep](https://www.gnu.org/software/grep/manual/grep.html#Exit-Status "Códigos de salida de GNU grep: 0 selección, 1 sin selección, 2 error"):
un script puede distinguir "no está" (1) de "no pude buscar" (2).

### El contrato de esta etapa

- **Invocación:** `mygrep PATRÓN [ARCHIVO]...`.
- **Sin operandos:** se lee stdin. **Con operandos:** solo se leen ellos; stdin
  se ignora aunque tenga datos, salvo que uno de los operandos sea `-`.
- **Nombre de cada entrada:** la ruta exactamente como se escribió
  (`./src/a.go` sigue siendo `./src/a.go`). Para stdin, el nombre es
  `(standard input)`.
- **Prefijo:** con dos o más operandos, cada línea impresa lleva
  `NOMBRE:` delante: `a.txt:TODO a`. Con un solo operando (o ninguno) no hay
  prefijo.
- **Archivo inexistente:** escribe en stderr exactamente
  `mygrep: NOMBRE: No such file or directory`, sigue con los demás operandos y
  termina con `2`.
- **Directorio como operando:** leer un directorio es un error:
  `mygrep: NOMBRE: Is a directory` en stderr, continúa y termina con `2`. (La
  bandera `-r` de la fase 4 cambiará esto solo cuando se use `-r`.)
- **Otros errores de lectura** (por ejemplo, permisos): `mygrep: NOMBRE: ` y una
  descripción; también terminan con `2`. No se prueban porque dependen del
  usuario del sandbox.
- **Error de uso:** sin patrón (`mygrep` solo) no hay nada que buscar: escribe
  un mensaje en stderr (te sugerimos
  `Usage: mygrep [OPTION]... PATTERN [FILE]...`), nada en stdout, y sale con
  `2` sin leer nada.
- **Precedencia:** al final, `2` si hubo algún error; si no, `0` si se
  seleccionó alguna línea; si no, `1`.

Los mensajes siempre empiezan con `mygrep: `, sin importar cómo se haya
invocado tu programa.

### Ejemplos

Dos archivos, en el orden de los argumentos:

```sh
printf 'uno\nTODO a\n' > a.txt
printf 'TODO b\n' > b.txt
mygrep TODO b.txt a.txt
```

```text
b.txt:TODO b
a.txt:TODO a
```

Un error no impide buscar en los demás archivos, pero gana en el código:

```sh
printf 'x\n' > a.txt
mygrep x falta.txt a.txt 2>err.txt || echo "exit=$?"
cat err.txt
```

```text
a.txt:x
exit=2
mygrep: falta.txt: No such file or directory
```

El escenario guarda stderr en `err.txt` y lo muestra al final: así el orden de
la salida no depende de cómo intercales stdout y stderr.

stdin junto con archivos, usando `-`:

```sh
printf 'x en archivo\n' > a.txt
printf 'x en stdin\n' | mygrep x a.txt -
```

```text
a.txt:x en archivo
(standard input):x en stdin
```

### Casos límite

- Un archivo vacío no aporta líneas: si es el único, el código es `1`.
- Un archivo sin coincidencias no imprime nada, ni siquiera su nombre.
- Los mensajes de error van a stderr; si los mandas a stdout, la salida del
  escenario cambia y la prueba falla.
- El texto de los mensajes es fijo (`No such file or directory`,
  `Is a directory`), no el que te dé tu biblioteca. Traduce el error del sistema
  ([errno](https://man7.org/linux/man-pages/man3/errno.3.html "Códigos de error del sistema: ENOENT archivo inexistente, EISDIR es un directorio"))
  a esos textos.

### Cómo implementarlo

1. Separa los argumentos: el primero es el patrón; el resto, operandos.
2. Convierte "sin operandos" en una lista con `-` y recorre la lista. Así
   stdin y los archivos pasan por el mismo código de búsqueda.
3. Abre cada archivo ([abrir un archivo](ref:open-file "Abre una ruta para lectura y devuelve un error del sistema si falla"))
   y busca con la función de la etapa anterior, que ahora recibe un lector y el
   nombre a mostrar.
4. Lleva dos indicadores globales: "seleccioné alguna línea" y "hubo un error".
   El código final se calcula con ellos.
5. Detecta el directorio. En Go, `os.Open` acepta un directorio y el error
   aparece al leer; en Python, `open` lanza `IsADirectoryError`; en Zig,
   `openFile` puede tener éxito, así que revisa `stat().kind`.

Antes de escribir un mensaje en stderr, vacía el búfer de stdout: así, si
alguien combina ambos flujos con `2>&1`, el orden coincide con lo que pasó.

### Pruébalo en local

```sh
cat > s2.sh <<'EOF'
printf 'x\n' > a.txt
mkdir docs
mygrep x docs falta.txt a.txt 2>err.txt || echo "exit=$?"
cat err.txt
EOF
sh harness/run.sh < s2.sh
```

Esperado:

```text
a.txt:x
exit=2
mygrep: docs: Is a directory
mygrep: falta.txt: No such file or directory
```

### Si una prueba falla

- **Sale el texto de tu biblioteca** (`open falta.txt: no such file...`,
  `[Errno 2] ...`): traduce el error a los textos fijos del contrato.
- **Código 0 aunque hubo un error:** la precedencia es error antes que
  coincidencia.
- **Se detiene en el primer archivo que falla:** informa y continúa.
- **Aparece `(standard input)` sin que haya `-`:** con operandos no se lee
  stdin.
- **Sin prefijo con dos archivos** o **prefijo con uno solo:** el prefijo
  depende del número de operandos, no de cuántos archivos tuvieron
  coincidencias.

### Criterios de aceptación

- `searches-one-file`: busca en un archivo dado como argumento, sin prefijo.
- `prefixes-names-with-several-files`: con varios archivos antepone `nombre:` en
  el orden de los argumentos.
- `file-without-matches-among-several`: un archivo sin coincidencias no imprime
  nada y el resultado es 0.
- `no-match-in-any-file`: sin coincidencias en ningún archivo sale con 1.
- `ignores-stdin-when-files-given`: con archivos como argumento no lee stdin.
- `dash-reads-stdin`: `-` lee stdin y se llama `(standard input)`.
- `missing-file-exits-2`: archivo inexistente, mensaje exacto en stderr, código 2.
- `error-wins-over-match`: sigue buscando, pero el error manda: código 2.
- `directory-operand-is-an-error`: un directorio sin `-r` es un error
  `Is a directory`.
- `paths-are-shown-as-given`: muestra cada ruta exactamente como se escribió.
- `missing-pattern-is-usage-error`: sin patrón, mensaje en stderr y código 2.
- `empty-file`: un archivo vacío no selecciona nada (código 1).
