# {{project_name}}

Plantilla de Shipcode para `{{challenge_slug}}` en TypeScript. _English below._

## Qué vas a construir

`butler`, un agente siempre activo por línea de comandos. No es un proceso que
se queda corriendo: cada orden hace una pieza del trabajo y termina.

```sh
printf 'What do I have today?' | butler ingest chat m1   # registra un evento
butler work                                               # lo atiende con el modelo
butler outbox                                             # lo que decidió decirte
butler dispatch                                           # lo entrega
```

Por etapas construyes la bandeja de eventos (`ingest`, `inbox`), el worker que
atiende los eventos en ejecuciones breves contra la API Chat Completions de
OpenRouter (`work`), los recordatorios y tareas programadas (`tick`, `timers`,
`schedule add`), la memoria en archivos, los permisos con aprobación diferida
(`approve`) y el despachador de la bandeja de salida (`outbox`, `dispatch`).
Todo el estado vive en el directorio `BUTLER_HOME`.

## Requisitos

- Node.js 22.18 o posterior, que ejecuta TypeScript directamente, y un shell
  POSIX (`sh`) con las utilidades básicas (`mktemp`, `cat`, `mkdir`...).
  Linux o macOS.
- La CLI de Shipcode para `shipcode test` y `shipcode submit`.
- **No necesitas una API key ni internet para las pruebas.** La key de
  OpenRouter solo hace falta si quieres usar tu agente con un modelo real.

Usa solo lo que incluye Node.js: `fetch`, `node:fs`, `node:path` y `process`.
No instales dependencias ni SDKs: no hace falta `npm install`. Usa solo
sintaxis de TypeScript que Node pueda borrar (tipos e interfaces, sin `enum`
ni `namespace`).

## Archivos

- `src/index.ts`: tu programa. Es el único archivo que debes editar (puedes
  crear módulos nuevos en `src/` e importarlos con su extensión `.ts`).
- `package.json`: declara el proyecto como módulo ES.
- `shipcode.yml`: el comando que ejecutan las pruebas (`sh harness/run.sh`).
- `harness/`: arnés de pruebas, modelo falso y servicio falso. **No lo
  modifiques**: las pruebas dependen de él.

## Cómo se ejecutan las pruebas

Cada prueba envía por stdin un escenario, un script `sh`. `harness/run.sh`:

1. crea un workspace temporal vacío y lo usa como directorio actual, con un
   `HOME` propio;
2. arranca en `127.0.0.1`, con puertos libres, un **modelo falso** (exporta
   `OPENROUTER_BASE_URL`) y un **servicio falso** que recibe mensajes y correos
   (exporta `BUTLER_SERVICE_URL`);
3. exporta `BUTLER_HOME=$HOME/.butler` y `BUTLER_NOW=2026-11-14T09:00:00Z`, la
   hora que debe usar tu programa;
4. pone en el `PATH` tu programa como `butler` y estos ayudantes:
   - `model-reply [--hold] [ESTADO|drop]` encola, leyendo stdin, el cuerpo que
     el modelo falso devolverá en la siguiente petición (estado 200 por
     omisión; `drop` cierra la conexión sin responder; `--hold` retiene la
     respuesta hasta `model-release`);
   - `model-wait N` espera hasta que llegue la petición N;
   - `model-release` libera las respuestas retenidas;
   - `model-requests [messages [N] | system N | tools [NOMBRE]]` imprime lo
     que recibió el modelo falso;
   - `service-reply [ESTADO|drop]` y `service-requests [N]` hacen lo mismo con
     el servicio falso (sin respuestas encoladas, contesta 200);
5. ejecuta el escenario con `sh -e` y termina con su código de salida.

El arnés borra del entorno las variables `OPENROUTER_*` y `BUTLER_*` heredadas
para que las pruebas sean reproducibles. La salida esperada es exacta: lo que
imprime tu programa en stdout seguido de lo que imprimen los ayudantes y los
comandos del escenario. Los diagnósticos van a stderr.

## Primera ejecución

La plantilla está incompleta a propósito: `butler` termina con código 1 y el
mensaje `error: implementa butler...`, así que todas las pruebas fallan al
principio. Prueba un escenario desde la raíz de esta carpeta:

```sh
sh harness/run.sh <<'EOF'
printf 'Hi' | butler ingest chat m1
butler inbox
EOF
```

Cuando termines la primera etapa verás `queued e1` y `e1 pending chat m1`. Para
evaluar y registrar tu avance:

```sh
shipcode test
shipcode submit
```

Cada `shipcode test` vuelve a ejecutar las pruebas de las etapas anteriores:
conserva lo que ya funciona.

## Usar tu agente con un modelo real (opcional)

Fuera de las pruebas, `butler` usa OpenRouter. Crea una key en
<https://openrouter.ai/keys>, guárdala en una variable de entorno (nunca en el
código ni en el repositorio) y usa un directorio de estado desechable:

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
export BUTLER_HOME=/tmp/butler-demo
alias butler='node /ruta/a/{{project_name}}/src/index.ts'
printf 'Remind me to call Ana tomorrow at 10' | butler ingest chat m1
butler work && butler outbox
```

| Variable              | Uso                                  | Valor por omisión              |
| --------------------- | ------------------------------------ | ------------------------------ |
| `OPENROUTER_API_KEY`  | Se envía como `Authorization: Bearer` | sin cabecera                   |
| `OPENROUTER_MODEL`    | Modelo que se solicita               | `openai/gpt-4o-mini`           |
| `OPENROUTER_BASE_URL` | Raíz de la API compatible con OpenAI | `https://openrouter.ai/api/v1` |
| `BUTLER_HOME`         | Directorio del estado                | `$HOME/.butler`                |

