## El corazón de los agentes: el ciclo ReAct

El patrón **ReAct** (_Reasoning + Acting_) es la arquitectura que da vida a agentes como Claude Code, Codex, Pi y OpenCode. En lugar de generar código en una sola respuesta ciega, el agente opera en un bucle iterativo:

1. **Pensamiento (Thought):** El modelo evalúa el estado del proyecto y formula un plan.
2. **Acción (Action):** El modelo emite una llamada a una herramienta (`read_file`, `write_file`, `patch_file` o `finish`).
3. **Observación (Observation):** El runtime ejecuta la herramienta sobre el workspace y devuelve el resultado.
4. **Iteración:** El bucle se repite hasta que el modelo decide terminar (`finish`) o se alcanza la cuota de seguridad (`max_steps`).

### El protocolo de entrada y salida

Entrada por stdin:

```json
{
  "op": "run_agent",
  "task": "Corrige el bug en calc.py",
  "max_steps": 5,
  "workspace": {
    "calc.py": "def add(a, b):\n    return a - b\n"
  },
  "model_turns": [
    {
      "thought": "Leo calc.py.",
      "action": { "tool": "read_file", "args": { "path": "calc.py" } }
    },
    {
      "thought": "Corrijo el operador.",
      "action": {
        "tool": "patch_file",
        "args": {
          "path": "calc.py",
          "old_str": "return a - b",
          "new_str": "return a + b"
        }
      }
    },
    {
      "thought": "Tarea completa.",
      "action": {
        "tool": "finish",
        "args": { "message": "Operador corregido." }
      }
    }
  ]
}
```

Salida exitosa en stdout (JSON compacto ordenado alfabéticamente):

```json
{
  "final_message": "Operador corregido.",
  "status": "completed",
  "steps": 3,
  "workspace": { "calc.py": "def add(a, b):\n    return a + b\n" }
}
```

Campos requeridos:

- `final_message`: mensaje final provisto en la acción `finish` (o mensaje de límite excedido).
- `status`: `"completed"` si finalizó normalmente, o `"max_steps_exceeded"` si se agotaron los pasos.
- `steps`: cantidad de pasos ejecutados.
- `workspace`: estado final del workspace tras aplicar las modificaciones.

### Reglas de parada y límites

- Si `action.tool === "finish"`, concluye de inmediato con status `"completed"`.
- Si se ejecutan `max_steps` sin que el modelo llame a `finish`, detén el bucle y devuelve status `"max_steps_exceeded"` con `final_message: "Maximum steps reached"`.
- Cada llamada a herramienta actualiza el workspace acumulativamente para los siguientes pasos.

### Criterios de aceptación

- Orquesta turnos secuenciales invocando las herramientas correspondientes.
- Actualiza el workspace en memoria a lo largo de los turnos.
- Concluye con éxito al invocar `finish`.
- Detiene la ejecución limpia cuando se alcanza `max_steps`.
