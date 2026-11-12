## De palabras a bytes

Ya tienes una sesión que responde `put`, `get` y `delete` con palabras simples. Ahora vuelve exacto el protocolo: valores con espacios, valores vacíos, bytes binarios y líneas mal formadas que responden un error **sin terminar la sesión**. Todas las etapas siguientes dependen de este intérprete, y a partir de ahora las pruebas envían bytes difíciles a propósito.

## La gramática de las líneas

La sesión lee stdin como una secuencia de bytes:

- Una línea son todos los bytes hasta el siguiente `\n` (el `\n` no forma parte de la línea). Si la entrada termina sin un `\n` final, los bytes restantes forman una última línea.
- Una **línea vacía** (cero bytes) se ignora: no produce respuesta.
- El **comando** son los bytes hasta el primer espacio, o la línea completa si no hay espacio. Los nombres de comando distinguen mayúsculas y deben empezar la línea: `PUT`, `Get` y ` get a` (con un espacio al inicio) son comandos desconocidos.
- Los separadores son **exactamente un espacio** (byte `0x20`). No se recortan espacios ni se tratan de forma especial los tabuladores o `\r`: esos bytes son parte de la clave o del valor.

Reglas de argumentos por comando (`␠` representa un espacio):

```text
put␠<clave>␠<valor>   clave: 1+ bytes, sin espacios. valor: todos los bytes
                      restantes, puede estar vacío y tener espacios.
get␠<clave>           exactamente una clave: 1+ bytes, sin espacios.
delete␠<clave>        exactamente una clave: 1+ bytes, sin espacios.
```

Así, `put greeting hello big  world` guarda el valor `hello big  world` (con sus dos espacios internos), y `put empty␠` (con un espacio final) guarda un **valor vacío**, que no es lo mismo que una clave ausente:

```sh
printf 'put empty \nget empty\nget other\n' | kv data
```

```text
ok
value
not_found
```

La segunda línea es `value` seguido de un espacio y cero bytes de valor.

## Errores dentro de la sesión

Un comando mal formado recibe una línea de respuesta y la sesión continúa con la siguiente línea. El comando no tiene efecto.

- `error unknown command`: el nombre de comando no es uno que el motor conozca.
- `error bad arguments`: un comando conocido con argumentos incorrectos. Ejemplos: `put a` (sin espacio después de la clave, así que no hay valor), `put` solo, `put  a b` (clave vacía), `get`, `get a b`, `get␠` (clave vacía), `delete`, `delete a b`.

```sh
kv data <<'EOF'
hello world
put a 1
get a
EOF
```

```text
error unknown command
ok
value 1
```

Las etapas siguientes agregan los comandos `memtable`, `tables`, `scan` y `stat`. Mientras no los implementes son simplemente comandos desconocidos; las pruebas nunca dependen de eso.

## Error fatal de uso

`kv` debe recibir **exactamente un** argumento: el directorio de datos. Si no, escribe `error: usage: kv <dir>` en stderr, no escribas nada en stdout y termina con código 1, sin leer comandos. Un escenario lo comprueba así:

```sh
kv </dev/null || echo "exit=$?"
kv data extra </dev/null || echo "exit=$?"
```

```text
exit=1
exit=1
```

## Bytes, no caracteres

Las claves y los valores son cadenas de bytes. El texto UTF-8 son solo bytes (`café` ocupa 5 bytes), y las pruebas también envían bytes como `\001` y `\377`, que no son UTF-8 válido. Un escenario los escribe con [escapes octales de printf](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/printf.html "printf convierte \\ddd en el byte con ese valor octal") y traduce la respuesta con `tr` para que la salida esperada siga siendo legible:

```sh
printf 'put k\001\377 v\011x\177y\nget k\001\377\n' | kv data | tr '\001\011\177\377' '1TDF'
```

```text
ok
value vTxDy
```

## Cómo implementarlo

- Divide la línea en el **primer** espacio para obtener el comando y conserva el resto como bytes crudos. [Dividir en el primer separador](ref:split-bytes "Encuentra la primera aparición de un byte y divide a su alrededor") es una sola llamada: `bytes.Cut` en Go, `iter().position(…)` y rangos en Rust.
- Para `put`, divide el resto en su primer espacio: clave antes, valor después (puede estar vacío). Para `get` y `delete`, el resto debe ser una clave no vacía y sin espacios.
- Evita funciones que colapsan espacios (`strings.Fields`, `split_whitespace`): pierden los espacios del valor y aceptan `put  a b`.
- Deja las respuestas de error en el ciclo de la sesión: el motor solo debería ver comandos válidos.

## Cómo probar en tu máquina

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
printf 'put empty \nget empty\nput a\nPUT a 1\n\nget a' | kv data
kv || echo "exit=$?"
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Pistas de depuración

- `value` sin el espacio final para un valor vacío: tu writer recorta espacios o tu intérprete trata el valor vacío como ausente.
- Se acepta `put a`: divides en «cualquier cantidad de espacios»; exige exactamente un separador.
- Falla la prueba de uso aunque imprimes un error: el mensaje debe ir a stderr, empezar con `error: usage` y stdout debe quedar vacío.
- Ves caracteres extraños con claves binarias: convertiste los bytes a un tipo de texto que reemplaza el UTF-8 inválido.

## Criterios de aceptación

- El valor es el resto de la línea, con sus espacios.
- Un valor vacío se guarda y no equivale a `not_found`.
- Un comando desconocido responde `error unknown command` y la sesión continúa.
- Los nombres de comando distinguen mayúsculas y empiezan la línea.
- `put` sin clave o sin valor responde `error bad arguments` y no cambia nada.
- `get` y `delete` reciben exactamente una clave no vacía.
- Las líneas vacías no producen respuesta.
- Una última línea sin salto de línea también se ejecuta.
- Los bytes UTF-8 se guardan tal cual.
- Bytes de control y bytes altos sobreviven a `put` y `get`.
- `kv` sin exactamente un directorio falla por stderr con código 1.
