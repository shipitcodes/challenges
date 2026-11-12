## Preguntar una sola vez

Tu resolvedor recorre la jerarquía para cualquier nombre y tipo, y sigue alias.
Pero cada `resolve` repite el recorrido completo, aunque hayas preguntado lo mismo
hace un momento. Los resolvedores reales guardan las respuestas mientras su
**TTL** lo permite: eso hace rápido al DNS y evita que los servidores raíz se
saturen. En esta etapa agregas esa caché.

## Un reloj simulado

Esperar 300 segundos reales en una prueba no es opción, y el tiempo real haría que
los resultados dependieran de qué tan rápida es la máquina. Por eso la sesión
lleva su propio reloj:

```text
now SEGUNDOS
```

- El reloj empieza en 0 cuando empieza la sesión.
- `now 100` lo mueve al segundo 100. No imprime nada.
- Puede quedarse igual o avanzar, nunca retroceder: `now 50` después de `now 100`
  es un error. El valor es un número entero de dígitos decimales (`-5` o `1.5` son
  errores).
- El tiempo real no cuenta: las esperas de un segundo a un servidor no mueven el
  reloj.

## Qué se guarda

Cada vez que `resolve` obtiene una respuesta de la red, guarda cada conjunto de
registros que usó, bajo su nombre dueño y su tipo
([un RRset](https://www.rfc-editor.org/rfc/rfc2181#section-5 "RFC 2181 §5: los registros con el mismo dueño, clase y tipo forman un conjunto que comparte un TTL")):

- los registros finales, bajo (nombre, tipo pedido);
- cada CNAME de la cadena, bajo (su dueño, CNAME).

Eso incluye los registros A que buscaste para un servidor de nombres sin glue. Las
referencias, el glue y las respuestas negativas (`NXDOMAIN`, `NOERROR` sin
registros) **no** se guardan, ni los resultados `SERVFAIL`: una búsqueda que no
encuentra nada en la caché siempre empieza en la raíz. Una respuesta nueva para el
mismo nombre y tipo reemplaza la entrada anterior. Compara los nombres sin
distinguir mayúsculas.

## Cuándo expira una entrada

Una entrada guardada en el segundo `t` con registros de TTL `ttl` expira en
`t + ttl`. Si los registros del conjunto traían TTL distintos, usa el menor.

- Se puede usar mientras `now < t + ttl`.
- **Justo en `t + ttl` ya expiró**: en ese instante debes volver a preguntar.
- Un registro con TTL 0 nunca se sirve desde la caché.

Cuando una respuesta sale de la caché, cada registro se imprime con su **TTL
restante**: `t + ttl - now`. Es lo mismo que muestra `dig` cuando le pregunta dos
veces a un resolvedor recursivo.

```text
root 198.41.0.4
resolve www.example.com A
now 100
resolve www.example.com A
```

```text
;; www.example.com. IN A: NOERROR
www.example.com. 300 IN A 203.0.113.80
;; www.example.com. IN A: NOERROR
www.example.com. 200 IN A 203.0.113.80
```

```chart
type: line
title: TTL impreso para www.example.com A, guardado en el segundo 0 con TTL 300
unit: segundos
now 0: 300
now 100: 200
now 299: 1
now 300: 300
now 350: 250
```

En el segundo 300 la entrada expira: tu resolvedor vuelve a preguntar, imprime la
respuesta nueva con su TTL completo y la guarda en el 300, así que en el 350
muestra 250.

## Seguir un alias por la caché

Revisa la caché cada vez que cambia el nombre actual, antes de ir a la red:

1. ¿Hay una entrada vigente para (nombre actual, tipo pedido)? Agrega sus
   registros con su TTL restante. Listo.
2. Si el tipo no es CNAME, ¿hay una entrada vigente para (nombre actual, CNAME)?
   Agrégala, pasa a su destino (cuenta para el límite de 8 CNAME) y vuelve al 1.
3. Si no, resuelve el nombre actual por la red, desde la raíz, como en las etapas
   6 y 7.

Así, un alias y su destino expiran por separado. Con
`www.example.com CNAME web.example.com` (TTL 3600) y `web.example.com A`
(TTL 60), en el segundo 60 el CNAME todavía sale de la caché (3540), pero el
registro A se vuelve a preguntar:

```text
;; www.example.com. IN A: NOERROR
www.example.com. 3540 IN CNAME web.example.com.
web.example.com. 60 IN A 203.0.113.81
```

La línea de estado no cambia: que la respuesta venga de la caché solo se nota en
los TTL.

## Cómo notan las pruebas una consulta nueva

En estos escenarios un servidor puede tener dos respuestas para la misma pregunta:

```text
# www.example.com. A [1st query] -> answer: www.example.com. A 203.0.113.80
# www.example.com. A [query 2 and later] -> answer: www.example.com. A 203.0.113.81
```

El arnés usa la primera respuesta para la primera consulta y la segunda de ahí en
adelante. Si tu resolvedor vuelve a preguntar cuando no debe, la salida muestra
`203.0.113.81` y un TTL completo; si no pregunta cuando debe, se quedan la
dirección vieja y un TTL vencido.

## Cómo abordarlo

1. Agrega el reloj al estado de tu sesión y el comando `now`.
2. Lleva un [mapa](ref:hash-map "Tabla asociativa de una clave a un valor") de
   (nombre en minúsculas, tipo) a (segundo de expiración, lista de registros).
3. Guarda en el mismo punto donde tu resolvedor acepta una respuesta o sigue un
   CNAME, y busca al inicio de cada vuelta por la cadena.
4. Imprime `expiración - now` como TTL de los registros en caché y el TTL recibido
   en los nuevos.

## Depuración

- En `now 300` imprimes `0` como TTL: en el límite la entrada ya expiró; compara
  con `<`, no con `<=`.
- La prueba de TTL 0 muestra la misma dirección dos veces: nunca sirvas desde la
  caché un registro con TTL 0, ni siquiera en el mismo segundo.
- La prueba del alias vuelve a preguntar por `www.example.com` en el segundo 60:
  busca el CNAME en la caché antes de ir a la red, y busca el destino por separado.
- La prueba de NXDOMAIN no muestra la dirección nueva: estás guardando respuestas
  negativas.
- Después de un error con `now`, a stdout le faltan líneas anteriores: imprime
  antes de salir.

## Criterios de aceptación

- Una respuesta en caché se reutiliza con su TTL restante.
- Justo en el instante de inserción + TTL la entrada ya expiró.
- Un segundo antes de expirar, la entrada se reutiliza con TTL 1.
- Un registro con TTL 0 nunca se sirve desde la caché.
- El alias y su destino expiran por separado.
- Un registro A en caché no responde una búsqueda AAAA.
- Una respuesta NXDOMAIN no se guarda en caché.
- Cada nombre en caché expira según su propio TTL.
- `now` no puede mover el reloj hacia atrás.
- `now` solo acepta un número entero de segundos, no negativo.
