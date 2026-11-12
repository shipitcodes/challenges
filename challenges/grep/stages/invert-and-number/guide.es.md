## Invertir, numerar y agrupar banderas

Ya analizas `-i`, `-e` y `--`. Ahora agregas dos banderas muy usadas, `-v`
(invertir la selección) y `-n` (numerar), y aceptas **banderas agrupadas**:
`-ivn` significa lo mismo que `-i -v -n`.

### Modelo mental: seleccionar es una decisión, imprimir es otra

Separa dos preguntas por cada línea:

1. **¿Coincide?** Depende del patrón y de `-i`.
2. **¿Se selecciona?** Sin `-v`, se selecciona si coincide. Con `-v`, se
   selecciona si **no** coincide.

Todo lo demás (imprimir, contar, el código de salida) trabaja con las líneas
**seleccionadas**. Por eso `mygrep -v si` sobre dos líneas `si` no selecciona
nada y sale con `1`.

El número de línea es otra cosa: cuenta **todas** las líneas leídas de esa
entrada, desde 1, seleccionadas o no, incluidas las vacías. Cada archivo
empieza en 1.

### El contrato de esta etapa

- **`-v`:** selecciona las líneas que no coinciden con ningún patrón.
- **`-n`:** antepone `NÚMERO:` a cada línea impresa, sin ceros a la izquierda.
  Con prefijo de archivo, el orden es `NOMBRE:NÚMERO:LÍNEA`.
- **Grupos de banderas:** un argumento como `-ivn` contiene varias letras; cada
  una actúa como si se hubiera escrito por separado. El orden no importa:
  `-in`, `-ni` e `-i -n` son equivalentes.
- **`-e` dentro de un grupo:** `e` toma como patrón **el resto del grupo** si
  queda algo (`-vne-x` → `-v`, `-n`, patrón `-x`), o **el argumento siguiente**
  si `e` es la última letra (`-ne -x` → `-n`, patrón `-x`).
- **Letra desconocida dentro de un grupo** (`-nY`): error de uso, código 2,
  mensaje en stderr y nada en stdout.

### Ejemplos

```sh
printf 'x\ny\nx\n' > a.txt
printf 'y\nx\n' > b.txt
mygrep -n x a.txt b.txt
```

```text
a.txt:1:x
a.txt:3:x
b.txt:2:x
```

Invertir y numerar a la vez:

```sh
printf 'Debug: a\ninfo\nDEBUG: b\nwarn\n' | mygrep -ivn debug
```

```text
2:info
4:warn
```

`-e` al final de un grupo y pegado dentro de un grupo:

```sh
printf 'a -x\nb\nc -x\n' > f.txt
mygrep -ne -x f.txt
mygrep -vne-x f.txt
```

```text
1:a -x
3:c -x
2:b
```

### Casos límite

- `-v ''`: el patrón vacío coincide con todo, así que no se selecciona nada
  (código 1).
- Las líneas vacías se numeran y, con `-v`, pueden imprimirse como `2:`.
- Los números de dos o más cifras no se rellenan: `10:`, no ` 10:`.
- Un grupo puede mezclar letras ya conocidas (`-ie`) con `e` al final.

### Cómo implementarlo

1. En tu analizador, cuando un argumento empiece con `-` (y no sea `-` ni
   `--`), recorre sus letras una por una a partir de la posición 1.
2. Si la letra es `e`, decide entre "resto del argumento" y "siguiente
   argumento", y deja de recorrer ese grupo.
3. Calcula la selección como `coincide != invertir` (una comparación de dos
   booleanos).
4. Lleva un contador de líneas por entrada que avance con cada línea leída,
   antes de decidir si se selecciona.

### Pruébalo en local

```sh
cat > s4.sh <<'EOF'
printf 'a\n\nb\n' | mygrep -vn a
printf 'x\n' | mygrep -nY x 2>err.txt || echo "exit=$?"
EOF
sh harness/run.sh < s4.sh
```

Esperado: `2:`, `3:b` y `exit=2`.

### Si una prueba falla

- **Los números saltan o empiezan en 0:** el contador debe avanzar con cada
  línea leída (no solo con las seleccionadas) y empezar en 1 por archivo.
- **`-in` funciona pero `-ni` no:** recorres solo la primera letra del grupo.
- **`-ne -x` busca `e`:** cuando `e` es la última letra, el patrón es el
  argumento siguiente.
- **`-v` con varios patrones imprime líneas que coinciden con alguno:** con
  `-v` se selecciona solo lo que no coincide con ninguno.

### Criterios de aceptación

- `invert-selection`: `-v` selecciona las líneas que no coinciden.
- `line-numbers`: `-n` antepone el número de línea desde 1.
- `numbers-restart-per-file`: con varios archivos, `nombre:número:línea` y
  numeración por archivo.
- `combined-cluster-vn`: el grupo `-vn` funciona.
- `cluster-order-does-not-matter`: `-in`, `-ni` e `-i -n` dan lo mismo.
- `three-flag-cluster`: el grupo `-ivn` funciona.
- `invert-everything-matches`: `-v` sin líneas seleccionadas sale con 1.
- `invert-empty-pattern`: `-v ''` no selecciona nada.
- `invert-keeps-empty-lines`: las líneas vacías se numeran y se pueden
  seleccionar.
- `numbers-beyond-nine`: números de dos cifras sin relleno.
- `e-at-end-of-cluster`: `-e` al final de un grupo toma el siguiente argumento
  o el resto del grupo.
- `invalid-letter-in-cluster`: una letra desconocida en un grupo es un error de
  uso.
