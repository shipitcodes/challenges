## Intersección Rayo-Esfera (Cálculo de Raíces Cuadráticas)

La esfera es la figura geométrica más común en trazadores de rayos debido a su elegante formulación matemática mediante una ecuación cuadrática.

### Modelo mental: Deducción matemática de la colisión

Una esfera con centro $\mathbf{C}$ y radio $R$ cumple $(\mathbf{P} - \mathbf{C}) \cdot (\mathbf{P} - \mathbf{C}) = R^2$.
Sustituyendo el rayo $\mathbf{P}(t) = \mathbf{A} + t \mathbf{b}$:
$$a t^2 + b t + c = 0$$
Donde:

- $\mathbf{oc} = \mathbf{A} - \mathbf{C}$
- $a = \mathbf{b} \cdot \mathbf{b}$
- $b = 2 (\mathbf{oc} \cdot \mathbf{b})$
- $c = (\mathbf{oc} \cdot \mathbf{oc}) - R^2$
- Discriminante: $\Delta = b^2 - 4ac$

**Evaluación del discriminante**:

- $\Delta < 0$: El rayo no toca la esfera.
- $\Delta \ge 0$: El rayo intersecta en $t = \frac{-b \pm \sqrt{\Delta}}{2a}$.
- **Selección de raíz**: Se debe seleccionar la menor raíz $t$ que se encuentre dentro del intervalo válido $[t_{\min}, t_{\max}]$ (descartando intersecciones detrás de la cámara con $t < t_{\min}$).

### Tu objetivo en esta etapa

Calcular la intersección exacta entre rayos y esferas para `op: "sphere-hit"`.

#### Formato de Entrada

```json
{
  "op": "sphere-hit",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "sphere-hit",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "sphere-hit"` y `fixture`.
2. **Resuelve la ecuación cuadrática**:
   - Calcula coeficientes $a$, $b$, $c$ y el discriminante.
   - Si $\Delta < 0$, no hay colisión.
   - Evalúa la raíz cercana $t_1$; si cae fuera de $[t_{\min}, t_{\max}]$, prueba con la raíz lejana $t_2$.
3. **Emite la salida**: Escribe `{"capability":"sphere-hit","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Resuelve colisiones rayo-esfera con precisión analítica.
- ✅ Elige la raíz válida más cercana dentro de $[t_{\min}, t_{\max}]$.
