import java.io.IOException;
import java.nio.charset.StandardCharsets;

public final class Main {
    private Main() {}

    private static String solve(String input) {
        throw new UnsupportedOperationException(
            "implementa la capacidad de la etapa actual"
        );
    }

    public static void main(String[] args) throws IOException {
        String input = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        try {
            System.out.println(solve(input));
        } catch (IllegalArgumentException | UnsupportedOperationException error) {
            System.err.println("error: " + error.getMessage());
            System.exit(1);
        }
    }
}
