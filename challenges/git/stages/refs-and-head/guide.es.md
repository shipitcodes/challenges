## Gestión de Referencias y HEAD (Refs & Symbolic HEAD)

Las ramas y etiquetas en Git no son más que archivos de texto plano llamados **referencias** (refs) que contienen el hash SHA-1 de 40 caracteres del commit al que apuntan. El puntero especial **HEAD** indica en qué rama o commit se encuentra el usuario actualmente.

### Modelo mental: Referencias simbólicas vs directas

1. **HEAD Simbólico (modo normal)**:
   - Contenido de `.git/HEAD`: `ref: refs/heads/main\n`
   - Para saber cuál es el commit actual: se lee `.git/HEAD`, se extrae la ruta relativa `refs/heads/main`, y se lee el archivo `.git/refs/heads/main` para obtener el hash SHA-1.
2. **HEAD Desconectado (detached HEAD)**:
   - `.git/HEAD` contiene directamente el hash SHA-1 de 40 caracteres en lugar de una referencia simbólica.
3. **Actualización atómica de referencias**:
   - Cuando se crea o actualiza una rama, se escribe el nuevo hash en `.git/refs/heads/<nombre_rama>\n`.

### Tu objetivo en esta etapa

Implementar `op: "refs-and-head"`, resolviendo y actualizando referencias de ramas y el puntero HEAD.

#### Formato de Entrada

```json
{
  "op": "refs-and-head",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "refs-and-head",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "refs-and-head"` y `fixture`.
2. **Resolución de HEAD**:
   - Lee `.git/HEAD`. Si empieza con `ref: `, sigue la ruta de la referencia relativa para leer el commit.
   - Si no empieza con `ref: `, contiene el hash directo.
3. **Actualización de referencias**:
   - Escribe el nuevo hash SHA-1 en el archivo correspondiente de `.git/refs/heads/`.
4. **Emite la salida**: Escribe `{"capability":"refs-and-head","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Resuelve referencias simbólicas a través de `HEAD`.
- ✅ Actualiza punteros de ramas en `.git/refs/heads/`.
