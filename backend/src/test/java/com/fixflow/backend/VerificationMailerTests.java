package com.fixflow.backend;

import com.fixflow.backend.auth.AuthSettings;
import com.fixflow.backend.auth.VerificationMailer;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class VerificationMailerTests {
    @Test void subMinuteOtpLifetimeIsNotMisrepresentedAsZeroMinutes() {
        var settings = new AuthSettings();
        settings.setMailFrom("noreply@demo.fixflow.invalid");
        settings.setOtpTtl(Duration.ofSeconds(45));
        var sender = mock(JavaMailSender.class);
        new VerificationMailer(sender, settings).send("reporter@demo.fixflow.invalid", "123456");
        var mail = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(mail.capture());
        assertTrue(mail.getValue().getText().contains("45 seconds"));
        assertFalse(mail.getValue().getText().contains("0 minutes"));
    }
}
