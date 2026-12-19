import { app } from '/assets/modules/context.js';

/** Đầu trang cận cảnh: mục lục, tự chuyển sản phẩm và mở đúng trang chi tiết. */
const AUTO_ADVANCE_MS = 6000;

export function initializeStage() {
    const hero = document.querySelector('.shop-hero');
    const track = hero?.querySelector('.spot-track');
    if (!track) return;
    const spots = [...track.children];
    const buttons = [...hero.querySelectorAll('.spot-nav button')];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = 0;
    let timer;

    const show = (index) =>
        track.scrollTo({ left: index * track.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    const stop = () => window.clearInterval(timer);

    const observer = new IntersectionObserver(
        (entries) => {
            const visible = entries.find((entry) => entry.intersectionRatio >= 0.6);
            if (!visible) return;
            current = spots.indexOf(visible.target);
            buttons.forEach((button, index) => button.setAttribute('aria-current', String(index === current)));
        },
        { root: track, threshold: [0.6, 0.9] },
    );
    spots.forEach((spot) => observer.observe(spot));
    buttons.forEach((button, index) => button.addEventListener('click', () => {
            stop();
            show(index);
        }));

    // Khách đã chạm, cuộn ngang hoặc dùng bàn phím trong đầu trang thì dừng hẳn việc tự chuyển.
    ['pointerdown', 'keydown', 'focusin'].forEach((type) => hero.addEventListener(type, stop, { passive: true }));
    track.addEventListener('wheel', (event) => event.deltaX && stop(), { passive: true });
    // Xoay máy hoặc đổi cỡ cửa sổ: giữ nguyên sản phẩm đang xem.
    new ResizeObserver(() => track.scrollTo({ left: current * track.clientWidth, behavior: 'instant' })).observe(track);

    // Link mặc định tìm theo tên; khi danh mục đã tải và có đúng SKU thì mở thẳng trang chi tiết.
    track.addEventListener(
        'click',
        (event) => {
            const link = event.target.closest('[data-sku]');
            if (!link) return;
            const product = [...app.state.products.values()].find((item) => item.sku === link.dataset.sku);
            if (!product) return;
            link.href = app.productPagePath(product.id);
            link.dataset.productId = product.id;
            link.dataset.productLink = '';
            delete link.dataset.catalogLink;
        },
        true,
    );

    if (reducedMotion.matches) return;
    timer = window.setInterval(() => {
        if (document.hidden || window.scrollY > 40 || !hero.offsetParent || hero.matches(':hover')) return;
        show((current + 1) % spots.length);
    }, AUTO_ADVANCE_MS);
}
