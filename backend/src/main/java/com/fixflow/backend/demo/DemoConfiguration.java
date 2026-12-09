package com.fixflow.backend.demo;

import com.fixflow.backend.auth.AuthContracts.Registration;
import com.fixflow.backend.auth.AuthService;
import com.fixflow.backend.identity.RoleRepository;
import com.fixflow.backend.identity.UserRepository;
import java.sql.DriverManager;
import java.util.regex.Pattern;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.transaction.support.TransactionTemplate;

/** Explicitly opt-in disposable demo only. There is no HTTP bootstrap route. */
@Configuration(proxyBeanMethods = false)
@Profile("ff15-demo")
public class DemoConfiguration {
    private static final Pattern TARGET = Pattern.compile(
            "jdbc:postgresql://127\\.0\\.0\\.1:([0-9]{1,5})/(ff15_[a-f0-9]{12})");

    public static void validateTarget(Environment env) {
        var target = TARGET.matcher(env.getRequiredProperty("spring.datasource.url"));
        if (!env.getProperty("fixflow.demo.enabled", Boolean.class, false) || !target.matches())
            throw new IllegalStateException("Disposable demo target required");
        int port = Integer.parseInt(target.group(1));
        if (port == 5432 || port < 1024 || port > 65535
                || !target.group(2).equals(env.getProperty("spring.datasource.username"))
                || !env.getRequiredProperty("fixflow.demo.marker").matches("[a-f0-9]{64}"))
            throw new IllegalStateException("Unsafe demo target");
    }

    // Runs before any ordinary singleton (including Flyway or the datasource) is created.
    @Bean
    static BeanFactoryPostProcessor disposableDatabaseGuard(Environment env) {
        validateTarget(env);
        try (var connection = DriverManager.getConnection(env.getRequiredProperty("spring.datasource.url"),
                env.getRequiredProperty("spring.datasource.username"),
                env.getRequiredProperty("spring.datasource.password"))) {
            verifyMarker(connection, env.getRequiredProperty("fixflow.demo.marker"));
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException("Cannot verify disposable demo database");
        }
        return factory -> { };
    }

    public static void verifyMarker(java.sql.Connection connection, String expected) throws java.sql.SQLException {
        try (var statement = connection.createStatement();
             var rows = statement.executeQuery("select shobj_description(oid,'pg_database') from pg_database where datname=current_database()")) {
            if (!rows.next() || !expected.equals(rows.getString(1)))
                throw new IllegalStateException("Disposable database ownership marker mismatch");
        }
    }

    @Bean
    ApplicationRunner initialAdministrator(Environment env, AuthService auth, UserRepository users,
            RoleRepository roles, TransactionTemplate transaction) {
        return args -> transaction.executeWithoutResult(status -> {
            if (users.count() != 0) return; // Never modify existing accounts or rotate credentials.
            String password = env.getRequiredProperty("fixflow.demo.admin-password");
            if (password.length() < 24 || password.length() > 72)
                throw new IllegalStateException("A generated demo administrator password is required");
            String email = "administrator@demo.fixflow.invalid";
            auth.register(new Registration("Demo Administrator", email, "FF15-ADMIN", "Campus Facilities", password));
            var user = users.findByEmail(email).orElseThrow();
            user.setRole(roles.findByName("ADMIN").orElseThrow());
            users.saveAndFlush(user);
            // Still disabled/unverified: use the actual SMTP OTP and normal verification endpoint.
        });
    }
}
