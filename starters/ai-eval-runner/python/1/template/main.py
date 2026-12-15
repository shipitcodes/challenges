"""Evaluación local de un clasificador binario con predicciones guardadas."""

import json
import sys


def evaluate(request):
    """Implementa cada operación y conserva las anteriores."""
    operation = request.get("op")
    if operation == "confusion":
        raise NotImplementedError("implementa la matriz de confusión")
    if operation == "metrics":
        raise NotImplementedError("implementa las métricas")
    if operation == "compare":
        raise NotImplementedError("implementa la comparación")
    if operation == "gate":
        raise NotImplementedError("implementa la decisión de publicación")
    raise ValueError("operación desconocida")


def main():
    try:
        request = json.load(sys.stdin)
        if not isinstance(request, dict):
            raise ValueError("se esperaba un objeto")
        result = evaluate(request)
        print(json.dumps(result, separators=(",", ":")))
    except (ValueError, NotImplementedError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
