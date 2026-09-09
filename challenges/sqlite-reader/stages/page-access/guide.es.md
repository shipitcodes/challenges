## Direccionamiento y Acceso a Páginas (Page Offsets)

Todo el archivo SQLite está dividido en páginas de tamaño uniforme ($P$). En SQLite, las páginas están **1-indexadas** (la primera página es la Página 1, no la 0).

### Modelo mental: Cálculo del desplazamiento en disco

Para leer la página número $N$:
$$\text{Offset en disco} = (N - 1) \times \text{page\_size}$$

- **Página 1 (página raíz del esquema)**:
  - Inicia en el byte `0`.
  - Los primeros 100 bytes contienen la cabecera de la base de datos; la cabecera del árbol B-tree de la página 1 comienza a partir del byte `100`.
- **Páginas $N \ge 2$**:
  - Inician exactamente en el offset $(N - 1) \times P$ y la cabecera B-tree está en el byte 0 de la página.

### Tu objetivo en esta etapa

Implementar el acceso seguro a páginas por número para `op: "page-access"`.

#### Formato de Entrada

```json
{
  "op": "page-access",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "page-access",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "page-access"` y `fixture`.
2. **Calcula offsets de página**:
   - Valida que el número de página sea $\ge 1$ y no exceda el tamaño del archivo.
   - Aplica offset $(N - 1) \times \text{page\_size}$.
3. **Emite la salida**: Escribe `{"capability":"page-access","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Calcula el desplazamiento de bytes de cada página 1-indexada.
- ✅ Trata la cabecera de 100 bytes en la página 1 correctamente.
