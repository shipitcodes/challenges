#!/bin/sh
# Arnés de pruebas de Shipcode para el proyecto redis. No lo modifiques: las
# pruebas dependen de él. Es infraestructura de pruebas, no parte de tu
# solución.
#
# Recibe un escenario por stdin, crea un directorio temporal, arranca tu
# servidor en un puerto libre de 127.0.0.1 con el cliente de harness/ y
# escribe en stdout la transcripción de lo que enviaron y recibieron los
# clientes. Al terminar detiene el servidor y borra el directorio temporal.
#
# Uso local: sh harness/run.sh < escenario.txt
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70

# Lanzadores del track: cliente de pruebas y tu servidor.
client="$root/.shipcode/client"
server="$root/.shipcode/app"
for program in "$client" "$server"; do
  if [ ! -x "$program" ]; then
    echo "error: harness: falta $program; ejecuta primero el comando build de shipcode.yml / run the build command first" >&2
    exit 1
  fi
done

work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode-redis.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal / could not create a temporary directory" >&2; exit 70; }
child=
cleanup() {
  if [ -n "$child" ]; then kill -9 "$child" 2>/dev/null; fi
  if [ -f "$work/server.pid" ]; then kill -9 "$(cat "$work/server.pid")" 2>/dev/null; fi
  if [ -f "$work/server.lock" ]; then rm -f "$(cat "$work/server.lock")"; fi
  rm -rf "$work"
}
trap 'status=$?; cleanup; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cat > "$work/scenario.txt" || exit 70
LC_ALL=C
TZ=UTC
export LC_ALL TZ
"$client" "$work" "$root/.shipcode/ports" "$server" < "$work/scenario.txt" &
child=$!
wait "$child"
status=$?
child=
exit "$status"
