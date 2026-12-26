#!/bin/sh
# Ayudante del arnés de Shipcode. No lo modifiques: las pruebas dependen de él.
#
# Dentro de un escenario se usa como `model-reply [ESTADO]`: lee por stdin el
# cuerpo HTTP que el modelo falso devolverá en la siguiente petición sin
# respuesta. ESTADO es un código HTTP de 100 a 599 (200 si se omite) o `drop`
# para cerrar la conexión sin responder. Las respuestas se sirven en el orden
# en que se encolan: la primera para la petición 1, la segunda para la 2...
set -u
dir=$1
shift
if [ $# -gt 1 ]; then
  echo "error: model-reply: uso: model-reply [ESTADO|drop] < cuerpo" >&2
  exit 2
fi
status=${1:-200}
case $status in
  drop | [1-5][0-9][0-9]) ;;
  *)
    echo "error: model-reply: estado no válido: $status (usa 100-599 o drop)" >&2
    exit 2
    ;;
esac
n=1
while [ -e "$dir/reply-$n.status" ]; do
  n=$((n + 1))
done
cat > "$dir/reply-$n.body" || exit 70
printf '%s\n' "$status" > "$dir/reply-$n.status" || exit 70
