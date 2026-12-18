package com.stockflow.auth;

import static com.stockflow.user.support.UserTestFixtures.verifiedUser;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stockflow.user.repository.RoleRepository;
import com.stockflow.user.repository.UserRepository;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** Token được giữ lâu trên thiết bị nên đăng xuất phải vô hiệu nó phía server, trên mọi thiết bị. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LogoutIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired RoleRepository roles;
    @Autowired PasswordEncoder passwords;

    @Test
    void logoutRevokesEveryTokenOfTheAccount() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        users.save(verifiedUser(email, passwords.encode("Secret@123"), "Khách đăng xuất",
                roles.findByName("CUSTOMER").orElseThrow()));
        String phone = login(email);
        String laptop = login(email);
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + phone)).andExpect(status().isOk());

        mvc.perform(post("/api/v1/auth/logout").header("Authorization", "Bearer " + phone))
                .andExpect(status().isNoContent());

        // Cả token của thiết bị đã đăng xuất lẫn thiết bị khác đều hết hiệu lực dù còn hạn.
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + phone)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + laptop)).andExpect(status().isUnauthorized());
        // Đăng nhập lại cấp token mới dùng được ngay.
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + login(email))).andExpect(status().isOk());
    }

    @Test
    void logoutWithoutTokenIsHarmless() throws Exception {
        mvc.perform(post("/api/v1/auth/logout")).andExpect(status().isNoContent());
    }

    private String login(String email) throws Exception {
        String body = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "password", "Secret@123"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String token = json.readTree(body).path("access_token").asText();
        assertThat(token).isNotBlank();
        return token;
    }
}
