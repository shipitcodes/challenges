## El proyecto en un minuto

Al terminar las ocho etapas, tu programa será un **resolvedor DNS iterativo**
de verdad: arma consultas byte a byte, las manda por UDP, decodifica las
respuestas, recorre el camino desde los servidores raíz hasta el servidor
autoritativo, sigue alias y guarda una caché que respeta el TTL de cada
registro. En el camino también funciona como un pequeño laboratorio de
paquetes, para que veas cada byte que produces y recibes.

El mismo programa sirve para todas las etapas. Lee una **sesión** por stdin, un
comando por línea, y escribe los resultados en stdout:

```text
header id=4660 rd qdcount=1
```

```text
123401000001000000000000
```

En esta etapa implementas `header`. Las siguientes agregan `query`, `route`,
`ask`, `decode`, `root`, `resolve` y `now`; cada comando que termines debe seguir
funcionando hasta el final, porque Shipcode vuelve a ejecutar las pruebas de las
etapas que ya aprobaste.

## Cómo funciona una sesión

Estas reglas valen para todas las etapas:

- Cada línea es un comando. Sus palabras van separadas por espacios o
  tabuladores.
- Las líneas vacías, las que solo tienen espacios y aquellas cuya primera
  palabra empieza con `#` se ignoran: no imprimen nada.
- Los resultados van a stdout, un resultado por línea y cada línea termina en
  salto de línea. Nada más puede llegar a stdout.
- Si una línea no es válida (comando desconocido, argumento faltante, valor
  fuera de rango), imprime `error: <motivo>` en stderr y termina con código **1**
  en ese momento. Las líneas que ya imprimiste se quedan en stdout; las
  siguientes no se ejecutan.
- Cuando se acaba la entrada, termina con código 0.
- Los números de los comandos se escriben solo con dígitos decimales: `4660`,
  nunca `0x1234`, `-1` ni `+3`.

El motivo después de `error:` lo decides tú; las pruebas solo revisan que stderr
contenga `error:`, el código de salida y el stdout exacto.

## Tu starter y cómo ejecutarlo

Abre el README de tu starter. Tu código vive en `main.go`, `src/main.rs` o
`main.py`. La carpeta `harness/` contiene el arnés de pruebas: **no lo
modifiques**. Cada prueba entrega su entrada al arnés, y el arnés se la pasa a
tu programa. A partir de la etapa 2 también levanta servidores DNS falsos; por
ahora solo reenvía las líneas.

Compila (Go y Rust) y prueba una línea:

```sh
# Go
go build -o .shipcode/app . && go build -o .shipcode/harness ./harness
printf 'header id=4660 rd qdcount=1\n' | ./.shipcode/harness ./.shipcode/app
# Rust
mkdir -p .shipcode && rustc --edition 2021 -o .shipcode/app src/main.rs && rustc --edition 2021 -o .shipcode/harness harness/main.rs
printf 'header id=4660 rd qdcount=1\n' | ./.shipcode/harness ./.shipcode/app
# Python
printf 'header id=4660 rd qdcount=1\n' | python3 harness/run.py python3 main.py
```

El starter sin terminar responde `error: implementa el comando header (etapa 1)`
y sale con código 1, así que todas las pruebas fallan a propósito. Luego ejecuta
`shipcode test`, y `shipcode submit` cuando todo pase.

Usa solo la biblioteca estándar de tu lenguaje. Las bibliotecas DNS y el
resolvedor del sistema operativo no se permiten: la idea es construirlos.

## La cabecera de 12 bytes

