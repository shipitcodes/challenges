## Transacciones por conexión

Tu servidor atiende a muchos clientes, guarda cadenas y listas y hace expirar claves de dos maneras. A veces un cliente necesita que varios comandos se ejecuten **juntos**, sin comandos de otros clientes en medio: mover un elemento de una lista a otra, o escribir dos claves relacionadas. [MULTI](https://redis.io/docs/latest/commands/multi/ "Inicia una transacción"), [EXEC](https://redis.io/docs/latest/commands/exec/ "Ejecuta todos los comandos encolados") y [DISCARD](https://redis.io/docs/latest/commands/discard/ "Descarta los comandos encolados") dan a Redis sus [transacciones](https://redis.io/docs/latest/develop/interact/transactions/ "Cómo agrupa Redis comandos y los ejecuta como una unidad").

### Modelo mental: una cola que vive en la conexión

Una transacción es **estado por conexión**, como el buffer de lectura que ya guardas. Después de `MULTI`, esa conexión deja de ejecutar comandos: revisa cada uno y lo pone en una cola. Luego `EXEC` ejecuta la cola completa de una sola vez, sin dejar entrar otro comando, y responde con un solo arreglo. Las demás conexiones no se ven afectadas en absoluto mientras una de ellas encola.

Ejecutar «de una sola vez» es natural en un bucle de eventos: es un paso más del ciclo. Con hilos, toma el candado de la base una sola vez para todo el `EXEC`, no una vez por comando encolado.

Hay dos tipos de errores y se comportan distinto:

- **Errores al encolar**: el comando no existe o su aridad es incorrecta. El cliente recibe el error de inmediato y la transacción queda marcada como fallida; `EXEC` la descartará.
- **Errores al ejecutar**: todo lo demás (`WRONGTYPE`, una opción desconocida de `SET`, un entero inválido…). Solo se descubren en `EXEC`, aparecen como un elemento más del arreglo y **no** detienen los demás comandos encolados. Redis no tiene rollback.

### El contrato

- `MULTI` responde `+OK` y abre una transacción en esa conexión. Un segundo `MULTI` con una transacción abierta responde `-ERR MULTI calls can not be nested` y deja la transacción como estaba.
- Dentro de una transacción, cada comando distinto de `MULTI`, `EXEC` y `DISCARD`:
  - si es desconocido o su aridad es incorrecta, recibe de inmediato el error de siempre y marca la transacción como fallida;
  - si no, responde `+QUEUED` y se guarda, sin ejecutarse.
- `EXEC` ejecuta los comandos encolados en orden y responde un arreglo con sus respuestas (cada elemento es una respuesta RESP completa, incluidos arreglos y errores). Una transacción vacía responde `*0\r\n`. Si la transacción quedó marcada como fallida, responde `-EXECABORT Transaction discarded because of previous errors.` y no ejecuta nada. En ambos casos la transacción termina.
- `DISCARD` descarta la cola y responde `+OK`.
- `EXEC` sin una transacción abierta responde `-ERR EXEC without MULTI`; `DISCARD` sin una responde `-ERR DISCARD without MULTI`.
- Los comandos encolados ven los datos como están cuando se ejecuta `EXEC`, incluidas las escrituras que otros clientes hicieron después de `MULTI`.
- Si la conexión se cierra con una transacción abierta, la transacción se descarta.
- `WATCH` (bloqueo optimista) no forma parte de este proyecto.

La prueba `commands-run-at-exec-time`:

```text
A> SET k before
A< +OK\r\n
A> MULTI
A< +OK\r\n
A> GET k
A< +QUEUED\r\n
B> SET k fromB
B< +OK\r\n
A> EXEC
A< *1\r\n$5\r\nfromB\r\n
```

`option-errors-happen-at-exec`: `SET k v BOGUS` tiene una aridad válida, así que se encola, y su error de sintaxis aparece dentro del resultado:

```text
A> MULTI
A< +OK\r\n
A> SET k v BOGUS
A< +QUEUED\r\n
A> SET k ok
A< +QUEUED\r\n
A> EXEC
A< *2\r\n-ERR syntax error\r\n+OK\r\n
A> GET k
A< $2\r\nok\r\n
```

Y `exec-reply-nests-arrays` muestra que la respuesta de `EXEC` simplemente concatena las respuestas:

```text
A> EXEC
A< *5\r\n:2\r\n*2\r\n$1\r\na\r\n$1\r\nb\r\n:2\r\n$-1\r\n+PONG\r\n
```

### Cómo implementarlo

- Agrega tres campos al estado de cada conexión: «en transacción», «fallida» y la cola de comandos (copia sus palabras; el buffer de lectura se reutilizará).
- Atiende `MULTI`, `EXEC` y `DISCARD` antes del despacho general. Para cualquier otro comando dentro de una transacción, reutiliza la búsqueda y la revisión de aridad que ya tienes, y encola en lugar de ejecutar.
- Como tus funciones de comando devuelven los bytes de la respuesta, `EXEC` es un ciclo que los concatena después de un encabezado de arreglo.
- Reinicia el estado de la transacción con `EXEC`, `DISCARD` y cuando la conexión se cierra.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: MULTI
A: RPUSH l a b
A: GET l
B: GET l
A: EXEC
A: MULTI
A: NOSUCHCMD
A: EXEC
EOF
```

### Depuración

- `transaction-state-is-per-connection` muestra `+QUEUED` en `B`: la marca de transacción es global en lugar de ser por conexión.
- `commands-run-at-exec-time` devuelve `before`: ejecutas cada comando al encolarlo y guardas su respuesta.
- `queue-time-errors-abort` devuelve un arreglo: los comandos desconocidos y los errores de aridad deben marcar la transacción para que `EXEC` responda `EXECABORT`.
- `runtime-errors-do-not-abort` u `option-errors-happen-at-exec` responden `EXECABORT`: solo los errores al encolar abortan; todo lo demás se informa dentro del arreglo.
- `nested-multi-is-rejected` devuelve `EXECABORT`: un `MULTI` anidado se rechaza, pero no marca la transacción.
- `disconnect-discards-transaction` muestra la clave en `B`: cerrar una conexión debe descartar su cola, nunca ejecutarla.

### Criterios de aceptación

- `multi-exec-runs-queue`: `MULTI` responde `+OK`, los comandos responden `+QUEUED` y `EXEC` devuelve todas sus respuestas.
- `empty-transaction`: `EXEC` de una transacción vacía devuelve `*0`.
- `discard-drops-queue`: `DISCARD` responde `+OK` y no se aplica nada de lo encolado.
- `exec-and-discard-without-multi`: `EXEC` y `DISCARD` sin `MULTI` devuelven sus errores.
- `nested-multi-is-rejected`: un segundo `MULTI` se rechaza y la transacción igual se ejecuta.
- `commands-run-at-exec-time`: un `GET` encolado ve el valor que otro cliente escribió antes de `EXEC`.
- `transaction-state-is-per-connection`: mientras `A` encola, `B` ejecuta comandos directamente y no tiene transacción.
- `runtime-errors-do-not-abort`: un `WRONGTYPE` dentro de `EXEC` es un elemento y los demás comandos se ejecutan.
- `queue-time-errors-abort`: un comando desconocido o una aridad incorrecta al encolar hacen que `EXEC` responda `EXECABORT` y no se aplica nada.
- `option-errors-happen-at-exec`: una opción inválida de `SET` aparece como error dentro de la respuesta de `EXEC`.
- `exec-reply-nests-arrays`: la respuesta de `EXEC` contiene enteros, arreglos, nulos y estados.
- `pipelined-transaction`: una transacción completa enviada en un solo pipeline recibe sus cuatro respuestas.
- `disconnect-discards-transaction`: cerrar la conexión descarta su transacción abierta.
- `lowercase-and-consecutive-transactions`: `multi`, `exec` y `discard` en minúsculas funcionan, una transacción tras otra.
- `expiry-commands-inside-transaction`: `SET … EX`, `TTL` y `PERSIST` funcionan dentro de una transacción.
