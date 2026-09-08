import sys


def execute(line: str) -> str:
    del line
    raise NotImplementedError("implementa la capacidad de la etapa actual")


def main() -> None:
    for line in sys.stdin:
        if line.strip():
            print(execute(line))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1)
