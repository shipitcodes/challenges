## Leer lo que regresa

Ya sabes armar una consulta y recibir bytes con `ask`. Ahora empiezas a leer esos
bytes. Esta etapa agrega dos cosas:

1. `decode HEX`, que imprime la cabecera de un mensaje como lo hace `dig`. Las
   siguientes etapas lo amplían al mensaje completo.
2. Un `ask` más estricto: solo acepta el datagrama que de verdad responde a tu
   consulta.

## El comando `decode`

`decode HEX` recibe un mensaje DNS completo en hexadecimal (mayúsculas o
minúsculas, una cantidad par de dígitos, al menos 12 bytes) e imprime dos líneas
de cabecera:

```text
decode 123481800000000000000000
```

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4660
;; flags: qr rd ra; QUERY: 0, ANSWER: 0, AUTHORITY: 0, ADDITIONAL: 0
```

El formato, exacto:

```text
;; ->>HEADER<<- opcode: <OPCODE>, status: <RCODE>, id: <ID>
;; flags:<banderas>; QUERY: <QDCOUNT>, ANSWER: <ANCOUNT>, AUTHORITY: <NSCOUNT>, ADDITIONAL: <ARCOUNT>
```

- `<ID>` y los contadores, en decimal.
- `<banderas>`: por cada bandera encendida, un espacio y su nombre, siempre en el
  orden `qr aa tc rd ra`. Sin banderas no queda nada entre `flags:` y `;`, como
  en `;; flags:; QUERY: 0, …`.
- Los tres bits Z (6, 5 y 4) nunca se imprimen, aunque estén encendidos.
- Nombres de OPCODE: 0 `QUERY`, 1 `IQUERY`, 2 `STATUS`, 4 `NOTIFY`, 5 `UPDATE`.
  Cualquier otro valor se imprime como `OPCODE<n>`, por ejemplo `OPCODE3`.
- Nombres de RCODE: 0 `NOERROR`, 1 `FORMERR`, 2 `SERVFAIL`, 3 `NXDOMAIN`,
  4 `NOTIMP`, 5 `REFUSED`, 6 `YXDOMAIN`, 7 `YXRRSET`, 8 `NXRRSET`, 9 `NOTAUTH`,
  10 `NOTZONE`. Del 11 al 15 se imprime `RCODE<n>`, por ejemplo `RCODE15`
  ([registro de IANA](https://www.iana.org/assignments/dns-parameters/dns-parameters.xhtml#dns-parameters-6 "Lista oficial de códigos de respuesta DNS")).

Son las mismas líneas que imprime `dig`, así que puedes comparar tu salida con
una herramienta real. Errores: una cantidad impar de dígitos, un carácter que no
es hexadecimal o menos de 12 bytes.

En esta etapa las pruebas decodifican mensajes con todos los contadores en cero,
que constan solo de la cabecera. La etapa 4 te enseña a leer las secciones que
siguen; no te preocupes por ellas todavía.

Extraer un campo es desplazar y enmascarar la palabra de banderas `f`:

```text
qr     = (f >> 15) & 1
opcode = (f >> 11) & 0xf
rcode  =  f        & 0xf
```

## No cualquier datagrama es tu respuesta

UDP no da garantías: antes de tu respuesta puede llegar un datagrama atrasado,
uno de alguien que intenta colarte una respuesta falsa o basura. Por eso un
resolvedor [revisa](https://www.rfc-editor.org/rfc/rfc5452#section-9.1 "RFC 5452: un resolvedor solo debe aceptar respuestas que coincidan con su consulta; comparar el ID es la primera defensa")
cada datagrama antes de creerle.

A partir de esta etapa, `ask` **ignora** un datagrama y sigue esperando cuando:

- mide menos de 12 bytes (ni siquiera tiene cabecera);
- su ID es distinto del que mandaste;
- tiene QR=0 (es una consulta, no una respuesta).

El límite de 1 segundo cuenta desde que mandaste, no desde el último datagrama
ignorado. Si se agota sin un datagrama válido, `ask` falla igual que cuando no
llega nada.

En las pruebas, el servidor manda primero un datagrama malo y enseguida el bueno:

```text
# www.example.com. A -> datagram with ID 0xbeef (not the query's ID) | then answer: www.example.com. A 203.0.113.80
@query 0000000100000000000003777777076578616d706c6503636f6d0000010001
@reply-raw beef8400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
@reply 00008400000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
ask 198.51.100.10 4660 www.example.com A
```

`@reply-raw` se manda tal cual, sin copiar tu ID. Tu `ask` debe imprimir solo el
segundo datagrama, el que tiene ID `1234`.

## Cómo abordarlo

1. Escribe una función que convierta hexadecimal en bytes y
   [lo valide](ref:parse-hex "Convierte pares de dígitos hexadecimales en bytes y rechaza todo lo demás").
2. Lee los seis campos de la cabecera como números de 16 bits en big-endian.
3. Guarda las tablas de nombres en un solo lugar: la etapa 4 las reutiliza.
4. En `ask`, calcula el plazo una vez (momento del envío + 1 segundo) y, en un
   ciclo, recibe con el tiempo que queda; descarta lo que no pase las tres
   revisiones.

## Depuración

- `opcode: QUERY` en todos los mensajes: desplazaste 11 posiciones pero no
  enmascaraste, o enmascaraste antes de desplazar.
- `flags: qr rd ra ad cd` u otros nombres: solo se imprimen las cinco banderas de
  la lista; los bits 5 y 4 son parte de Z.
- `flags: ;` con un espacio: sin banderas, `;` va justo después de `flags:`.
- La prueba del ID equivocado imprime el datagrama `beef…`: aceptas el primer
  datagrama sin revisarlo.
- La prueba con solo datagramas inválidos tarda mucho más de un segundo:
  reinicias el plazo después de cada datagrama ignorado.

## Criterios de aceptación

- Respuesta con QR, RD y RA y estado NOERROR.
- Una consulta sin banderas imprime la lista vacía.
- Respuesta autoritativa NXDOMAIN.
- Nombres de los RCODE 1, 2, 4 y 5.
- RCODE 9 es NOTAUTH y RCODE 15 no tiene nombre.
- Nombres de OPCODE y el número para los que no tienen nombre.
- La bandera TC aparece en la lista de banderas.
- Los tres bits Z no se imprimen.
- Se acepta hexadecimal en mayúsculas.
- Se rechazan un paquete de menos de 12 bytes, una cantidad impar de dígitos
  hexadecimales y caracteres que no son hexadecimales.
- `ask` ignora un datagrama cuyo ID no coincide.
- `ask` ignora un datagrama con QR=0.
- `ask` ignora un datagrama de menos de 12 bytes.
- `ask` falla si solo llegan datagramas inválidos.
