## Una exactitud alta puede ocultar un filtro inútil

Imagina 100 mensajes y solo uno de spam. Un filtro que marca todo como legítimo acierta 99 veces, pero deja pasar todo el spam. Necesitas saber cuántos mensajes marcados eran spam y cuánto spam escapó.

Agrega `metrics` a `evaluate`. Reutiliza los conteos de la matriz de confusión y toda la validación de la etapa anterior. La entrada conserva las listas alineadas y el umbral inclusivo.

```json
{
  "op": "metrics",
  "labels": [1, 1, 0, 0, 0],
  "scores": [80, 70, 60, 10, 40],
  "threshold": 50
}
```

## Elige el denominador

Cada fracción responde una pregunta distinta. Aquí `N` es el total de mensajes.

| Clave       | Pregunta                                            | Fracción                  |
| ----------- | --------------------------------------------------- | ------------------------- |
| `accuracy`  | ¿Qué proporción de predicciones fue correcta?       | `(tp + tn) / N`           |
| `precision` | De los mensajes marcados, ¿cuántos eran spam?       | `tp / (tp + fp)`          |
| `recall`    | De todo el spam, ¿cuánto detectaste?                | `tp / (tp + fn)`          |
| `f1`        | ¿Qué equilibrio hay entre precisión y sensibilidad? | `2*tp / (2*tp + fp + fn)` |

F1 es la media armónica de precisión y sensibilidad. Para obtener un valor alto, ambas deben ser altas. Los verdaderos negativos nunca entran en su fórmula. En este evaluador, si un denominador vale cero, esa métrica vale **0**, incluso si todos los mensajes eran legítimos y se clasificaron bien.

## Reporta puntos base

Un punto base equivale a 0.01 puntos porcentuales. Multiplica cada numerador por 10,000 antes de dividirlo entre su denominador y redondea hacia abajo a un entero. Un resultado perfecto vale 10000. Usa los conteos directamente para F1. Si combinas precisión y sensibilidad ya truncadas, puedes perder un punto.

Aquí el filtro marca tres mensajes. Dos son spam, uno es legítimo y los dos que no marcó son legítimos. La exactitud es cuatro quintos, la precisión es dos tercios, la sensibilidad es perfecta y F1 vale cuatro quintos. El resultado exacto respeta este orden de claves.

```text
{"accuracy":8000,"precision":6666,"recall":10000,"f1":8000}
```

Sube el umbral por encima de 80. Si las cuatro métricas quedan en cero, revisa qué pasó con los correos legítimos.

## Verifica en tu computadora

Envía el ejemplo a `python3 main.py`. Escribe JSON compacto con un salto de línea final y termina con código 0. Para solicitudes inválidas conserva stdout vacío, `error` en stderr y código 1. Ejecuta `shipcode test` para esta etapa y la operación anterior, luego `shipcode submit`.
