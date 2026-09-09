## Materiales Dieléctricos (Cristal), Refracción y Sombras

Los materiales transparentes como el vidrio o el agua transmiten la luz refractándola de acuerdo con la **Ley de Snell**. Cuando el ángulo de incidencia es demasiado inclinado, se produce **reflexión interna total**. Además, se calculan sombras por oclusión.

### Modelo mental: Refracción de Snell y Aproximación de Schlick

1. **Ley de Snell**:
   $$\eta \sin(\theta) = \eta' \sin(\theta')$$
   - Índice de refracción $\eta / \eta'$ (ej. $1.5$ para vidrio en aire).
2. **Reflexión Interna Total**:
   - Si $\frac{\eta}{\eta'} \sin(\theta) > 1.0$, la luz no puede refractarse y debe reflejarse obligatoriamente.
3. **Reflectividad de Schlick**:
   - El vidrio refleja más luz en ángulos rasantes. Se calcula la probabilidad de reflexión con la fórmula polinómica de Schlick.
4. **Sombras Directas**:
   - Si un rayo hacia la fuente de luz es interceptado por otro objeto intermedio, el punto queda en sombra.

### Tu objetivo en esta etapa

Implementar materiales dieléctricos y sombras para `op: "glass-shadows"`.

#### Formato de Entrada

```json
{
  "op": "glass-shadows",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "glass-shadows",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "glass-shadows"` y `fixture`.
2. **Implementa refracción según Snell**: Calcula el vector refractado y detecta reflexión interna total.
3. **Aplica aproximación de Schlick**: Selecciona entre reflexión y refracción probabilísticamente.
4. **Emite la salida**: Escribe `{"capability":"glass-shadows","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Simula refracción y reflexión interna total en dieléctricos.
- ✅ Modula la reflectancia usando la aproximación de Schlick.
