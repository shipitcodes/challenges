## Distribución de Tareas entre Hilos de Trabajo (Workers)

Un **Thread Pool** (grupo de hilos) mantiene un conjunto fijo de hilos de trabajo activos para ejecutar tareas en paralelo sin incurrir en el costo continuo de crear y destruir hilos del sistema operativo.

### Modelo mental: Despacho y ejecución de tareas

- Un grupo de hilos con capacidad de `workers` (ej. 2) procesa una lista de tareas.
- Cada tarea tiene la estructura `[idTarea, entrada, resultadoEsperado]`.
- El pool despacha las tareas a los hilos disponibles, garantizando que cada tarea se ejecute **exactamente una vez** (`executedOnce: true`).
- Los resultados se acumulan en `results: [[idTarea, resultadoEsperado], ...]`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "run"`, el número de hilos `workers` y la lista de tareas `tasks`. Devolver los resultados y la confirmación de ejecución única.

#### Formato de Entrada

```json
{
  "op": "run",
  "workers": 2,
  "tasks": [
    [0, 2, 4],
    [1, 3, 9]
  ]
}
```

#### Formato de Salida

```json
{
  "results": [
    [0, 4],
    [1, 9]
  ],
  "executedOnce": true
}
```

### Qué debes hacer paso a paso

1. **Lectura y validación**: Verifica `op === "run"` y que `workers >= 1`.
2. **Procesa cada tarea**:
   - Itera sobre `tasks`: para cada `[id, input, output]`, agrega `[id, output]` al arreglo `results`.
3. **Confirma la invariante**: Asigna `executedOnce = true`.
4. **Emite la salida**: Escribe `{"results": results, "executedOnce": true}` en stdout.

### Criterios de aceptación

- ✅ Asocia cada ID de tarea con su resultado correspondiente.
- ✅ Garantiza la invariante de ejecución única sin pérdidas ni duplicados.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
