## Después de la cabecera

`decode` ya imprime la cabecera. Ahora imprime el resto del mensaje: las
preguntas y las tres secciones de
[registros de recursos](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.3 "RFC 1035 §4.1.3: el formato común de todo registro de recursos")
(answer, authority y additional). Los contadores de la cabecera dicen cuántos de
cada uno siguen, uno tras otro y sin separadores.

```mermaid
---
title: Orden de un mensaje DNS
---
flowchart LR
  h[Cabecera, 12 bytes] --> q[QDCOUNT preguntas]
  q --> an[ANCOUNT registros de respuesta]
  an --> ns[NSCOUNT registros de autoridad]
  ns --> ar[ARCOUNT registros adicionales]
```

## Las piezas

Una pregunta es un nombre, QTYPE (2 bytes) y QCLASS (2 bytes), el mismo formato
que codificaste en la etapa 2. Un registro de recursos (RR) es:

```text
NAME      etiquetas, como en la pregunta
TYPE      2 bytes
CLASS     2 bytes
TTL       4 bytes, segundos que se puede conservar el registro, sin signo
RDLENGTH  2 bytes, longitud de RDATA
RDATA     RDLENGTH bytes, cuyo significado depende de TYPE
```

Todos los números van en big-endian. En esta etapa interpretas dos tipos:

