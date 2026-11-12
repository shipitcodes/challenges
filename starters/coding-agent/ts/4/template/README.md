# {{project_name}}

Plantilla de Shipcode para `{{challenge_slug}}` en TypeScript. _English below._

## Qué vas a construir

Un agente de código por línea de comandos. Lo ejecutas dentro de un proyecto
con una tarea en lenguaje natural:

```sh
agent "Corrige la función add de calc.py"
```

El agente envía la tarea a un modelo de lenguaje por HTTP con la API Chat
Completions de OpenRouter (compatible con OpenAI), declara las herramientas
`read_file`, `write_file` y `patch_file`, ejecuta sobre los archivos reales del
directorio actual las llamadas que pida el modelo, le devuelve los resultados y
repite hasta obtener una respuesta final, que imprime en stdout.

## Requisitos

- Node.js 22.18 o posterior (ejecuta TypeScript sin compilar; probado con
  24) y un shell POSIX (`sh`) con las utilidades básicas (`mktemp`, `cat`,
  `find`, `sort`...). Linux o macOS.
- La CLI de Shipcode para `shipcode test` y `shipcode submit`.
- **No necesitas una API key ni internet para las pruebas.** La key de
  OpenRouter solo hace falta si quieres usar tu agente con un modelo real.

Usa solo lo que incluye Node.js: `fetch` para HTTP, `JSON`, `node:fs`,
`node:path` y `process`. No instales dependencias ni SDKs.

## Archivos

- `src/index.ts`: tu agente. Es el único archivo que debes editar (puedes
  crear módulos nuevos en `src/`). Node.js lo ejecuta directamente: usa solo
  sintaxis de TypeScript que se pueda borrar (tipos, interfaces), sin `enum`
  ni `namespace`, e importa otros módulos con su extensión `.ts`.
- `package.json`: metadatos mínimos del proyecto (sin dependencias).
- `shipcode.yml`: el comando que ejecutan las pruebas (`sh harness/run.sh`).
- `harness/`: arnés de pruebas y modelo falso. **No lo modifiques**: las
  pruebas dependen de él.
- `.shipcode/`: el arnés guarda ahí una caché de compilación de Node que
  acelera las pruebas. Está en `.gitignore` y puedes borrarla cuando quieras.

## Cómo se ejecutan las pruebas

Cada prueba envía por stdin un escenario, un script `sh`. `harness/run.sh`:

1. crea un workspace temporal vacío y lo usa como directorio actual;
2. arranca un **modelo falso** en `127.0.0.1` con un puerto libre y exporta
   `OPENROUTER_BASE_URL=http://127.0.0.1:<puerto>/api/v1`;
3. pone en el `PATH` tu programa como `agent` y dos ayudantes:
   - `model-reply [ESTADO]` encola, leyendo stdin, el cuerpo HTTP que el
     modelo falso devolverá en la siguiente petición (estado 200 por omisión,
     o `drop` para cerrar la conexión sin responder);
   - `model-requests [messages [N] | tools [NOMBRE]]` imprime lo que recibió
     el modelo falso: método, ruta, cabeceras y modelo; los mensajes de cada
     petición; o las herramientas declaradas;
4. ejecuta el escenario con `sh -e` y termina con su código de salida.

El arnés borra `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` y `AGENT_MAX_STEPS` de
tu entorno para que las pruebas sean reproducibles. La salida esperada es
exacta: lo que imprime tu agente en stdout seguido de lo que imprimen los
ayudantes y los comandos del escenario. Los diagnósticos van a stderr.

## Primera ejecución

La plantilla está incompleta a propósito: `agent` termina con código 1 y el
mensaje `error: implementa el agente...`, así que todas las pruebas fallan al
principio. Prueba un escenario desde la raíz de esta carpeta:

```sh
sh harness/run.sh <<'EOF'
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Hello!"},"finish_reason":"stop"}]}
JSON
agent "Say hello"
model-requests
model-requests messages
EOF
```

Cuando termines la etapa de la primera petición, verás `Hello!` seguido de la
petición que recibió el modelo falso. Para evaluar y registrar tu avance:

```sh
shipcode test
shipcode submit
```

Cada `shipcode test` vuelve a ejecutar las pruebas de las etapas anteriores:
conserva lo que ya funciona.

## Usar tu agente con un modelo real (opcional)

Fuera de las pruebas, tu agente usa OpenRouter. Crea una key en
<https://openrouter.ai/keys>, guárdala en una variable de entorno (nunca en el
código ni en el repositorio) y ejecuta el agente dentro de un proyecto de
prueba:

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
mkdir -p /tmp/demo && cd /tmp/demo
printf 'def add(a, b):\n    return a - b\n' > calc.py
node /ruta/a/{{project_name}}/src/index.ts "Corrige la función add de calc.py"
```

| Variable              | Uso                                     | Valor por omisión              |
| --------------------- | --------------------------------------- | ------------------------------ |
| `OPENROUTER_API_KEY`  | Se envía como `Authorization: Bearer`   | sin cabecera                   |
| `OPENROUTER_MODEL`    | Modelo que se solicita                  | `openai/gpt-4o-mini`           |
| `OPENROUTER_BASE_URL` | Raíz de la API compatible con OpenAI    | `https://openrouter.ai/api/v1` |
| `AGENT_MAX_STEPS`     | Máximo de peticiones al modelo por tarea | `10`                          |

