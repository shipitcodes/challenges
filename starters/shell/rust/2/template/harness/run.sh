#!/bin/sh
# Arnés de pruebas del proyecto shell de Shipcode. No lo modifiques: las
# pruebas dependen de que se comporte igual en todos los lenguajes.
#
# Cada prueba envía por stdin un escenario. Si su primera línea es
# `### setup`, las líneas hasta `### script` son la preparación: el sh del
# sistema las ejecuta con `sh -e` para crear ejecutables, carpetas o FIFOs de
# prueba. El resto del escenario (o todo, si no hay preparación) es el script
# que ejecuta TU shell.
#
# El arnés crea un directorio temporal vacío, entra en su subcarpeta
# workspace/ y ejecuta `.shipcode/app <ruta-del-script>` con stdin /dev/null
# y un entorno limpio: PATH (el del sistema), HOME (carpeta temporal vacía),
# PWD, LC_ALL=C y TZ=UTC. Cuando tu shell termina, copia a stdout y stderr lo
# que tu shell (y sus hijos) escribieron en cada uno, y devuelve el código de
# salida de tu shell.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
LC_ALL=C
export LC_ALL
case $0 in
*/*) here=${0%/*} ;;
*) here=. ;;
esac
root=$(CDPATH= cd -- "$here/.." && pwd -P) || exit 70
app="$root/.shipcode/app"
if [ ! -x "$app" ]; then
  echo "error: harness: no existe $app; ejecuta antes el comando build de shipcode.yml" >&2
  exit 70
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode-shell.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
# La salida de tu shell se guarda en archivos y se copia al final: así, un
# proceso que tu shell deje vivo no mantiene abierta la salida de la prueba.
trap 'status=$?
  [ -f "$work/stdout" ] && cat "$work/stdout"
  [ -f "$work/stderr" ] && cat "$work/stderr" >&2
  rm -rf "$work"
  exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/home" "$work/workspace" || exit 70
cat > "$work/input" || exit 70

# Separa la preparación del script sin alterar los bytes del script.
: > "$work/setup.sh"
skip=0
{
  if IFS= read -r line && [ "$line" = "### setup" ]; then
    skip=$((${#line} + 1))
    found=no
    while IFS= read -r line; do
      skip=$((skip + ${#line} + 1))
      if [ "$line" = "### script" ]; then
        found=yes
        break
      fi
      printf '%s\n' "$line" >> "$work/setup.sh"
    done
    if [ "$found" != yes ]; then
      echo "error: harness: el escenario tiene '### setup' pero le falta la línea '### script'" >&2
      exit 70
    fi
  fi
} < "$work/input"
tail -c +$((skip + 1)) "$work/input" > "$work/script.sh" || exit 70

cd "$work/workspace" || exit 70
ws=$(pwd -P) || exit 70
if [ -s "$work/setup.sh" ]; then
  env -i PATH="$PATH" HOME="$work/home" PWD="$ws" LC_ALL=C TZ=UTC \
    sh -e "$work/setup.sh" </dev/null >&2 ||
    { echo "error: harness: falló la preparación (### setup) del escenario" >&2; exit 70; }
fi
env -i PATH="$PATH" HOME="$work/home" PWD="$ws" LC_ALL=C TZ=UTC \
  "$app" "$work/script.sh" </dev/null >"$work/stdout" 2>"$work/stderr"
