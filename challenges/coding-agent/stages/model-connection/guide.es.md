## Conecta con el servidor de pruebas

Cuando la tarea sea válida, envía una petición con el [cliente HTTP de tu lenguaje](ref:http-client "Python incluye urllib.request y Bun ofrece fetch"). Las pruebas preparan un servidor local que registra lo que recibe. No necesitas una clave real.

## Configura la conexión

Lee estas [variables de entorno](ref:env "Usa os.environ en Python o process.env en TypeScript"). Si una falta o está vacía, usa el valor indicado.

| Variable              | Valor predeterminado           |
| --------------------- | ------------------------------ |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` |
| `OPENROUTER_MODEL`    | `openai/gpt-4o-mini`           |
| `OPENROUTER_API_KEY`  | Sin clave                      |

Quita las barras finales de la URL base y añade `/chat/completions`. Envía un `POST` con `Content-Type: application/json`. Si hay clave, agrega `Authorization: Bearer <clave>`. Nunca imprimas una clave real.

El cuerpo es un objeto JSON. Por ahora el simulador solo comprueba el campo `model`, por ejemplo `{"model":"openai/gpt-4o-mini"}`. Espera la respuesta y termina con `0` si la petición tuvo éxito. En la siguiente etapa completarás el cuerpo.

## Observa la petición

Ejecuta este bloque completo desde la raíz del proyecto. `model-reply` prepara la respuesta y `model-requests` muestra lo que recibió el servidor. El script `harness/run.sh` configura la URL local y el comando temporal `agent`.

```sh
sh harness/run.sh <<'SCENARIO'
model-reply <<'JSON'
{"choices":[{"message":{"role":"assistant","content":"Done."}}]}
JSON
agent "Say done"
model-requests
SCENARIO
```

Busca `POST /api/v1/chat/completions` y `authorization: (none)`. Las pruebas solo inspeccionan la petición en esta etapa.

> [!TIP] Si el servidor no recibe nada
>
> Comprueba que lees la URL del entorno en cada ejecución. Una URL fija enviaría la petición fuera del simulador.
