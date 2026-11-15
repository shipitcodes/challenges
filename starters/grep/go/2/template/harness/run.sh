#!/bin/sh
# Arnés de pruebas de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. Este arnés lo
# ejecuta con `sh -e` dentro de un directorio temporal vacío, con tu programa
# disponible en el PATH como `mygrep`, y devuelve el código de salida del
# escenario. Los comandos del escenario reciben /dev/null como stdin salvo que
# el propio escenario use una tubería o una redirección. Al terminar borra el
# directorio temporal.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
[ -x "$root/.shipcode/mygrep" ] || { echo "error: harness: no existe .shipcode/mygrep; ejecuta antes el comando build de shipcode.yml" >&2; exit 1; }
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
trap 'status=$?; rm -rf "$work"; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/home" "$work/workspace" || exit 70
cat > "$work/scenario.sh" || exit 70
# Lanzador: la única línea que cambia entre lenguajes es la de `exec`.
cat > "$work/bin/mygrep" <<LAUNCHER
#!/bin/sh
exec "$root/.shipcode/mygrep" "\$@"
LAUNCHER
chmod +x "$work/bin/mygrep" || exit 70
PATH="$work/bin:$PATH"
HOME="$work/home"
LC_ALL=C
TZ=UTC
export PATH HOME LC_ALL TZ
unset CDPATH
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
