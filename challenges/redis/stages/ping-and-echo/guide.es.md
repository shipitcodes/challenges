## ECHO y los errores exactos de Redis

Ya tienes un servidor TCP que separa comandos RESP y responde `PING`. Ahora añade [ECHO](https://redis.io/docs/latest/commands/echo/ "Devuelve su único argumento") y, sobre todo, las respuestas de error: un cliente real (y estas pruebas) espera los mismos bytes que envía Redis cuando un comando no existe, tiene una cantidad incorrecta de argumentos o llega como RESP roto.

### Modelo mental: una tabla de comandos

Redis busca cada comando en una tabla. Cada entrada tiene un nombre y una **aridad**: la cantidad de palabras del comando, contando el nombre. Una aridad positiva es exacta (`ECHO` es 2: `ECHO mensaje`); una negativa significa «al menos» (`PING` es -1: el nombre más palabras opcionales). Antes de ejecutar un comando:

1. Pasa el nombre a minúsculas y búscalo. Si no está en la tabla, responde con el error de _comando desconocido_.
2. Si la cantidad de palabras no respeta la aridad, responde con el error de _número de argumentos incorrecto_.
3. Solo entonces ejecuta el comando, que todavía puede revisar sus propios argumentos (`PING` acepta como máximo un mensaje).

Cada etapa posterior añade filas a esta tabla, así que constrúyela desde ahora.

### El contrato

- `ECHO mensaje` devuelve el mensaje como bulk string, byte por byte: `ECHO hola` → `$4\r\nhola\r\n`; `ECHO ""` → `$0\r\n\r\n`.
- Comando desconocido: `-ERR unknown command '<nombre>', with args beginning with: ` seguido, por cada argumento, de `'<argumento>' ` (el argumento entre comillas simples y un espacio). El nombre se repite **tal como lo envió el cliente** y la línea conserva un espacio final antes de `\r\n`, incluso sin argumentos:

```text
A> NOSUCHCMD
A< -ERR unknown command 'NOSUCHCMD', with args beginning with: \r\n
A> nosuchcmd a b
A< -ERR unknown command 'nosuchcmd', with args beginning with: 'a' 'b' \r\n
```

- Aridad incorrecta: `-ERR wrong number of arguments for '<nombre>' command`, con el nombre **en minúsculas**, sin importar cómo lo escribió el cliente. `ECHO` y `EcHo a b` reciben `'echo'`; `PING a b` recibe `'ping'`.
- Una respuesta de error no cierra la conexión: el siguiente comando funciona normal y, en un pipeline, cada comando sigue recibiendo su respuesta, en orden.

Las pruebas solo usan argumentos breves e imprimibles en el mensaje de comando desconocido. (Redis recorta esa lista en unos 128 caracteres y cambia los caracteres de control por espacios; eso no se evalúa.)

### Protocolo roto

Cuando los bytes después de `*` no son RESP válido, Redis no puede saber dónde empieza el siguiente comando, así que responde un error y **cierra la conexión**. Los comandos que ya estaban completos en el buffer se responden antes. Hay tres casos:

- La cantidad de elementos después de `*` no es un entero: `-ERR Protocol error: invalid multibulk length`.
- Un elemento del arreglo no empieza con `$`: `-ERR Protocol error: expected '$', got '<byte>'`, con el byte que había.
- Una longitud de bulk no es un entero ≥ 0 (`$-1` no es válido en una solicitud): `-ERR Protocol error: invalid bulk length`.

```text
A> "*1\r\n$4\r\nPING\r\n*1\r\n+x\r\n"
A< +PONG\r\n
A< -ERR Protocol error: expected '$', got '+'\r\n
A< (closed)
```

Reporta un error de protocolo solo cuando tengas los bytes que lo demuestran; si la línea todavía no está completa, sigue esperando. Redis real también acepta comandos _inline_, líneas simples como `PING\r\n` escritas por telnet. Las pruebas siempre envían arreglos, así que el soporte inline es opcional y no se evalúa.

### Cómo implementarlo

- Representa la tabla como un mapa del nombre en minúsculas a su aridad y su manejador.
- Tu parser de la etapa anterior necesita ahora un tercer resultado, _error de protocolo con este mensaje_. Después de escribir el error, cierra la conexión y deja de leer de ella.
- Construye las respuestas de error como `-` + texto + `\r\n`; conserva exactamente las mayúsculas y la puntuación que se muestran aquí.
- Arma los bulk strings a partir de bytes: un `ECHO` de 6000 bytes debe volver intacto, aunque haya llegado en varias lecturas.

### Prueba local

Después de ejecutar tu línea `build`:

```sh
sh harness/run.sh <<'EOF'
A: ECHO "hola mundo"
A: NOSUCHCMD a b
A: EcHo
raw B "*x\r\n"
read B
read B
EOF
```

### Depuración

- `unknown-command-error` difiere solo al final: te falta el espacio después del último `'…'`, o el espacio después de `beginning with:`.
- `echo-wrong-arity` muestra `'ECHO'` o `'EcHo'`: el error de aridad usa el nombre en minúsculas; solo el de comando desconocido repite el nombre tal como llegó.
- `protocol-error-*` se queda en `(timeout)` en lugar de `(closed)`: escribiste el error pero dejaste la conexión abierta.
- `replies-before-protocol-error` pierde el `+PONG`: descartaste los comandos que ya estaban completos cuando encontraste el error.
- `echo-large-argument` recibe `(timeout)`: supones que un comando cabe en una sola lectura, o tu buffer tiene tamaño fijo.

### Criterios de aceptación

- `echo-returns-bulk`: `ECHO hola` y `echo "hola mundo"` devuelven su argumento como bulk string.
- `echo-is-binary-safe`: `ECHO` devuelve intactas cadenas vacías, `\r\n`, tabuladores y bytes UTF-8.
- `echo-large-argument`: un argumento de 6000 bytes vuelve completo.
- `unknown-command-error`: los comandos desconocidos reciben el mensaje exacto, con y sin argumentos, y la conexión sigue funcionando.
- `echo-wrong-arity`: `ECHO` con cero o dos argumentos devuelve el error de aridad de `'echo'`.
- `ping-wrong-arity`: `PING a b` devuelve el error de aridad de `'ping'`; `PING` sigue funcionando.
- `errors-keep-pipeline-order`: en un pipeline, los errores y las respuestas normales llegan en orden.
- `protocol-error-unexpected-type`: un elemento que no es `$…` recibe `expected '$', got ':'`, la conexión se cierra y los demás clientes siguen funcionando.
- `protocol-error-bad-lengths`: una longitud de arreglo o de bulk inválida recibe su error y la conexión se cierra.
- `replies-before-protocol-error`: los comandos anteriores al roto se responden antes del error.
