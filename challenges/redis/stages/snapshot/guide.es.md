## Snapshots y reinicio

Todo lo que guarda tu servidor vive en memoria: si el proceso muere, los datos mueren con él. Redis ofrece persistencia mediante **snapshots**: escribe la base completa en un archivo y, en el siguiente arranque, la vuelve a cargar ([persistencia en Redis](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/ "Cómo guarda Redis sus datos en disco y qué arriesga cada método")). En esta etapa añades [SAVE](https://redis.io/docs/latest/commands/save/ "Escribe un snapshot de forma síncrona") y la carga al arrancar, y por fin usas las opciones `--dir` y `--dbfilename` que recibes desde la primera etapa.

### Modelo mental: una foto, no un diario

Un snapshot es una foto de la base en un instante. Lo que pase después de la foto se pierde si el servidor se cae antes de la siguiente. Ese es el compromiso: los snapshots son compactos y rápidos de cargar, pero no protegen las últimas escrituras. (El otro método de Redis, el archivo de solo anexado, registra cada escritura; no forma parte de este proyecto.)

```mermaid
---
title: Guardar y restaurar un snapshot
---
sequenceDiagram
  participant C as Cliente
  participant S as Servidor
  participant D as Disco
  C->>S: SAVE
  S->>D: escribe cada clave en un archivo temporal
  S->>D: lo renombra a dir/dbfilename
  S-->>C: +OK
  Note over S: el proceso es terminado
  S->>D: al arrancar, lee dir/dbfilename
  Note over S: omite las claves vencidas y luego escucha
  C->>S: GET clave
  S-->>C: el valor guardado
```

### El contrato

- `SAVE` escribe la base completa en el archivo `DBFILENAME` dentro del directorio `DIR` (ambos de la línea de comandos) y responde `+OK` **después** de que el archivo está completo. No recibe argumentos: `SAVE now` devuelve el error de aridad de `'save'`.
- Al arrancar, antes de aceptar conexiones, el servidor carga ese archivo si existe. Si no existe, la base empieza vacía.
- Un snapshot contiene cadenas y listas (con su orden), bytes arbitrarios en claves y valores (incluidos los vacíos) y el plazo de cada clave.
- Los plazos son instantes absolutos: siguen corriendo mientras el servidor está detenido. Una clave cuyo plazo pasó antes de cargar no se carga; una clave a la que todavía le queda tiempo conserva exactamente su plazo original.
- Cada `SAVE` reemplaza por completo el snapshot anterior.
- Las escrituras posteriores al último `SAVE` se pierden cuando el servidor muere. En las pruebas, `restart` termina el servidor con `SIGKILL`, sin darle oportunidad de guardar nada.
- Solo `--dir` decide dónde vive el archivo: el arnés arranca cada proceso desde un directorio de trabajo nuevo y vacío, así que un archivo escrito en el directorio actual no estará ahí después de un reinicio.
- El formato del archivo es tuyo. Las pruebas nunca lo leen: solo revisan qué responde un servidor reiniciado. Redis real usa su formato binario RDB; más abajo hay un formato sencillo que reutiliza tu código RESP.
- Redis rechaza `SAVE` dentro de `MULTI` con `Command not allowed inside a transaction`; ese caso no se evalúa.

La prueba `unsaved-writes-are-lost`:

```text
A> SET a 1
A< +OK\r\n
A> SAVE
A< +OK\r\n
A> SET b 2
A< +OK\r\n
A> DEL a
A< :1\r\n
-- restart
A> GET a
A< $1\r\n1\r\n
A> GET b
A< $-1\r\n
```

`deadlines-are-absolute` guarda una clave a la que le quedan 4 segundos, espera 1.5 segundos, reinicia y revisa que la clave siga venciendo a tiempo. Si guardaras el «tiempo restante» en lugar del instante, la clave viviría 1.5 segundos más de lo que debe:

```text
A> SET k v PX 4000
A< +OK\r\n
A> SAVE
A< +OK\r\n
-- sleep 1500
-- restart
A> GET k
A< $1\r\nv\r\n
-- sleep 3000
A> GET k
A< $-1\r\n
```

### Un formato sugerido

RESP ya sabe escribir cualquier byte junto con su longitud, así que un snapshot puede ser una línea de encabezado seguida de un arreglo RESP por clave:

```text
+SHIPCODE-REDIS 1\r\n
*4\r\n$6\r\nstring\r\n$3\r\nkey\r\n:-1\r\n$5\r\nvalue\r\n
*4\r\n$4\r\nlist\r\n$1\r\nl\r\n:1767225600000\r\n*2\r\n$1\r\na\r\n$1\r\nb\r\n
```

Cada registro guarda el tipo, la clave, el plazo en milisegundos Unix (`-1` si no tiene) y el valor: un bulk string para cadenas y un arreglo de bulk strings para listas. El encabezado te permite rechazar un archivo que no es tuyo. Para leerlo necesitas un lector pequeño de esos tres tipos de valor; es la misma idea que tu parser de solicitudes.

### Cómo implementarlo

- Escribe el snapshot en un archivo temporal dentro del mismo directorio y después renómbralo sobre el nombre final ([renombrado atómico](ref:atomic-rename "Reemplaza el destino en un solo paso: quien lee ve el archivo viejo o el nuevo, nunca la mitad de cada uno")). Así, una caída a mitad de `SAVE` nunca deja un snapshot a medio escribir.
- Omite las claves que ya vencieron al escribir, y otra vez al cargar.
- Carga antes de empezar a escuchar: el arnés considera listo al servidor en cuanto el puerto acepta conexiones.
- Si el archivo existe pero no se puede leer, imprime un `error:` en stderr y termina con código 1, como hace Redis; nunca arranques en silencio con una base vacía.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: SET greeting hola
A: RPUSH l a "b c"
A: SET temp v EX 100
A: SAVE
A: SET lost v
restart
A: GET greeting
A: LRANGE l 0 -1
range A 95 100 TTL temp
A: GET lost
EOF
```

### Depuración

- Todos los reinicios empiezan vacíos: escribes en el directorio actual en lugar de `--dir`, o cargas antes de leer las opciones.
- `the server exited before accepting connections` después de `restart`: tu cargador falla con tu propio archivo. Revisa las longitudes en bytes y los valores binarios como `\x00` (`binary-data-survives-restart`).
- `dbfilename-is-honored` encuentra `a` con `other.rdb`: el nombre del archivo está fijo en el código.
- `deadlines-are-absolute` todavía devuelve el valor al final: guardaste el tiempo restante y reiniciaste la cuenta al cargar.
- `expired-keys-are-not-restored` muestra `DBSIZE` 2: filtra las claves vencidas al cargar.
- `save-replaces-previous-snapshot` todavía encuentra `a`: agregas al archivo viejo en lugar de reemplazarlo.

### Criterios de aceptación

- `save-and-restart-restores-strings`: las cadenas guardadas con `SAVE` vuelven después de un reinicio.
- `restart-without-snapshot-is-empty`: sin `SAVE`, el servidor reiniciado está vacío.
- `unsaved-writes-are-lost`: las escrituras posteriores al último `SAVE` se pierden en una caída.
- `save-replaces-previous-snapshot`: un `SAVE` nuevo reemplaza el snapshot anterior.
- `lists-survive-restart`: las listas conservan sus elementos, su orden y su tipo.
- `binary-data-survives-restart`: sobreviven claves y valores con `\r\n`, bytes cero y cadenas vacías.
- `ttl-survives-restart`: un plazo sobrevive al reinicio y una clave persistente sigue siéndolo.
- `expired-keys-are-not-restored`: no se cargan las claves que vencieron mientras el servidor estaba detenido.
- `deadlines-are-absolute`: un plazo restaurado sigue contando desde el instante original.
- `dbfilename-is-honored`: el snapshot es el archivo indicado por `--dbfilename` dentro de `--dir`.
- `save-arity-and-empty-database`: `SAVE now` devuelve el error de aridad y una base vacía reinicia vacía.
- `many-keys-survive-restart`: veinticinco claves sobreviven un reinicio.
