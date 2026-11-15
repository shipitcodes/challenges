## SET y GET: un almacén compartido

Tu servidor ya atiende a muchos clientes a la vez. Ahora empieza a guardar datos: [SET](https://redis.io/docs/latest/commands/set/ "Guarda una cadena bajo una clave") guarda un valor bajo una clave y [GET](https://redis.io/docs/latest/commands/get/ "Devuelve la cadena guardada bajo una clave") lo lee. Hay una sola base de datos: lo que escribe una conexión lo ven todas las demás.

### Modelo mental: un diccionario de bytes

El almacén es un diccionario de clave a valor. Ambos son **cadenas de bytes**: pueden estar vacías, contener espacios, `\r\n`, un byte cero o UTF-8 inválido, y las claves distinguen mayúsculas (`Key`, `key` y `KEY` son tres claves). Nunca las conviertas a texto, ni les quites espacios, ni las normalices. En las siguientes etapas un valor también puede ser una lista y tener un plazo, así que conviene guardar una entrada (tipo + valor) en lugar de la cadena sola.

Si atiendes a los clientes con hilos, cada comando debe tomar el candado antes de tocar el diccionario y soltarlo después de escribir su resultado, para que dos comandos nunca se intercalen.

### El contrato

- `SET clave valor` guarda el valor y responde `+OK\r\n`. Si la clave existía, su valor se reemplaza.
- `GET clave` responde el valor como bulk string, o `$-1\r\n` (bulk string nulo) si la clave no existe.
- `SET clave valor NX` escribe solo si la clave **no** existe; `SET clave valor XX` escribe solo si **sí** existe. Si la condición no se cumple, no se escribe nada y la respuesta es `$-1\r\n`. Las opciones no distinguen mayúsculas (`nx` funciona).
- `SET` con una opción desconocida, o con `NX` y `XX` juntas, responde `-ERR syntax error\r\n` y no escribe nada.
- Aridad: `GET` recibe exactamente una clave; `SET` necesita al menos una clave y un valor. Los errores son los de la etapa anterior: `-ERR wrong number of arguments for 'get' command`, y lo mismo para `'set'`.

La etapa _TTL_ añadirá las opciones `EX` y `PX`. Mientras tanto puedes responder `syntax error` a ellas; ninguna prueba de esta etapa las usa.

La prueba `set-nx`:

```text
A> SET lock a NX
A< +OK\r\n
A> SET lock b NX
A< $-1\r\n
A> GET lock
A< $1\r\na\r\n
A> SET other c nx
A< +OK\r\n
A> GET other
A< $1\r\nc\r\n
```

Y `store-shared-between-connections`:

```text
A> SET shared 1
A< +OK\r\n
B> GET shared
B< $1\r\n1\r\n
B> SET shared 2
B< +OK\r\n
A> GET shared
A< $1\r\n2\r\n
```

### Cómo implementarlo

- Usa el mapa hash de tu lenguaje con claves de bytes (en Go un `string` puede contener cualquier byte; en Rust usa `Vec<u8>`; en Python, `bytes`).
- Recorre las opciones de `SET` en un ciclo sobre las palabras posteriores al valor, para que añadir `EX` y `PX` después sea una rama más. Valida todas las opciones antes de escribir nada.
- Agrega `set` (aridad -3) y `get` (aridad 2) a tu tabla de comandos.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: SET "my key" "two\r\nlines"
B: GET "my key"
A: SET k v NX
A: SET k v XX
A: SET k v BOGUS
EOF
```

A mano: `redis-cli -p 6380 SET greeting hola` y luego `redis-cli -p 6380 GET greeting`.

### Depuración

- `binary-safe-keys-and-values` falla con el valor vacío o con `\xff\x00end`: convertiste a texto o tratas una cadena vacía como «ausente». `GET` de un valor vacío es `$0\r\n\r\n`, no `$-1\r\n`.
- `set-nx` o `set-xx` responden `+OK` cuando no deberían: revisas la condición después de escribir, o la opción distingue mayúsculas.
- `set-syntax-errors` guarda algo: valida las opciones antes de cambiar el diccionario.
- `store-shared-between-connections` muestra `$-1` en `B`: cada conexión tiene su propio diccionario en lugar de un almacén compartido.

### Criterios de aceptación

- `set-then-get`: `SET greeting hola` responde `+OK` y `GET greeting` devuelve `hola`.
- `get-missing-key`: `GET` de una clave ausente devuelve `$-1\r\n`.
- `set-overwrites`: un segundo `SET` reemplaza el valor.
- `binary-safe-keys-and-values`: claves y valores con espacios, `\r\n`, cadenas vacías y bytes arbitrarios vuelven intactos.
- `keys-are-case-sensitive`: `Key`, `key` y `KEY` son claves distintas.
- `store-shared-between-connections`: dos conexiones leen y escriben los mismos datos.
- `set-nx`: `NX` (en cualquier combinación de mayúsculas) solo escribe claves ausentes y si no devuelve `$-1`.
- `set-xx`: `XX` solo escribe claves existentes y si no devuelve `$-1`.
- `set-syntax-errors`: `NX XX` juntas y las opciones desconocidas devuelven `-ERR syntax error` y no escriben nada.
- `get-and-set-arity`: `GET`, `GET a b` y `SET k` devuelven sus errores de aridad.
- `pipelined-writes-apply-in-order`: los `SET`/`GET` en pipeline se ejecutan en el orden de envío.
