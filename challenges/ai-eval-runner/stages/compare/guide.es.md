## Compara en igualdad de condiciones

El modelo de ayer puede ganar si le das ejemplos fáciles y al de hoy le das ejemplos difíciles. Así no puedes saber qué cambio se debe al modelo. Evalúa ambas versiones con exactamente los mismos mensajes etiquetados.

Agrega `compare` a `evaluate`. Conserva la lista no vacía de etiquetas binarias `labels` y el entero `threshold` de 0 a 100. Sustituye `scores` por dos listas obligatorias de puntajes enteros de 0 a 100. La versión actual aporta `baseline` y la propuesta aporta `candidate`. Ambas listas deben coincidir con `labels` en longitud y orden de mensajes. Aplica a las dos el mismo umbral inclusivo. Valida cada lista aunque la otra versión tenga una calificación perfecta.

```json
{
  "op": "compare",
  "labels": [1, 1, 0, 0],
  "baseline": [80, 35, 55, 25],
  "candidate": [80, 50, 55, 20],
  "threshold": 50
}
```

## Sigue los mensajes que cambiaron

El segundo mensaje es spam. Su puntaje pasa de 35 a exactamente 50, así que la candidata detecta un mensaje que la referencia dejó pasar. El cuarto también cambia de puntaje, pero sigue por debajo del umbral.

- La referencia tiene un verdadero positivo, un falso positivo y un falso negativo. Su F1 vale 5000 puntos base.
- La candidata tiene dos verdaderos positivos, un falso positivo y ningún falso negativo. Su F1 vale 8000 puntos base.

Calcula cada F1 por separado con las reglas de la etapa anterior, incluida la del denominador en cero. Para obtener `delta`, resta el **entero reportado de la referencia** al **entero reportado de la candidata**. Por ejemplo, pasar de 6666 a 8000 da 1334, aunque restar las fracciones sin truncarlas diera otro valor.

## Identifica a la versión ganadora

Devuelve `"candidate"` para una diferencia positiva, `"baseline"` para una negativa y `"tie"` para cero. Solo cuenta F1. Dos modelos pueden empatar aunque hagan predicciones distintas.

```text
{"baseline_f1":5000,"candidate_f1":8000,"delta":3000,"winner":"candidate"}
```

Intercambia las listas de puntajes. Los valores de F1 deben cambiar de lugar y el signo debe invertirse. Si gana la misma versión, revisa si usaste un valor absoluto o reutilizaste un contador.

## Verifica tu reporte

Envía la solicitud a `python3 main.py`. Escribe una línea de JSON compacto en el orden mostrado con un salto de línea final y termina con código 0. Conserva el contrato de error para entradas inválidas, incluidas listas faltantes y umbrales booleanos. Deja stdout vacío, incluye `error` en stderr y termina con código 1. Mantén `confusion` y `metrics` en funcionamiento. Ejecuta `shipcode test` y después `shipcode submit`.
