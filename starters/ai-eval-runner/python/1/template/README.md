# {{project_name}}

## Español

Evalúa predicciones guardadas con {{track_slug}} y su biblioteca estándar.
Necesitas Python 3.8 o posterior. No necesitas instalar paquetes, conectarte
a un modelo ni configurar claves. Desde esta carpeta ejecuta

```sh
echo '{"op":"confusion","labels":[1,0],"scores":[80,30],"threshold":50}' | python3 main.py
```

Al principio verás un mensaje de implementación pendiente y el código de
salida 1. Completa `evaluate` en `main.py`. Para entradas inválidas lanza
`ValueError`. La primera etapa debe producir
`{"tp":1,"fp":0,"tn":1,"fn":0}`. Después agrega `metrics`, `compare` y
`gate` sin romper las operaciones anteriores. Usa `shipcode test` y,
cuando pasen las pruebas, `shipcode submit`.

## English

Evaluate saved predictions with Python 3.8+ and its standard library.
No packages, model connection or API keys are needed. Run the command above
from this folder. Initially it reports an unfinished operation and exits 1.

Complete `evaluate` in `main.py`, raising `ValueError` for invalid requests.
The first stage should print `{"tp":1,"fp":0,"tn":1,"fn":0}`. Add `metrics`,
`compare` and `gate` while keeping earlier operations working. Run
`shipcode test`, then `shipcode submit` once the tests pass.
