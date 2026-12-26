## Antes de empezar: un agente de código no es magia

Herramientas como Claude Code, Codex, Aider u OpenCode leen y editan archivos desde la terminal. Parecen magia, pero su núcleo es un programa normal que hace tres cosas en ciclo: **le pregunta a un modelo de lenguaje por HTTP**, **ejecuta las herramientas que el modelo pide** sobre tus archivos y **le devuelve los resultados** hasta que el modelo da una respuesta final.

En este proyecto construirás un agente en {{language}}. Podrás usarlo desde la terminal en cualquier carpeta. Por ejemplo:

```sh
agent "La función add de calc.{{extension}} resta en lugar de sumar. Corrígela."
```

Al terminar, tu agente habrá leído `calc.{{extension}}`, aplicado un parche quirúrgico y escrito en la terminal un resumen como `Fixed add() in calc.{{extension}}`.

> El comando `agent` de los ejemplos solo existe dentro de las pruebas de Shipcode. Si ya tienes un comando con ese nombre, no lo ejecutes en tu terminal. Para probar tu programa desde la raíz del proyecto, usa `bun src/index.ts "<tarea>"` en TypeScript o `python3 main.py "<tarea>"` en Python.

> **Esta es una etapa de lectura.** No tiene pruebas: no necesitas ejecutar `shipcode test` ni `shipcode submit`. Léela para entender el protocolo que vas a programar y, al terminar, usa **Marcar como leída y continuar**. La siguiente etapa, _Primera petición a Chat Completions_, es la primera con código.

## 1. Un modelo de lenguaje es un servicio HTTP

Un **LLM** (_Large Language Model_) es un modelo estadístico que, dada una conversación, genera la continuación más probable. Para ti, como programador, es un **endpoint HTTP**: le envías una petición `POST` con un cuerpo JSON y recibes un JSON de vuelta. No hay estado en el servidor: **cada petición incluye la conversación completa**.

