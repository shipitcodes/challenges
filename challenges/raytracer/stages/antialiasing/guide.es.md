## Suavizado de Bordes: Muestreo Múltiple (Antialiasing)

Trazar un solo rayo por el centro de cada píxel produce bordes escalonados y pixelados (_aliasing_ o efecto sierra). El **antialiasing** dispara múltiples rayos dispersos dentro de cada píxel y promedia sus colores para obtener bordes suaves y realistas.

### Modelo mental: Muestreo subpíxel y reproducibilidad

- Para cada píxel $(x, y)$, se disparan $N$ muestras (ej. 10 o 50 muestras).
- Cada muestra añade un desplazamiento pseudoaleatorio dentro del píxel:
  $$u = \frac{x + \text{random()}}{\text{ancho}}, \quad v = \frac{y + \text{random()}}{\text{alto}}$$
- Se promedian los colores recolectados: $\mathbf{C}_{\text{final}} = \frac{1}{N} \sum_{i=1}^N \mathbf{C}_i$.
- **Semilla fija**: Para garantizar pruebas deterministas, el generador de números pseudoaleatorios se inicializa con una semilla fija.

### Tu objetivo en esta etapa

Implementar antialiasing promediando muestras subpíxel para `op: "antialiasing"`.

#### Formato de Entrada

```json
{
  "op": "antialiasing",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "antialiasing",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "antialiasing"` y `fixture`.
2. **Bucle de muestras por píxel**:
   - Dispara $N$ rayos por píxel con desplazamientos aleatorios dentro de $[0, 1)$.
   - Acumula los colores calculados.
   - Divide la suma entre $N$ para obtener el promedio.
3. **Emite la salida**: Escribe `{"capability":"antialiasing","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Promedia múltiples muestras subpíxel por cada píxel.
- ✅ Produce bordes suaves eliminando el pixelado.
