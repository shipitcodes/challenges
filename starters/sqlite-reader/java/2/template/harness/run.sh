#!/bin/sh
# Arnés de pruebas de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. El escenario
# escribe con printf los bytes de una o más bases de datos SQLite y después
# ejecuta tu programa con el nombre `mysqlite`, por ejemplo:
#
#   mysqlite tienda.db .dbinfo
#
# Este arnés crea un directorio temporal vacío, pone `mysqlite` en el PATH,
# fija LC_ALL=C, TZ=UTC y HOME, ejecuta el escenario con `sh -e` (se detiene
# en el primer comando que falle) y termina con el código del escenario.
# Los comandos del escenario reciben /dev/null como stdin.
#
# Uso local, desde la raíz del proyecto y después del build:
#
#   sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
[ -f "$root/.shipcode/build/Main.class" ] ||
  { echo "error: harness: falta .shipcode/build/Main.class; ejecuta primero el build de shipcode.yml" >&2; exit 70; }
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
trap 'status=$?; rm -rf "$work"; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/home" "$work/workspace" || exit 70
cat > "$work/scenario.sh" || exit 70
# Lanzador: la única línea que cambia entre lenguajes.
cat > "$work/bin/mysqlite" <<LAUNCHER
#!/bin/sh
exec java -cp "$root/.shipcode/build" Main "\$@"
LAUNCHER
chmod +x "$work/bin/mysqlite" || exit 70
PATH="$work/bin:$PATH"
HOME="$work/home"
LC_ALL=C
TZ=UTC
export PATH HOME LC_ALL TZ
unset CDPATH
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