En este proyecto usas la API [Chat Completions](https://openrouter.ai/docs/api/reference/overview "Formato de petición y respuesta compatible con OpenAI que expone OpenRouter"), el formato más extendido: lo hablan OpenRouter, OpenAI y muchos servidores locales compatibles.

### La petición

Se envía a `POST {base}/chat/completions`, con las cabeceras `Content-Type: application/json` y, si tienes una key, `Authorization: Bearer <key>`. El cuerpo tiene tres campos:

```json
{
  "model": "openai/gpt-4o-mini",
  "messages": [
    { "role": "system", "content": "You are a coding agent..." },
    { "role": "user", "content": "Fix the add function in calc.{{extension}}" }
  ],
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "read_file",
        "description": "Read a text file from the workspace...",
        "parameters": {
          "type": "object",
          "properties": { "path": { "type": "string" } },
          "required": ["path"]
        }
      }
    }
  ]
}
```

- `model`: identificador del modelo, por ejemplo `openai/gpt-4o-mini`.
- `messages`: la conversación en orden. Cada mensaje tiene un **rol**:
  - `system`: instrucciones permanentes del agente (quién es y cómo trabajar).
  - `user`: la tarea que escribió la persona.
  - `assistant`: lo que respondió el modelo en turnos anteriores.
  - `tool`: el resultado de una herramienta que ejecutó tu programa.
- `tools`: las funciones que el modelo puede pedir, descritas con [JSON Schema](https://json-schema.org/understanding-json-schema/reference/object "Vocabulario JSON para describir la forma de un objeto: propiedades, tipos y campos obligatorios").

### La respuesta

Una respuesta exitosa (HTTP 200) trae, entre otros campos, una lista `choices`. Tu agente solo necesita `choices[0].message`:

```json
{
  "id": "gen-1767225600-a1",
  "object": "chat.completion",
  "model": "openai/gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Hello! I am ready to help with your code."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": { "prompt_tokens": 52, "completion_tokens": 11, "total_tokens": 63 }
}
```

Si `message` solo trae texto en `content`, esa es la **respuesta final**: tu agente la imprime y termina. Si el estado HTTP no es 2xx, el cuerpo suele traer un error como `{"error":{"code":401,"message":"No auth credentials found"}}` ([errores de OpenRouter](https://openrouter.ai/docs/api/reference/errors-and-debugging "Códigos de estado y forma del objeto error que devuelve OpenRouter")).

## 2. Llamadas a herramientas: cómo «actúa» el modelo

El modelo no puede abrir archivos. Lo que hace es **pedirle a tu programa** que ejecute una de las herramientas declaradas. En ese caso, `message` no trae texto final sino `tool_calls`:

```json
{
  "role": "assistant",
  "content": null,
  "tool_calls": [
    {
      "id": "call_1",
      "type": "function",
      "function": {
        "name": "read_file",
        "arguments": "{\"path\":\"calc.{{extension}}\"}"
      }
    }
  ]
}
```

Fíjate en tres detalles que causan la mayoría de los errores:

1. `arguments` es una **cadena** que contiene JSON, no un objeto: tienes que decodificarla.
2. Cada llamada tiene un `id`. Tu respuesta debe citarlo en `tool_call_id`.
3. `content` puede ser `null`, o traer un texto como «Primero leo el archivo» junto con las llamadas.

Tu programa ejecuta la herramienta y vuelve a llamar al modelo con la conversación ampliada: primero **el mensaje del asistente tal como llegó** y después **un mensaje `tool` por cada llamada**, en el mismo orden:

```json
{
  "model": "openai/gpt-4o-mini",
  "messages": [
    { "role": "system", "content": "You are a coding agent..." },
    { "role": "user", "content": "Fix the add function in calc.{{extension}}" },
    {
      "role": "assistant",
      "content": null,
      "tool_calls": [
        {
          "id": "call_1",
          "type": "function",
          "function": {
            "name": "read_file",
            "arguments": "{\"path\":\"calc.{{extension}}\"}"
          }
        }
      ]
    },
    {
      "role": "tool",
      "tool_call_id": "call_1",
      "content": "2:     return a - b\n"
    }
  ],
  "tools": []
}
```

(En el ejemplo `tools` aparece vacío por brevedad; en tu agente se envía la lista completa **en cada petición**, como pide la [guía de tool calling](https://openrouter.ai/docs/guides/features/tool-calling "Guía oficial de OpenRouter: declarar herramientas, recibir tool_calls y devolver resultados").)

```mermaid
---
title: Una tarea que necesita una herramienta
---
sequenceDiagram
  participant P as Persona
  participant A as agent
  participant M as Modelo
  participant F as Archivos
  P->>A: agent "Fix calc.{{extension}}"
  A->>M: POST chat/completions con system, user y tools
  M-->>A: tool_calls read_file calc.{{extension}} con id call_1
  A->>F: lee calc.{{extension}}
  F-->>A: contenido
  A->>M: POST con assistant y tool call_1
  M-->>A: content Fixed add
  A-->>P: imprime Fixed add
```

## 3. El ciclo del agente (ReAct)

El patrón **ReAct** (_Reason + Act_) describe este ciclo: el modelo **razona** sobre la tarea, **actúa** pidiendo una herramienta, **observa** el resultado y vuelve a razonar. Con la API de herramientas, el ciclo de tu agente es:

1. Enviar la conversación y las herramientas.
2. Si la respuesta trae `tool_calls`, ejecutarlas, añadir el mensaje del asistente y los resultados, y volver al paso 1.
3. Si trae solo texto, imprimirlo: es la respuesta final.
4. Si se alcanza un límite de pasos sin respuesta final, detenerse con error. Un modelo real puede insistir en pedir herramientas; el límite protege tu tiempo y tu saldo.

Los errores de una herramienta (archivo inexistente, parche ambiguo) **no detienen al agente**: se devuelven al modelo como texto que empieza con `error:` para que corrija su siguiente intento. Solo los fallos de comunicación (HTTP, red, respuesta inválida) terminan el programa.

## 4. API keys y variables de entorno

Una **API key** es una credencial secreta que identifica tu cuenta ante el proveedor: sirve para autenticarte, cobrar el uso y aplicar límites. Trátala como una contraseña:

- Nunca la escribas en el código ni la subas a un repositorio. Hay bots que buscan keys en repositorios públicos.
- Guárdala en una variable de entorno (`export OPENROUTER_API_KEY=...` en tu terminal) o en un archivo `.env` incluido en `.gitignore`.
- Léela desde tu programa con la [API de variables de entorno](ref:env "Python: os.environ · TypeScript: process.env") de tu lenguaje.

**Para este proyecto la key es opcional.** Las pruebas nunca usan internet ni credenciales. Solo la necesitas si quieres probar tu agente con un modelo real. Para obtenerla: entra a [openrouter.ai](https://openrouter.ai), inicia sesión, abre **Keys**, pulsa **Create Key** y cópiala (empieza con `sk-or-v1-`; no se vuelve a mostrar completa).

## 5. OpenRouter: un enrutador de modelos

[OpenRouter](https://openrouter.ai/docs/quickstart "Inicio rápido de OpenRouter: base URL, autenticación y primera petición") es un **enrutador**: una sola cuenta, una sola key y una sola API (compatible con OpenAI) para modelos de muchos proveedores. Cambiar de modelo es cambiar una cadena: `openai/gpt-4o-mini` por el identificador de otro proveedor que elijas en su [catálogo de modelos](https://openrouter.ai/models "Lista vigente de modelos, precios y capacidades como el soporte de herramientas"). Su base URL es `https://openrouter.ai/api/v1`.

Como la API es compatible con OpenAI, tu agente también funciona contra otros servidores compatibles cambiando la base URL. Eso es justo lo que hacen las pruebas: apuntan tu agente a un servidor local.

Existen SDKs que envuelven esta API, pero en este proyecto harás las peticiones HTTP tú mismo con el [cliente HTTP de la biblioteca estándar](ref:http-client "Python: urllib.request · TypeScript: fetch"). Así ves cada byte del protocolo y no necesitas dependencias.

## 6. El contrato de tu programa

Este es el destino; cada etapa construye una parte.

| Elemento              | Contrato                                                                              |
| --------------------- | ------------------------------------------------------------------------------------- |
| Uso                   | `agent "<tarea>"`: exactamente un argumento no vacío                                  |
| Workspace             | el directorio actual; las herramientas no pueden salir de él                          |
| `OPENROUTER_BASE_URL` | raíz de la API; por omisión `https://openrouter.ai/api/v1`                            |
| `OPENROUTER_API_KEY`  | si existe, se envía como `Authorization: Bearer <key>`                                |
| `OPENROUTER_MODEL`    | por omisión `openai/gpt-4o-mini`                                                      |
| `AGENT_MAX_STEPS`     | máximo de peticiones al modelo; por omisión `10`                                      |
| stdout                | solo la respuesta final, seguida de un salto de línea                                 |
| stderr                | diagnósticos; los errores empiezan con `error:`                                       |
| Código de salida      | `0` respuesta final · `1` fallo de red, HTTP, respuesta o límite · `2` uso incorrecto |

## 7. Cómo se prueba sin un modelo real

Las respuestas de un modelo real cambian y cuestan dinero, así que las pruebas usan un **modelo falso** incluido en tu plantilla (`harness/`). Cada prueba es un pequeño script `sh` que:

1. encola con `model-reply` las respuestas HTTP exactas que «dará el modelo»;
2. crea archivos de ejemplo y ejecuta `agent "..."` en un workspace temporal, con `OPENROUTER_BASE_URL` apuntando al modelo falso en `127.0.0.1`;
3. imprime lo que recibió el modelo falso con `model-requests` y el estado de los archivos con `cat`.

Así se comprueba tu agente de verdad: peticiones HTTP reales, archivos reales y el contrato exacto de mensajes, sin credenciales ni internet. El README de tu plantilla explica el arnés y cómo ejecutar un escenario a mano.

## El camino por delante

1. **Primera petición a Chat Completions**: la CLI, la configuración, el `POST` y la respuesta final.
2. **Declarar herramientas**: el arreglo `tools` con JSON Schema.
3. **read_file**: la primera ronda de herramienta, con `tool_call_id`.
4. **write_file** y 5. **patch_file**: crear y editar archivos de forma segura.
5. **Despachador**: varias llamadas por turno y argumentos inválidos.
6. **El ciclo del agente**: varios turnos y el límite de pasos.

## Cómo continuar

1. Marca esta etapa con **Marcar como leída y continuar**.
2. Abre la etapa _Primera petición a Chat Completions_ y prepara la plantilla de tu lenguaje. Su README indica los requisitos (Python 3 o Bun 1.5+, y un shell POSIX).
3. Ejecuta `shipcode test`: al principio todo falla con `error: implementa el agente...`. Es lo esperado; a partir de ahí, cada etapa convierte algunas pruebas en verdes.
