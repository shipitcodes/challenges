## Redirección de salida

Tus comandos ya escriben en el stdout del shell o en una tubería. Ahora pueden escribir en archivos: `echo hi > out.txt`, `make >> log.txt`, `cc main.c 2> errors.txt`, `./build > all.txt 2>&1`. Es la misma idea que la tubería (cambiar a qué apunta un descriptor antes de ejecutar el programa), pero con archivos y con un orden que importa.

### Modelo mental: una tabla de descriptores

Cada proceso tiene una tabla: el número 0 es stdin, el 1 es stdout y el 2 es stderr. Redirigir es cambiar a qué archivo abierto apunta una entrada de esa tabla, con [open](ref:open-file "Abre o crea un archivo y devuelve un descriptor") y [dup2](ref:duplicate-descriptor "Hace que un descriptor apunte al mismo archivo abierto que otro"). Las redirecciones se aplican **de izquierda a derecha**, así que el orden cambia el resultado:

```text
./warn > all.txt 2>&1                 ./warn 2>&1 > only-out.txt
inicio:  1 → stdout   2 → stderr      inicio:  1 → stdout   2 → stderr
> all:   1 → all.txt                  2>&1:    2 → stdout (copia de 1)
2>&1:    2 → all.txt (copia de 1)     > only:  1 → only-out.txt
```

En el primer caso ambas salidas van al archivo; en el segundo, stderr se queda en el stdout original.

### El contrato de esta etapa

- Operadores (sin comillas):
  - `> ARCHIVO`: stdout al archivo; lo crea si no existe (permisos `0666` antes de aplicar la umask) y lo vacía si existe.
  - `>> ARCHIVO`: stdout al final del archivo; lo crea si no existe.
  - `2> ARCHIVO`: stderr al archivo, creándolo o vaciándolo.
  - `2>&1`: stderr pasa a ser una copia del stdout **actual**.
- El destino es la palabra siguiente, con las mismas reglas de comillas y expansión que cualquier palabra.
- No hacen falta espacios (`echo hi>a.txt`) y la redirección puede ir en cualquier posición del comando (`>b.txt echo there`, `echo x>c.txt y`). Las palabras que no son redirecciones forman el comando como siempre.
- `2>` y `2>&1` solo cuentan si el `2` empieza una palabra: `echo x2>f.txt` es el argumento `x2` con su stdout redirigido.
- Se aplican de izquierda a derecha y **después** de conectar las tuberías, así que una redirección en un comando de una tubería reemplaza a la tubería para ese descriptor.
- Si hay varias para el mismo descriptor, se abren todos los archivos en orden y gana la última: `echo hi > a.txt > b.txt` crea ambos y escribe en `b.txt`.
- Los comandos internos también se redirigen: tras `echo to-file > f.txt`, la salida del shell vuelve a la normal.
- Si un archivo no se puede abrir: mensaje `ARCHIVO: No such file or directory` (o `Permission denied`, `Is a directory`) en stderr, ese comando **no se ejecuta** y su estado es 1. El script continúa.
- Un operador sin nombre de archivo (`echo oops >`) es error de sintaxis: mensaje con `syntax error`, fin del shell con código 2.
- No se requiere: `2>>`, `>&`, `&>`, otros números de descriptor ni _here-documents_.

Ejemplo (`warn` escribe `out` en stdout y `warning` en stderr):

```sh
### setup
printf '#!/bin/sh\necho out\necho warning >&2\n' > warn
chmod +x warn
### script
echo first > out.txt
echo second >> out.txt
cat out.txt
./warn > all.txt 2>&1
cat all.txt
./warn 2>&1 > only-out.txt
cat only-out.txt
```

```text
first
second
out
warning
warning
out
```

### Cómo implementarlo

1. Haz que tu lector reconozca `>`, `>>`, `2>` y `2>&1` como operadores, y que el analizador guarde en cada comando una lista ordenada de redirecciones con su destino.
2. En el hijo, después de conectar las tuberías y antes de `exec`, recorre la lista: abre el archivo con las banderas correctas (`O_WRONLY|O_CREAT|O_TRUNC` o `O_APPEND`), haz `dup2` al descriptor 1 o 2 y cierra el original. Para `2>&1`, `dup2(1, 2)`.
3. Si `open` falla en el hijo, informa y termina con `_exit(1)`.
4. Para un comando interno en el propio shell: guarda una copia de los descriptores 0, 1 y 2 (`dup` o `fcntl(F_DUPFD_CLOEXEC)`), aplica las redirecciones, ejecuta el comando y restaura las copias. En Go y Rust también puedes pasarle al comando interno el archivo donde debe escribir.
5. Para un programa en Rust, `Stdio::from(file)` conecta un archivo; `File::try_clone` te da la copia para `2>&1`. En Go, coloca los archivos en `ProcAttr.Files` o en `Cmd.Stdout`/`Cmd.Stderr` (el mismo `*os.File` en ambos para `2>&1`).

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
echo hi > a.txt > b.txt
ls
cat b.txt
printf 'b\na\n' | sort > sorted.txt
cat sorted.txt
echo hidden > missing/out.txt
echo $?
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- `creates-and-truncates` muestra `first` y `second`: abres sin `O_TRUNC`.
- `builtin-output-restored` muestra `to-terminal` dentro del archivo o desaparece: no restauras el stdout del shell después del comando interno.
- `redirection-order-matters` da `out` y `warning` en el archivo: aplicas `2>&1` al final en lugar de en su posición.
- `digit-must-start-the-word` crea un archivo `f.txt` con stderr: buscas `2>` dentro de la palabra.
- `open-failure-skips-command` imprime `hidden`: ejecutas el comando aunque falló la redirección.

### Criterios de aceptación

- `>` crea el archivo y lo vacía antes de escribir.
- `>>` agrega al final del archivo.
- `>` redirige la salida de un programa externo.
- Tras `echo > archivo`, la salida del shell vuelve a la normal.
- La redirección va sin espacios y en cualquier posición.
- `2>` envía stderr a un archivo.
- `> archivo 2>&1` captura ambas salidas.
- Las redirecciones se aplican de izquierda a derecha.
- `2>` solo cuenta si el `2` empieza la palabra.
- Con `> a > b` se crean ambos y gana el último.
- Redirige la salida del último comando de una tubería.
- Si no se puede abrir el archivo, el comando no corre y da 1.
- `>` sin nombre de archivo es error de sintaxis.
- Un `>` entre comillas o escapado es texto.
