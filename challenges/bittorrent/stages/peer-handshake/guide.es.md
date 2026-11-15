## Hablar con un par

Ya puedes pedirle pares a un tracker. Los pares hablan el **protocolo de
pares** directamente por TCP. Cada conexión empieza con un **handshake** fijo
de 68 bytes en cada sentido: dice "hablo BitTorrent, quiero este torrent y soy
este cliente". En esta etapa agregas `bt handshake ARCHIVO.torrent IP:PUERTO`.

## El handshake

| Bytes | Campo                  | Valor                                           |
| ----: | ---------------------- | ----------------------------------------------- |
|     1 | longitud del protocolo | 19 (0x13)                                       |
|    19 | protocolo              | `BitTorrent protocol`                           |
|     8 | reservados             | 8 bytes en cero (los tuyos); ignora los del par |
|    20 | info hash              | el info hash del torrent                        |
|    20 | peer id                | el tuyo: `-SC0001-shipcode0001`                 |

En total, 1 + 19 + 8 + 20 + 20 = 68 bytes, definidos en
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "Protocolo de pares: handshake y mensajes").
Los pares activan bits reservados para anunciar extensiones; tu cliente envía
ceros e ignora los bits del par.

```mermaid
---
title: Handshake
---
sequenceDiagram
  participant bt as bt handshake
  participant p as par
  bt->>p: conexión TCP
  bt->>p: 68 bytes: 19, BitTorrent protocol, reservados, info hash, peer id
  p-->>bt: 68 bytes con el mismo info hash y su propio peer id
  Note over bt: imprime el peer id en hexadecimal y cierra
```

## Contrato

`bt handshake ARCHIVO.torrent IP:PUERTO`:

1. Lee el torrent (como en `bt info`) y se conecta por TCP a `IP:PUERTO`.
2. Envía de inmediato su handshake de 68 bytes.
3. Lee **exactamente** 68 bytes. Los bytes pueden llegar en varios fragmentos;
   sigue leyendo hasta tenerlos todos. Lo que el par envíe después del
   handshake pertenece a los siguientes mensajes y no forma parte de él.
4. Comprueba que el primer byte sea 19, que los 19 siguientes sean
   `BitTorrent protocol` y que el info hash sea igual al tuyo.
5. Imprime `peer id: ` seguido de los 20 bytes del id del par en hexadecimal
   en minúscula y cierra la conexión.

Falla con `error:` y código 1 si la conexión es rechazada, si el par cierra
antes de 68 bytes, si el protocolo no coincide (distingue mayúsculas) o si el
info hash es distinto. Espera como máximo **5 segundos** la conexión y los
bytes del par; un par que se queda callado más tiempo falló. El peer id se
imprime en hexadecimal porque puede contener cualquier byte.

## Pares con guion

Una escucha `tcp` en el guion del enjambre es un par que sigue un guion de
bytes: `expect` lee exactamente esos bytes de tu cliente y los compara; `send`
escribe bytes; `sleep MS` hace una pausa (útil para partir un mensaje en
fragmentos); `close` cuelga. `BYTES` combina grupos hexadecimales y
`"texto ASCII"`. Cuando el guion termina, el par sigue conectado hasta que tu
cliente cierre. En el informe cada par imprime `script complete` o el primer
problema, con la línea del guion, los bytes esperados y los recibidos, por
ejemplo:

```text
tcp a: line 3: expected 13 426974... 0000000000000000 7b5e91..., received 13 426974... 0000000000000000 a1b2c3...
```

Una escucha `closed NOMBRE` reserva un puerto y lo cierra, así que conectarse a
ella se rechaza.

## Ejemplo

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
EOF
swarm start swarm.txt
bt handshake hello.torrent 127.0.0.1:$(swarm port a)
swarm stop
```

stdout:

```text
peer id: 2d5858303130302d6578616d706c653030303030
tcp a: script complete
```

`2d5858...` es el hexadecimal del peer id `-XX0100-example00000`.

## Cómo implementarlo

- Abre la conexión con un límite de tiempo ([conexión TCP](ref:tcp-connect "Abrir una conexión TCP con límite de tiempo")).
- Arma los 68 bytes en un búfer de bytes; el info hash son los 20 bytes, no su
  hexadecimal.
- Escribe una función que lea exactamente `n` bytes y repita hasta tenerlos o
  hasta que termine la conexión ([leer exactamente n bytes](ref:read-full "Leer una cantidad fija de bytes de un flujo")).
  La vas a usar para todos los mensajes a partir de ahora.
- Define un límite de lectura de 5 segundos ([límite de lectura](ref:read-timeout "Limitar cuánto puede esperar una lectura")).

## Prueba localmente

```sh
cat > /tmp/escenario.sh <<'SCENARIO'
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
EOF
swarm start swarm.txt
bt handshake hello.torrent 127.0.0.1:$(swarm port a)
swarm stop
SCENARIO
sh harness/run.sh < /tmp/escenario.sh
```

## Depuración

- El informe muestra una diferencia en tu handshake: compara los grupos uno por
  uno (longitud, protocolo, reservados, info hash, peer id).
- Funciona cuando la respuesta llega de golpe pero falla con fragmentos: un
  solo `read` devolvió menos de 68 bytes.
- El peer id sale mal cuando el par envía más mensajes después del handshake:
  leíste más de 68 bytes o descartaste el inicio del búfer.
- Se queda esperando hasta el límite de la prueba: esperas bytes sin límite de
  tiempo, o esperas la respuesta antes de enviar tu propio handshake.

## Criterios de aceptación

- Se intercambian los handshakes y se imprime el peer id en hexadecimal.
- Un peer id binario se imprime bien en hexadecimal.
- Una respuesta partida en fragmentos se lee completa.
- Se acepta un par con bits reservados activos.
- Se leen exactamente 68 bytes aunque lleguen más.
- Se rechaza un par de otro torrent.
- Se rechaza un identificador de protocolo distinto.
- Una respuesta incompleta hace fallar el comando.
- Una conexión rechazada hace fallar el comando, mientras que un par que
  escucha funciona.
