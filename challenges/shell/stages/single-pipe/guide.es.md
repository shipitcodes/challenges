## Una tubería

Tu shell ya ejecuta programas, entiende comillas y tiene su propio estado. Ahora conectas dos procesos: en `echo hello | tr a-z A-Z`, lo que `echo` escribe es lo que `tr` lee. Aquí aprendes la regla que más bugs causa en un shell: **un lector solo ve fin de archivo cuando todos los extremos de escritura están cerrados**.

### Modelo mental: dos descriptores y muchas copias

[pipe](ref:create-pipe "Crea un canal en memoria con un extremo de lectura y otro de escritura") te da dos descriptores: uno de lectura y uno de escritura. Al hacer `fork`, cada hijo recibe una copia de **ambos**. Con [dup2](ref:duplicate-descriptor "Hace que un descriptor apunte al mismo archivo abierto que otro") colocas el extremo correcto en el número que el programa espera (1 para el escritor, 0 para el lector) y después cierras todas las copias sobrantes.

```mermaid
---
title: "echo hello | tr a-z A-Z"
---
flowchart LR
  echo["echo hello<br/>fd 1 = escritura"] -- bytes --> pipe[(tubería)]
  pipe -- bytes --> tr["tr a-z A-Z<br/>fd 0 = lectura"]
  tr --> out[stdout del shell]
```

Mientras quede **una** copia abierta del extremo de escritura (en el shell, en el lector o en cualquier otro proceso), `tr` esperará más datos para siempre. Y si el lector termina y nadie conserva el extremo de lectura, el escritor recibe `SIGPIPE` al escribir (ver [pipe(7)](https://man7.org/linux/man-pages/man7/pipe.7.html "Semántica de las tuberías: fin de archivo, SIGPIPE y capacidad")); así termina `yes | head -n 2`.

### El contrato de esta etapa

- `A | B`: el `|` sin comillas separa dos comandos; no necesita espacios (`echo abc|tr a-c x-z`).
- `A` y `B` se ejecutan **al mismo tiempo**. El stdout de `A` va a la tubería y el stdin de `B` viene de ella. Sus stderr siguen siendo el del shell.
- El shell espera a **ambos** antes de seguir, y `$?` es el estado de `B`.
- Un comando interno dentro de una tubería escribe en la tubería como cualquier otro. Puede ejecutarse en un hijo o, al mismo tiempo que los demás, dentro del shell (en un hilo o una gorutina). Debe funcionar aunque escriba más de lo que cabe en la tubería (64 KB en Linux) y aunque el lector termine antes que él. Las pruebas solo ponen `echo` en tuberías; los efectos de `cd`, `exit` o `export` dentro de una tubería no se especifican.
- Si `B` no existe: `B: command not found` y estado 127. Si `A` no existe, `B` corre igual y recibe fin de archivo.
- Un `|` sin comando a su izquierda (`| tr a-z A-Z`) es error de sintaxis: mensaje con `syntax error` y fin del shell con código 2. Un `|` al final de la línea no se prueba (los shells reales continúan en la línea siguiente).
- Un `|` entre comillas o escapado es texto.

Ejemplo:

```sh
echo hello pipes | tr a-z A-Z
printf 'b\nc\na\n' | sort
true | false
echo $?
yes | head -n 2
```

```text
HELLO PIPES
a
b
c
1
y
y
```

### Cómo implementarlo

1. Divide la lista de palabras en comandos al encontrar un `|` sin comillas. Esto obliga a que tu lector produzca _tokens_ (palabras y operadores), no solo palabras.
2. Crea la tubería **antes** de lanzar a los dos hijos.
3. Hijo escritor: el extremo de escritura pasa a ser su fd 1; cierra los dos originales. Hijo lector: el extremo de lectura pasa a ser su fd 0; cierra los dos originales.
4. En el shell, cierra **ambos** extremos en cuanto lances a los hijos; después espera a los dos.
5. Comando interno en una tubería: en C y Zig, lo más simple es hacer `fork` y ejecutarlo en el hijo. En Go y Rust, ejecútalo en una gorutina o un hilo que escriba en el extremo de escritura y lo cierre al terminar; ignora el error `EPIPE`/`BrokenPipe`.

Detalles por lenguaje: en Rust, `std::io::pipe()` devuelve un `PipeReader` y un `PipeWriter` que puedes pasar con `Stdio::from`; un `Command` conserva sus descriptores hasta que lo destruyes, así que suéltalo después de `spawn`. Rust ignora `SIGPIPE` en su propio proceso (por eso ves `BrokenPipe`), pero sus hijos lo reciben con el comportamiento normal. En Go, los descriptores de `os.Pipe` son _close-on-exec_: solo los que pasas en `ProcAttr.Files` (o `Cmd.Stdin`/`Cmd.Stdout`) llegan al hijo; cierra tus copias después de iniciarlo. En C, si ejecutas `echo` en el propio shell y el lector ya terminó, `SIGPIPE` mataría a tu shell: usa un hijo.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
echo hello | tr a-z A-Z
printf 'one\ntwo\n' | cat
yes | head -n 1
echo after
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

Si la prueba se queda colgada, casi siempre es un extremo de escritura abierto en el shell o en el lector.

### Si algo falla

- `reader-sees-end-of-file` se cuelga: el shell (o el propio lector) conserva una copia del extremo de escritura.
- `writer-stops-when-reader-exits` se cuelga: el shell conserva el extremo de lectura, así que `yes` nunca recibe `SIGPIPE`.
- `waits-for-both-commands` no encuentra `marker.txt` (`slow-touch` lo crea después de un segundo): solo esperas al último comando.
- `large-builtin-output` se cuelga: escribes la salida del `echo` interno antes de lanzar al lector, y la tubería se llena.
- `builtin-writer-survives-closed-reader` termina el shell: `SIGPIPE` o un error de escritura no controlado mata a tu shell.

### Criterios de aceptación

- Conecta la salida de `echo` con `tr`.
- Conecta dos programas externos.
- `|` funciona sin espacios alrededor.
- El estado de la tubería es el del último comando.
- El lector recibe fin de archivo (no quedan extremos de escritura abiertos).
- El escritor termina cuando el lector sale.
- Espera a ambos comandos, no solo al último.
- `echo` escribe más que el búfer de una tubería sin bloquearse.
- El shell sobrevive si el lector cierra antes de que `echo` termine.
- Un `|` entre comillas o escapado es texto.
- Un `|` sin comando a la izquierda es error de sintaxis.
- Un comando inexistente al final da 127.
