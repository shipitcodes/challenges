## Leer el script y separar palabras

En este proyecto construyes un shell de verdad: un programa que lee comandos, crea procesos, conecta tuberías y redirige archivos. Todo empieza por el bucle más pequeño: leer una línea, partirla en palabras y decidir qué hacer con ellas. En esta etapa tu shell todavía no lanza procesos; solo entiende líneas y ejecuta un comando interno, `echo`.

### Cómo se ejecuta tu shell

Tu programa compilado es `.shipcode/app` y acepta dos formas de uso:

- `./.shipcode/app SCRIPT`: lee el archivo `SCRIPT` y ejecuta sus líneas en orden, sin imprimir prompt. **Así lo ejecutan las pruebas.** Al terminar el archivo, sale con el estado del último comando (0 si no ejecutó ninguno).
- `./.shipcode/app` sin argumentos: lee comandos de su entrada estándar. Si la entrada es una terminal ([isatty](https://man7.org/linux/man-pages/man3/isatty.3.html "Indica si un descriptor de archivo es una terminal")), escribe el prompt `$ ` en stderr antes de cada línea; si no lo es, no escribe prompt. Este modo sirve para probar a mano y las pruebas no lo usan.

Lee el script desde el archivo y no desde stdin por una razón importante: los procesos hijos heredan la entrada estándar del shell. Si el script llegara por stdin, un comando como `cat` podría tragarse el resto del script. Con el archivo como argumento, los hijos reciben la entrada estándar del shell (en las pruebas, `/dev/null`) y el script nunca les llega. Lee el archivo completo y ciérralo antes de ejecutar comandos (o ábrelo con _close-on-exec_): su descriptor no debe heredarse.

### El arnés de pruebas

El starter incluye `harness/run.sh`; no lo modifiques. `shipcode test` ejecuta `sh harness/run.sh` y le pasa por stdin el **escenario** de cada prueba. El arnés:

1. crea un directorio temporal vacío y entra en su subcarpeta `workspace/`;
2. si el escenario empieza con la línea `### setup`, ejecuta con el `sh` del sistema las líneas hasta `### script` (así las pruebas preparan archivos y programas auxiliares);
3. guarda el resto del escenario como un archivo y ejecuta `.shipcode/app <ese archivo>` con stdin `/dev/null` y un entorno limpio: `PATH` del sistema, `HOME` (una carpeta temporal vacía), `PWD`, `LC_ALL=C` y `TZ=UTC`;
4. copia a stdout y stderr lo que escribieron tu shell y sus hijos, y termina con el código de salida de tu shell.

Las pruebas comparan stdout byte por byte, el código de salida y, cuando hace falta, que stderr contenga un texto.

Muchas pruebas crean en `### setup` pequeños scripts auxiliares: `args` imprime cada argumento entre corchetes, `code N` termina con `exit N`, `getenv NOMBRE` muestra una variable de su entorno, `slow-touch ARCHIVO` espera un segundo y luego crea `ARCHIVO`. Cada escenario incluye el código completo de sus auxiliares, así que siempre puedes leer qué hacen.

### El contrato de esta etapa

- Cada línea del script es un comando. Las líneas terminan en `\n`; la última puede no tenerlo y aun así se ejecuta.
- Las palabras se separan con uno o más espacios o tabuladores. Los blancos al principio y al final no cuentan.
- Una palabra que **empieza** con `#` inicia un comentario: se ignora el resto de la línea. Un `#` dentro de una palabra (`issue#42`) es un carácter normal.
- Una línea vacía, solo con blancos o solo con un comentario no hace nada.
- `echo` es un comando interno: escribe sus argumentos separados por **un** espacio y un `\n` final en stdout. Sin argumentos escribe solo `\n`. No acepta opciones: `-n` se imprime como texto.
- Cualquier otro nombre es, por ahora, un comando desconocido: escribe en stderr una línea que contenga `NOMBRE: command not found` y sigue con la siguiente línea. En la próxima etapa estos nombres se convertirán en programas reales.

Ejemplo de escenario y salida:

```sh
echo   hello    world
# un comentario
echo issue#42 #esto se ignora
shipcode-no-such-command
echo after
```

```text
hello world
issue#42
after
```

En stderr aparece `shipcode-no-such-command: command not found` y el código de salida es 0.

### Lo que todavía no es especial

Las etapas siguientes darán significado a `$`, comillas (`'`, `"`), `\`, `|`, `<`, `>` y `&`. Las pruebas de esta etapa no los usan: por ahora puedes tratarlos como caracteres normales. Diseña tu lector para que agregarlos después sea sencillo: recorre la línea carácter por carácter en lugar de usar un `split` de la biblioteca.

### Cómo implementarlo

1. Procesa los argumentos: con un argumento, lee ese archivo completo; sin argumentos, lee stdin línea por línea.
2. Para cada línea, recorre los caracteres y acumula la palabra actual; un blanco la cierra. Si una palabra nueva empieza con `#`, detente.
3. Si no hay palabras, pasa a la siguiente línea. Si la primera palabra es `echo`, imprime el resto; si no, informa el comando desconocido.
4. Escribe la salida de `echo` de inmediato (sin dejarla en un búfer): en la etapa siguiente se mezclará con la de otros procesos.

No uses otro intérprete (`sh -c`, `system`, `popen`) en ninguna etapa: el shell eres tú.

### Prueba local

Compila con la línea `build` de tu `shipcode.yml` (el README de tu starter la muestra) y luego:

```sh
cat > /tmp/escenario.sh <<'EOF'
echo hello   world
echo issue#42 # comentario
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

El starter está incompleto a propósito: al principio termina con `error: implementa ...` en stderr y código 1, y todas las pruebas fallan. Cuando esta etapa funcione, ejecuta `shipcode test` y después `shipcode submit`.

### Si algo falla

- Sale un espacio de más en la salida: estás uniendo palabras vacías; un blanco repetido no crea palabras.
- La última línea no se ejecuta: tu lector descarta el texto final cuando no hay `\n`.
- `long-line` falla: usas un búfer de tamaño fijo para la línea o para las palabras.
- La prueba se cuelga: estás leyendo stdin aunque recibiste un archivo como argumento.

### Criterios de aceptación

- `echo` imprime sus argumentos separados por un espacio.
- Espacios y tabuladores repetidos separan palabras.
- Cada línea es un comando y se ejecutan en orden.
- Las líneas vacías y los comentarios con `#` se ignoran.
- Un `#` dentro de una palabra no inicia comentario.
- `echo` sin argumentos imprime una línea vacía.
- La última línea se ejecuta aunque no termine en salto de línea.
- Un script vacío termina con código 0 y sin salida.
- Un comando desconocido se informa en stderr y el script continúa.
- Una línea de más de 4 KB funciona igual que una corta.
