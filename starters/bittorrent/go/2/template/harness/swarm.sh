#!/bin/sh
# Enjambre de prueba de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Levanta en 127.0.0.1 un tracker HTTP y pares TCP que siguen un guion de
# bytes, para que tu cliente hable con ellos por la red local. Los puertos son
# efímeros: pregúntalos con `swarm port NOMBRE`.
#
#   swarm start GUION    arranca las escuchas del guion y espera a que estén listas
#   swarm port NOMBRE    imprime el puerto de una escucha
#   swarm stop           detiene el enjambre e imprime su informe
#   swarm cmp ESPERADO OBTENIDO
#                        compara dos archivos e imprime una línea con el resultado
set -u
state=${SHIPCODE_SWARM_DIR:?el arnés no definió SHIPCODE_SWARM_DIR}
helper=${SHIPCODE_SWARM_HELPER:?el arnés no definió SHIPCODE_SWARM_HELPER}

fail() {
  printf 'error: swarm: %s\n' "$1" >&2
  exit 1
}

case ${1-} in
start)
  [ $# -eq 2 ] || fail "uso: swarm start GUION"
  [ -f "$2" ] || fail "no existe el guion $2"
  mkdir "$state" 2>/dev/null || fail "ya hay un enjambre en marcha; usa swarm stop"
  mkfifo "$state/fifo" || fail "no se pudo crear $state/fifo"
  # El subshell espera al ayudante y avisa por la misma FIFO cuando termina.
  (
    "$helper" serve "$2" "$state" >"$state/report" 2>"$state/stderr" </dev/null
    echo "exit $?" >"$state/fifo"
  ) >/dev/null 2>&1 </dev/null &
  IFS= read -r line <"$state/fifo" || line=
  if [ "$line" = ready ]; then
    exit 0
  fi
  cat "$state/stderr" >&2
  rm -rf "$state"
  fail "el enjambre no arrancó"
  ;;
port)
  [ $# -eq 2 ] || fail "uso: swarm port NOMBRE"
  [ -f "$state/port-$2" ] || fail "no hay una escucha llamada $2 (¿ejecutaste swarm start?)"
  cat "$state/port-$2"
  ;;
stop)
  [ $# -eq 1 ] || fail "uso: swarm stop"
  [ -f "$state/pid" ] || fail "no hay un enjambre en marcha"
  kill -TERM "$(cat "$state/pid")" 2>/dev/null || :
  IFS= read -r line <"$state/fifo" || line=
  cat "$state/report"
  if [ -s "$state/stderr" ]; then
    cat "$state/stderr" >&2
  fi
  rm -rf "$state"
  ;;
cmp)
  [ $# -eq 3 ] || fail "uso: swarm cmp ESPERADO OBTENIDO"
  exec "$helper" cmp "$2" "$3"
  ;;
*)
  fail "uso: swarm start GUION | swarm port NOMBRE | swarm stop | swarm cmp ESPERADO OBTENIDO"
  ;;
esac
