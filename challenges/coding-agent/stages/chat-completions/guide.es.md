## Muestra la respuesta final

El servidor ya recibe la tarea. Ahora muestra únicamente el texto que contesta el modelo. Por ejemplo, con este cuerpo debes imprimir `Done.` y un salto de línea.

```json
{ "choices": [{ "message": { "role": "assistant", "content": "Done." } }] }
```

Con un estado 2xx, decodifica el cuerpo y toma `choices[0].message`. Si su `content` es una cadena, es la **respuesta final**: escríbela en stdout seguida de un salto de línea y termina con código **0**. Ignora los demás campos (`id`, `usage`, `finish_reason`...).

## Distingue tres tipos de fallo

En los tres casos, deja stdout vacío, escribe una línea que empiece con `error:` en stderr y termina con código **1**.

| Situación                                                                            | stderr debe contener               |
| ------------------------------------------------------------------------------------ | ---------------------------------- |
| Estado HTTP fuera de 200–299 (aunque el cuerpo no sea JSON)                          | `HTTP <estado>`, p. ej. `HTTP 401` |
| No se pudo conectar o la conexión se cerró sin respuesta                             | `cannot reach the model API`       |
| Cuerpo 2xx que no es JSON, sin `choices`, `choices` vacío, sin `message` o sin texto | `invalid response`                 |

## Prueba un error HTTP

El simulador puede responder con un estado de error y texto plano. Este caso debe mostrar `HTTP 502` en stderr y `exit=1` en la terminal.

```sh
sh harness/run.sh <<'SCENARIO'
model-reply 502 <<'JSON'
<html><body>502 Bad Gateway</body></html>
JSON
agent "Say done" || echo "exit=$?"
SCENARIO
```

> [!TIP] Si aparece un error de JSON
>
> Revisa el estado HTTP antes de intentar decodificar el cuerpo. En Python, `urllib` representa estos estados con `HTTPError`. En Bun, `fetch` devuelve una respuesta con el estado.

> [!TIP] Repaso de la tarea y la conexión
>
> En `main.py` o `src/index.ts` acepta exactamente una tarea no vacía. Ante un error de uso, escribe `usage` en stderr y termina con `2` sin imprimir ni hacer peticiones. El comando `agent` solo se configura dentro de `sh harness/run.sh`.
>
> Lee `OPENROUTER_BASE_URL` (por defecto `https://openrouter.ai/api/v1`), quita las barras finales y envía un `POST` a `/chat/completions` con `Content-Type: application/json`. Añade `Authorization: Bearer <clave>` solo si hay `OPENROUTER_API_KEY`. Usa `OPENROUTER_MODEL` o `openai/gpt-4o-mini` en `model`. Las variables vacías cuentan como ausentes.
>
> En `messages` envía primero el mensaje `system` con el texto exacto de abajo y después `user` con la tarea. Ambos llevan `role` y `content`.
>
> ```text
> You are a coding agent. Use the tools to read and edit files in the workspace (the current directory). When you are done, reply with a short summary.
> ```
