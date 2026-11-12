## De la cabecera a la consulta

Ya sabes codificar una cabecera. Una consulta agrega una **pregunta**: el nombre
por el que preguntas, el tipo de registro y la clase. En esta etapa armas
consultas completas y, por primera vez, las intercambias con un servidor por
UDP.

Tres comandos nuevos:

```text
query ID NOMBRE TIPO          imprime la consulta en hexadecimal
route IP HOST:PUERTO          indica dónde escucha el servidor con dirección IP
ask SERVIDOR ID NOMBRE TIPO   manda la consulta a SERVIDOR e imprime la respuesta
```

## Los nombres en el cable

Un nombre de dominio viaja como una secuencia de
[etiquetas](https://www.rfc-editor.org/rfc/rfc1035#section-3.1 "RFC 1035 §3.1: un nombre es una secuencia de etiquetas con su longitud al frente, terminada en la etiqueta raíz de longitud cero"):
un byte con la longitud de la etiqueta, luego sus bytes, y un byte `00` final,
que es la etiqueta vacía de la raíz. En el cable no hay puntos.

```text
www.example.com  ->  03 77 77 77  07 65 78 61 6d 70 6c 65  03 63 6f 6d  00
                     3  w  w  w   7  e  x  a  m  p  l  e   3  c  o  m   raíz
```

Reglas para `NOMBRE` en tus comandos:

- `.` solo es el nombre raíz y se codifica como un único `00`.
- Si no, etiquetas separadas por puntos, con un punto final opcional:
  `example.com` y `example.com.` producen los mismos bytes.
- Cada etiqueta tiene de 1 a 63 caracteres, solo letras, dígitos, `-` y `_`.
- Conserva las letras tal como vienen: `WWW.Example.COM` se manda con esas
  mayúsculas. DNS compara los nombres sin distinguir mayúsculas, pero los bytes
  son los tuyos.
- El nombre codificado, incluido el `00` final, mide a lo más 255 bytes
  ([límites de tamaño](https://www.rfc-editor.org/rfc/rfc1035#section-2.3.4 "RFC 1035 §2.3.4: etiquetas de hasta 63 bytes y nombres de hasta 255 bytes")).

Cualquier otra cosa (una etiqueta vacía como en `www..example.com`, una etiqueta
de 64 bytes, un `!`) es un error.

## La pregunta

Después del nombre van dos números de 16 bits en big-endian
([§4.1.2](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.2 "RFC 1035 §4.1.2: QNAME, QTYPE y QCLASS")):
QTYPE, el tipo de registro, y QCLASS, siempre `1` (IN, Internet).

```text
A 1    NS 2    CNAME 5    MX 15    TXT 16    AAAA 28
```

`TIPO` se escribe en mayúsculas y debe ser uno de estos seis; cualquier otro
(`SOA`, `a`, `ANY`) es un error.

## El comando `query`

`query ID NOMBRE TIPO` imprime el mensaje completo que mandará tu resolvedor:

- cabecera con ese ID, banderas `0000` y QDCOUNT 1, los demás contadores en 0;
- la pregunta.

Las banderas en cero son intencionales: tu resolvedor es **iterativo**, le
pregunta directamente a cada servidor y no pide recursión (RD=0).

```text
query 4660 www.example.com A
```

```text
12340000000100000000000003777777076578616d706c6503636f6d0000010001
```

Léelo como `1234` (ID) `0000` (banderas) `0001 0000 0000 0000` (contadores), el
nombre, `0001` (A) y `0001` (IN).

## UDP y los servidores falsos

DNS normalmente viaja por [UDP](https://www.rfc-editor.org/rfc/rfc768 "RFC 768: un datagrama viaja solo, sin conexión, sin orden y sin garantía de entrega"),
puerto 53: mandas un datagrama con la consulta y la respuesta llega como otro
datagrama, o nunca llega.

Las pruebas no tocan Internet. El arnés lee de la entrada de la prueba las líneas
que empiezan con `@` y levanta un servidor falso por cada `@server`, en
`127.0.0.1` con un puerto libre. Cada servidor responde según un guion:

```text
# server 198.51.100.10 (ns1.example.com)
@server 198.51.100.10
# www.example.com. A -> answer: www.example.com. A 203.0.113.80
@query 0000000100000000000003777777076578616d706c6503636f6d0000010001
@reply 00008400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
ask 198.51.100.10 4660 www.example.com A
```

- `@query` son los bytes que espera el servidor **a partir del tercero** (todo
  menos el ID). Si tu datagrama difiere en un solo byte, el servidor lo ignora y
  el arnés informa en stderr lo que recibió.
- `@reply` es la respuesta. El arnés copia tu ID en sus dos primeros bytes.
- Las líneas `#` describen cada respuesta del guion (en notación técnica, en
  inglés: `answer`, `referral`, `no reply`…); tu programa nunca las ve y de
  todos modos las ignora.

Antes de tu sesión, el arnés agrega una línea por servidor, así que tu programa
en realidad recibe:

```text
route 198.51.100.10 127.0.0.1:41873
ask 198.51.100.10 4660 www.example.com A
```

El puerto cambia en cada ejecución. `route IP HOST:PUERTO` no imprime nada: solo
registra que los datagramas para `IP` van a `HOST:PUERTO`. Sin ruta para una IP,
usa esa IP y el puerto 53, como en la red real. `IP`, `HOST` y `SERVIDOR` son
direcciones IPv4 en decimal con puntos; `PUERTO` va de 1 a 65535.

```mermaid
---
title: Un intercambio ask en las pruebas
---
sequenceDiagram
  participant H as Arnés
  participant P as Tu programa
  participant S as Servidor falso 198.51.100.10
  H->>P: líneas route y luego la línea ask
  P->>S: datagrama UDP con los bytes de la consulta
  S-->>P: datagrama UDP con la respuesta del guion y tu ID
  P->>H: bytes de la respuesta en hexadecimal por stdout
```

## El comando `ask`

`ask SERVIDOR ID NOMBRE TIPO` arma exactamente los mismos bytes que `query`, los
manda en un solo datagrama a `SERVIDOR` (por su ruta), espera la respuesta y la
imprime en hexadecimal en minúsculas, en una línea. Para el ejemplo anterior:

```text
12348400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
```

Si no llega respuesta **en 1 segundo** desde el envío, imprime un error y termina
con código 1. No reintentes. La etapa 3 hará que `ask` sea más exigente con el
datagrama que acepta; por ahora, el primero que llega es la respuesta.

## Cómo abordarlo

1. Escribe una función que codifique y valide un nombre, y otra que arme la
   consulta a partir del ID, el nombre y el tipo. `query` y `ask` las comparten.
2. Guarda las rutas en un mapa de IP a dirección.
3. Abre un [socket UDP](ref:udp-socket "Crea un socket UDP, manda un datagrama y recibe otro")
   (uno por sesión basta), manda con `sendto` y lee con
   [un tiempo límite](ref:read-timeout "Deja de esperar un datagrama al llegar a un plazo").
4. Reserva un búfer de recepción de 65535 bytes: un datagrama más grande que tu
   búfer se recorta.

Cuando termines puedes hablar con un servidor raíz real, sin arnés y sin ruta:
`ask 198.41.0.4 1 com NS` manda la consulta al puerto 53 de a.root-servers.net.

## Cómo probar localmente

Copia la entrada de una prueba a `escenario.txt` y ejecútala igual que Shipcode:

```sh
./.shipcode/harness ./.shipcode/app < escenario.txt              # Go y Rust
python3 harness/run.py python3 main.py < escenario.txt            # Python
DNS_HARNESS_TRACE=1 ./.shipcode/harness ./.shipcode/app < escenario.txt
```

Con `DNS_HARNESS_TRACE=1` ves en stderr cada datagrama que reciben los
servidores falsos.

## Depuración

- `harness: ... ignoró una consulta inesperada: <hex>`: los bytes que mandaste no
  coinciden con `@query`. Compáralos con la salida de tu `query`: casi siempre
  son las banderas (encendiste RD), un contador o las mayúsculas del nombre.
- `ask` agota el tiempo en todas las pruebas: mandaste a la IP del comando en
  lugar del puerto de la ruta, o no leíste la ruta antes de `ask`.
- Imprimes solo una parte de la respuesta: tu búfer de recepción es muy chico.
- `example.com.` y `example.com` dan bytes distintos: quita un solo punto final
  antes de dividir.
- El nombre raíz produce `0000…`: `.` es solo `00`, sin una etiqueta vacía
  antes.

## Criterios de aceptación

- Consulta completa para `www.example.com A`.
- Un punto final no cambia los bytes.
- El nombre raíz se codifica como un solo byte cero.
- Códigos QTYPE de A, NS, CNAME, MX, TXT y AAAA.
- Los bytes de las etiquetas conservan sus mayúsculas y minúsculas.
- Etiquetas con guion bajo, guion y dígitos.
- Una etiqueta de 63 bytes es válida; una de 64 se rechaza.
- Se rechaza una etiqueta vacía entre dos puntos.
- Se rechaza un nombre cuya codificación supera 255 bytes.
- Se rechaza un tipo fuera de la lista admitida.
- Se rechaza un nombre con un carácter distinto de letras, dígitos, `-` y `_`.
- `ask` envía la consulta por UDP e imprime los bytes de la respuesta.
- `ask` llega a la dirección que indica la ruta de ese servidor.
- Dos intercambios en la misma sesión.
- `ask` falla con un error si no llega respuesta en 1 segundo.
- `ask` rechaza una dirección IPv4 inválida.
