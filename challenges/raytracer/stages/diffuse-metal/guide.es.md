## Materiales Difusos (Lambertian) y Metálicos (Specular)

Los materiales definen cómo interactúa un rayo de luz al chocar contra una superficie: absorbiendo energía, dispersándose de forma mate (_difuso_) o reflejándose como un espejo (_metálico_).

### Modelo mental: Dispersión de rayos y conservación de energía

1. **Material Difuso (Lambertiano)**:
   - La luz se dispersa en una dirección aleatoria en el hemisferio definido por la normal:
     $$\mathbf{d}_{\text{dispersado}} = \mathbf{N} + \mathbf{S}_{\text{aleatorio}}$$
   - Atenúa el color del rayo multiplicándolo por el albedo del material.
2. **Material Metálico (Especular)**:
   - La luz se refleja según la ley de reflexión:
     $$\mathbf{r} = \mathbf{v} - 2 (\mathbf{v} \cdot \mathbf{N}) \mathbf{N}$$
   - Soporta rugosidad (_fuzz_): perturba la dirección reflejada sumando una pequeña esfera aleatoria escalada por el parámetro de rugosidad.

### Tu objetivo en esta etapa

Implementar materiales Lambertianos y metálicos con reflexión para `op: "diffuse-metal"`.

#### Formato de Entrada

```json
{
  "op": "diffuse-metal",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "diffuse-metal",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "diffuse-metal"` y `fixture`.
2. **Implementa material Difuso**: Dispersa rayos en el hemisferio de la normal y atenúa por albedo.
3. **Implementa material Metálico**: Refleja el vector del rayo con parámetro opcional de rugosidad.
4. **Emite la salida**: Escribe `{"capability":"diffuse-metal","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Simula dispersión difusa lambertiana.
- ✅ Simula reflexión especular metálica.