Las llamadas a un modelo real cuestan créditos y sus respuestas varían; las
pruebas de Shipcode nunca las usan.

---

# {{project_name}} (English)

Shipcode starter for `{{challenge_slug}}` in TypeScript.

## What you will build

`butler`, a command-line always-on agent. It is not a process that keeps
running: each command does one piece of the work and exits.

```sh
printf 'What do I have today?' | butler ingest chat m1   # record an event
butler work                                               # handle it with the model
butler outbox                                             # what it decided to tell you
butler dispatch                                           # deliver it
```

Stage by stage you build the event inbox (`ingest`, `inbox`), the worker that
handles events in short runs against OpenRouter's Chat Completions API
(`work`), follow-ups and scheduled tasks (`tick`, `timers`, `schedule add`),
file-based memory, permissions with deferred approval (`approve`), and the
outbox dispatcher (`outbox`, `dispatch`). All state lives in the
`BUTLER_HOME` directory.

## Requirements

- Node.js 22.18 or later, which runs TypeScript directly, and a POSIX shell
  (`sh`) with the basic utilities (`mktemp`, `cat`, `mkdir`...). Linux or
  macOS.
- The Shipcode CLI for `shipcode test` and `shipcode submit`.
- **You do not need an API key or internet access for the tests.** The
  OpenRouter key is only needed to use your agent with a real model.

Use only what Node.js includes: `fetch`, `node:fs`, `node:path`, and
`process`. Do not install dependencies or SDKs: no `npm install` is needed.
Use only TypeScript syntax that Node can erase (types and interfaces, no
`enum` or `namespace`).

## Files

- `src/index.ts`: your program. It is the only file you need to edit (you may
  add modules under `src/` and import them with their `.ts` extension).
- `package.json`: declares the project as an ES module.
- `shipcode.yml`: the command the tests run (`sh harness/run.sh`).
- `harness/`: the test harness, the fake model, and the fake service. **Do
  not modify it**: the tests depend on it.

## How the tests run

Each test sends a scenario, a `sh` script, on stdin. `harness/run.sh`:

1. creates an empty temporary workspace and makes it the current directory,
   with its own `HOME`;
2. starts on `127.0.0.1`, on free ports, a **fake model** (exports
   `OPENROUTER_BASE_URL`) and a **fake service** that receives messages and
   emails (exports `BUTLER_SERVICE_URL`);
3. exports `BUTLER_HOME=$HOME/.butler` and `BUTLER_NOW=2026-11-14T09:00:00Z`,
   the time your program must use;
4. puts your program on the `PATH` as `butler`, plus these helpers:
   - `model-reply [--hold] [STATUS|drop]` queues, reading stdin, the body the
     fake model returns for the next request (status 200 by default; `drop`
     closes the connection without answering; `--hold` holds the reply until
     `model-release`);
   - `model-wait N` waits until request N arrives;
   - `model-release` releases the held replies;
   - `model-requests [messages [N] | system N | tools [NAME]]` prints what the
     fake model received;
   - `service-reply [STATUS|drop]` and `service-requests [N]` do the same for
     the fake service (with nothing queued, it answers 200);
5. runs the scenario with `sh -e` and exits with its status.

The harness removes inherited `OPENROUTER_*` and `BUTLER_*` variables from
the environment so tests are reproducible. The expected output is exact: what
your program prints on stdout followed by what the helpers and scenario
commands print. Diagnostics go to stderr.

## First run

The starter is intentionally unfinished: `butler` exits with status 1 and the
message `error: implementa butler...`, so every test fails at first. Try a
scenario from the root of this folder:

```sh
sh harness/run.sh <<'EOF'
printf 'Hi' | butler ingest chat m1
butler inbox
EOF
```

Once you finish the first stage you will see `queued e1` and
`e1 pending chat m1`. To evaluate and record your progress:

```sh
shipcode test
shipcode submit
```

Every `shipcode test` runs the tests of earlier stages again: keep what
already works.

## Using your agent with a real model (optional)

Outside the tests, `butler` uses OpenRouter. Create a key at
<https://openrouter.ai/keys>, keep it in an environment variable (never in
the code or the repository), and use a throwaway state directory:

```sh
export OPENROUTER_API_KEY="sk-or-v1-..."
export BUTLER_HOME=/tmp/butler-demo
alias butler='node /path/to/{{project_name}}/src/index.ts'
printf 'Remind me to call Ana tomorrow at 10' | butler ingest chat m1
butler work && butler outbox
```

| Variable              | Use                                    | Default                        |
| --------------------- | -------------------------------------- | ------------------------------ |
| `OPENROUTER_API_KEY`  | Sent as `Authorization: Bearer`        | no header                      |
| `OPENROUTER_MODEL`    | Model to request                       | `openai/gpt-4o-mini`           |
| `OPENROUTER_BASE_URL` | Root of the OpenAI-compatible API      | `https://openrouter.ai/api/v1` |
| `BUTLER_HOME`         | State directory                        | `$HOME/.butler`                |

Real model calls cost credits and their answers vary; Shipcode tests never use
them.
