## Fundamentos: La regla de la cadena y la retropropagación sin miedo

La [retropropagación](https://es.wikipedia.org/wiki/Retropropagaci%C3%B3n "Algoritmo para entrenar redes neuronales que calcula los gradientes de la función de costo respecto a cada parámetro utilizando la regla de la cadena") (_backpropagation_) suele presentarse como algo intimidante, pero su núcleo es una idea intuitiva: **rastrear la causa de un error hacia atrás**.

Imagina una cadena de engranajes: giras una perilla (peso $w$), que mueve una rueda (combinación lineal $z$), que activa una válvula (sigmoide $\hat{y}$), que finalmente afecta la presión del sistema (pérdida $L$). Si la presión final es incorrecta, ¿cuánto debes girar la perilla inicial?

La **regla de la cadena del cálculo** dice simplemente que multiplicamos las tasas de cambio de cada eslabón de la cadena:

$$\frac{\partial L}{\partial w_j} = \frac{\partial L}{\partial \hat{y}} \cdot \frac{\partial \hat{y}}{\partial z} \cdot \frac{\partial z}{\partial w_j}$$

### Desglosemos cada eslabón con total claridad:

1. **Eslabón 1 (¿Cómo cambia la pérdida respecto a la predicción?)**:
   Para la pérdida cuadrática individual $L = \frac{1}{2}(\hat{y} - y)^2$, su derivada es sencillamente:
   $$\frac{\partial L}{\partial \hat{y}} = \hat{y} - y$$
2. **Eslabón 2 (¿Cómo cambia la activación sigmoide respecto a $z$?)**:
   Una de las propiedades matemáticas más hermosas de la función sigmoide es que su derivada se calcula usando su propio valor de salida:
   $$\frac{\partial \hat{y}}{\partial z} = \hat{y} \cdot (1 - \hat{y})$$
3. **Eslabón 3 (¿Cómo cambia la suma lineal respecto al peso $w_j$ o al sesgo $b$?)**:
   Como $z = w_1 x_1 + \dots + w_j x_j + b$:
   $$\frac{\partial z}{\partial w_j} = x_j, \quad \frac{\partial z}{\partial b} = 1$$

Al multiplicar los dos primeros eslabones obtenemos el término de error local $\delta$:

$$\delta = (\hat{y} - y) \cdot \hat{y} \cdot (1 - \hat{y})$$

Y por lo tanto, el gradiente para cada parámetro en una muestra es:
$$\text{Gradiente de } w_j = \delta \cdot x_j$$
$$\text{Gradiente de } b = \delta \cdot 1 = \delta$$

## ¿Qué es una época (_epoch_)?

Una **época** es una pasada completa a través de todos los ejemplos del conjunto de entrenamiento:

1. Para cada muestra del lote, calculamos la predicción y acumulamos sus gradientes y su pérdida.
2. Al terminar todas las muestras, calculamos el **gradiente promedio** dividiendo entre el total de muestras $N$.
3. Actualizamos los pesos y el sesgo usando la regla de gradiente que programaste en la etapa anterior.

## Tu objetivo en esta etapa

Cuando la entrada contenga `"op": "train-epoch"`, procesa:

- `learning_rate`: tasa de aprendizaje $\alpha$
- `weights`: lista de pesos actuales $[w_1, \dots, w_d]$
- `bias`: sesgo actual $b$
- `samples`: lista de muestras, cada una con formato `{"x": [x_1, ..., x_d], "y": y_target}`

### Algoritmo del bucle paso a paso

1. Inicializa `total_loss = 0.0`, `grad_w = [0.0] * d`, `grad_b = 0.0`.
2. Para cada muestra `s` en `samples`:
   - Calcula $z = \sum_{j=1}^{d} (w_j \cdot s.x_j) + b$.
   - Calcula $\hat{y} = \frac{1}{1 + e^{-z}}$.
   - Suma a `total_loss` la pérdida individual: $0.5 \times (\hat{y} - s.y)^2$.
   - Calcula el delta: $\delta = (\hat{y} - s.y) \times \hat{y} \times (1.0 - \hat{y})$.
   - Para cada peso $j$: suma $\delta \times s.x_j$ en `grad_w[j]`.
   - Suma $\delta$ en `grad_b`.
3. Calcula el promedio dividiendo entre $N = \text{len}(samples)$:
   - `mean_loss = total_loss / N`
   - `grad_w_mean[j] = grad_w[j] / N`
   - `grad_b_mean = grad_b / N`
4. Actualiza los parámetros:
   - $w_j' = w_j - \alpha \cdot \text{grad\_w\_mean}[j]$
   - $b' = b - \alpha \cdot \text{grad\_b\_mean}$

## Implementación práctica y consejos de código

- **Estructura recomendada en Python**:
  ```python
  n = len(samples)
  d = len(weights)
  total_loss = 0.0
  grad_w = [0.0] * d
  grad_b = 0.0

  for s in samples:
      x, y = s["x"], s["y"]
      z = sum(xi * wi for xi, wi in zip(x, weights)) + bias
      y_hat = 1.0 / (1.0 + math.exp(-z))
      total_loss += 0.5 * ((y_hat - y) ** 2)
      delta = (y_hat - y) * y_hat * (1.0 - y_hat)
      for j in range(d):
          grad_w[j] += delta * x[j]
      grad_b += delta

  new_w = [round_value(weights[j] - lr * (grad_w[j] / n)) for j in range(d)]
  new_b = round_value(bias - lr * (grad_b / n))
  mean_loss = round_value(total_loss / n)

  return {
      "bias": new_b,
      "loss": mean_loss,
      "weights": new_w
  }
  ```
- **Estructura recomendada en TypeScript**:
  ```typescript
  const n = samples.length;
  const d = weights.length;
  let totalLoss = 0;
  const gradW = new Array(d).fill(0);
  let gradB = 0;

  for (const s of samples) {
    let z = bias;
    for (let j = 0; j < d; j++) z += s.x[j] * weights[j];
    const yHat = 1 / (1 + Math.exp(-z));
    totalLoss += 0.5 * (yHat - s.y) ** 2;
    const delta = (yHat - s.y) * yHat * (1 - yHat);
    for (let j = 0; j < d; j++) gradW[j] += delta * s.x[j];
    gradB += delta;
  }

  const newW = weights.map((w, j) => roundValue(w - lr * (gradW[j] / n)));
  const newB = roundValue(bias - lr * (gradB / n));
  const meanLoss = roundValue(totalLoss / n);

  return {
    bias: newB,
    loss: meanLoss,
    weights: newW,
  };
  ```

## Reglas de validación y salida

1. Si `samples` está vacío o la dimensión del vector `x` de alguna muestra no coincide con `weights`, emite `error` en `stderr` y sal con código `1`.
2. Redondea todos los flotantes a 4 decimales con `round_value` (los enteros o cero se emiten como enteros, ej. `0`).
3. Emite el JSON con claves ordenadas alfabéticamente (`"bias"`, `"loss"`, `"weights"`):
   ```json
   { "bias": 0, "loss": 0.125, "weights": [0.0063, -0.0063] }
   ```
