## Álgebra Vectorial 3D y Colores Lineales

Un trazador de rayos (_Raytracer_) simula el transporte de la luz mediante cálculos geométricos en el espacio tridimensional. En esta etapa implementarás la estructura de vectores 3D y las operaciones algebraicas indispensables, así como la representación de colores en espacio lineal.

### Modelo mental: Operaciones fundamentales con Vec3

Un vector $\mathbf{v} = (x, y, z)$ representa posiciones, direcciones y colores RGB:

- **Suma y Resta**: $\mathbf{u} \pm \mathbf{v} = (u_x \pm v_x, u_y \pm v_y, u_z \pm v_z)$.
- **Escalamiento por escalar**: $s \mathbf{v} = (s x, s y, s z)$.
- **Producto Punto (Dot Product)**: $\mathbf{u} \cdot \mathbf{v} = u_x v_x + u_y v_y + u_z v_z$. Mide el ángulo y la proyección entre dos vectores.
- **Producto Cruz (Cross Product)**: $\mathbf{u} \times \mathbf{v} = (u_y v_z - u_z v_y, u_z v_x - u_x v_z, u_x v_y - u_y v_x)$. Produce un vector perpendicular a ambos.
- **Longitud y Normalización**: $\|\mathbf{v}\| = \sqrt{\mathbf{v} \cdot \mathbf{v}}$. El vector unitario es $\hat{\mathbf{v}} = \mathbf{v} / \|\mathbf{v}\|$.
- **Color Lineal**: Canales flotantes $[0.0, 1.0]$ para rojo, verde y azul.

### Tu objetivo en esta etapa

Procesar `op: "vectors"`, implementando y verificando todas las operaciones vectoriales 3D y colores lineales.

#### Formato de Entrada

```json
{
  "op": "vectors",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "vectors",
  "status": "ok"
}
```

Si la entrada contiene un JSON inválido, un `op` desconocido o no incluye `fixture`, emite `error` en stderr y sal con código 1.

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "vectors"` y `fixture`.
2. **Implementa la clase/estructura `Vec3`**:
   - Métodos para suma, resta, producto escalar, producto punto y producto cruz.
   - Cálculo de magnitud y vector unitario (con protección contra división por cero).
3. **Representación de color**: Asocia canales RGB flotantes con operaciones de mezcla por componentes.
4. **Emite la salida**: Escribe `{"capability":"vectors","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Implementa suma, resta, producto punto, cruz y normalización.
- ✅ Representa colores lineales en punto flotante.
