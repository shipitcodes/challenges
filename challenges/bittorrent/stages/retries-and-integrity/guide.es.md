## Cuando un par miente, se va o se detiene

Tu cliente descarga de varios pares en paralelo, pero todavía confía en todos.
En un enjambre real algunos pares envían datos corruptos, se desconectan a la
mitad o simplemente dejan de responder. El SHA-1 de cada pieza te dice cuándo
los datos están mal; en esta etapa `bt download` descarta al par responsable y
reparte su trabajo pendiente entre los demás, para que el archivo llegue
completo y verificado de todos modos.

## Contrato

`bt download` conserva el plan y los trabajadores en paralelo de la etapa
anterior. Un par **falla** mientras descarga una pieza cuando:

- el SHA-1 de la pieza no coincide (el par mintió);
- la conexión se cierra, o un bloque tiene una longitud incorrecta o hay
  cualquier otro error de protocolo;
- estás esperando algo de ese par (el unchoke o bloques que pediste) y pasan
  **5 segundos** sin un solo byte.

Cuando un par falla:

1. Cierra su conexión y no vuelvas a usarlo en esta descarga.
2. Toma sus **piezas pendientes**, la que estaba en curso y todas las que
   seguían en su cola, y ordénalas por índice. Los bytes que ya recibiste de la
   pieza en curso se descartan.
3. Reasigna cada una, en ese orden, con la misma regla del plan: entre los
   pares que no han fallado y tienen la pieza, el que tenga menos piezas
   asignadas hasta ese momento, con empates resueltos por el orden del tracker.
   El conteo incluye todas las piezas que se le han asignado a un par, incluidas
   las terminadas y las reasignadas. Agrega la pieza al final de la cola de ese
   par.
4. Si ningún par restante tiene alguna de esas piezas, la descarga falla de
   inmediato: imprime `error: ...`, termina con código 1 y no crees `SALIDA`.

Un par con la cola vacía está **ocioso**, no esperando algo: no debe caducar
mientras espera trabajo reasignado o el final de la descarga.

```mermaid
---
title: Un par falla mientras descarga
---
flowchart LR
  fail[la pieza falla: SHA-1 incorrecto, cierre, 5 s sin datos] --> drop[cerrar el par y no reutilizarlo]
  drop --> pending[pieza en curso y en cola, por índice]
  pending --> pick{¿la tiene algún par restante?}
  pick -->|sí| append[menos asignadas, empate por orden del tracker: al final de su cola]
  pick -->|no| abort[falla: error, código 1, sin SALIDA]
```

Con dos pares que tienen todo, `a` recibe las piezas 0, 2 y 4, y `b`, 1, 3 y 5.
Si `a` envía corrupta la pieza 0, las piezas 0, 2 y 4 pasan a `b`, cuya cola
queda 1, 3, 5, 0, 2, 4. El resultado no depende de la velocidad de cada par:
las piezas reasignadas siempre van al final de una cola.

## Ejemplo

El par `a` miente con la pieza 0 (envía la cantidad correcta de bytes, pero de
un desplazamiento equivocado). Sus piezas 0 y 2 pasan a `b`, que entrega la 1,
luego la 0 y luego la 2:

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-liar00000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 11 16384
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-honest000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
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

En stderr tu cliente puede imprimir los diagnósticos que quieras (por ejemplo,
qué par falló y por qué); las pruebas solo revisan stdout, el código de salida
y el informe.

## Cómo implementarlo

- Haz que "descargar y verificar una pieza" devuelva un error en lugar de
  terminar el programa, para que el trabajador pueda reportar el fallo al
  estado compartido.
- Haz toda la reasignación con el mismo candado que protege las colas y los
  conteos, y después despierta a los trabajadores ociosos.
- Aplica el límite de 5 segundos a cada lectura mientras esperas una
  respuesta; no leas de las conexiones ociosas.
- Decide el final de la descarga en un solo lugar: o todas las piezas están
  verificadas, o alguna pieza se quedó sin pares.

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-liar00000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 11 16384
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-honest000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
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

- `tcp a: extra bytes after the script` después de una pieza corrupta: seguiste
  pidiéndole al par que falló o reintentaste la pieza con el mismo par.
- `tcp b: line N: expected ... 00000002 ..., received ... 00000000 ...`: las
  piezas reasignadas no se agregaron al final de la cola, o no en orden de
  índice.
- Una prueba tarda varios segundos y luego falla un par sano: una conexión
  ociosa alcanzó tu límite de 5 segundos.
- `out.bin: first difference at byte 0`: la pieza corrupta llegó al archivo;
  verifica antes de guardar.
- La prueba de fallo se queda esperando: cuando una pieza se queda sin pares,
  despierta a los trabajadores y termina la descarga.

## Criterios de aceptación

- Una pieza corrupta se descarga otra vez de otro par y el archivo es idéntico.
- Se reasigna el trabajo de un par que se desconecta a mitad de una pieza.
- Las piezas reasignadas se reparten entre los pares restantes según el menor
  número de asignadas y el orden del tracker.
- Un par callado durante 5 segundos se descarta y su trabajo se reasigna.
- Nunca se vuelve a usar un par que ya falló, incluso después de un segundo
  fallo.
- Si ningún otro par tiene la pieza corrupta, el comando falla sin `SALIDA`.