Todo mensaje DNS, pregunta o respuesta, empieza con una
[cabecera](https://www.rfc-editor.org/rfc/rfc1035#section-4.1.1 "RFC 1035 §4.1.1: formato de la cabecera DNS de 12 bytes")
fija de seis campos de 16 bits. Cada campo se guarda en
[orden de red](https://www.rfc-editor.org/rfc/rfc1035#section-2.3.2 "RFC 1035 §2.3.2: el byte más significativo viaja primero (big-endian)"):
primero el byte más significativo.

```text
offset  campo     significado
0-1     ID        identificador que copia la respuesta, para emparejarla
2-3     flags     QR, OPCODE, AA, TC, RD, RA, Z y RCODE empacados en 16 bits
4-5     QDCOUNT   número de preguntas
6-7     ANCOUNT   número de registros de respuesta
8-9     NSCOUNT   número de registros de autoridad
10-11   ARCOUNT   número de registros adicionales
```

La palabra de banderas, del bit 15 (el más significativo) al bit 0:

```text
bit   15   14 13 12 11   10   9    8    7    6 5 4   3 2 1 0
      QR   OPCODE        AA   TC   RD   RA   Z       RCODE
```

- **QR** vale 1 en una respuesta y 0 en una consulta.
- **OPCODE** 4 bits: el tipo de operación (0 es una consulta estándar).
- **AA** la respuesta viene de un servidor autoritativo.
- **TC** el mensaje se truncó.
- **RD** se desea recursión; **RA** hay recursión disponible.
- **Z** 3 bits reservados. Tu codificador siempre los deja en 0.
- **RCODE** 4 bits: el resultado (0 sin error, 3 el nombre no existe…).

Por ejemplo, `id=4660 rd qdcount=1` es el ID `0x1234`, banderas con solo el bit 8
encendido (`0x0100`), una pregunta y ceros en los demás contadores:

```text
12 34 | 01 00 | 00 01 | 00 00 | 00 00 | 00 00
```

## El comando `header`

```text
header [campo=valor | bandera]...
```

- Campos con valor: `id`, `qdcount`, `ancount`, `nscount`, `arcount` (de 0 a 65535) y `opcode`, `rcode` (de 0 a 15).
- Banderas sin valor: `qr`, `aa`, `tc`, `rd`, `ra`.
- Pueden venir en cualquier orden y cada una a lo más una vez. Un campo que no
  aparece vale 0.
- La salida son los 12 bytes como **24 dígitos hexadecimales en minúsculas**.

Más ejemplos, tomados de las pruebas:

```text
header id=65535 qr rd ra qdcount=1 ancount=2
header opcode=2
header id=7 qr aa rd ra rcode=3 qdcount=1
header qdcount=1 ancount=258 nscount=4096 arcount=65535
```

```text
ffff81800001000200000000
000010000000000000000000
000785830001000000000000
00000000000101021000ffff
```

Errores: una palabra desconocida (`header id=1 xx`), un valor demasiado grande
(`id=65536`, `opcode=16`) o uno que no son dígitos decimales (`id=0x10`,
`id=-1`). Un comando desconocido, como `frobnicate`, también es un error.

## Cómo abordarlo

1. Lee todo stdin, divídelo en líneas y sáltate las vacías y los comentarios.
2. Divide cada línea en palabras y decide qué hacer según la primera.
3. Para `header`, recorre las palabras: los pares `clave=valor` fijan un campo y
   las palabras sueltas encienden una bandera. Valida todo antes de imprimir.
4. Arma la palabra de banderas con desplazamientos y OR: `opcode << 11`, una
   bandera en el bit `n` es `1 << n` y `rcode` va en los 4 bits bajos.
5. Escribe los seis campos como números de 16 bits en big-endian
   ([empácalos](ref:be-bytes "Escribe un número de 16 bits como dos bytes, primero el más significativo"))
   e imprímelos en [hexadecimal](ref:hex-encode "Dos dígitos hexadecimales en minúsculas por byte").

Un valor `v` de 16 bits se convierte en los bytes `v >> 8` y `v & 0xff`, en ese
orden.

## Depuración

- `0100…` en lugar de `0001…` para `qdcount=1`: escribiste los bytes en
  little-endian.
- `rd` aparece como `0001` en las banderas: numeraste los bits desde la
  izquierda; RD es el bit 8 contando desde 0 en el extremo menos significativo.
- `opcode=15` invade el bit AA: limita el valor a 4 bits antes de desplazarlo y
  desplázalo 11 posiciones, no 12.
- Una prueba de error falla con el mensaje correcto pero `stdout` vacío: imprime
  los resultados de las líneas anteriores antes de salir (vacía el búfer de
  salida).
- Falla la prueba de comentarios: la línea `  ` (solo espacios) también se
  ignora.

## Criterios de aceptación

- Una cabecera de consulta estándar (`id`, `rd`, `qdcount`) se codifica bien.
- Una cabecera sin palabras son 24 ceros.
- Una respuesta con ID 65535, QR, RD, RA y dos respuestas.
- Cada bandera enciende exactamente su propio bit.
- OPCODE ocupa los bits 14 a 11.
- RCODE ocupa los cuatro bits bajos.
- Todas las banderas con OPCODE 15 y RCODE 15 no se enciman.
- Los cuatro contadores se escriben en orden, en big-endian.
- Las palabras pueden venir en cualquier orden.
- Las líneas vacías y los comentarios con `#` no producen salida.
- Se rechazan un ID mayor que 65535 y un OPCODE mayor que 15.
- Se rechazan una bandera o campo desconocido, un valor que no son dígitos
  decimales y un comando desconocido.
- Un error detiene la sesión, pero conserva la salida de las líneas anteriores.
