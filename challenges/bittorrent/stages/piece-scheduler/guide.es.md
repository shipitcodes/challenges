## Muchos pares, un archivo

`bt download` ya reconstruye un archivo a partir de un par. Un enjambre suele
tener muchos pares, cada uno con algunas piezas, y descargar de todos a la vez
es lo que hace rápido a BitTorrent. En esta etapa `bt download` se conecta a
todos los pares que devuelve el tracker, reparte las piezas entre ellos con una
regla **determinista** y descarga de todos **en paralelo**.

Los clientes reales eligen piezas de forma dinámica (por ejemplo, primero la
más rara). Aquí el plan se fija de antemano, así los pares con guion pueden
revisar cada byte que envías y el resultado no depende de los tiempos.

## Contrato

`bt download ARCHIVO.torrent SALIDA` conserva lo de la etapa anterior y queda
así:

1. **Anuncio** una sola vez. La lista de pares conserva el orden del tracker
   sin duplicados (un par que aparece dos veces recibe una sola conexión). Más
   abajo a este orden se le llama _orden del tracker_.
2. **Conexión con todos los pares**, de preferencia al mismo tiempo:
   handshake, `interested` y espera de `unchoke`. Se **omite** el par que
   rechaza la conexión, responde un handshake incorrecto (otro info hash),
   envía un bitfield o un `have` inválidos, cierra o se queda callado 5
   segundos. Los demás quedan _listos_; lo que cada uno anunció antes de su
   `unchoke` es su disponibilidad. Si ningún par queda listo, falla.
3. **Plan**, cuando cada par está listo u omitido. Para cada pieza, en orden de
   índice: entre los pares listos que la tienen, elige el que tenga **menos
   piezas asignadas hasta ese momento**; si hay empate, el que aparece primero
   en el orden del tracker. Agrega la pieza a la cola de ese par. Si ningún par
   listo tiene una pieza, falla antes de enviar cualquier petición.
4. **Descarga en paralelo.** Cada par listo recorre su propia cola en orden,
   una pieza a la vez, con la ventana de bloques de `bt piece`. Todos los pares
   trabajan simultáneamente. Un par con la cola vacía sigue conectado sin
   enviar nada hasta que termina la descarga.
5. Cuando todas las piezas están verificadas, escribe `SALIDA`, cierra todas
   las conexiones e imprime la misma línea de resumen que antes.

Ejemplo del plan con seis piezas, donde el par `a` tiene las piezas 0 a 2, `b`
tiene de la 2 a la 5 y `c` tiene la 0 y la 5 (orden del tracker `a`, `b`, `c`):

| Pieza | Candidatos (asignadas hasta ahora) | Elegido |
| ----: | ---------------------------------- | ------- |
|     0 | a (0), c (0)                       | a       |
|     1 | a (1)                              | a       |
|     2 | a (2), b (0)                       | b       |
|     3 | b (1)                              | b       |
|     4 | b (2)                              | b       |
|     5 | b (3), c (0)                       | c       |

Colas: `a` → 0, 1; `b` → 2, 3, 4; `c` → 5. Con dos pares que tienen todo, las
piezas se alternan: `a` recibe 0, 2, 4… y `b`, 1, 3, 5…

```mermaid
---
title: Primero el plan, luego un trabajador por par
---
flowchart TB
  announce[anuncio] --> conn[conexión con todos los pares en paralelo]
  conn --> ready{¿unchoke?}
  ready -->|no| skip[omitir el par]
  ready -->|sí| plan[plan: menos asignadas, empate por orden del tracker]
  plan --> wa[trabajador a: cola de a]
  plan --> wb[trabajador b: cola de b]
  plan --> wc[trabajador c: cola de c]
  wa --> done[todas las piezas verificadas: escribir SALIDA]
  wb --> done
  wc --> done
```

## Paralelo quiere decir paralelo

