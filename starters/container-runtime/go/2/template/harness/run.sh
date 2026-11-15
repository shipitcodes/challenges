#!/bin/sh
# Arnés de pruebas de Shipcode para container-runtime. No lo modifiques: las
# pruebas dependen de él.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. El arnés:
#
# 1. Crea un directorio temporal vacío y pone tu programa en el PATH como
#    `mycontainer`.
# 2. Comprueba que el entorno puede crear contenedores (Linux, user
#    namespaces y un subárbol de cgroup v2 delegado). Si no puede, escribe en
#    stderr líneas que empiezan con `error: harness:`, ejecuta igualmente el
#    escenario para que veas la salida de tu programa y termina con un código
#    distinto de 0: en ese entorno ninguna prueba puede aprobarse.
# 3. Prepara un cgroup vacío para esta ejecución, con los controladores
#    memory, pids y cpu habilitados, y exporta su ruta absoluta en
#    MYCONTAINER_CGROUP_PARENT. Tu runtime crea dentro un cgroup por
#    contenedor.
# 4. Ejecuta el escenario con `sh -e` en el directorio de trabajo, con
#    LC_ALL=C, TZ=UTC, HOME=<temporal> y stdin /dev/null.
# 5. Al terminar mata lo que haya quedado en esos cgroups, los elimina y
#    borra el directorio temporal. Devuelve el código de salida del escenario.
#
# Si ya tienes un cgroup delegado con memory, pids y cpu habilitados en su
# cgroup.subtree_control, exporta MYCONTAINER_CGROUP_PARENT con su ruta antes
# de llamar al arnés; si no, el arnés usa el cgroup en el que se ejecuta.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
cgrun=""

remove_cgroups() {
  [ -n "$cgrun" ] && [ -d "$cgrun" ] || return 0
  for dir in $(find "$cgrun" -depth -type d 2>/dev/null); do
    if [ -f "$dir/cgroup.kill" ]; then
      { echo 1 > "$dir/cgroup.kill"; } 2>/dev/null
    else
      for pid in $(cat "$dir/cgroup.procs" 2>/dev/null); do
        kill -9 "$pid" 2>/dev/null
      done
    fi
  done
  tries=0
  while [ -d "$cgrun" ] && [ "$tries" -lt 10 ]; do
    find "$cgrun" -depth -type d -exec rmdir {} \; 2>/dev/null
    [ -d "$cgrun" ] || break
    tries=$((tries + 1))
    sleep 1
  done
  [ -d "$cgrun" ] && echo "error: harness: no se pudo eliminar $cgrun" >&2
  return 0
}

trap 'status=$?; remove_cgroups; rm -rf "$work"; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/home" "$work/workspace" || exit 70
cat > "$work/scenario.sh" || exit 70
# Lanzador: el mismo en todos los tracks; el build deja el binario en .shipcode/app.
cat > "$work/bin/mycontainer" <<LAUNCHER
#!/bin/sh
exec "$root/.shipcode/app" "\$@"
LAUNCHER
chmod +x "$work/bin/mycontainer" || exit 70

# --- Comprobación del entorno ------------------------------------------------
problem=""
note() { [ -n "$problem" ] || problem=$1; }

# Habilita memory, pids y cpu en el cgroup.subtree_control de $1.
enable_controllers() {
  for c in memory pids cpu; do
    grep -qw "$c" "$1/cgroup.subtree_control" 2>/dev/null && continue
    { printf '+%s\n' "$c" > "$1/cgroup.subtree_control"; } 2>/dev/null || return 1
  done
  return 0
}

check_cgroups() {
  if [ ! -f /sys/fs/cgroup/cgroup.controllers ]; then
    note "cgroup v2 no está montado en /sys/fs/cgroup"
    return
  fi
  if [ -n "${MYCONTAINER_CGROUP_PARENT:-}" ]; then
    base=$MYCONTAINER_CGROUP_PARENT
    if ! enable_controllers "$base"; then
      note "MYCONTAINER_CGROUP_PARENT=$base no tiene memory, pids y cpu habilitados en cgroup.subtree_control"
      return
    fi
  else
    own=$(sed -n 's/^0:://p' /proc/self/cgroup)
    case $own in
      */shipcode-harness) own=${own%/shipcode-harness} ;;
    esac
    base=/sys/fs/cgroup${own%/}
    for c in memory pids cpu; do
      if ! grep -qw "$c" "$base/cgroup.controllers" 2>/dev/null; then
        note "el controlador $c no está disponible en $base (cgroup no delegado)"
        return
      fi
    done
    if ! enable_controllers "$base"; then
      # Un cgroup con procesos no puede delegar controladores a sus hijos:
      # mueve los procesos de $base a una hoja y vuelve a intentarlo.
      if ! mkdir -p "$base/shipcode-harness" 2>/dev/null; then
        note "no hay permiso para crear cgroups en $base"
        return
      fi
      attempt=0
      while [ "$attempt" -lt 5 ]; do
        for pid in $(cat "$base/cgroup.procs" 2>/dev/null); do
          { echo "$pid" > "$base/shipcode-harness/cgroup.procs"; } 2>/dev/null
        done
        enable_controllers "$base" && break
        attempt=$((attempt + 1))
      done
      if [ "$attempt" -ge 5 ]; then
        note "no se pudieron habilitar memory, pids y cpu en $base/cgroup.subtree_control"
        return
      fi
    fi
  fi
  n=0
  until mkdir "$base/shipcode-run-$$-$n" 2>/dev/null; do
    n=$((n + 1))
    if [ "$n" -ge 20 ]; then
      note "no se pudo crear un cgroup en $base"
      return
    fi
  done
  cgrun=$base/shipcode-run-$$-$n
  if ! enable_controllers "$cgrun"; then
    note "no se pudieron habilitar memory, pids y cpu en $cgrun"
  fi
}

if [ "$(uname -s)" != Linux ]; then
  note "el sistema es $(uname -s), no Linux"
elif ! command -v unshare >/dev/null 2>&1; then
  note "falta el comando unshare (util-linux) para comprobar los namespaces"
elif ! out=$(unshare --user --map-root-user --pid --fork --mount --mount-proc \
  --uts --ipc --net --cgroup /bin/sh -c : 2>&1); then
  note "no se pueden crear namespaces: $(printf '%s' "$out" | head -n 1)"
else
  check_cgroups
fi

if [ -n "$problem" ]; then
  {
    echo "error: harness: este entorno no puede crear contenedores: $problem."
    echo "error: harness: this environment cannot create containers; see Requisitos / Requirements in README.md."
    echo "error: harness: requisitos: Linux, root o user namespaces sin privilegios, /proc sin rutas enmascaradas y un cgroup v2 delegado con memory, pids y cpu."
  } >&2
  unset MYCONTAINER_CGROUP_PARENT
else
  MYCONTAINER_CGROUP_PARENT=$cgrun
  export MYCONTAINER_CGROUP_PARENT
fi

PATH="$work/bin:$PATH"
HOME="$work/home"
LC_ALL=C
TZ=UTC
export PATH HOME LC_ALL TZ
unset CDPATH
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
status=$?
if [ -n "$problem" ] && [ "$status" -eq 0 ]; then
  status=1
fi
exit "$status"
