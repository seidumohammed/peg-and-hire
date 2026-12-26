package com.pegandhire.shared;

import java.util.ArrayList;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** We never leave a field out of an answer, and the website's types should know that. */
@Configuration
@ConditionalOnProperty("springdoc.api-docs.enabled")
class ApiDescription {

    @Bean
    OpenApiCustomizer everyFieldIsPresent() {
        return api -> api.getComponents().getSchemas().values().forEach(schema -> {
            if (schema.getProperties() != null) {
                schema.setRequired(new ArrayList<>(schema.getProperties().keySet()));
            }
        });
    }
}
