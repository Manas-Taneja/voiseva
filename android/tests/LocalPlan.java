import java.time.LocalDate;
import java.util.Objects;
import org.voiseva.prototype.ServicesKt;
import org.voiseva.prototype.LocalSearchKt;

// Exercise the same compiled Kotlin code as the debug APK, without Android or an API key.
class LocalPlan {
    public static void main(String[] args) {
        var journey = Objects.requireNonNull(ServicesKt.routeGoal(args[0]));
        if (!ServicesKt.allowedPage(journey.getUrl())) throw new AssertionError("Blocked provider");
        System.out.println("url=" + journey.getUrl());
        var route = LocalSearchKt.localSearch(args[0], LocalDate.parse(args[1]));
        Objects.requireNonNull(route, "No local plan").forEach((key, value) ->
            System.out.println(key + "=" + value));
    }
}
