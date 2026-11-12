#!/bin/sh
# Arnés de pruebas de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. Este arnés lo
# ejecuta con `sh -e` dentro de un directorio temporal vacío, con tu cliente
# disponible en el PATH como `bt` y el enjambre de prueba como `swarm`, y
# devuelve el código de salida del escenario. Los comandos del escenario
# reciben /dev/null como stdin salvo que el propio escenario use una tubería
# o una redirección. Al terminar detiene el enjambre si sigue en marcha y
# borra el directorio temporal.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
cleanup() {
  if [ -f "$work/swarm/pid" ]; then
    kill -TERM "$(cat "$work/swarm/pid")" 2>/dev/null || :
    IFS= read -r _ <"$work/swarm/fifo" || :
  fi
  rm -rf "$work"
}
trap 'status=$?; cleanup; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/lib" "$work/home" "$work/workspace" || exit 70
cat > "$work/scenario.sh" || exit 70
# Lanzadores: estas dos líneas exec son lo único que cambia entre lenguajes.
cat > "$work/bin/bt" <<LAUNCHER
#!/bin/sh
exec java -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -cp "$root/.shipcode/classes" Main "\$@"
LAUNCHER
cat > "$work/lib/swarm-helper" <<LAUNCHER
#!/bin/sh
exec java -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -cp "$root/.shipcode/harness" Swarm "\$@"
LAUNCHER
cat > "$work/bin/swarm" <<LAUNCHER
#!/bin/sh
exec sh "$root/harness/swarm.sh" "\$@"
LAUNCHER
chmod +x "$work/bin/bt" "$work/lib/swarm-helper" "$work/bin/swarm" || exit 70
PATH="$work/bin:$PATH"
HOME="$work/home"
LC_ALL=C
TZ=UTC
SHIPCODE_SWARM_DIR="$work/swarm"
SHIPCODE_SWARM_HELPER="$work/lib/swarm-helper"
export PATH HOME LC_ALL TZ SHIPCODE_SWARM_DIR SHIPCODE_SWARM_HELPER
unset CDPATH http_proxy HTTP_PROXY https_proxy HTTPS_PROXY all_proxy ALL_PROXY no_proxy NO_PROXY
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
