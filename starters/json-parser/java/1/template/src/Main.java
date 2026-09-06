import java.io.IOException;
import java.nio.charset.StandardCharsets;

public final class Main {
    private Main() {}

    private static String parseJson(String source) {
        throw new UnsupportedOperationException("implementa parseJson");
    }

    public static void main(String[] args) throws IOException {
        String source = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        try {
            System.out.println(parseJson(source));
        } catch (IllegalArgumentException | UnsupportedOperationException error) {
            System.err.println("error: " + error.getMessage());
            System.exit(1);
        }
    }
}