Las llamadas a un modelo real cuestan créditos y sus respuestas varían; las
pruebas de Shipcode nunca las usan.

---

# {{project_name}} (English)

Shipcode starter for `{{challenge_slug}}` in TypeScript.

## What you will build

A command-line coding agent. You run it inside a project with a natural
language task:

```sh
agent "Fix the add function in calc.py"
```

The agent sends the task to a language model over HTTP using the OpenRouter
Chat Completions API (OpenAI-compatible), declares the `read_file`,
`write_file`, and `patch_file` tools, runs the calls the model asks for against
the real files of the current directory, sends the results back, and repeats
until it gets a final answer, which it prints on stdout.

## Requirements

- Node.js 22.18 or newer (runs TypeScript without a build step; tested with
  24) and a POSIX shell (`sh`) with the basic utilities (`mktemp`, `cat`,
  `find`, `sort`...). Linux or macOS.
- The Shipcode CLI for `shipcode test` and `shipcode submit`.
- **You do not need an API key or internet access for the tests.** The
  OpenRouter key is only needed to use your agent with a real model.

Use only what Node.js ships: `fetch` for HTTP, `JSON`, `node:fs`, `node:path`,
and `process`. Do not install dependencies or SDKs.

## Files

- `src/index.ts`: your agent. It is the only file you need to edit (you may
  add modules in `src/`). Node.js runs it directly: use only erasable
  TypeScript syntax (types, interfaces), no `enum` or `namespace`, and import
  other modules with their `.ts` extension.
- `package.json`: minimal project metadata (no dependencies).
- `shipcode.yml`: the command the tests run (`sh harness/run.sh`).
- `harness/`: the test harness and the fake model. **Do not modify it**: the
  tests depend on it.
- `.shipcode/`: the harness keeps a Node compile cache there to speed up the
  tests. It is listed in `.gitignore` and you can delete it at any time.

## How the tests run

Each test sends a scenario, a `sh` script, on stdin. `harness/run.sh`:

1. creates an empty temporary workspace and makes it the current directory;
2. starts a **fake model** on `127.0.0.1` with a free port and exports
   `OPENROUTER_BASE_URL=http://127.0.0.1:<port>/api/v1`;
3. puts your program on the `PATH` as `agent`, plus two helpers:
   - `model-reply [STATUS]` queues, reading stdin, the HTTP body the fake model
     returns for the next request (status 200 by default, or `drop` to close
     the connection without answering);
   - `model-requests [messages [N] | tools [NAME]]` prints what the fake model
     received: method, path, headers, and model; the messages of each request;
     or the declared tools;
4. runs the scenario with `sh -e` and exits with its status.

The harness removes `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, and
`AGENT_MAX_STEPS` from your environment so tests are reproducible. The
expected output is exact: what your agent prints on stdout followed by what
the helpers and scenario commands print. Diagnostics go to stderr.

## First run

The starter is intentionally unfinished: `agent` exits with status 1 and the
message `error: implementa el agente...`, so every test fails at first. Try a
scenario from the root of this folder:

```sh
sh harness/run.sh <<'EOF'
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Hello!"},"finish_reason":"stop"}]}
JSON
agent "Say hello"
model-requests
model-requests messages
EOF
```

Once you finish the first-request stage, you will see `Hello!` followed by the
request the fake model received. To evaluate and record your progress:

```sh
shipcode test
shipcode submit
```

Every `shipcode test` runs the tests of earlier stages again: keep what
already works.

## Using your agent with a real model (optional)

Outside the tests, your agent talks to OpenRouter. Create a key at
<https://openrouter.ai/keys>, keep it in an environment variable (never in the
code or the repository), and run the agent inside a scratch project:

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
mkdir -p /tmp/demo && cd /tmp/demo
printf 'def add(a, b):\n    return a - b\n' > calc.py
node /path/to/{{project_name}}/src/index.ts "Fix the add function in calc.py"
```

| Variable              | Purpose                                 | Default                        |
| --------------------- | --------------------------------------- | ------------------------------ |
| `OPENROUTER_API_KEY`  | Sent as `Authorization: Bearer`         | no header                      |
| `OPENROUTER_MODEL`    | Model to request                        | `openai/gpt-4o-mini`           |
| `OPENROUTER_BASE_URL` | Root of the OpenAI-compatible API       | `https://openrouter.ai/api/v1` |
| `AGENT_MAX_STEPS`     | Maximum model requests per task         | `10`                           |

Real model calls cost credits and their answers vary; Shipcode tests never use
them.
