## Vectores Normales y Agregación de Escena (Hittable List)

Para calcular la iluminación y el sombreado de un objeto tridimensional, es necesario conocer el **vector normal** a la superficie en el punto de impacto. Además, una escena completa contiene múltiples objetos y debe encontrar el impacto más cercano a la cámara.

### Modelo mental: Vector normal y el impacto más cercano

1. **Normal en la superficie de la esfera**:
   En el punto de impacto $\mathbf{P}$:
   $$\mathbf{N} = \frac{\mathbf{P} - \mathbf{C}}{R}$$
   El vector normal siempre se normaliza a longitud unitaria y apunta hacia afuera.
2. **Lista de objetos de la escena**:
   - Se itera sobre todos los objetos de la escena.
   - Se actualiza $t_{\max}$ dinámicamente con el valor de $t$ del impacto encontrado más cercano.
   - De esta forma, los objetos más cercanos ocultan naturalmente a los objetos que están detrás (_depth buffering_ implícito).

### Tu objetivo en esta etapa

Calcular normales unitarias y resolver el impacto más cercano en la escena para `op: "normals-scene"`.

#### Formato de Entrada

```json
{
  "op": "normals-scene",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "normals-scene",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "normals-scene"` y `fixture`.
2. **Calcula la normal**: $\mathbf{N} = (\mathbf{P} - \mathbf{C}) / R$.
3. **Agrega objetos en una lista**:
   - Itera por todos los objetos manteniendo el $t$ más cercano.
   - Registra el punto de impacto, la normal y el material.
4. **Emite la salida**: Escribe `{"capability":"normals-scene","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Calcula vectores normales unitarios en el punto de impacto.
- ✅ Resuelve la oclusión seleccionando el objeto más cercano.
