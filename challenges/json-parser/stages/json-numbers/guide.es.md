## El contrato del proyecto

Tu programa debe leer **un documento JSON por la entrada estándar**. Si es válido, escribe en la salida estándar el mismo valor serializado como JSON compacto y termina con código 0. Si no es válido, no escribas nada en stdout, explica el error en stderr y termina con un código distinto de 0.

El tester ejecuta desde la raíz del proyecto los comandos que declares en `shipcode.yml`:

```yaml
challenge: json-parser
build: tu-comando-de-build # opcional
run: tu-comando-de-ejecucion
```

No uses el parser JSON de la biblioteca estándar ni una dependencia equivalente. Sí puedes usar sus tipos de datos y un serializador al final: lo que estás construyendo es el análisis léxico y sintáctico.

## Tu objetivo

Añade números siguiendo la gramática de JSON: signo opcional, parte entera, fracción opcional y exponente opcional. Convierte el lexema al tipo numérico de tu lenguaje solo después de haber validado su forma.

## Las fronteras importan

JSON no permite `+1`, `.5`, `01`, `1.`, `NaN` ni `Infinity`. El cero inicial es un caso especial: o el entero es exactamente cero o empieza entre 1 y 9 y continúa con dígitos.

Haz que cada parte avance el cursor solo cuando ha reconocido lo que exige. Si aparece un punto, debe existir al menos un dígito después; si aparece `e` o `E`, el exponente también necesita dígitos aunque tenga signo.

## Criterios de aceptación

- Acepta enteros negativos, fracciones y exponentes.
- Rechaza ceros iniciales y partes incompletas.
- Consume el número completo y deja el cursor justo después.
- Conserva un resultado numérico razonable para el tipo elegido.

Ejecuta `shipcode test --stage 02-numeros` cuando tus casos de borde ya fallen de forma controlada.
