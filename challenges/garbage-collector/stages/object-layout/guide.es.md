## Disposición de Objetos en Memoria (Object Layout)

Cada objeto almacenado en el heap contiene una cabecera (_header_) con metadatos del recolector y un cuerpo de datos (_payload_) con sus campos.

### Modelo mental: Cabecera, campos y desplazamientos de punteros

- **Cabecera (`headerBytes`)**: Ocupa exactamente una palabra de máquina (`wordBytes`, típicamente 8 bytes en arquitecturas de 64 bits). Almacena la tabla de métodos y banderas de marcado del GC.
- **Campos (`payloadBytes`)**: Cada campo de `fields` ocupa una palabra de máquina (`wordBytes`).
  `payloadBytes = fields.length * wordBytes`
- **Punteros a rastrear (`pointerOffsets`)**: Para que el recolector sepa qué campos contienen referencias a otros objetos del heap, debe registrar los desplazamientos (_offsets_) exactos de los campos de tipo `"ref"`:
  - La cabecera ocupa de `0` a `wordBytes - 1`.
  - El primer campo está en el desplazamiento `wordBytes`.
  - El $i$-ésimo campo está en el desplazamiento `wordBytes + i * wordBytes`.
  - Solo los campos con valor `"ref"` generan una entrada en `pointerOffsets`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "layout"`, el tipo de objeto `type`, la lista de tipos de campos `fields` y `wordBytes`. Calcular `headerBytes`, `payloadBytes` y los `pointerOffsets`.

#### Formato de Entrada

```json
{
  "op": "layout",
  "type": "pair",
  "fields": ["ref", "int"],
  "wordBytes": 8
}
```

#### Formato de Salida

```json
{
  "headerBytes": 8,
  "payloadBytes": 16,
  "pointerOffsets": [8]
}
```

### Qué debes hacer paso a paso

1. **Calcula la cabecera**: `headerBytes = wordBytes`.
2. **Calcula la carga útil**: `payloadBytes = fields.length * wordBytes`.
3. **Identifica los desplazamientos de punteros**:
   - Itera sobre `fields` con índice $i$ desde 0 hasta `fields.length - 1`.
   - Si `fields[i] === "ref"`: añade `headerBytes + i * wordBytes` a `pointerOffsets`.
4. **Emite la salida**: Escribe el objeto con los tres campos en stdout.

### Criterios de aceptación

- ✅ Fija `headerBytes` como una palabra de máquina.
- ✅ Calcula `payloadBytes` como la suma de palabras de los campos.
- ✅ Identifica correctamente los desplazamientos de los campos de referencia (`ref`).
