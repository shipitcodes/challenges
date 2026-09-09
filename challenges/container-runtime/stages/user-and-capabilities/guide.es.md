## Seguridad: User Namespaces y Capacidades de Linux

Para que un contenedor no comprometa el host en caso de ser vulnerado, se ejecutan dos mecanismos de seguridad fundamentales:

1. **User Namespaces**: Mapean un usuario no privilegiado del host (ej. UID 1000) al usuario root del contenedor (UID 0).
2. **Capacidades de Linux (Capabilities)**: Se eliminan todas las capacidades privilegiadas del kernel excepto aquellas explícitamente permitidas (`keep`).

### Modelo mental: Mapeo de UID y política de capacidades

- **uidMap**: Formato estándar de Linux `"<insideUid> <outsideUid> <count>"`. Por ejemplo, `"0 1000 1"` significa que el UID 0 dentro del contenedor corresponde al UID 1000 en el sistema anfitrión para 1 ID.
- **drop**: Se establece en `"all-except"` para indicar que se descartan todos los privilegios excepto la lista blanca `keep`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "security-plan"`, `outsideUid`, `insideUid` y la lista de capacidades a conservar en `keep`. Devolver el plan de seguridad.

#### Formato de Entrada

```json
{
  "op": "security-plan",
  "outsideUid": 1000,
  "insideUid": 0,
  "keep": ["CAP_NET_BIND_SERVICE"]
}
```

#### Formato de Salida

```json
{
  "uidMap": "0 1000 1",
  "drop": "all-except",
  "keep": ["CAP_NET_BIND_SERVICE"]
}
```

### Qué debes hacer paso a paso

1. **Construye el mapa de UID**:
   - Formato: `"${insideUid} ${outsideUid} 1"`.
2. **Establece la política de descarte**:
   - `drop = "all-except"`.
3. **Preserva la lista de capacidades permitidas**:
   - Asigna el arreglo `keep`.
4. **Emite la salida**: Escribe `{"uidMap": uidMap, "drop": drop, "keep": keep}` en stdout.

### Criterios de aceptación

- ✅ Formatea la cadena `uidMap` con la sintaxis de Linux user namespaces.
- ✅ Define la política de capacidades restrictiva.
