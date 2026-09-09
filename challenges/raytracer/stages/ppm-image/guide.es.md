## Generación de Imágenes en Formato PPM (P3)

El formato **PPM (Portable Pixmap)** en modo texto (P3) es el estándar más simple para generar imágenes rasterizadas sin dependencias externas de compresión gráfica.

### Modelo mental: Cabecera y Matriz de Píxeles PPM P3

1. **Cabecera**:
   ```text
   P3
   <ancho> <alto>
   255
   ```
2. **Cuerpo de píxeles**:
   - Se escriben filas de arriba hacia abajo ($y = 0 \dots \text{alto}-1$).
   - En cada fila, de izquierda a derecha ($x = 0 \dots \text{ancho}-1$).
   - Cada píxel contiene 3 enteros entre 0 y 255 para R, G y B separados por espacios: `r g b`.
   - Conversión de flotante a entero con acotamiento (_clamping_): $\text{int}(\text{clamp}(c, 0, 1) \times 255.999)$.

### Tu objetivo en esta etapa

Serializar buffers de imagen a formato PPM válido y acotado para `op: "ppm-image"`.

#### Formato de Entrada

```json
{
  "op": "ppm-image",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "ppm-image",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "ppm-image"` y `fixture`.
2. **Construye la cabecera**: Escribe el identificador mágico `P3`, las dimensiones de ancho/alto y el valor máximo `255`.
3. **Convierte y escribe píxeles**:
   - Acota los valores flotantes a $[0.0, 1.0]$.
   - Multiplica por 255.999 y castea a entero de 8 bits.
4. **Emite la salida**: Escribe `{"capability":"ppm-image","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Genera cabecera PPM válida `P3\n<ancho> <alto>\n255`.
- ✅ Acota los valores de color estrictamente entre 0 y 255.
