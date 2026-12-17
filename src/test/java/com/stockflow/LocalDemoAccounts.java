package com.stockflow;

import static com.stockflow.user.support.UserTestFixtures.verifiedUser;

import com.stockflow.user.domain.User;
import com.stockflow.user.repository.RoleRepository;
import com.stockflow.user.repository.UserRepository;
import com.stockflow.warehouse.repository.WarehouseRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Tài khoản vận hành chỉ dùng cho bản chạy local với H2 trong bộ nhớ (mất khi tắt ứng dụng).
 * Email .local không trùng các tài khoản demo công khai đã bị chặn; mật khẩu là giá trị kiểm thử, không dùng ở đâu khác.
 */
@Component
@Profile("local-demo")
@Order(1) // Sau DemoDataRunner (Order 0) để kho Hà Nội đã tồn tại khi phân công nhân viên.
public class LocalDemoAccounts implements ApplicationRunner {
    static final String PASSWORD = "Demo@12345";
    private static final Logger log = LoggerFactory.getLogger(LocalDemoAccounts.class);

    private final UserRepository users;
    private final RoleRepository roles;
    private final WarehouseRepository warehouses;
    private final PasswordEncoder passwords;
    private final JdbcTemplate jdbc;

    public LocalDemoAccounts(UserRepository users, RoleRepository roles, WarehouseRepository warehouses,
            PasswordEncoder passwords, JdbcTemplate jdbc) {
        this.users = users;
        this.roles = roles;
        this.warehouses = warehouses;
        this.passwords = passwords;
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments arguments) {
        account("admin@demo.local", "Quản trị viên", "ADMIN");
        account("manager@demo.local", "Quản lý cửa hàng", "MANAGER");
        User staff = account("staff@demo.local", "Nhân viên kho Hà Nội", "WAREHOUSE_STAFF");
        warehouses.findAll().stream()
                .filter(warehouse -> "WH-HAN-01".equals(warehouse.getCode()))
                .findFirst()
                .ifPresent(warehouse -> jdbc.update("""
                        INSERT INTO warehouse_staff_assignments (user_id, warehouse_id)
                        SELECT ?, ? WHERE NOT EXISTS (
                            SELECT 1 FROM warehouse_staff_assignments WHERE user_id = ? AND warehouse_id = ?)
                        """, staff.getId(), warehouse.getId(), staff.getId(), warehouse.getId()));
        log.info("[LOCAL-DEMO] Đăng nhập admin@demo.local / manager@demo.local / staff@demo.local, mật khẩu {}", PASSWORD);
    }

    private User account(String email, String name, String role) {
        return users.findByEmail(email).orElseGet(() -> users.save(
                verifiedUser(email, passwords.encode(PASSWORD), name, roles.findByName(role).orElseThrow())));
    }
}
