## Convierte el reporte en una decisión

Un F1 más alto puede ocultar más falsas alarmas. Tu equipo busca proteger los mensajes legítimos y seguir detectando spam. Una política de publicación deja claras esas prioridades. El evaluador solo comunica una decisión. Nunca publica un modelo.

Agrega `gate` a `evaluate`. Conserva las entradas de `compare`, las comprobaciones de alineación y las reglas de puntaje. Exige tres campos adicionales, cada uno un entero JSON de 0 a 10000 inclusive, medido en puntos base. Se aplican a la **candidata**. El umbral de clasificación sigue en la escala original de 0 a 100.

```json
{
  "op": "gate",
  "labels": [1, 1, 0, 0],
  "baseline": [80, 50, 55, 20],
  "candidate": [80, 35, 55, 25],
  "threshold": 50,
  "min_precision": 5100,
  "min_recall": 5200,
  "max_drop": 500
}
```

## Revisa todas las reglas en orden

Usa las métricas enteras reportadas en las etapas anteriores. Evalúa las tres reglas aunque ya haya fallado una. Incluye un solo motivo por cada regla incumplida en este orden.

| Motivo        | Cuándo incluirlo                                                  |
| ------------- | ----------------------------------------------------------------- |
| `"precision"` | La precisión de la candidata queda por debajo de `min_precision`. |
| `"recall"`    | La sensibilidad de la candidata queda por debajo de `min_recall`. |
| `"f1_drop"`   | F1 de la referencia menos F1 de la candidata supera `max_drop`.   |

La igualdad cumple cada regla. Una mejora en F1 nunca consume el margen de caída. Un empate puede incumplir un mínimo. Asigna a `allow` el booleano JSON true solo cuando la lista de motivos esté vacía.

## Examina una publicación bloqueada

Aquí la candidata marca dos mensajes y solo uno es spam. Detecta uno de los dos mensajes de spam. Tanto la precisión como la sensibilidad valen 5000, por debajo de los mínimos solicitados. F1 baja de 8000 a 5000, una pérdida de 3000 puntos cuando el límite era 500. Devuelve lo siguiente.

```text
{"allow":false,"reasons":["precision","recall","f1_drop"]}
```

Cambia ambos mínimos a 5000 y el límite a 3000. Los puntajes se mantienen, pero ahora obtienes este resultado.

```text
{"allow":true,"reasons":[]}
```

## Pon a prueba el límite

Envía cada solicitud a `python3 main.py`. Ambas decisiones son evaluaciones exitosas. Emite JSON compacto en el orden indicado, un salto de línea final y código 0, incluso cuando `allow` sea false. Una entrada inválida, incluida una regla faltante o fuera de rango, exige dejar stdout vacío, escribir `error` en stderr y terminar con código 1.

Ejecuta `shipcode test` y confirma que las cuatro operaciones sigan funcionando. Luego ejecuta `shipcode submit`. Antes de reutilizar un reporte, pregúntate si el lote representa el correo que reciben tus usuarios. Cumplir esta política solo describe los ejemplos que mediste.
