## Juntar las piezas

Ya sabes armar una consulta, mandarla, aceptar solo el datagrama correcto y
decodificar la respuesta, con nombres comprimidos incluidos. Ahora tu programa se
vuelve un resolvedor: dado un nombre, encuentra la respuesta por su cuenta
empezando por los servidores raíz, igual que lo hace un resolvedor recursivo para
tu computadora. Dos comandos nuevos:

```text
root IP               agrega una pista de servidor raíz (se intentan en orden)
resolve NOMBRE TIPO   resuelve NOMBRE e imprime el resultado
```

En esta etapa las pruebas resuelven registros `A`. La etapa 7 agrega los demás
tipos y los alias (CNAME).

## La jerarquía

Ningún servidor conoce todos los nombres. Los servidores raíz saben quién atiende
cada dominio de primer nivel (`com.`, `net.`, `org.`…); esos servidores saben quién
atiende cada dominio debajo de ellos, y los servidores del dominio tienen la
respuesta. Un servidor que no tiene la respuesta contesta con una **referencia**
(referral): registros NS en la sección authority con los servidores de una zona
más cercana al nombre y, casi siempre, sus direcciones en la sección additional,
llamadas **glue**
([RFC 1034 §5.3.3](https://www.rfc-editor.org/rfc/rfc1034#section-5.3.3 "El algoritmo del resolvedor: pregunta a los mejores servidores que conoces, sigue las referencias y detente en una respuesta o un error")).

```mermaid
---
title: Resolver www.example.com A
---
sequenceDiagram
  participant P as Tu resolvedor
  participant R as Raíz 198.41.0.4
  participant T as a.gtld-servers.net 192.0.2.30
  participant E as ns1.example.com 198.51.100.10
  P->>R: ¿www.example.com A?
  R-->>P: referencia a com. con glue 192.0.2.30
  P->>T: ¿www.example.com A?
  T-->>P: referencia a example.com. con glue 198.51.100.10
  P->>E: ¿www.example.com A?
  E-->>P: respuesta, www.example.com. A 203.0.113.80
```

Tu resolvedor siempre hace **la misma pregunta** (el nombre y el tipo que estás
resolviendo); lo que cambia es a quién se la hace.

## Salida

```text
root 198.41.0.4
resolve www.example.com A
```

```text
;; www.example.com. IN A: NOERROR
www.example.com. 300 IN A 203.0.113.80
```

- Primero una línea de estado: `;; <nombre> IN <TIPO>: <ESTADO>`. El nombre es el
  que recibiste, con un punto final agregado si no lo traía.
- Después, solo cuando hay respuesta, los registros, en el mismo formato que
  `decode` y en el orden en que llegaron, con su TTL tal como llegó.
- `<ESTADO>` es `NOERROR`, `NXDOMAIN` o `SERVFAIL`. Un nombre que existe pero no
  tiene registros de ese tipo imprime solo `;; mail.example.com. IN A: NOERROR`.

`resolve` con un nombre o tipo inválido es un error, igual que `query`. También lo
es `resolve` sin ninguna línea `root` antes.

## El algoritmo, exacto

Las pruebas te dejan contactar a los servidores en cualquier orden siempre que el
resultado sea el que se describe aquí. Este orden es el más sencillo y es el que
suponen los escenarios.

**1. Enviar.** Cada consulta se arma como `query` (banderas 0, una pregunta) con
un ID nuevo; usa uno [aleatorio](ref:random-id "Obtén un número de 16 bits impredecible"),
la primera defensa contra respuestas falsificadas. Mándala a una dirección y
espera como en `ask`: hasta 1 segundo, ignorando datagramas inválidos. No
reintentes con el mismo servidor.

**2. ¿La respuesta sirve?** No sirve cuando no llega un datagrama válido dentro
del segundo, trae TC=1 (truncada; este resolvedor no usa TCP, mira el
[RFC 7766](https://www.rfc-editor.org/rfc/rfc7766 "Una respuesta UDP truncada normalmente se repite por TCP")),
su RCODE es distinto de NOERROR o NXDOMAIN (SERVFAIL, REFUSED…) o no se puede
decodificar. Entonces intenta con la siguiente dirección de la lista actual. Si
no queda ninguna, el resultado es `SERVFAIL`.

**3. Clasifica la respuesta que sirve**, para el nombre que estás resolviendo:

1. La sección answer tiene registros con ese dueño (sin distinguir mayúsculas) y
   del tipo pedido: esa es la respuesta, `NOERROR`.
2. El RCODE es NXDOMAIN: el nombre no existe, `NXDOMAIN`.
3. La sección authority tiene registros NS: es una referencia; ve al paso 4.
4. Si no, el nombre existe sin registros de ese tipo: `NOERROR` sin registros.

**4. Seguir una referencia.** Arma la nueva lista de direcciones: por cada
registro NS de authority, en orden, todos los registros A de additional cuyo dueño
es igual al destino de ese NS (sin distinguir mayúsculas), en orden. Ignora los
registros de additional que no pertenecen a un servidor de la lista. Si la lista
queda vacía (una delegación _sin glue_), busca la dirección del primer destino NS
con un `resolve` completo de su registro A desde la raíz; si no da ninguna
dirección, intenta con el siguiente destino. Si ningún destino da una dirección,
el resultado es `SERVFAIL`. Con la nueva lista, vuelve al paso 1.

**5. Límite.** Un `resolve` manda a lo más 30 consultas, contando las búsquedas de
direcciones del paso 4. Si llega al límite sin respuesta, el resultado es
`SERVFAIL`. Eso corta los ciclos entre servidores que se refieren entre sí.

La primera consulta va a las direcciones de `root`, en el orden en que se dieron.

## Sin glue

Cuando `example.org.` está delegado a `ns.example.net.` y la referencia no trae
dirección, tu resolvedor interrumpe la búsqueda, resuelve `ns.example.net A`
(raíz, `net.`, `example.net.`) y continúa con esa dirección:

```mermaid
---
title: Una delegación sin glue
---
flowchart TD
  a["www.example.org A: la raíz refiere a org."] --> b["org. refiere a ns.example.net, sin glue"]
  b --> c["resolve ns.example.net A desde la raíz"]
  c --> d["ns.example.net es 198.51.100.21"]
  d --> e["pregunta a 198.51.100.21: www.example.org A 203.0.113.90"]
```

## Leer los escenarios

Cada prueba declara los servidores y sus guiones. Las líneas `#` resumen cada
respuesta en notación técnica compacta, por ejemplo:

```text
# server 192.0.2.30 (a.gtld-servers.net)
# www.example.com. A -> referral: example.com. NS ns1.example.com., ns2.example.com.; glue ns1.example.com. 198.51.100.10, ns2.example.com. 198.51.100.11
# server 198.51.100.10 (ns1.example.com)
# www.example.com. A -> no reply
```

`no reply` significa que el servidor se queda callado: tu resolvedor tiene que
rendirse después de un segundo y pasar a la siguiente dirección. Algunos
escenarios incluyen un servidor señuelo: si tu resolvedor llega a él, recibe una
dirección equivocada y la prueba falla.

## Cómo abordarlo

1. Reutiliza tu estructura de `decode`: necesitas el RCODE, las banderas y las tres
   listas de registros con sus destinos NS y direcciones A ya interpretados.
2. Escribe `query_list(direcciones, nombre, tipo)`, que recorra la lista y devuelva
   la primera respuesta que sirve, o nada.
3. Escribe `resolve(nombre, tipo)` como un ciclo: empieza con las direcciones raíz,
   clasifica y, ante una referencia, reemplaza la lista. Para las delegaciones sin
   glue, llama a `resolve` de forma recursiva.
4. Comparte el contador de 30 consultas entre esas llamadas recursivas.
5. Compara nombres sin distinguir mayúsculas, pero imprímelos como llegaron.
6. Para el ID: Go y Python traen un generador aleatorio; la biblioteca estándar de
   Rust no, así que mezcla los nanosegundos del reloj o calcula el hash de un valor
   con `RandomState`. Cualquier valor de 16 bits impredecible basta aquí.

Cuando funcione, prueba la red real:
`printf 'root 198.41.0.4\nresolve example.com A\n' | <tu programa>`. Algunas
respuestas reales llegan truncadas o traen glue solo IPv6; eso queda fuera de este
proyecto.

## Cómo probar localmente

```sh
./.shipcode/harness ./.shipcode/app < escenario.txt              # Go y Rust
python3 harness/run.py python3 main.py < escenario.txt            # Python
DNS_HARNESS_TRACE=1 ./.shipcode/harness ./.shipcode/app < escenario.txt
```

La traza muestra a qué servidores llegaste y en qué orden.

## Depuración

- Todo termina en `SERVFAIL` y la traza solo muestra la raíz: sigues preguntándole
  a la raíz después de la referencia; reemplaza la lista con las direcciones del
  glue.
- `harness: … ignoró una consulta inesperada`: cambiaste la pregunta en el camino
  (preguntaste por `example.com` en lugar del nombre completo) o mandaste RD=1.
- La prueba del servidor callado falla por tiempo: esperas más de un segundo o
  reintentas con el mismo servidor.
- La prueba del señuelo imprime `203.0.113.66`: tomaste el primer A de additional
  sin revisar que pertenezca a un destino NS, o aceptaste la referencia
  falsificada.
- La prueba del glue con `NS1.Example.COM.` termina en `SERVFAIL`: compara los
  nombres sin distinguir mayúsculas.
- La prueba del ciclo de referencias se cuelga: te falta el límite de 30 consultas
  o lo reinicias durante la búsqueda sin glue.

## Criterios de aceptación

- Raíz, TLD y servidor autoritativo, usando glue.
- Varias direcciones se imprimen en el orden recibido.
- Sin glue, primero resuelve la dirección del servidor de nombres.
- Un NXDOMAIN autoritativo termina la búsqueda.
- Un nombre sin registros del tipo es NOERROR sin registros.
- La raíz puede responder NXDOMAIN para un TLD que no existe.
- Un SERVFAIL de un servidor hace pasar al siguiente.
- Se salta un servidor que no responde en 1 segundo.
- Una respuesta truncada (TC) no se usa; se intenta el siguiente servidor.
- Si fallan todos los servidores de la zona, el resultado es SERVFAIL.
- Se ignora una referencia con el ID equivocado.
- Si la primera raíz rechaza la consulta, se usa la siguiente.
- El glue se empareja con los nombres NS sin distinguir mayúsculas; otras
  direcciones se ignoran.
- Un ciclo de referencias termina en SERVFAIL en lugar de seguir para siempre.
- Dos búsquedas en la misma sesión.
- `resolve` sin ninguna línea `root` es un error.
