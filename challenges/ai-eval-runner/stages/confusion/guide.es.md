## Cuando falla un filtro de spam

Una persona espera un recibo. El modelo le asigna 70 de 100 puntos de spam. El filtro lo oculta. La persona confirma que era legítimo. El modelo generó una falsa alarma. Otra persona recibe spam en su bandeja de entrada. En ese caso faltó detectarlo. Si solo cuentas el total de errores, pierdes esta diferencia.

En este proyecto evalúas predicciones guardadas. La entrada ya tiene los puntajes, así que puedes reproducir el reporte sin conexión, sin entrenar un modelo y sin claves de API. Usa Python 3.8 o posterior y su biblioteca estándar. Implementa tú los conteos y las métricas.

## Lee un lote

Abre el README de la plantilla y ejecuta este comando desde la carpeta que contiene `shipcode.yml`. No hay que compilar.

```sh
echo '{"op":"confusion","labels":[1,0,0,1],"scores":[90,70,5,10],"threshold":50}' | python3 main.py
```

La plantilla maneja el formato JSON. Al inicio termina con código 1 y avisa que falta implementar la operación. Completa la rama `confusion` de `evaluate` en `main.py`. Cada ejecución lee un objeto JSON en UTF-8 por stdin hasta el fin de la entrada. Exige los siguientes campos.

- `op` selecciona la operación.
- `labels` es una lista no vacía de enteros. Una persona asignó a cada mensaje un 1 si era spam o un 0 si era legítimo.
- `scores` contiene exactamente un entero de 0 a 100 por etiqueta, en el mismo orden.
- `threshold` es un entero de 0 a 100. Clasifica como spam cada puntaje **mayor o igual** a ese valor.

Todos los enteros del proyecto deben ser enteros JSON. Rechaza booleanos, cadenas y formas decimales como `50.0`. Python trata los booleanos como un subtipo de los enteros, así que revisa el tipo exacto. Ignora campos adicionales. Los lotes de entrada tienen hasta 1,000 mensajes.

## Sigue cada par

Lee las listas por índice. Si ordenas alguna, pierdes la correspondencia entre el mensaje y su puntaje. Valida las longitudes antes de formar pares porque `zip` en Python se detiene al terminar la lista más corta.

| Etiqueta | Predicción | Contador                | Puntaje del ejemplo |
| -------- | ---------- | ----------------------- | ------------------- |
| Spam     | Spam       | `tp` verdadero positivo | 90                  |
| Legítimo | Spam       | `fp` falso positivo     | 70                  |
| Legítimo | Legítimo   | `tn` verdadero negativo | 5                   |
| Spam     | Legítimo   | `fn` falso negativo     | 10                  |

Devuelve los cuatro conteos enteros en el orden indicado. Incluye los que valgan cero.

```text
{"tp":1,"fp":1,"tn":1,"fn":1}
```

La suma de los conteos debe coincidir con el número de mensajes. Sube el umbral a 71. ¿Qué contador pierde el mensaje con puntaje 70 y cuál lo recibe?

## Verifica el contrato

En todas las etapas escribe en stdout un objeto JSON compacto con las claves en el orden mostrado, sin espacios opcionales y con un salto de línea al final. Termina con código 0. El evaluador compara los bytes exactos y permite dos segundos por caso. Mantén los diagnósticos fuera de stdout.

Si el JSON está mal formado, la entrada no es un objeto, la operación es desconocida, faltan campos o hay valores inválidos, deja stdout vacío, escribe un mensaje con `error` en minúsculas en stderr y termina con código 1. La plantilla hace esto cuando lanzas `ValueError`.

Ejecuta `shipcode test` y, cuando pasen las pruebas, `shipcode submit`. Conserva las operaciones anteriores al agregar las siguientes.
