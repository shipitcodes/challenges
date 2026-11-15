#!/bin/sh
# Arnés de pruebas de Shipcode para mygit. No lo modifiques: las pruebas
# dependen de él y se comporta igual en todos los lenguajes.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. Este arnés lo
# ejecuta con `sh -e` dentro de un directorio temporal vacío, con tu programa
# disponible en el PATH como `mygit`, y devuelve el código de salida del
# escenario. Los comandos del escenario reciben /dev/null como stdin salvo que
# el propio escenario use una tubería o una redirección. Al terminar borra el
# directorio temporal.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
# Programa del track. Entre lenguajes solo cambian esta línea y la línea
# `exec` del lanzador.
program="$root/.shipcode/mygit"
if [ ! -f "$program" ]; then
  echo "error: harness: no existe $program; revisa el build de shipcode.yml" >&2
  exit 70
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
trap 'status=$?; rm -rf "$work"; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/home" "$work/workspace" || exit 70
cat > "$work/scenario.sh" || exit 70
# Lanzador: `mygit <argumentos>` ejecuta tu programa con esos argumentos.
cat > "$work/bin/mygit" <<LAUNCHER
#!/bin/sh
exec "$program" "\$@"
LAUNCHER
chmod +x "$work/bin/mygit" || exit 70
PATH="$work/bin:$PATH"
HOME="$work/home"
LC_ALL=C
TZ=UTC
export PATH HOME LC_ALL TZ
# La identidad de los commits solo puede venir del propio escenario.
unset CDPATH GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY
unset GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL GIT_AUTHOR_DATE
unset GIT_COMMITTER_NAME GIT_COMMITTER_EMAIL GIT_COMMITTER_DATE
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
