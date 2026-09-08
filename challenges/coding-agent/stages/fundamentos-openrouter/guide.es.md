## Antes de empezar: Desmitificando los agentes de IA

Si alguna vez has visto a Claude Code, Codex, Aider o Cursor editar código automáticamente en la terminal, es normal preguntarse: _¿cómo funciona esa magia?_.

La respuesta es que **no hay magia**: todo es ingeniería de software. Un agente de código es simplemente un programa normal (escrito en TypeScript, Python, etc.) que se comunica con una API de inteligencia artificial a través de internet, le describe qué herramientas tiene disponibles y ejecuta las acciones que el modelo solicita sobre los archivos del proyecto.

> **Esta es una etapa de lectura conceptual.** No necesitas ejecutar comandos de test en este paso. Léela con calma para asentar los fundamentos y cuando termines usa **Marcar como leída y continuar**.

---

## 1. ¿Qué es un modelo de lenguaje (LLM)?

Un **LLM** (_Large Language Model_) no es un cerebro consciente. Es una función matemática gigantesca entrenada con millones de textos de internet y código abierto.

Desde la perspectiva de un desarrollador, un modelo es un **servicio web por HTTP**:

1. Le envías una lista de mensajes (una conversación en formato JSON).
2. El modelo analiza el texto y calcula cuál es la respuesta más probable y coherente.
3. Te devuelve un mensaje con texto plano o con una solicitud para ejecutar una herramienta (_Tool Call_).

---

## 2. ¿Qué es una API Key y por qué existe?

Para que un servidor sepa quién eres y te permita usar sus servicios, necesita autenticarte.

Una **API Key** (llave de API) es una cadena secreta de caracteres alfanuméricos que actúa como una credencial digital privada. Imagínala como la contraseña maestra o el pasaporte que tu programa presenta en cada petición:

- **Autenticación:** El proveedor confirma que la cuenta existe y está activa.
- **Facturación y cuotas:** Cada vez que el modelo procesa texto (_tokens_), el proveedor descuenta saldo o verifica si estás dentro de tu límite gratuito.
- **Protección contra abusos:** Permite limitar la cantidad de peticiones por minuto (_rate limits_).

### La regla de oro de seguridad (¡Fundamental para Juniors!)

> [!CAUTION]
> **NUNCA subas una API Key a GitHub ni la escribas directamente en el código fuente (`hardcoding`).** Existen bots que escanean repositorios públicos en segundos para robar claves y gastar tu saldo.

**La forma profesional de manejarla:**

1. Guarda la clave en una variable de entorno en tu máquina o en un archivo local `.env`.
2. Agrega `.env` a tu archivo `.gitignore` para que Git jamás lo rastree.
3. En tu código, léela con `process.env.OPENROUTER_API_KEY` (en Node/TypeScript) o `os.environ["OPENROUTER_API_KEY"]` (en Python).

---

## 3. ¿Cómo se consigue una API Key en OpenRouter paso a paso?

