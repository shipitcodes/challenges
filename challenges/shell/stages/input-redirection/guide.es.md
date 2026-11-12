## Redirección de entrada

Ya rediriges stdout y stderr. La última pieza de la familia es la entrada: `sort < fruits.txt` hace que `sort` lea el archivo como si fuera su stdin. Con `<` y `>` juntos, tu shell ya puede armar las combinaciones de todos los días: `sort < datos.txt > ordenado.txt` o `head -n 1 < log.txt | tr a-z A-Z`.

### Modelo mental

Es el mismo mecanismo de la etapa anterior aplicado al descriptor 0: [abres](ref:open-file "Abre un archivo y devuelve un descriptor") el archivo en modo lectura y lo colocas en el descriptor 0 con [dup2](ref:duplicate-descriptor "Hace que un descriptor apunte al mismo archivo abierto que otro"). El programa no sabe de dónde vienen los bytes: lee su stdin como siempre.

```mermaid
---
title: "sort < fruits.txt | head -n 2"
---
flowchart LR
  file[(fruits.txt)] -- fd 0 --> sort[sort]
  sort -- tubería --> head[head -n 2]
  head --> out[stdout del shell]
```

### El contrato de esta etapa

- `< ARCHIVO` (sin comillas, sin espacios obligatorios) abre el archivo en modo lectura como stdin del comando.
- Puede ir en cualquier posición (`< fruits.txt head -n 1`) y combinarse con `>`, `>>`, `2>` y `2>&1` en el mismo comando; todas se aplican de izquierda a derecha.
- En una tubería, `<` en el primer comando reemplaza al stdin del shell; en otro comando, reemplaza a la tubería de entrada (`echo ignored | cat < fruits.txt` imprime el archivo).
- Si el archivo no existe o no se puede leer: mensaje `ARCHIVO: No such file or directory` (o `Permission denied`) en stderr, el comando **no se ejecuta** y su estado es 1.
- Los comandos internos que no leen stdin (como `echo`) ignoran la entrada redirigida, pero el archivo se abre igual: si no existe, el comando no se ejecuta y el estado es 1.
- La redirección solo vale para ese comando: el siguiente vuelve a recibir el stdin del shell (`/dev/null` en las pruebas).
- `<` sin nombre de archivo es error de sintaxis: mensaje con `syntax error` y fin del shell con código 2.

Ejemplo:

```sh
### setup
printf 'banana\napple\ncherry\n' > fruits.txt
### script
sort < fruits.txt
< fruits.txt head -n 1
tr a-z A-Z<fruits.txt | head -n 1
cat < nope.txt
echo $?
```

```text
apple
banana
cherry
banana
BANANA
1
```

En stderr aparece `nope.txt: No such file or directory`.

### Cómo implementarlo

1. Agrega `<` a tu lector y guárdalo en la misma lista ordenada de redirecciones.
2. En el hijo, ábrelo con `O_RDONLY` y haz `dup2(fd, 0)`. En Rust, `Stdio::from(File::open(...)?)`; en Go, el archivo va en `ProcAttr.Files[0]` o `Cmd.Stdin`.
3. Para un comando interno en el shell, abre el archivo igual (para detectar el error), aplica y restaura como con la salida.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
printf 'b\na\n' > in.txt
sort < in.txt > out.txt
cat out.txt
echo ignored | cat < in.txt
echo fine < in.txt
cat
echo end
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

### Si algo falla

- `redirection-overrides-pipe` imprime `ignored`: conectas la tubería después de aplicar `<`, o no aplicas `<` en comandos que no son el primero.
- `missing-input-skips-builtin` imprime `hidden`: no intentas abrir el archivo cuando el comando es interno.
- `each-command-gets-fresh-stdin` se cuelga o imprime de más: redirigiste el stdin del propio shell y no lo restauraste.

### Criterios de aceptación

- `<` conecta un archivo a la entrada estándar.
- `<` funciona sin espacios.
- Combina `<` y `>` en el mismo comando.
- `<` puede ir antes del nombre del comando.
- El primer comando de una tubería lee de un archivo.
- `<` tiene prioridad sobre la tubería de entrada.
- Un archivo de entrada inexistente da mensaje y código 1.
- El error de `<` también evita que corra `echo`.
- `echo` ignora su entrada redirigida.
- La redirección no se queda pegada al siguiente comando.
- `<` sin nombre de archivo es error de sintaxis.
