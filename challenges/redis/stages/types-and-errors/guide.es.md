## Tipos y WRONGTYPE

Tus claves ya pueden guardar cadenas o listas. ¿Qué pasa cuando un cliente ejecuta `GET` sobre una lista, o `RPUSH` sobre una cadena? Redis se niega con un error específico y deja los datos intactos. En esta etapa añades [TYPE](https://redis.io/docs/latest/commands/type/ "Devuelve el tipo del valor guardado en una clave") y haces que cada comando revise el tipo de la clave que toca.

### Modelo mental: los comandos pertenecen a un tipo

Cada comando trabaja sobre un tipo o no le importa el tipo:

- Comandos de cadenas: `GET`.
- Comandos de listas: `LPUSH`, `RPUSH`, `LPOP`, `RPOP`, `LLEN`, `LRANGE`.
- Comandos para cualquier clave: `SET` (reemplaza lo que hubiera, incluso una lista), `DEL`, `EXISTS`, `DBSIZE`, `TYPE`. `SET … NX` y `SET … XX` solo miran si la clave existe, sin importar su tipo.

Una clave ausente no es «del tipo equivocado»: cada comando ya define qué hace con una clave ausente (`GET` devuelve nulo, `LLEN` devuelve 0, `RPUSH` crea la lista).

### El contrato

- `TYPE clave` responde `+string\r\n`, `+list\r\n`, o `+none\r\n` cuando la clave no existe. Recibe exactamente una clave; si no, devuelve el error de aridad de `'type'`.
- Un comando usado sobre una clave del otro tipo responde, sin cambiar nada:

```text
-WRONGTYPE Operation against a key holding the wrong kind of value\r\n
```

Observa que este error empieza con `WRONGTYPE`, no con `ERR`: la primera palabra de un error es su código, y los clientes la usan para distinguir errores.

- Las revisiones ocurren en este orden: aridad, después los argumentos propios del comando (por ejemplo, los enteros de `LRANGE`) y al final el tipo de la clave. Así, `LRANGE` sobre una cadena con índices `a b` devuelve `value is not an integer or out of range`, y con índices válidos devuelve `WRONGTYPE`.
- En un pipeline, un `WRONGTYPE` es una respuesta más en su posición; los comandos siguientes se ejecutan normalmente.

La prueba `failed-command-changes-nothing`:

```text
A> RPUSH l a b
A< :2\r\n
A> GET l
A< -WRONGTYPE Operation against a key holding the wrong kind of value\r\n
A> LRANGE l 0 -1
A< *2\r\n$1\r\na\r\n$1\r\nb\r\n
A> SET s v
A< +OK\r\n
A> RPUSH s x
A< -WRONGTYPE Operation against a key holding the wrong kind of value\r\n
A> GET s
A< $1\r\nv\r\n
A> DBSIZE
A< :2\r\n
```

Y `set-nx-and-xx-see-lists`: una lista cuenta como clave existente para `NX` y `XX`, y `SET … XX` la convierte en cadena:

```text
A> RPUSH l a
A< :1\r\n
A> SET l v NX
A< $-1\r\n
A> TYPE l
A< +list\r\n
A> SET l v XX
A< +OK\r\n
A> TYPE l
A< +string\r\n
```

### Cómo implementarlo

- Escribe una función de búsqueda que devuelva la entrada (o «ausente») y, aparte, una revisión «esta entrada debe ser una lista» que devuelva la respuesta `WRONGTYPE`. Llamarlas en cada manejador mantiene el error en un solo lugar.
- Valida antes de modificar: en `RPUSH`, revisa el tipo antes de crear o agregar algo.
- En la etapa anterior una lista vaciada se borraba, así que ahora `TYPE` informa `none` para ella y un `SET` posterior crea una cadena sin rastro de la lista.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: SET s v
A: RPUSH l a
A: TYPE s
A: TYPE l
A: LLEN s
A: GET l
A: LRANGE s a b
EOF
```

### Depuración

- El mensaje difiere en una palabra: cópialo exacto, incluido `Operation against a key holding the wrong kind of value`, y el prefijo `-WRONGTYPE` sin `ERR`.
- `failed-command-changes-nothing` muestra `DBSIZE` 3 o un `GET s` distinto: un `RPUSH` fallido creó una lista o modificó la cadena antes de revisar el tipo.
- `set-replaces-a-list` responde `WRONGTYPE` a `SET`: `SET` trabaja con claves de cualquier tipo.
- `lrange-checks-indexes-before-type` devuelve primero `WRONGTYPE`: interpreta los índices antes de buscar la clave.
- `type-reports-each-kind` devuelve `$6\r\nstring\r\n`: `TYPE` usa un simple string (`+string`), no un bulk string.

### Criterios de aceptación

- `type-reports-each-kind`: `TYPE` informa `string`, `list` y `none`.
- `get-on-list-is-wrongtype`: `GET` sobre una lista falla con `WRONGTYPE`.
- `list-commands-on-string-are-wrongtype`: `LPUSH`, `RPUSH`, `LPOP`, `RPOP`, `LLEN` y `LRANGE` sobre una cadena fallan con `WRONGTYPE`.
- `failed-command-changes-nothing`: después de un `WRONGTYPE`, la lista y la cadena conservan sus valores y `DBSIZE` no cambia.
- `set-replaces-a-list`: `SET` sobre una lista la reemplaza por una cadena.
- `set-nx-and-xx-see-lists`: `NX` y `XX` consideran existente una clave de tipo lista.
- `emptied-list-has-no-type`: una lista vaciada informa `none` y puede volverse cadena.
- `lrange-checks-indexes-before-type`: `LRANGE` sobre una cadena informa los índices inválidos antes que `WRONGTYPE`.
- `type-arity`: `TYPE` con cero o dos claves devuelve el error de aridad.
- `wrongtype-in-pipeline`: un `WRONGTYPE` dentro de un pipeline conserva el orden de las respuestas.
- `del-and-exists-across-types`: `EXISTS` y `DEL` cuentan cadenas y listas juntas.
