#!/bin/sh
# Arnés de pruebas de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. Este arnés:
#   1. crea un directorio temporal con un workspace vacío y un HOME propio;
#   2. arranca en 127.0.0.1, con puertos libres, el modelo falso (exporta
#      OPENROUTER_BASE_URL) y el servicio falso (exporta BUTLER_SERVICE_URL);
#   3. exporta BUTLER_HOME=$HOME/.butler y BUTLER_NOW=2026-11-14T09:00:00Z;
#   4. pone en el PATH tu programa como `butler` y los ayudantes model-reply,
#      model-requests, model-wait, model-release, service-reply y
#      service-requests;
#   5. ejecuta el escenario con `sh -e` dentro del workspace, con stdin
#      /dev/null, y termina con el código de salida del escenario;
#   6. detiene los servidores falsos, muestra sus avisos en stderr y borra todo.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
model=
service=
cleanup() {
  for pid in $model $service; do
    kill "$pid" 2>/dev/null
    wait "$pid" 2>/dev/null
  done
  for log in "$work/model/log" "$work/service/log"; do
    if [ -s "$log" ]; then cat "$log" >&2; fi
  done
  rm -rf "$work"
}
trap 'status=$?; cleanup; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/home" "$work/workspace" "$work/model" "$work/service" || exit 70
cat > "$work/scenario.sh" || exit 70

# Entorno reproducible: sin credenciales, límites ni proxies heredados.
unset OPENROUTER_API_KEY OPENROUTER_MODEL OPENROUTER_BASE_URL
unset BUTLER_HOME BUTLER_NOW BUTLER_SERVICE_URL BUTLER_MAX_STEPS BUTLER_MAX_ATTEMPTS
unset BUTLER_RECENT_MESSAGES BUTLER_MAX_SESSION_MESSAGES BUTLER_MAX_MESSAGES_PER_HOUR
unset http_proxy HTTP_PROXY https_proxy HTTPS_PROXY all_proxy ALL_PROXY
NO_PROXY=127.0.0.1,localhost
no_proxy=$NO_PROXY
export NO_PROXY no_proxy

# Caché de compilación de Node: acelera los arranques de TypeScript entre
# pruebas sin cambiar ningún resultado.
NODE_COMPILE_CACHE="$root/.shipcode/node-compile-cache"
export NODE_COMPILE_CACHE

# Servidores falsos del track (TypeScript).
start() {
  node "$root/harness/fake-peer.ts" serve "$work/$1" "$1" \
    </dev/null >/dev/null 2>>"$work/$1/log" &
  pid=$!
  tries=0
  while [ ! -s "$work/$1/port" ]; do
    tries=$((tries + 1))
    if ! kill -0 "$pid" 2>/dev/null || [ "$tries" -gt 400 ]; then
      echo "error: harness: el servidor falso $1 no pudo arrancar" >&2
      exit 70
    fi
    sleep 0.05 2>/dev/null || sleep 1
  done
}
start model
model=$pid
start service
service=$pid
OPENROUTER_BASE_URL="http://127.0.0.1:$(cat "$work/model/port")/api/v1"
BUTLER_SERVICE_URL="http://127.0.0.1:$(cat "$work/service/port")"
export OPENROUTER_BASE_URL BUTLER_SERVICE_URL

# Lanzadores: lo único que cambia entre tracks es el comando de cada uno.
cat > "$work/bin/butler" <<LAUNCHER
#!/bin/sh
exec node "$root/src/index.ts" "\$@"
LAUNCHER
cat > "$work/bin/model-reply" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-peer.ts" reply "$work/model" "\$@"
LAUNCHER
cat > "$work/bin/model-requests" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-peer.ts" requests "$work/model" model "\$@"
LAUNCHER
cat > "$work/bin/model-wait" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-peer.ts" wait "$work/model" "\$@"
LAUNCHER
cat > "$work/bin/model-release" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-peer.ts" release "$work/model" "\$@"
LAUNCHER
cat > "$work/bin/service-reply" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-peer.ts" reply "$work/service" "\$@"
LAUNCHER
cat > "$work/bin/service-requests" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-peer.ts" requests "$work/service" service "\$@"
LAUNCHER
chmod +x "$work/bin/"* || exit 70

PATH="$work/bin:$PATH"
HOME="$work/home"
BUTLER_HOME="$HOME/.butler"
BUTLER_NOW=2026-11-14T09:00:00Z
LC_ALL=C
TZ=UTC
export PATH HOME BUTLER_HOME BUTLER_NOW LC_ALL TZ
unset CDPATH
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