- **A** (1): RDATA mide exactamente 4 bytes, una
  [dirección IPv4](https://www.rfc-editor.org/rfc/rfc1035#section-3.4.1 "RFC 1035 §3.4.1: el RDATA de A es una dirección de Internet de 32 bits")
  que se imprime como cuatro números decimales separados por puntos.
- **NS** (2): RDATA es un
  [nombre](https://www.rfc-editor.org/rfc/rfc1035#section-3.3.11 "RFC 1035 §3.3.11: el RDATA de NS es el nombre de un servidor autoritativo"),
  el servidor de nombres de la zona. El nombre debe ocupar exactamente RDLENGTH
  bytes.

Cualquier otro tipo se imprime en la forma genérica del
[RFC 3597](https://www.rfc-editor.org/rfc/rfc3597#section-5 "Forma de texto para tipos y clases desconocidos: TYPEn, CLASSn y # longitud hex"):
`\# <longitud> <rdata en hexadecimal en minúsculas>`, o solo `\# 0` si RDLENGTH es 0.
La etapa 7 les da a AAAA, CNAME, MX y TXT su propio formato; mientras tanto
también serían genéricos, y las pruebas de esta etapa y de la siguiente no los
incluyen.

## Salida completa de `decode`

Después de las dos líneas de cabecera, por cada sección cuyo contador no es cero:

```text
;; QUESTION SECTION:
;<nombre> <clase> <tipo>
;; ANSWER SECTION:
<nombre> <ttl> <clase> <tipo> <rdata>
;; AUTHORITY SECTION:
...
;; ADDITIONAL SECTION:
...
```

- Una línea por pregunta (con un `;` al inicio) o por registro, en el orden del
  paquete.
- Campos separados por exactamente un espacio.
- `<clase>` es `IN` para 1 y `CLASS<n>` en otro caso. `<tipo>` es `A` o `NS` (y
  los demás nombres de la etapa 2), o `TYPE<n>`.
- `<ttl>` es el campo de 32 bits como decimal sin signo, tal como llega:
  `4294967295` es válido.
- Una sección con contador en cero no imprime nada, ni siquiera su título. Un
  mensaje que solo trae cabecera sigue imprimiendo sus dos líneas.

Los nombres se imprimen como texto: etiquetas unidas por puntos, **siempre con
punto final**; el nombre raíz es `.`. Conserva las mayúsculas y minúsculas de los
bytes. Dentro de una etiqueta, los bytes `. \ " ( ) ; @ $` se imprimen con una `\`
delante, y cualquier byte fuera de 0x21–0x7E (espacio, caracteres de control, no
ASCII) como `\` más tres dígitos decimales: una etiqueta que contiene `a.b` se
imprime `a\.b`, y `my host` como `my\032host`
([formato de archivo maestro](https://www.rfc-editor.org/rfc/rfc1035#section-5.1 "RFC 1035 §5.1: la forma de texto de los nombres y los escapes \\X y \\DDD")).

Un ejemplo de las pruebas:

```text
decode 12348500000100010000000003777777076578616d706c6503636f6d000001000103777777076578616d706c6503636f6d00000100010000012c0004cb007150
```

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4660
;; flags: qr aa rd; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 0
;; QUESTION SECTION:
;www.example.com. IN A
;; ANSWER SECTION:
www.example.com. 300 IN A 203.0.113.80
```

El registro, byte por byte: el nombre, `0001` (A), `0001` (IN), `0000012c`
(TTL 300), `0004` (RDLENGTH) y `cb007150` (203.0.113.80). Una referencia
(referral) se ve así:

```text
;; AUTHORITY SECTION:
example.com. 172800 IN NS ns1.example.com.
example.com. 172800 IN NS ns2.example.com.
;; ADDITIONAL SECTION:
ns1.example.com. 172800 IN A 198.51.100.10
ns2.example.com. 172800 IN A 198.51.100.11
```

## Límites estrictos

Un decodificador que confía en los contadores lee más allá del final del
paquete. Antes de cada lectura, comprueba que los bytes existan. `decode` falla
con un error cuando:

- el paquete termina dentro de un nombre, una pregunta, los campos fijos de un
  registro o su RDATA (por ejemplo, cuando ANCOUNT promete dos registros y solo
  llega uno);
- un registro A tiene un RDLENGTH distinto de 4;
- el nombre de un registro NS no llena exactamente su RDLENGTH;
- sobran bytes después del último registro.

Ante un error no se imprime nada de ese mensaje, ni siquiera las líneas de
cabecera: primero decodifica el mensaje completo y luego imprime.

## Cómo abordarlo

1. Usa un offset que solo avanza y funciones que lean
   [números en big-endian](ref:read-be "Lee 2 o 4 bytes como entero sin signo en big-endian")
   después de revisar la longitud.
2. Escribe `read_name(paquete, offset)`, que devuelva el nombre impreso y el
   offset justo después del nombre. Lo usan el NAME de un registro y el RDATA de
   un NS. Los nombres de esta etapa no están comprimidos: un byte de longitud
   cuyos dos bits altos no son `00` todavía es un error para ti. La etapa 5 se
   encarga de eso.
3. Para el RDATA, toma exactamente RDLENGTH bytes e interprétalos según el tipo.
4. Guarda el mensaje decodificado en una estructura (cabecera, preguntas, tres
   listas de registros) en lugar de imprimir sobre la marcha: el resolvedor de la
   etapa 6 usa directamente esa estructura.

## Depuración

- `www.example.com 300 …` sin el punto final: todo nombre termina en `.`.
- `;. IN NS` sale como `; IN NS` o `;.. IN NS`: el nombre raíz es solo `.`.
- El TTL sale negativo: lo leíste como entero de 32 bits con signo.
- La prueba de bytes sobrantes pasa como éxito: compara el offset final con la
  longitud del paquete.
- La prueba del paquete truncado hace que tu programa truene: revisa antes de
  cada lectura; un índice fuera de rango no es una línea `error:`.

## Criterios de aceptación

- Respuesta con una pregunta y un registro A.
- Varios registros A conservan su orden.
- Referencia con registros NS en authority y glue en additional.
- El nombre raíz se imprime como un solo punto.
- Respuesta NXDOMAIN que solo trae la pregunta.
- Los tipos y clases desconocidos usan la forma genérica `TYPEn`, `CLASSn` y `\#`.
- El TTL es un número de 32 bits sin signo.
- Un punto o un espacio dentro de una etiqueta se escapan.
- Los nombres conservan las mayúsculas y minúsculas del paquete.
- Se rechaza un paquete que termina dentro de la pregunta.
- Se rechaza un paquete con menos registros de los que indica ANCOUNT.
- Se rechaza un RDLENGTH que rebasa el final del paquete.
- Se rechaza un registro A cuyo RDATA no mide 4 bytes.
- Se rechaza un registro NS cuyo nombre no llena RDLENGTH.
- Se rechazan bytes sobrantes después del último registro.
