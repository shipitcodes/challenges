## Política de conexión: Keep-Alive y Timeouts

Reabrir una conexión TCP para cada archivo o petición es costoso. HTTP/1.1 introdujo conexiones persistentes (_Keep-Alive_) por defecto, permitiendo reutilizar la misma conexión, pero el servidor debe cerrar clientes inactivos para no agotar sus descriptores de archivo.

### Modelo mental: Reglas de decisión de Keep-Alive

La decisión de mantener una conexión viva o cerrarla depende de tres factores:

1. **Tiempo de inactividad (_idle timeout_)**: Si el cliente ha estado inactivo más tiempo del permitido (`idleMs > timeoutMs`), la conexión se cierra por timeout (`"idle-timeout"`).
2. **Petición de cierre explícito**: Si el cliente envía la cabecera `Connection: close`, la conexión se cierra inmediatamente (`"client-close"`).
3. **Diferencias entre versiones de protocolo**:
   - En **HTTP/1.1**: Las conexiones son persistentes por defecto. A menos que se cierre explícitamente o expire el timeout, permanecen activas (`"active"`).
   - En **HTTP/1.0**: Las conexiones se cierran por defecto (`"default-close"`), a menos que el cliente envíe explícitamente `Connection: keep-alive`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "connection-policy"`, la versión del protocolo `version`, las cabeceras `headers`, el tiempo inactivo `idleMs` y el límite `timeoutMs`. Determinar si la conexión continúa abierta (`keepAlive`) y el motivo (`reason`).

#### Formato de Entrada

```json
{
  "op": "connection-policy",
  "version": "HTTP/1.1",
  "headers": { "Connection": "keep-alive" },
  "idleMs": 1500,
  "timeoutMs": 1000
}
```

#### Formato de Salida

```json
{
  "keepAlive": false,
  "reason": "idle-timeout"
}
```

### Qué debes hacer paso a paso

1. **Validación de tiempos**:
   - `idleMs` y `timeoutMs` deben ser números no negativos ($\ge 0$).
   - Si `idleMs < 0` o `timeoutMs < 0`, emite `error` en stderr y sal con código 1.
2. **Evaluación de reglas en orden de prioridad**:
   - **Paso A: Verificar Timeout**: Si `idleMs > timeoutMs`, la conexión expiró:
     `keepAlive = false`, `reason = "idle-timeout"`.
   - **Paso B: Verificar solicitud de cierre**: Si el cliente envió la cabecera `Connection: close` (sin importar la versión HTTP):
     `keepAlive = false`, `reason = "client-close"`.
   - **Paso C: Si es HTTP/1.0**:
     - Si incluye `Connection: keep-alive`: `keepAlive = true`, `reason = "active"`.
     - De lo contrario: `keepAlive = false`, `reason = "default-close"`.
   - **Paso D: Si es HTTP/1.1**:
     - Por defecto es persistente: `keepAlive = true`, `reason = "active"`.
3. **Emite la salida**: Imprime el objeto con `keepAlive` (booleano) y `reason` (cadena) en stdout.

### Criterios de aceptación

- ✅ Cierra por `idle-timeout` cuando el tiempo inactivo supera el límite.
- ✅ Cierra por `client-close` ante `Connection: close`.
- ✅ Aplica la política por defecto según la versión (HTTP/1.0 cierra por defecto; HTTP/1.1 se mantiene vivo).
- ✅ Rechaza tiempos negativos con código 1 y `error` en stderr.
