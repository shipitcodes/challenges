## Gestión de Señales y Control de Terminal (SIGINT y SIGTSTP)

Cuando el usuario presiona `Ctrl-C` (`SIGINT`) en la terminal, la señal no debe matar el shell, sino únicamente interrumpir el proceso que se encuentra corriendo en primer plano (_foreground_).

### Modelo mental: Grupos de procesos y señales

- El shell configura su propio manejador de señal para ignorar `SIGINT` (`SIG_IGN`) o manejarlo limpiamente.
- Al lanzar un comando en primer plano, se le asigna un grupo de procesos y se le entrega el control de la terminal con `tcsetpgrp()`.
- Al terminar el comando en primer plano, el shell recupera el control de la terminal para volver a solicitar comandos.

### Tu objetivo en esta etapa

Implementar el manejo de señales protegiendo al shell de terminación accidental en `op: "signals"`.

#### Formato de Entrada

```json
{
  "op": "signals",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "signals",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "signals"` y `fixture`.
2. **Configura manejadores de señales**:
   - Ignora o intercepta `SIGINT` en el proceso principal del shell.
   - Restaura el comportamiento por defecto (`SIG_DFL`) en los procesos hijos antes de `exec`.
3. **Emite la salida**: Escribe `{"capability":"signals","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Evita que el shell se cierre al recibir SIGINT (Ctrl-C).
- ✅ Reenvía señales adecuadamente al trabajo en primer plano.
