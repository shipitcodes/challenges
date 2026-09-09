## Limitación de CPU con cgroups v2 (Cuota y Periodo)

La limitación de CPU en cgroups v2 se controla mediante el archivo `cpu.max`, que recibe dos valores: la cuota máxima permitida en microsegundos y el periodo de tiempo base en microsegundos (`"<cuotaUs> <periodoUs>"`).

### Modelo mental: Cálculo de cuota proporcional

Si un contenedor tiene asignada una cuota de `quota = 0.5` (medio núcleo de CPU) y el periodo base es `periodUs = 100000` microsegundos (100 ms):

- Tiempo de CPU permitido: `quotaUs = Math.round(quota * periodUs) = 50000` microsegundos.
- Contenido a escribir en `cpu.max`: `"50000 100000"`.
- Finalmente, se asocia el proceso escribiendo el `pid` en `cgroup.procs`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "cpu-limit"`, `name`, `pid`, `quota` (fracción de CPU) y `periodUs`. Devolver las operaciones de escritura correspondientes.

#### Formato de Entrada

```json
{
  "op": "cpu-limit",
  "name": "demo",
  "pid": 42,
  "quota": 0.5,
  "periodUs": 100000
}
```

#### Formato de Salida

```json
{
  "writes": [
    ["demo/cpu.max", "50000 100000"],
    ["demo/cgroup.procs", "42"]
  ]
}
```

### Qué debes hacer paso a paso

1. **Calcula la cuota en microsegundos**:
   - `quotaUs = Math.round(quota * periodUs)`.
2. **Arma las escrituras**:
   - `["${name}/cpu.max", "${quotaUs} ${periodUs}"]`
   - `["${name}/cgroup.procs", String(pid)]`
3. **Emite la salida**: Escribe `{"writes": writes}` en stdout.

### Criterios de aceptación

- ✅ Calcula la cuota multiplicando fracción por periodo.
- ✅ Formatea `cpu.max` como dos números separados por espacio.
- ✅ Asigna el PID en `cgroup.procs`.
