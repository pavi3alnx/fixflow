package com.fixflow.backend;

import com.fixflow.backend.demo.DemoConfiguration;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class DemoDatabaseGuardTests {
    @Test void sharedDatabaseCommentMustMatchBeforeMigration() throws Exception {
        var database = new TestDatabase();
        try (var connection = database.connect(); var sql = connection.createStatement()) {
            String name = connection.getCatalog();
            assertTrue(name.matches("ff02_test_[a-f0-9]{32}"));
            String marker = "a".repeat(64);
            assertThrows(IllegalStateException.class, () -> DemoConfiguration.verifyMarker(connection, marker));
            sql.execute("COMMENT ON DATABASE " + name + " IS '" + marker + "'");
            assertDoesNotThrow(() -> DemoConfiguration.verifyMarker(connection, marker));
            assertThrows(IllegalStateException.class, () -> DemoConfiguration.verifyMarker(connection, "b".repeat(64)));
        }
    }
}
