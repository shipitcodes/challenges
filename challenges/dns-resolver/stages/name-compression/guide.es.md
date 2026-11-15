## Por qué se comprimen los nombres

`decode` ya lee mensajes completos con nombres escritos por extenso. Los
servidores reales casi nunca los mandan así: los mismos nombres
(`www.example.com`, `example.com`, `ns1.example.com`) se repiten en la pregunta,
en los dueños de los registros y dentro del RDATA. Para ahorrar bytes, DNS
reemplaza un nombre repetido, o su terminación, por un **puntero** a un lugar
anterior del mensaje
([RFC 1035 §4.1.4](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.4 "Compresión de mensajes: un puntero de 2 bytes reemplaza un nombre o su sufijo")).

En esta etapa `decode` aprende a seguir punteros con seguridad. El formato de
salida no cambia: un mensaje comprimido se imprime exactamente igual que su
versión sin comprimir.

## Cómo funciona un puntero

Mira los dos bits altos de cada byte de longitud:

```text
00xxxxxx   una etiqueta normal de longitud 0-63 (0 es el fin del nombre)
11xxxxxx   un puntero: estos 6 bits y el byte siguiente forman un offset de 14 bits
01xxxxxx   reservado: error
10xxxxxx   reservado: error
```

El offset cuenta desde el primer byte del mensaje (el primer byte del ID es el
offset 0). El nombre continúa en ese offset y **el puntero termina el nombre**:
después de él no va un byte cero.

Una respuesta típica: el nombre de la pregunta empieza en el offset 12, justo
después de la cabecera, así que el dueño de la respuesta es solo `c00c`:

```text
decode 12348500000100010000000003777777076578616d706c6503636f6d0000010001c00c000100010000012c0004cb007150
```

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 4660
;; flags: qr aa rd; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 0
;; QUESTION SECTION:
;www.example.com. IN A
;; ANSWER SECTION:
www.example.com. 300 IN A 203.0.113.80
```

Un nombre puede empezar con etiquetas y terminar en un puntero, y un puntero puede
llevar a un nombre que termina en otro puntero. En una de las pruebas:

```mermaid
---
title: Una cadena de punteros
---
flowchart LR
  a["offset 75: c0 36"] --> b["offset 54: 04 smtp, c0 21"]
  b --> c["offset 33: 04 mail, c0 10"]
  c --> d["offset 16: 07 example 03 com 00"]
```

El nombre que se lee en el 75 es `smtp.mail.example.com.`. Los nombres dentro del
RDATA (el destino de un NS) se comprimen igual; RDLENGTH cuenta los bytes que
están físicamente en el registro, así que un puntero de 2 bytes cuenta 2.

## Dónde empieza el siguiente campo

`read_name` devuelve dos cosas: el nombre y el offset donde empieza el campo
siguiente. Con compresión, ese offset está **2 bytes después del primer
puntero** que encuentres, no después de los bytes que leíste al seguir los
saltos. Si lo tomas del final de la última etiqueta que seguiste, todo lo que va
después del primer nombre comprimido sale mal.

## Reglas para no meterte en problemas

Un paquete malicioso puede intentar atraparte en un ciclo (un puntero a sí mismo)
o hacerte armar un nombre interminable. Aplica estas reglas y todo nombre termina
en pocos pasos:

- Un puntero debe apuntar **estrictamente antes** de la posición donde empieza el
  propio puntero. Un puntero a su misma posición o hacia adelante es un error.
  Como todo salto va hacia atrás, no hay ciclo posible.
- Los bytes de longitud `01xxxxxx` y `10xxxxxx` son un error.
- Si el paquete termina después del primer byte de un puntero, es un error.
- El nombre expandido, contando cada etiqueta con su byte de longitud más el byte
  cero final, mide a lo más 255 bytes; si se pasa, es un error. Una cadena de
  cuatro etiquetas de 63 bytes (257 bytes) se rechaza aunque cada puntero sea
  válido.

Igual que en la etapa 4, ante un error no imprimes nada de ese mensaje.

## Cómo abordarlo

Amplía tu `read_name`:

1. Lleva una posición de lectura, aparte de la posición de "fin del nombre", que
   fijas solo la primera vez que encuentras un puntero.
2. Cuando encuentres `11xxxxxx`, revisa que exista el segundo byte, calcula el
   destino, comprueba que sea menor que la posición actual y salta ahí.
3. Suma la longitud expandida conforme agregas etiquetas y detente si pasa de 255.
4. Al llegar al byte cero, devuelve el nombre y el fin: el que fijaste en el
   primer puntero o la posición después de ese cero.

## Depuración

- `www.example.com.` sale como `.` o con basura: trataste `c0` como la longitud de
  una etiqueta de 192 bytes.
- El registro que sigue a un nombre comprimido se decodifica mal: devuelves el fin
  de la última etiqueta que seguiste en lugar de "primer puntero + 2".
- La prueba del puntero a sí mismo se queda colgada hasta el tiempo límite: te
  falta la regla de "solo hacia atrás".
- La prueba del nombre largo pasa como éxito: cuentas caracteres del texto unido
  en lugar de bytes del cable, o no cuentas los nombres alcanzados por punteros.
- Cambian las mayúsculas después de un puntero: copia los bytes del destino tal
  como están.

## Criterios de aceptación

- El dueño de la respuesta es un puntero al nombre de la pregunta.
- Los destinos NS y los dueños de glue reutilizan nombres anteriores.
- Respuesta de cebado de la raíz con nombres comprimidos dentro de RDATA.
- Un puntero puede llevar a un nombre que termina en otro puntero.
- Las etiquetas alcanzadas por un puntero conservan sus mayúsculas.
- Se rechaza un puntero que apunta a sí mismo.
- Se rechaza un puntero hacia adelante, que podría formar un ciclo.
- Se rechaza un paquete que termina a la mitad de un puntero.
- Se rechaza un byte de longitud con el prefijo reservado `01` o `10`.
- Se rechaza un nombre de más de 255 bytes armado con punteros.
