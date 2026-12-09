package com.fixflow.backend;

import com.fixflow.backend.demo.DemoConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class DemoSafetyTests {
    MockEnvironment environment(String url) {
        return new MockEnvironment().withProperty("spring.datasource.url", url)
                .withProperty("spring.datasource.username", "ff15_abcdef012345")
                .withProperty("fixflow.demo.enabled", "true")
                .withProperty("fixflow.demo.marker", "a".repeat(64));
    }
    @Test void rejectsDeveloperRemoteAndAmbiguousTargetsBeforeConnecting() {
        for (String url : new String[]{"jdbc:postgresql://127.0.0.1:5432/ff15_abcdef012345",
                "jdbc:postgresql://localhost:6543/ff15_abcdef012345",
                "jdbc:postgresql://127.0.0.1:6543/fixflow", "jdbc:postgresql://remote:6543/ff15_abcdef012345",
                "jdbc:postgresql://127.0.0.1:6543/ff15_abcdef012345?options=anything"})
            assertThrows(IllegalStateException.class, () -> DemoConfiguration.validateTarget(environment(url)));
    }
    @Test void requiresExplicitOptInIdentityAndMarker() {
        String url = "jdbc:postgresql://127.0.0.1:6543/ff15_abcdef012345";
        assertDoesNotThrow(() -> DemoConfiguration.validateTarget(environment(url)));
        assertThrows(IllegalStateException.class, () -> DemoConfiguration.validateTarget(environment(url).withProperty("fixflow.demo.enabled", "false")));
        assertThrows(IllegalStateException.class, () -> DemoConfiguration.validateTarget(environment(url).withProperty("spring.datasource.username", "postgres")));
        assertThrows(IllegalStateException.class, () -> DemoConfiguration.validateTarget(environment(url).withProperty("fixflow.demo.marker", "")));
    }
}
