/* Điều khiển giao diện sáng/tối xanh dương, độc lập với đăng nhập, giỏ hàng và API nghiệp vụ. */
(() => {
    'use strict';

    const THEME_KEY = 'stockflow.web.theme';
    const root = document.documentElement;
    let preference = readPreference();

    /** Chỉ đọc khóa giao diện; trình duyệt chặn lưu trữ vẫn có thể đổi màu trong phiên hiện tại. */
    function readPreference() {
        try {
            const value = window.localStorage.getItem(THEME_KEY);
            return value === 'light' || value === 'dark' ? value : null;
        } catch {
            return null;
        }
    }

    /**
     * Mặc định giao diện sáng: ảnh sản phẩm nền trắng hòa vào thẻ trắng thay vì thành ô sáng giữa nền navy.
     * Người đã bấm chọn chế độ tối vẫn giữ lựa chọn của họ.
     */
    function preferredTheme() {
        return preference ?? 'light';
    }

    /** Đồng bộ màu trang, điều khiển gốc của trình duyệt và trạng thái nút dành cho bàn phím/trình đọc màn hình. */
    function applyTheme(theme) {
        root.dataset.theme = theme;
        root.style.colorScheme = theme;
        const meta = document.querySelector('meta[name="theme-color"]');
        // Thanh trình duyệt dùng xanh nhận diện khi sáng và navy khi tối, không giữ màu xanh lá cũ.
        if (meta) meta.content = theme === 'dark' ? '#0b1220' : '#2563eb';

        const dark = theme === 'dark';
        document.querySelectorAll('#theme-toggle, #portal-theme-toggle, #auth-theme-toggle').forEach(button => {
            button.setAttribute('aria-pressed', String(dark));
            button.title = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
            const label = button.querySelector('.theme-toggle-label');
            if (label) label.textContent = dark ? 'Tối' : 'Sáng';
            button.hidden = false;
        });
    }

    /**
     * Màu mới loang thành vòng tròn từ nút vừa bấm, phủ kín rồi mới đổi bảng màu.
     * Dùng lớp phủ thường thay cho View Transition: chụp cả trang để chuyển cảnh từng làm Chrome sập trong kiểm thử.
     */
    function spreadTheme(button, theme) {
        document.querySelector('.theme-spread')?.remove();
        if (!root.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            applyTheme(theme);
            return;
        }
        const box = button.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
        const cover = document.createElement('div');
        cover.className = 'theme-spread';
        cover.setAttribute('aria-hidden', 'true');
        cover.style.cssText = `left:${x}px;top:${y}px;background:${theme === 'dark' ? '#0b1430' : '#eaf1ff'}`;
        document.body.append(cover);
        cover.animate({ transform: ['scale(0)', `scale(${radius / 100 + 0.1})`] }, { duration: 320, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'forwards' })
            .finished.catch(() => {}).then(() => {
                // Bấm tiếp trong lúc đang loang: lượt mới đã gỡ lớp này và sẽ tự áp dụng màu của nó.
                if (!cover.isConnected) return;
                applyTheme(theme);
                cover.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out', fill: 'forwards' })
                    .finished.catch(() => {}).then(() => cover.remove());
            });
    }

    // Thực hiện ngay trong head; không đợi API hoặc DOMContentLoaded để chọn đúng nền ban đầu.
    applyTheme(preferredTheme());

    /** Bấm nút chỉ đổi bảng màu và lưu sở thích, không tải lại trang hay gửi request nghiệp vụ. */
    function initializeToggle() {
        applyTheme(preferredTheme());
        document.querySelectorAll('#theme-toggle, #portal-theme-toggle, #auth-theme-toggle').forEach(button => {
            if (button.dataset.themeBound) return;
            button.dataset.themeBound = 'true';
            button.addEventListener('click', () => {
            preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
            spreadTheme(button, preference);
            try {
                window.localStorage.setItem(THEME_KEY, preference);
            } catch {
                // Giữ lựa chọn trong bộ nhớ khi trình duyệt không cho phép ghi localStorage.
            }
            });
        });
    }

    window.StockFlowTheme = { refresh: initializeToggle };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeToggle, { once: true });
    } else {
        initializeToggle();
    }

    /** Các tab cùng cửa hàng dùng chung sở thích giao diện; không đọc hoặc sửa khóa phiên JWT. */
    window.addEventListener('storage', (event) => {
        if (event.key !== THEME_KEY && event.key !== null) return;
        preference = readPreference();
        applyTheme(preferredTheme());
    });
})();
