#!/bin/sh
# Arnés de pruebas de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Cada prueba envía por stdin un escenario: un script POSIX sh. Este arnés:
#   1. crea un directorio temporal con un workspace vacío;
#   2. arranca el modelo falso en 127.0.0.1, en un puerto libre, y exporta
#      OPENROUTER_BASE_URL=http://127.0.0.1:<puerto>/api/v1;
#   3. pone en el PATH tu programa como `agent` y los ayudantes
#      `model-reply` (encola respuestas) y `model-requests` (muestra lo que
#      recibió el modelo falso);
#   4. ejecuta el escenario con `sh -e` dentro del workspace, con stdin
#      /dev/null, y termina con el código de salida del escenario;
#   5. detiene el modelo falso, muestra sus avisos en stderr y borra todo.
#
# Uso local: sh harness/run.sh < escenario.sh
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P) || exit 70
work=$(mktemp -d "${TMPDIR:-/tmp}/shipcode.XXXXXX" 2>/dev/null) ||
  { mkdir -p "$root/.shipcode" && work=$(mktemp -d "$root/.shipcode/run.XXXXXX"); } ||
  { echo "error: harness: no se pudo crear un directorio temporal" >&2; exit 70; }
server=
cleanup() {
  if [ -n "$server" ]; then
    kill "$server" 2>/dev/null
    wait "$server" 2>/dev/null
  fi
  if [ -s "$work/model/log" ]; then cat "$work/model/log" >&2; fi
  rm -rf "$work"
}
trap 'status=$?; cleanup; exit $status' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$work/bin" "$work/home" "$work/workspace" "$work/model" || exit 70
cat > "$work/scenario.sh" || exit 70

# Entorno reproducible: sin credenciales, modelo ni proxies heredados.
unset OPENROUTER_API_KEY OPENROUTER_MODEL OPENROUTER_BASE_URL AGENT_MAX_STEPS
unset http_proxy HTTP_PROXY https_proxy HTTPS_PROXY all_proxy ALL_PROXY
NO_PROXY=127.0.0.1,localhost
no_proxy=$NO_PROXY
export NO_PROXY no_proxy
# Caché de compilación de Node: acelera los arranques de TypeScript entre
# pruebas sin cambiar ningún resultado.
NODE_COMPILE_CACHE="$root/.shipcode/node-compile-cache"
export NODE_COMPILE_CACHE

# Modelo falso del track (TypeScript).
node "$root/harness/fake-model.ts" serve "$work/model" \
  </dev/null >/dev/null 2>>"$work/model/log" &
server=$!
tries=0
while [ ! -s "$work/model/port" ]; do
  tries=$((tries + 1))
  if ! kill -0 "$server" 2>/dev/null || [ "$tries" -gt 400 ]; then
    echo "error: harness: el modelo falso no pudo arrancar" >&2
    exit 70
  fi
  sleep 0.05 2>/dev/null || sleep 1
done
OPENROUTER_BASE_URL="http://127.0.0.1:$(cat "$work/model/port")/api/v1"
export OPENROUTER_BASE_URL

# Lanzadores: lo único que cambia entre tracks es el comando de cada uno.
cat > "$work/bin/agent" <<LAUNCHER
#!/bin/sh
exec node "$root/src/index.ts" "\$@"
LAUNCHER
cat > "$work/bin/model-reply" <<LAUNCHER
#!/bin/sh
exec sh "$root/harness/model-reply.sh" "$work/model" "\$@"
LAUNCHER
cat > "$work/bin/model-requests" <<LAUNCHER
#!/bin/sh
exec node "$root/harness/fake-model.ts" requests "$work/model" "\$@"
LAUNCHER
chmod +x "$work/bin/agent" "$work/bin/model-reply" "$work/bin/model-requests" || exit 70

PATH="$work/bin:$PATH"
HOME="$work/home"
LC_ALL=C
TZ=UTC
export PATH HOME LC_ALL TZ
unset CDPATH
cd "$work/workspace" || exit 70
sh -e "$work/scenario.sh" </dev/null
