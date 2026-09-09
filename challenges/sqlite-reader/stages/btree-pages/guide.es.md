## Cabeceras de Página B-tree y Punteros de Celda

Las páginas en SQLite estructuran datos en árboles B-tree. Existen cuatro tipos de páginas identificadas por el primer byte de su cabecera:

- `0x0d`: Tabla Hoja (_Table B-Tree Leaf_) - contiene registros de datos reales.
- `0x05`: Tabla Interior (_Table B-Tree Interior_) - contiene punteros a páginas hijas y claves de partición.
- `0x0a`: Índice Hoja (_Index B-Tree Leaf_).
- `0x02`: Índice Interior (_Index B-Tree Interior_).

### Modelo mental: Cabecera y Cell Pointer Array

1. **Cabecera de página B-tree**:
   - Byte 0: Tipo de página (`0x0d`, `0x05`, `0x0a`, `0x02`).
   - Bytes 1 y 2: Offset del primer bloque libre.
   - Bytes 3 y 4: Número de celdas contenidas en la página ($N$).
   - Bytes 5 y 6: Offset de inicio del área de contenido de celdas.
   - Byte 7: Bytes fragmentados libres.
   - (Solo en páginas interiores: Bytes 8 a 11 contienen el puntero a la página hija derecha más extrema).
2. **Arreglo de punteros de celda (_Cell Pointer Array_)**:
   - Inmediatamente tras la cabecera, se encuentra un arreglo de $N$ enteros big-endian de 16 bits. Cada entero es el offset dentro de la página donde comienza una celda de datos.

### Tu objetivo en esta etapa

Parsear la cabecera de páginas B-tree y su arreglo de celdas para `op: "btree-pages"`.

#### Formato de Entrada

```json
{
  "op": "btree-pages",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "btree-pages",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "btree-pages"` y `fixture`.
2. **Parsea cabecera**: Extrae el tipo de página, cantidad de celdas y offset de celdas.
3. **Lee punteros**: Itera por los $N$ punteros de celda de 2 bytes.
4. **Emite la salida**: Escribe `{"capability":"btree-pages","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Identifica el tipo de página B-tree (`0x0d`, `0x05`, etc.).
- ✅ Lee el número de celdas y sus offsets del arreglo de punteros.
