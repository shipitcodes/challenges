## Comandos internos y variables

Tu shell ya ejecuta programas y propaga su estado. Ahora le das **estado propio**: un directorio de trabajo que puedes cambiar, variables y un entorno que heredan los hijos. Aquí aparece una idea clave: ciertos comandos tienen que ejecutarse dentro del proceso del shell, porque un hijo no puede cambiar a su padre.

### Modelo mental: por qué `cd` no puede ser un programa

Si `cd` fuera un programa externo, el shell crearía un hijo, el hijo cambiaría **su** directorio y terminaría. El shell seguiría exactamente donde estaba. Lo mismo pasa con `exit` (debe terminar al shell, no a un hijo) y con las variables (viven en la memoria del shell). Por eso estos comandos internos (_built-ins_) se ejecutan sin `fork`, directamente en el proceso del shell. Los hijos que lances después heredan el resultado: el directorio nuevo y las variables exportadas.

### El contrato de los comandos internos

- `cd DIR` cambia el directorio de trabajo del shell con [chdir](ref:change-directory "Cambia el directorio de trabajo del proceso que lo llama"). `DIR` puede ser relativo o absoluto. Si tiene éxito, el estado es 0 y la variable `PWD` pasa a ser la ruta absoluta del directorio nuevo (la que devuelve [getcwd](ref:current-directory "Devuelve la ruta absoluta del directorio de trabajo")).
- `cd` sin argumentos va al directorio de la variable `HOME`.
- Si `cd` falla, escribe en stderr `cd: DIR: No such file or directory` (o `Not a directory` si no es carpeta, `Permission denied` si no hay permiso), deja el estado en 1 y el shell sigue.
- `pwd` imprime la ruta absoluta del directorio actual y un `\n`. Estado 0.
- `exit N` termina el shell de inmediato con el código `N` (0–255). `exit` sin argumento termina con el último estado (`$?`). Nada de lo que sigue en el script se ejecuta.
- `export NOMBRE` marca una variable como exportada; `export NOMBRE=valor` le asigna un valor y la exporta. Estado 0.

### El contrato de las variables

- Una línea cuyas palabras son todas de la forma `NOMBRE=valor` es una **asignación**: guarda cada variable en el shell. `NOMBRE` empieza con letra o `_` y sigue con letras, dígitos o `_`. El valor puede estar vacío. Una asignación deja `$?` en 0.
- `$NOMBRE` se expande al valor de la variable. El nombre es la secuencia más larga de caracteres válidos tras el `$`: en `pre-$X-post` el nombre es `X` porque `-` no es válido. Una variable sin valor se expande a nada.
- Una palabra que, tras expandirse, queda vacía **desaparece**: no se convierte en un argumento vacío. `./args $NOPE kept` le pasa un solo argumento a `args`.
- El resultado de una expansión no se vuelve a partir en palabras (un shell POSIX sí lo haría sin comillas; las pruebas nunca dependen de esa diferencia).
- Al arrancar, el shell importa cada variable de su entorno como variable **exportada**. Asignar una variable exportada la mantiene exportada. Una variable nueva no se exporta hasta usar `export`.
- Los hijos reciben como [entorno](ref:child-environment "Lista NOMBRE=valor que recibe el programa nuevo") exactamente las variables exportadas con su valor actual. Por eso, si cambias `PATH` o `TZ`, el hijo ve el valor nuevo.
- No se requieren asignaciones delante de un comando (`NOMBRE=valor programa`) ni `${NOMBRE}`; las pruebas no los usan.

Ejemplo (`getenv NOMBRE` es un auxiliar que imprime `NOMBRE=valor` según su entorno, o `NOMBRE=unset`):

```sh
### setup
cat > getenv <<'EOF'
#!/bin/sh
eval "v=\${$1-unset}"
printf '%s=%s\n' "$1" "$v"
EOF
chmod +x getenv
### script
GREETING=hola
./getenv GREETING
export GREETING
./getenv GREETING
echo $GREETING and $TZ
cd /usr
pwd
echo $PWD
```

```text
GREETING=unset
GREETING=hola
hola and UTC
/usr
/usr
```

Las pruebas ejecutan `pwd` en carpetas del sistema como `/` y `/usr` porque la ruta de la carpeta temporal cambia en cada ejecución.

### Cómo implementarlo

1. Antes de lanzar un hijo, revisa si la primera palabra es un comando interno; si lo es, ejecútalo en el propio shell.
2. Guarda las variables en un mapa `nombre → (valor, exportada)`. Llénalo al inicio con el entorno del proceso.
3. Construye el entorno de cada hijo a partir de ese mapa (`NOMBRE=valor` de cada variable exportada) y pásalo explícitamente: `execve` en C y Zig, `Command::env_clear().envs(...)` en Rust, `ProcAttr.Env` o `Cmd.Env` en Go.
4. Reconoce la asignación mientras lees la palabra: solo cuenta si todo lo que va antes del primer `=` es un nombre válido escrito literalmente.
5. Tras cada `cd` exitoso, actualiza `PWD` con el directorio real.

Un detalle de Go: `os.Getwd` puede confiar en la variable `PWD` del proceso, que tu shell no actualiza; `syscall.Getwd` siempre consulta al sistema.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
cd /
pwd
cd usr
pwd
NAME=world
echo hello $NAME
cd missing-dir
echo $?
exit 3
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- `cd` no cambia nada para el siguiente comando: lo ejecutas en un hijo.
- `GREETING=unset` sale dos veces: no pasas a los hijos tu propio entorno, o `export` no marca la variable.
- `TZ=UTC` sale después de `TZ=Mars`: las variables heredadas deben seguir exportadas al reasignarlas.
- Aparece `[]` antes de `[kept]`: no eliminas las palabras que quedaron vacías.
- `exit` no detiene el script: lo ejecutas en un hijo o solo marcas una bandera.

### Criterios de aceptación

- `cd` cambia el directorio que heredan los hijos.
- `pwd` imprime la ruta absoluta tras `cd /`, `cd usr` y `cd ..`.
- `cd` sin argumentos va a `HOME`.
- `cd` a una carpeta inexistente informa en stderr, da 1 y el script sigue.
- `cd` actualiza la variable `PWD`.
- `exit 3` termina el script con código 3.
- `exit` sin argumento usa el último estado.
- `exit 0` termina con éxito tras un fallo.
- Asigna variables y las expande con `$NOMBRE`.
- `$NOMBRE` se expande dentro de palabras.
- Una variable sin valor se expande a nada y la palabra vacía desaparece.
- Solo las variables exportadas llegan a los hijos.
- Las variables heredadas del entorno siguen exportadas.
- Una asignación deja `$?` en 0.