Una prueba hace que dos pares se esperen entre sí: el par `a` responde su
primera petición solo después de que el par `b` recibió la suya, y viceversa
(`mark` y `wait` en el guion del enjambre). Un cliente que termina con `a`
antes de empezar con `b` se atora, llega al límite de 5 segundos y falla. Usa
un hilo, goroutine o tarea por par ([concurrencia](ref:threads "Ejecutar trabajo de forma concurrente"))
y protege el estado compartido (colas, conteos de asignación, piezas
terminadas) con un candado ([sincronización](ref:condition "Esperar una condición compartida entre hilos")).

## Ejemplo

El mismo archivo de 33000 bytes de antes, con dos pares que tienen todo: `a`
recibe las piezas 0 y 2, y `b` la pieza 1.

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-a0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-b0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
EOF
swarm start swarm.txt
i=0
while [ $i -lt 3000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi33000e4:name9:lines.txt12:piece lengthi16384e6:pieces60:\315\303}\203\217\270x\252\346\273\343\325R=u\013\346\245\3006\361\332J\332\277"\224\226\266\220<NFv\3077\270\006.\014S\275!\362\361\354\357\347&\326B\045V\330\350\273t\252 \241e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > t.torrent
bt download t.torrent out.bin
swarm stop
swarm cmp data.bin out.bin
```

stdout:

```text
downloaded 33000 bytes (pieces: 3)
http tracker: GET /announce
  compact=1
  downloaded=0
  info_hash=%05%96u%B8%9D%40%86%B1%D4%81%10%FFV%8F%97I%F4%0Bf%AB
  left=33000
  peer_id=-SC0001-shipcode0001
  port=6881
  uploaded=0
tcp a: script complete
tcp b: script complete
out.bin: identical (33000 bytes)
```

## Cómo implementarlo

- Separa las fases: conecta todos los pares y espera a que cada uno quede
  listo u omitido; calcula el plan con un ciclo simple; luego arranca los
  trabajadores.
- El plan solo depende de la disponibilidad y del orden del tracker, así que
  puedes imprimirlo en stderr mientras depuras y compararlo con el método de la
  tabla.
- El ciclo de un trabajador: toma la primera pieza de su cola, la descarga y la
  verifica, la guarda, la marca como terminada y repite; cuando su cola está
  vacía, espera a que termine toda la descarga. El hilo principal espera a que
  todas las piezas estén terminadas.
- Cierra todas las conexiones una sola vez, al final. Dejar abierto hasta la
  salida el socket de un par omitido no causa problemas, y dejar sin leer una
  conexión mientras esperas tampoco.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-a0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-b0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
EOF
swarm start swarm.txt
i=0
while [ $i -lt 3000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi33000e4:name9:lines.txt12:piece lengthi16384e6:pieces60:\315\303}\203\217\270x\252\346\273\343\325R=u\013\346\245\3006\361\332J\332\277"\224\226\266\220<NFv\3077\270\006.\014S\275!\362\361\354\357\347&\326B\045V\330\350\273t\252 \241e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > t.torrent
bt download t.torrent out.bin
swarm stop
swarm cmp data.bin out.bin
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- `tcp a: line N: timed out waiting for b-asked`: tu cliente no habla con los
  dos pares al mismo tiempo.
- Un par recibe la petición de una pieza que la tabla no le asignó: revisa el
  desempate (orden del tracker, no nombre ni puerto del par) y que el conteo
  incluya todas las asignaciones hechas hasta ese momento.
- `tcp a: unexpected connection`: te conectaste dos veces a un par repetido.
- `tcp c: extra bytes after the script` en un par sin piezas: nunca envíes
  `request` a un par que no anunció la pieza.
- Se queda esperando al final: un trabajador con la cola vacía nunca despierta
  cuando termina la descarga.

## Criterios de aceptación

- Las piezas se alternan entre dos pares que tienen todo.
- Cada pieza va a un par que la tiene, según el menor número de asignadas.
- Los empates se resuelven con el orden del tracker.
- Se atiende a varios pares al mismo tiempo.
- Se omite un par que rechaza la conexión.
- Se omite un par con otro info hash.
- Un par que aparece dos veces recibe una sola conexión.
- Un par sin piezas no recibe peticiones.
- Si ningún par tiene alguna pieza, el comando falla antes de pedir nada y sin
  `SALIDA`.
