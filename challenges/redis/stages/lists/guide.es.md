## Listas

Hasta ahora cada valor es una cadena. Redis también guarda **listas**: secuencias ordenadas de cadenas de bytes que puedes hacer crecer o encoger por cualquiera de sus extremos. Así construyen muchas aplicaciones sus colas de trabajos: los productores hacen `RPUSH` y los workers hacen `LPOP`. En esta etapa tus entradas ganan un segundo tipo.

### Modelo mental: una cola doble por clave

Una clave de tipo lista guarda una secuencia que puedes alargar o acortar de forma eficiente por ambos extremos. Cada entrada de tu diccionario necesita ahora una etiqueta de tipo (cadena o lista) junto a su valor. Dos reglas dan a las listas su forma en Redis:

- Una lista se crea con el primer push; no existe un comando para «crear una lista vacía».
- Una lista que pierde su último elemento **deja de existir**: la clave desaparece, `EXISTS` devuelve 0 y `DBSIZE` no la cuenta.

### El contrato

- [RPUSH](https://redis.io/docs/latest/commands/rpush/ "Agrega valores al final de una lista") `clave valor [valor ...]` agrega los valores al final, en orden, y responde la nueva longitud de la lista.
- [LPUSH](https://redis.io/docs/latest/commands/lpush/ "Inserta valores al inicio de una lista") `clave valor [valor ...]` inserta cada valor al inicio, uno tras otro, así que `LPUSH l a b c` deja `c b a`.
- [LPOP](https://redis.io/docs/latest/commands/lpop/ "Quita y devuelve el primer elemento") `clave` y [RPOP](https://redis.io/docs/latest/commands/rpop/ "Quita y devuelve el último elemento") `clave` quitan y devuelven el primer o el último elemento como bulk string; sobre una clave ausente devuelven `$-1\r\n`.
- [LLEN](https://redis.io/docs/latest/commands/llen/ "Devuelve la longitud de una lista") `clave` devuelve la longitud; una clave ausente tiene longitud `:0`.
- [LRANGE](https://redis.io/docs/latest/commands/lrange/ "Devuelve un rango de elementos") `clave inicio fin` devuelve los elementos de `inicio` a `fin`, **ambos incluidos**, como arreglo de bulk strings. Una clave ausente devuelve `*0\r\n`.
- Aridad: `rpush` y `lpush` necesitan una clave y al menos un valor (-3); `lpop`, `rpop` y `llen` reciben una clave, y `lrange` recibe exactamente una clave y dos índices (4).

Redis 6.2 añadió una cantidad opcional a `LPOP` y `RPOP` (`LPOP clave 2`); no forma parte de este proyecto y no se evalúa.

### Índices de LRANGE

Los índices empiezan en 0; los negativos cuentan desde el final (`-1` es el último elemento, `-2` el anterior). Para una lista de longitud `n`, Redis calcula el rango así:

1. Si `inicio < 0`, súmale `n`. Si `fin < 0`, súmale `n`.
2. Si `inicio` sigue siendo negativo, usa 0.
3. Si `inicio > fin` o `inicio >= n`, el resultado es un arreglo vacío, `*0\r\n`.
4. Si `fin >= n`, usa `n - 1`.

La prueba `lrange-negative-and-clamped-indexes` sobre la lista `a b c d e`:

```text
A> LRANGE l -2 -1
A< *2\r\n$1\r\nd\r\n$1\r\ne\r\n
A> LRANGE l 0 -2
A< *4\r\n$1\r\na\r\n$1\r\nb\r\n$1\r\nc\r\n$1\r\nd\r\n
A> LRANGE l -100 1
A< *2\r\n$1\r\na\r\n$1\r\nb\r\n
A> LRANGE l -3 100
A< *3\r\n$1\r\nc\r\n$1\r\nd\r\n$1\r\ne\r\n
```

`inicio` y `fin` deben ser enteros escritos en decimal: `0`, o un `-` opcional seguido de dígitos. Cualquier otra cosa (`a`, `1.5`) recibe `-ERR value is not an integer or out of range\r\n`. Redis es estricto aquí: también rechaza `+1`, espacios y ceros a la izquierda como `01`; las pruebas solo usan valores claramente no numéricos. Reutilizarás este parser de enteros para los tiempos de expiración.

Una respuesta de arreglo es `*` + la cantidad de elementos + `\r\n`, seguida de cada elemento ya codificado. Con `empty-list-is-deleted` puedes ver cómo desaparece la lista:

```text
A> RPUSH l x
A< :1\r\n
A> LLEN l
A< :1\r\n
A> LPOP l
A< $1\r\nx\r\n
A> LLEN l
A< :0\r\n
A> EXISTS l
A< :0\r\n
A> DBSIZE
A< :0\r\n
A> RPOP l
A< $-1\r\n
```

### Cómo implementarlo

- Usa una estructura barata en ambos extremos: una cola doble (`collections.deque` en Python, `VecDeque` en Rust) o un slice que recortas por ambos lados en Go.
- Después de cada pop, revisa si la lista quedó vacía y, en ese caso, borra la clave.
- La siguiente etapa define qué pasa cuando un comando de listas encuentra una cadena (y al revés). Ten lista la etiqueta de tipo; por ahora ninguna prueba mezcla tipos.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
A: RPUSH jobs j1 j2 j3
B: LPOP jobs
A: LRANGE jobs 0 -1
A: LRANGE jobs -1 -2
A: LRANGE jobs x 1
EOF
```

### Depuración

- `lpush-prepends-each-value` devuelve `a b c`: insertaste el grupo completo al inicio en lugar de un valor a la vez.
- `lrange-negative-and-clamped-indexes` falla con `-100 1`: devuelves vacío cuando `inicio` sigue negativo después de sumar `n`, en lugar de usar 0.
- `lrange-empty-ranges` responde con un error o con `$-1`: un rango vacío es `*0\r\n`.
- `empty-list-is-deleted` muestra `:1` en `EXISTS` o `DBSIZE`: dejaste una lista vacía en el diccionario.
- `lrange-rejects-non-integer` acepta `1.5`: tu parser de enteros es demasiado permisivo (por ejemplo, trunca decimales).

### Criterios de aceptación

- `rpush-appends-and-returns-length`: `RPUSH` agrega al final y devuelve 1 y luego 3.
- `lpush-prepends-each-value`: `LPUSH l a b c` seguido de `LPUSH l z` deja `z c b a`.
- `lpop-and-rpop`: `LPOP` y `RPOP` quitan de cada extremo.
- `missing-list-reads`: sobre una clave ausente, `LPOP`/`RPOP` devuelven `$-1`, `LLEN` devuelve `:0` y `LRANGE` devuelve `*0`.
- `lrange-positive-indexes`: los rangos positivos incluyen ambos extremos.
- `lrange-negative-and-clamped-indexes`: los índices negativos cuentan desde el final y los valores fuera de rango se ajustan.
- `lrange-empty-ranges`: los rangos invertidos o fuera de la lista devuelven `*0`.
- `empty-list-is-deleted`: una lista que queda vacía deja de existir.
- `list-values-binary-safe`: cadenas vacías, espacios, `\r\n` y bytes UTF-8 se conservan como elementos.
- `lrange-rejects-non-integer`: los índices no enteros devuelven `value is not an integer or out of range`.
- `list-arity-errors`: cada comando de listas informa su error de aridad con su nombre en minúsculas.
- `list-as-queue-between-clients`: dos conexiones comparten una lista y sacan elementos en orden de llegada.
- `lists-with-del-and-dbsize`: las listas cuentan en `DBSIZE` y `DEL` las elimina.
