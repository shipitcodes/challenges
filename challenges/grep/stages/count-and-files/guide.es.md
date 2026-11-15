## Conteos y nombres de archivo

Ya seleccionas, inviertes y numeras líneas. Ahora agregas cuatro banderas que
cambian **qué** se imprime: `-c` cuenta, `-l` lista archivos, y `-H`/`-h`
controlan el prefijo con el nombre.

### Modelo mental: un modo de salida por ejecución

La selección de líneas no cambia; lo que cambia es el informe. Hay un solo modo
activo, elegido por prioridad:

| Prioridad | Modo   | Qué imprime por cada entrada                               |
| --------- | ------ | ---------------------------------------------------------- |
| 1         | `-l`   | `NOMBRE` una vez, si tiene al menos una línea seleccionada |
| 2         | `-c`   | `[NOMBRE:]CONTEO`, siempre, aunque sea 0                   |
| 3         | normal | `[NOMBRE:][NÚMERO:]LÍNEA` por cada línea seleccionada      |

En la próxima etapa, `-q` quedará por encima de todos.

El prefijo `NOMBRE:` se decide **una vez** para toda la ejecución:

- por defecto, hay prefijo si hay dos o más operandos;
- `-H` lo fuerza siempre, incluso con un archivo o con stdin;
- `-h` lo elimina siempre;
- si aparecen ambas, gana la última escrita (`-hH` → con nombre).

### El contrato de esta etapa

- **`-c`:** imprime el número de líneas **seleccionadas** de cada entrada (con
  `-v`, las que no coinciden). Una línea con varias apariciones cuenta una vez.
  Con prefijo: `a.txt:2`; sin prefijo: `2`. Se imprime también `0`.
- **`-l`:** imprime el nombre de cada entrada con al menos una línea
  seleccionada, una vez, en el orden de los operandos. stdin se imprime como
  `(standard input)`. `-l` no usa prefijo ni números: `-h`, `-H`, `-n` y `-c`
  no cambian su salida.
- **`-H` y `-h`:** como en la tabla anterior. Afectan a las líneas normales y a
  `-c`.
- **Código de salida:** sigue siendo "¿se seleccionó alguna línea?". `-c` que
  imprime solo ceros sale con `1`; `-l` sin nombres, también.
- Con `-l` puedes dejar de leer una entrada en cuanto encuentras su primera línea
  seleccionada: el resultado ya no cambia.

### Ejemplos

```sh
printf 'ok\nok\n' > a.txt
printf 'fail\n' > b.txt
mygrep -c ok a.txt b.txt
```

```text
a.txt:2
b.txt:0
```

```sh
printf 'nada\n' > a.txt
printf 'TODO\nTODO\n' > b.txt
printf 'TODO\n' > c.txt
mygrep -l TODO a.txt b.txt c.txt
```

```text
b.txt
c.txt
```

`-H` con un solo archivo, en los tres modos:

```sh
printf 'uno\nx dos\n' > f.txt
mygrep -H x f.txt
mygrep -Hn x f.txt
mygrep -Hc x f.txt
```

```text
f.txt:x dos
f.txt:2:x dos
f.txt:1
```

### Casos límite

- `-lc` y `-cl`: gana `-l`.
- `-lv`: lista los archivos que tienen al menos una línea que no coincide.
- `-c` sobre stdin sin `-H`: solo el número.
- `-hc` con varios archivos: los conteos, uno por línea, sin nombres.

### Cómo implementarlo

1. Agrega al resultado del analizador `contar`, `listar` y un valor de tres
   estados para el nombre: sin definir, `-H` o `-h`. Cada vez que aparece `-H`
   o `-h`, sobrescribe ese valor: así gana la última.
2. Calcula una vez `con_nombre` a partir de ese valor y del número de operandos.
3. En la búsqueda de cada entrada, mantén un contador de seleccionadas. Al
   terminar la entrada, imprime según el modo.
4. Arma los prefijos con una sola función, para que `-n`, `-c` y la salida normal
   no dupliquen reglas.

### Pruébalo en local

```sh
cat > s5.sh <<'EOF'
printf 'x\n' > a.txt
printf 'y\n' > b.txt
mygrep -lc x a.txt b.txt
mygrep -hc x a.txt b.txt
EOF
sh harness/run.sh < s5.sh
```

Esperado: `a.txt`, `1` y `0`.

### Si una prueba falla

- **Falta `b.txt:0`:** `-c` imprime todas las entradas, también las de conteo 0.
- **`2` en vez de `1` para `na na`:** cuentas apariciones en lugar de líneas.
- **`-l` repite el nombre:** imprímelo una vez por entrada, no por línea.
- **`-hH` sin nombre:** guardas `-h` y `-H` como dos booleanos; usa uno solo que
  se sobrescriba.
- **`-lh` no imprime nada:** `-h` no afecta a `-l`.

### Criterios de aceptación

- `count-single-file`: `-c` imprime solo el número de líneas seleccionadas.
- `count-several-files-includes-zero`: con varios archivos imprime
  `nombre:conteo`, también los ceros.
- `count-zero-exits-1`: `-c` imprime 0 y sale con 1 sin coincidencias.
- `count-lines-not-occurrences`: `-c` cuenta líneas, no apariciones.
- `count-inverted`: `-vc` cuenta las líneas que no coinciden.
- `list-files-with-matches`: `-l` imprime una vez cada archivo con coincidencias.
- `list-none-exits-1`: `-l` sin coincidencias no imprime nada y sale con 1.
- `list-stdin-name`: `-l` sobre stdin imprime `(standard input)`.
- `list-wins-over-count`: `-l` tiene prioridad sobre `-c`.
- `list-inverted`: `-lv` lista archivos con alguna línea que no coincide.
- `with-filename-single-file`: `-H` muestra el nombre con un solo archivo.
- `no-filename-several-files`: `-h` oculta el nombre con varios archivos.
- `last-of-h-and-h-wins`: entre `-H` y `-h` gana la última.
- `no-filename-does-not-hide-list`: `-h` no cambia la salida de `-l`.
