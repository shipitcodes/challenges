## Rayos y Cámara Virtual (Pin-hole Camera)

Un rayo es una línea semirrecta parametrizada por un punto de origen $\mathbf{A}$ y un vector de dirección $\mathbf{b}$:
$$\mathbf{P}(t) = \mathbf{A} + t \mathbf{b} \quad (t \ge 0)$$
La cámara virtual proyecta las coordenadas de cada píxel de la pantalla hacia rayos en el espacio tridimensional.

### Modelo mental: Proyección de la pantalla al mundo 3D

1. **Origen de la cámara**: Punto donde se ubica el ojo del observador (ej. $(0, 0, 0)$).
2. **Plano de proyección (Viewport)**: Rectángulo virtual en el espacio tridimensional frente a la cámara (ej. a distancia focal $d = 1.0$).
3. **Mapeo de píxeles**:
   - Para un píxel en $(x, y)$, se calculan coordenadas normalizadas $(u, v) \in [0, 1]$.
   - El punto sobre el viewport se calcula interpolando las esquinas.
   - El rayo primario tiene origen en la cámara y dirección hacia el punto del viewport: $\mathbf{d} = \mathbf{P}_{uv} - \mathbf{origin}$.

### Tu objetivo en esta etapa

Generar rayos primarios proyectados desde la cámara virtual para `op: "rays-camera"`.

#### Formato de Entrada

```json
{
  "op": "rays-camera",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "rays-camera",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "rays-camera"` y `fixture`.
2. **Define la estructura `Ray`**: Origen, dirección y función de evaluación $\mathbf{P}(t)$.
3. **Configura la cámara**:
   - Define el ancho del viewport con relación de aspecto (_aspect ratio_).
   - Calcula vectores horizontales y verticales del viewport.
   - Mapea píxeles a direcciones de rayos normalizadas.
4. **Emite la salida**: Escribe `{"capability":"rays-camera","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Construye rayos con origen y dirección.
- ✅ Mapea coordenadas de pantalla a rayos en el espacio tridimensional.
