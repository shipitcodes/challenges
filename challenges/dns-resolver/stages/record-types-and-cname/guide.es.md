## Más que direcciones

Tu resolvedor ya recorre la jerarquía para registros `A`. Ahora maneja los demás
tipos que promete el proyecto (AAAA, CNAME, MX, NS y TXT) y sigue **alias**: un
CNAME dice que un nombre es alias de otro, y el resolvedor debe seguir buscando
bajo el nombre canónico.

No hay comandos nuevos: `decode` aprende cuatro formatos de RDATA y `resolve`
acepta cualquiera de los seis tipos y sigue los CNAME.

## Cuatro formatos de RDATA nuevos

A partir de esta etapa, `decode` y `resolve` imprimen estos tipos así (hasta ahora
eran genéricos):

- **AAAA** (28): exactamente 16 bytes, una dirección IPv6
  ([RFC 3596](https://www.rfc-editor.org/rfc/rfc3596#section-2.2 "El RDATA de AAAA es una dirección IPv6 de 128 bits")),
  en el texto canónico del
  [RFC 5952](https://www.rfc-editor.org/rfc/rfc5952#section-4 "Texto canónico de IPv6: minúsculas, sin ceros a la izquierda y la racha más larga de grupos en cero se vuelve ::"):
  ocho grupos de 16 bits en hexadecimal en minúsculas, sin ceros a la izquierda,
  separados por `:`; la racha más larga de **dos o más** grupos en cero se vuelve
  `::` (si hay empate, la primera); un solo grupo en cero se queda como `0`.
- **CNAME** (5): un nombre, el destino del alias. Debe llenar exactamente
  RDLENGTH.
- **MX** (15): una preferencia de 16 bits y un nombre, el servidor de correo,
  separados por un espacio: `10 mx1.example.com.`. Al menos 3 bytes, y el nombre
  debe llenar el resto.
- **TXT** (16): una o más _character-strings_, cada una un byte de longitud y esa
  cantidad de bytes. Cada una se imprime entre comillas dobles, separadas por un
  espacio. Dentro, `"` y `\` llevan una `\` delante; los bytes de 0x20 a 0x7E
  (espacio incluido) se imprimen tal cual; cualquier otro byte se imprime como `\`
  más tres dígitos decimales. Una cadena vacía es `""`. Las cadenas deben llenar
  exactamente RDLENGTH y debe haber al menos una.

Los nombres dentro de CNAME y MX pueden venir comprimidos, igual que los de NS.

```text
v6.example.com. 300 IN AAAA 2001:db8::1
v6.example.com. 300 IN AAAA 2001:db8:0:1:1:1:1:1
v6.example.com. 300 IN AAAA 2001:db8::1:0:0:1
v6.example.com. 300 IN AAAA ::
example.com. 3600 IN MX 20 mx2.backup.example.net.
example.com. 300 IN TXT "part one" "part two"
example.com. 300 IN TXT "say \"hi\" \\ bye"
example.com. 300 IN TXT "caf\195\169\007" ""
www.example.com. 3600 IN CNAME web.example.com.
```

Si prefieres, imprime AAAA con el
[tipo IPv6](ref:ipv6-text "El tipo de dirección IPv6 de tu lenguaje imprime la forma del RFC 5952")
de tu biblioteca estándar: en Go, Rust y Python sigue estas reglas para todas las
direcciones de las pruebas, ninguna de las cuales es una IPv4 mapeada (como
`::ffff:192.0.2.1`). Escribirlo tú también es un buen ejercicio.

Errores nuevos: un AAAA cuyo RDATA no mide 16 bytes, un MX demasiado corto para
contener un nombre y una cadena TXT más larga que lo que queda del RDATA.

## Alias

```text
www.example.com.  CNAME  web.example.com.
web.example.com.  A      203.0.113.80
```

Pedir `www.example.com A` significa "dame los registros A de lo que sea que
represente `www.example.com`". Reglas
([RFC 1034 §3.6.2](https://www.rfc-editor.org/rfc/rfc1034#section-3.6.2 "Un CNAME vuelve alias a un nombre; el resolvedor reinicia la consulta bajo el nombre canónico")):

- En el paso 3 del algoritmo, si no hay registros del tipo pedido para el nombre
  actual pero hay un CNAME con ese dueño, agrega el CNAME al resultado, cambia el
  nombre actual por su destino y **vuelve a buscar en la misma sección answer**.
  Es común que un servidor mande toda la cadena en una sola respuesta.
- Si la cadena termina en esa respuesta sin registros del tipo:
  - con RCODE NXDOMAIN, el destino no existe: el resultado es `NXDOMAIN`, y de
    todos modos imprimes los CNAME que juntaste;
  - si no, **empieza de nuevo desde la raíz** con el nombre nuevo, casi siempre en
    otra zona.
- A lo más 8 CNAME por `resolve`; uno más y el resultado es `SERVFAIL` (así termina
  un ciclo). El límite de 30 consultas sigue aplicando a todo el `resolve`.
- Si el tipo pedido es `CNAME`, no lo sigas: el registro CNAME es la respuesta.
- Los registros que no forman parte de la cadena (otros dueños, otros tipos) se
  ignoran.

```mermaid
---
title: Clasificar una respuesta con alias
---
flowchart TD
  s[Respuesta que sirve para el nombre actual] --> f{¿Registros del tipo para ese nombre?}
  f -- sí --> done[NOERROR: la cadena más esos registros]
  f -- no --> c{¿CNAME para ese nombre?}
  c -- sí --> add[Agrega el CNAME y el nombre actual pasa a ser su destino]
  add --> f
  c -- no --> m{¿Seguiste algún CNAME en esta respuesta?}
  m -- "sí, y el RCODE es NXDOMAIN" --> nx[NXDOMAIN más la cadena]
  m -- "sí, NOERROR" --> root[Empieza de nuevo desde la raíz con el nombre nuevo]
  m -- no --> old[Igual que en la etapa 6: NXDOMAIN, referencia o NOERROR sin registros]
```

## Salida

Los registros se imprimen en el orden de la cadena, seguidos de los finales:

```text
root 198.41.0.4
resolve www.example.com A
```

```text
;; www.example.com. IN A: NOERROR
www.example.com. 3600 IN CNAME cdn.example.net.
cdn.example.net. 60 IN A 203.0.113.20
```

En ese escenario `ns1.example.com` solo responde con el CNAME; tu resolvedor
vuelve a la raíz, encuentra `example.net.` y le pregunta a `ns1.example.net` por
`cdn.example.net A`. Si ese nombre no existiera:

```text
;; old.example.com. IN A: NXDOMAIN
old.example.com. 3600 IN CNAME gone.example.net.
```

`SERVFAIL` sigue imprimiendo solo la línea de estado.

## Cómo abordarlo

1. En tu decodificador de RDATA, agrega los cuatro casos y guarda el destino ya
   interpretado de cada CNAME, como hiciste con NS.
2. Convierte el paso 3 de tu resolvedor en un pequeño ciclo sobre el nombre
   actual.
3. Cuando haga falta reiniciar, regresa al inicio de tu ciclo con la lista raíz y
   el nombre nuevo, conservando los registros que ya juntaste, el contador de CNAME
   y el de consultas.
4. Comprueba que `example.com NS` siga funcionando: el servidor de `com.` responde
   con una referencia (NS en authority) y el autoritativo con los registros NS en
   la sección answer.

## Depuración

- `2001:db8:0:0:1::1` en lugar de `2001:db8::1:0:0:1`: si hay empate, gana la
  primera racha.
- `2001:db8::1:1:1:1:1` para `2001:db8:0:1:1:1:1:1`: un solo grupo en cero no se
  comprime.
- La prueba entre zonas termina en `NOERROR` solo con el CNAME: tienes que empezar
  de nuevo desde la raíz con el destino.
- La prueba del ciclo de CNAME se cuelga o rebasa el tiempo: cuenta los CNAME y
  detente en 8.
- `resolve www.example.com CNAME` imprime los A del destino: no sigas el alias
  cuando el tipo es CNAME.
- Aparece una dirección señuelo en la salida: tomaste registros que no están en la
  cadena.

## Criterios de aceptación

- Direcciones AAAA en el texto canónico del RFC 5952.
- Registros MX con preferencia y un intercambiador comprimido.
- Las cadenas TXT van entre comillas y con escapes.
- Un registro CNAME imprime su destino comprimido.
- Se rechaza un registro AAAA cuyo RDATA no mide 16 bytes.
- Se rechaza una cadena TXT más larga que el RDATA.
- Se rechaza un registro MX demasiado corto para contener un nombre.
- Resuelve un registro AAAA.
- Resuelve registros MX.
- Resuelve un registro TXT.
- Una búsqueda NS sigue la referencia e imprime los NS autoritativos.
- Sigue un CNAME cuyo destino viene en la misma respuesta.
- Un CNAME hacia otra zona reinicia la búsqueda en la raíz.
- Sigue una cadena de dos saltos entre dos zonas.
- Un CNAME hacia un nombre inexistente imprime el alias y NXDOMAIN.
- Un ciclo de CNAME termina en SERVFAIL.
- Pedir CNAME devuelve el alias sin seguirlo.
- Se ignoran los registros fuera de la cadena o de otro tipo.
