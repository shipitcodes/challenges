## Tuberías encadenadas

Ya conectas dos comandos con una tubería. Ahora generalizas a cualquier cantidad: `printf 'c\na\nb\n' | sort | head -n 2`. La lógica es la misma, pero con muchos procesos y muchos descriptores es fácil dejar una copia abierta, y una sola basta para colgar la cadena.

### Modelo mental: una fila de procesos

Para $N$ comandos necesitas $N - 1$ tuberías. El comando $i$ lee de la tubería anterior (salvo el primero) y escribe en la siguiente (salvo el último):

```mermaid
---
title: Tres comandos, dos tuberías
---
flowchart LR
  a[printf] -- tubería 1 --> b[sort]
  b -- tubería 2 --> c[head -n 2]
  c --> out[stdout del shell]
```

No necesitas crear todas las tuberías al principio. Basta con recordar el extremo de lectura de la tubería anterior:

```text
entrada = stdin del shell
para cada comando i:
    si no es el último: crea una tubería (lectura, escritura)
    lanza el comando con stdin = entrada y stdout = escritura (o stdout del shell si es el último)
    en el shell: cierra entrada (si era una tubería) y escritura
    entrada = lectura
espera a todos los procesos
```

Así el shell nunca tiene abiertos más de dos o tres descriptores de tubería a la vez, y cada hijo solo conserva los dos que usa.

### El contrato de esta etapa

- Una línea puede tener cualquier cantidad de comandos separados por `|`; todos corren al mismo tiempo.
- El shell espera a **todos** y `$?` es el estado del último.
- Cada lector recibe fin de archivo cuando su escritor termina, y cada escritor deja de escribir cuando su lector sale: si `head` termina, la cadena completa se detiene (`yes | cat | cat | head -n 1`).
- Un comando interno puede estar en cualquier posición. Un `echo` en medio ignora su entrada y escribe en la tubería siguiente.
- Un comando inexistente en medio informa `command not found`; los demás corren igual, el siguiente recibe fin de archivo y la cadena no se cuelga.
- Las comillas funcionan igual en cada comando de la cadena.

Ejemplo:

```sh
printf 'c\na\nb\n' | sort | head -n 2
echo chain | cat | cat | tr a-z A-Z
true | true | false
echo $?
echo 'one two three' | tr ' ' '\n' | sort | tr '\n' ,
echo
```

```text
a
b
CHAIN
1
one,three,two,
```

### Cómo implementarlo

1. Convierte tu código de una tubería en un ciclo sobre la lista de comandos, como en el pseudocódigo.
2. Guarda los PID de todos los hijos y espéralos en orden; el estado que importa es el del último.
3. En cada hijo, cierra todo descriptor de tubería que no sea su fd 0 o su fd 1. En C, un descriptor abierto sin _close-on-exec_ llega hasta el programa ejecutado; crea las tuberías con `pipe2(O_CLOEXEC)` o ciérralas explícitamente.
4. Si un comando no puede ejecutarse, cierra igual los extremos que le correspondían para no dejar al siguiente esperando.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
yes | cat | cat | head -n 1
printf 'ignored\n' | echo middle | tr a-z A-Z
echo a | shipcode-no-such-command | cat
echo $?
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- `every-process-sees-end` o `three-commands` se cuelgan: algún hijo hereda el extremo de escritura de una tubería que no es la suya.
- `early-exit-closes-chain` se cuelga: un `cat` intermedio conserva un extremo de lectura extra y `yes` nunca recibe `SIGPIPE`.
- `waits-for-every-command` no encuentra `marker.txt`: solo esperas al último proceso.
- `not-found-in-the-middle` se cuelga: cuando falla un comando no cierras sus extremos.

### Criterios de aceptación

- Encadena tres comandos.
- Encadena diez comandos.
- El estado es el del último comando de la cadena.
- Cada lector recibe fin de archivo.
- Si el último comando sale, toda la cadena termina.
- Un `echo` en medio de la cadena escribe en la siguiente tubería.
- Espera a todos los comandos de la cadena.
- Funcionan los argumentos entre comillas en varias etapas.
- Un comando inexistente en medio no bloquea la cadena.
