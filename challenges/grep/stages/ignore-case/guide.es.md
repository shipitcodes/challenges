## Opciones: -i, -e y --

Ya buscas en stdin y en archivos e informas errores con el código 2. Ahora
`mygrep` empieza a aceptar **opciones**. Las analizas a mano, sin bibliotecas
de argumentos: es la mejor forma de entender por qué `grep -e -v` busca el texto
`-v` y por qué `--` existe. En esta etapa llegan `-i`, `-e` y `--`; en la
siguiente agregarás más banderas y su agrupación.

### Modelo mental: opciones, patrón y operandos

Los argumentos se leen de izquierda a derecha siguiendo las
[convenciones de utilidades POSIX](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap12.html "Reglas POSIX para opciones de una letra, agrupación y el separador --"):

```text
mygrep  -i  -e rojo  -e azul  colores.txt  otro.txt
        └── opciones ───────┘ └──── operandos ────┘

mygrep  -i  rojo  colores.txt
        └┬┘ └┬─┘  └────┬────┘
     opción patrón  operando
```

- Mientras un argumento empiece con `-` y no sea exactamente `-`, es una opción.
- `--` termina las opciones: lo que sigue es patrón u operandos aunque empiece
  con `-`.
- El primer argumento que no es opción termina las opciones. Si no hubo ningún
  `-e`, ese argumento es el patrón y el resto son operandos.
- Las opciones van antes del patrón. Si aparecen después (`mygrep x f -n`),
  queda fuera del contrato: GNU grep las acepta, otras implementaciones las
  tratan como archivos. Las pruebas nunca lo hacen.

### El contrato de esta etapa

- **`-i`:** ignora mayúsculas y minúsculas **solo en letras ASCII**: `A`–`Z` y
  `a`–`z` son equivalentes. Los demás bytes deben coincidir exactamente; con
  `LC_ALL=C`, `É` y `é` son bytes distintos. La línea se imprime tal como era.
- **`-e PATRÓN`:** el siguiente argumento es un patrón, aunque empiece con `-`.
  También vale pegado: `-ePATRÓN`. Puede repetirse: una línea se selecciona si
  coincide con **cualquiera** de los patrones.
- **Con al menos un `-e`,** todos los argumentos que no son opciones son
  operandos (archivos). Con dos operandos hay prefijo `nombre:` como siempre.
- **`--`:** termina las opciones.
- **Errores de uso** (código `2`, mensaje en stderr, nada en stdout, sin leer
  ninguna entrada):
  - una letra que no existe, como `-Y` (te sugerimos
    `mygrep: invalid option -- 'Y'`);
  - una opción larga desconocida, como `--nope`;
  - `-e` como último argumento, sin patrón;
  - ningún patrón.
- Las opciones válidas hasta ahora son `-i` y `-e`. Cada etapa agrega las suyas;
  una letra todavía no implementada puede seguir siendo error hasta que llegue
  su etapa.

### Ejemplos

```sh
printf 'Error grave\nerror leve\nERROR\nsin problemas\n' > log.txt
mygrep -i error log.txt
```

```text
Error grave
error leve
ERROR
```

Un patrón que parece opción:

```sh
printf 'usa -v para invertir\nsin opciones\n' > ayuda.txt
mygrep -e -v ayuda.txt
```

```text
usa -v para invertir
```

Varios patrones:

```sh
printf 'rojo\nverde\nazul\n' > colores.txt
mygrep -e rojo -e azul colores.txt
```

```text
rojo
azul
```

Plegado solo ASCII (`\303\211` es `É` y `\303\251` es `é` en UTF-8):

```sh
printf '\303\211COLE\n\303\251cole\nECOLE\n' > f.txt
mygrep -i 'école' f.txt
```

```text
école
```

### Cómo implementarlo

1. Recorre los argumentos con un índice, no con un `for` simple: `-e` necesita
   consumir el argumento siguiente.
2. Guarda el resultado en una estructura: banderas booleanas, una lista de
   patrones y una lista de operandos. El resto del programa ya no mira `argv`.
3. Para `-i`, compara byte a byte con una función que convierta `A`–`Z` a
   minúsculas sumando 32. No uses funciones de "minúsculas" con conocimiento de
   Unicode: cambiarían el resultado de `É`.
4. Con varios patrones, una línea se selecciona en cuanto uno coincide.
5. Los errores de uso se detectan antes de abrir cualquier archivo.

### Pruébalo en local

```sh
cat > s3.sh <<'EOF'
printf 'flag -n\nnada\n' > f.txt
mygrep -- -n f.txt
mygrep -Y x f.txt 2>err.txt || echo "exit=$?"
test -s err.txt && echo "stderr: not empty"
EOF
sh harness/run.sh < s3.sh
```

Esperado: `flag -n`, `exit=2` y `stderr: not empty`.

### Si una prueba falla

- **`-e -v` invierte en lugar de buscar `-v`:** después de `-e` no se analiza
  el argumento siguiente como opción.
- **`-e x a.txt b.txt` toma `a.txt` como patrón:** con `-e`, los argumentos
  restantes son operandos.
- **`école` también selecciona `ÉCOLE`:** estás usando una conversión de
  mayúsculas Unicode; limita `-i` a ASCII.
- **El error de uso imprime algo en stdout** o lee la entrada: valida las
  opciones antes de buscar y escribe solo en stderr.

### Criterios de aceptación

- `ignore-case-flag`: `-i` ignora mayúsculas y minúsculas.
- `uppercase-pattern-with-i`: `-i` funciona con el patrón en mayúsculas.
- `mixed-case-inside-word`: `-i` encuentra la subcadena dentro de una palabra.
- `ascii-only-folding`: `-i` solo pliega letras ASCII.
- `e-option-for-dash-pattern`: `-e` permite un patrón que empieza con guion.
- `double-dash-ends-options`: `--` termina las opciones.
- `repeated-e-patterns`: varios `-e` seleccionan líneas que coinciden con
  cualquiera.
- `e-attached-value`: `-ePATRÓN` funciona pegado.
- `e-makes-all-operands-files`: con `-e`, los argumentos restantes son archivos.
- `ignore-case-with-e`: `-i` se combina con `-e`.
- `unknown-option-is-usage-error`: `-Y` y `--nope` son errores de uso (código 2).
- `e-without-argument-is-usage-error`: `-e` sin valor es un error de uso.
