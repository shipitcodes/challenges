## Tabla de Símbolos y Ámbitos Léxicos (Scoping)

Antes de generar código, el compilador debe resolver qué variable corresponde a cada identificador en el programa. La **tabla de símbolos** gestiona una pila de ámbitos (_scopes_).

### Modelo mental: Pila de entornos y sombreado (_Shadowing_)

- Cada bloque `{ ... }` y función abre un nuevo ámbito local secundario.
- Al declarar una variable (`let x`), se registra en el ámbito actual. Si ya existía otra en el mismo ámbito exacto, es un error de doble declaración.
- Al usar una variable, se busca desde el ámbito más interno hacia afuera. Una variable interna con el mismo nombre oculta a la externa (_shadowing_).
- Al cerrar el bloque `}`, su ámbito se destruye.

### Tu objetivo en esta etapa

Construir la tabla de símbolos y validar la resolución de identificadores para `op: "symbol-table"`.

#### Formato de Entrada

```json
{
  "op": "symbol-table",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "symbol-table",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "symbol-table"` y `fixture`.
2. **Gestiona la pila de ámbitos**:
   - Empuja un ámbito al entrar en un bloque; desapílalo al salir.
   - Resuelve identificadores buscando desde el tope de la pila hacia la base.
   - Detecta variables no declaradas.
3. **Emite la salida**: Escribe `{"capability":"symbol-table","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Resuelve identificadores respetando el anidamiento de ámbitos.
- ✅ Detecta identificadores no declarados o duplicados en el mismo ámbito.
