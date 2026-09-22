## Métricas de Distancia: Euclidiana y Coseno

La similitud entre embeddings se mide calculando la distancia geométrica entre sus vectores en el espacio multidimensional.

### Modelo mental: Fórmulas de distancia

1. **Distancia Euclidiana ($L_2$)**:
   $$d(a, b) = \sqrt{sum_{i=1}^n (a_i - b_i)^2}$$
2. **Distancia Coseno**:
   Mide la diferencia angular independientemente de la magnitud de los vectores:
   $$d_{\text{cos}}(a, b) = 1 - \frac{a \cdot b}{|a| |b|} = 1 - \frac{\sum a_i b_i}{\sqrt{\sum a_i^2} \sqrt{\sum b_i^2}}$$
   - **Caso especial vector cero**: Si la norma de cualquiera de los dos vectores es $0$ ($|a| = 0$ o $|b| = 0$), el ángulo es indefinido. Debe devolver:
     `{"error": "cosine distance is undefined for a zero vector"}`.

### Tu objetivo en esta etapa

Leer comandos `op: "distance"` con la métrica `"euclidean"` o `"cosine"` y los vectores `a` y `b`. Devolver la distancia numérica en `distance`.

#### Formato de Entrada

```json
{ "op": "distance", "metric": "euclidean", "a": [0, 0], "b": [3, 4] }
```

#### Formato de Salida

```json
{ "distance": 5 }
```

### Qué debes hacer paso a paso

1. **Para `metric === "euclidean"`**:
   - Suma los cuadrados de las diferencias: `sum = sum((a[i] - b[i]) ** 2)`.
   - Devuelve `{"distance": Math.sqrt(sum)}`.
2. **Para `metric === "cosine"`**:
   - Calcula las normas: `normA = Math.sqrt(sum(a[i]**2))`, `normB = Math.sqrt(sum(b[i]**2))`.
   - Si `normA === 0 || normB === 0`: emite `{"error": "cosine distance is undefined for a zero vector"}`.
   - Calcula producto punto: `dot = sum(a[i] * b[i])`.
   - Distancia: `dist = 1 - (dot / (normA * normB))`.
   - Redondea a 6 decimales si es necesario (`Math.round(dist * 1e6) / 1e6`).
   - Devuelve `{"distance": dist}`.

### Criterios de aceptación

- ✅ Calcula distancias euclidianas exactas.
- ✅ Calcula distancia coseno normalizada.
- ✅ Rechaza vectores de magnitud cero en distancia coseno.
