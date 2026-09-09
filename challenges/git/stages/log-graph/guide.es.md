## Recorrer el Historial de Commits (log-graph)

El historial de Git forma un Grafo Acíclico Dirigido (DAG) donde cada commit apunta hacia atrás a sus commits padres. El comando `git log` recorre esta cadena de ancestros desde el commit actual hasta el commit inicial.

### Modelo mental: Recorrido de punteros hacia atrás en el DAG

1. Se obtiene el commit de inicio resolviendo `HEAD`.
2. Por cada commit en la secuencia:
   - Se descomprime y parsea su objeto en `.git/objects/`.
   - Se extrae el hash del commit, su autor, fecha y mensaje.
   - Se localiza el hash indicado en la línea `parent`.
3. Se repite el paso 2 siguiendo el puntero `parent` hasta llegar a un commit sin padre (el commit raíz del repositorio).

### Tu objetivo en esta etapa

Implementar `op: "log-graph"`, recorriendo la cadena de commits deterministamente.

#### Formato de Entrada

```json
{
  "op": "log-graph",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "log-graph",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "log-graph"` y `fixture`.
2. **Empieza en HEAD**: Resuelve el commit actual.
3. **Recorre la cadena de padres**:
   - Mientras haya un commit válido:
     - Lee el objeto commit.
     - Extrae su `parent` (si existe).
     - Avanza al commit padre.
4. **Emite la salida**: Escribe `{"capability":"log-graph","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Sigue correctamente las líneas `parent` de los commits.
- ✅ Se detiene ordenadamente en el commit raíz sin bucles infinitos.