1. Ve al sitio oficial de [OpenRouter](https://openrouter.ai).
2. Haz clic en **Sign In** (puedes entrar directamente con tu cuenta de GitHub o Google).
3. En la esquina superior derecha, abre tu perfil y haz clic en **Keys** (o visita `openrouter.ai/keys`).
4. Haz clic en **Create Key**.
5. Asígnale un nombre descriptivo (por ejemplo: `mi-agente-de-codigo`) y confirma.
6. **Copia la clave de inmediato** (suele empezar por `sk-or-v1-...`). Por seguridad, OpenRouter no te la volverá a mostrar completa.
7. Guárdala en un gestor de contraseñas seguro o en tu entorno local.

---

## 4. ¿Qué es un Enrutador de Modelos y por qué usamos OpenRouter?

Imagina que viajas por el mundo y cada país tiene un enchufe eléctrico con forma distinta. Sería agotador comprar un cargador nuevo en cada frontera. Lo ideal es llevar un **adaptador universal**.

Eso es exactamente un **Enrutador de Modelos (Model Router)**:

### El problema de conectarse directamente a un solo proveedor

Si programas tu agente llamando directamente a OpenAI:

- Usas el SDK de OpenAI y pagas a OpenAI.
- Si mañana sale Claude 3.5 Sonnet de Anthropic y es mucho mejor programando, tienes que registrarte en Anthropic, configurar otra tarjeta de crédito, aprender otro SDK y reescribir la mitad de tu código.
- Si la API de OpenAI se cae, tu agente deja de funcionar.

### La ventaja de OpenRouter

OpenRouter es una pasarela y conmutador unificado:

- **Una sola cuenta y una sola API Key:** Con la misma clave puedes acceder a modelos de **Anthropic** (Claude), **OpenAI** (GPT-4o), **DeepSeek** (V3, R1), **Meta** (Llama 3), **Google** (Gemini) y **Mistral**.
- **Cero bloqueo de proveedor (_Vendor Lock-in_):** Cambiar de modelo en tu agente solo requiere cambiar una palabra en la configuración:
  - `"anthropic/claude-3.5-sonnet"`
  - `"deepseek/deepseek-chat"`
  - `"openai/gpt-4o"`
- **Modelos gratuitos para aprender:** OpenRouter ofrece modelos con terminación `:free` (como `meta-llama/llama-3.3-70b-instruct:free`) que puedes usar sin gastar dinero mientras desarrollas y practicas.
- **Enrutamiento por disponibilidad (_Fallback_):** Si un proveedor tiene alta latencia o está caído, OpenRouter puede redirigir la solicitud automáticamente a otro proveedor compatible.

---

## 5. ¿Qué es un SDK vs hacer peticiones HTTP directas?

Para hablar con OpenRouter tienes dos opciones:

### Opción A: Petición HTTP directa (`fetch` o `requests`)

Haces una solicitud POST a `https://openrouter.ai/api/v1/chat/completions` enviando una cabecera `Authorization: Bearer TU_API_KEY` y un cuerpo JSON con el modelo y los mensajes. Es transparente y no requiere librerías externas.

### Opción B: Usar un SDK cliente

Un **SDK** (_Software Development Kit_) es una librería de código que empaqueta las llamadas HTTP, maneja automáticamente la serialización de JSON, gestiona reintentos en caso de cortes de red y te da autocompletado de tipos en tu editor de código.

La gran ventaja de OpenRouter es que adopta el formato estándar de **OpenAI Chat Completions**. Esto significa que puedes usar la librería oficial `openai` en cualquier lenguaje simplemente cambiando la URL base (`baseURL`):

```typescript
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});
```

```python
import os
from openai import OpenAI

client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=os.environ["OPENROUTER_API_KEY"]
)
```

---

## 6. La estructura de una conversación con el modelo

En el estándar de Chat Completions, una conversación se representa como un arreglo de mensajes con cuatro roles principales:

1. `system`: Las instrucciones permanentes que definen quién es el agente, qué puede hacer y cómo debe responder.
2. `user`: La petición o instrucción que escribe el desarrollador humano (ej. _"Corrige el bug en math.py"_).
3. `assistant`: Las respuestas que genera el modelo de lenguaje. Aquí el modelo puede incluir su razonamiento (_Thought_) o una llamada a herramienta (_Tool Call_).
4. `tool`: La respuesta u **observación** que nuestro programa le devuelve al modelo tras ejecutar la herramienta solicitada en el disco.

---

## El camino por delante

En las siguientes etapas construirás paso a paso el corazón de este sistema:

1. Definirás los esquemas de herramientas para que el modelo entienda qué funciones puede invocar.
2. Construirás herramientas seguras de lectura, escritura y parcheo quirúrgico de código.
3. Diseñarás el despachador de herramientas (_Tool Dispatcher_).
4. Orquestarás el ciclo autónomo ReAct que convierte un modelo de lenguaje en un agente de desarrollo real.
