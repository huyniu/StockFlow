import { app } from '/assets/modules/context.js';

/** Đầu trang cận cảnh: mục lục, tự chuyển sản phẩm và mở đúng trang chi tiết. */
export function initializeStage() {
    const hero = document.querySelector('.shop-hero');
    const track = hero?.querySelector('.spot-track');
    if (!track) return;
    const spots = [...track.children];
    const buttons = [...hero.querySelectorAll('.spot-nav button')];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = 0;

    const show = (index) =>
        track.scrollTo({ left: index * track.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    const stop = () => hero.classList.remove('is-auto');

    const observer = new IntersectionObserver(
        (entries) => {
            const visible = entries.find((entry) => entry.intersectionRatio >= 0.6);
            if (!visible) return;
            current = spots.indexOf(visible.target);
            buttons.forEach((button, index) => button.setAttribute('aria-current', String(index === current)));
            spots.forEach((spot, index) => spot.classList.toggle('is-live', index === current));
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

    // Đầu trang khuất khỏi màn hình thì mọi chuyển động trong đó tạm dừng.
    new IntersectionObserver(([entry]) => hero.classList.toggle('is-away', entry.intersectionRatio < 0.5), {
        threshold: [0, 0.5],
    }).observe(hero);
    // Thanh tiến trình ở mục lục chạy đầy thì sang sản phẩm kế tiếp, nên tạm dừng thanh là tạm dừng tự chuyển.
    hero.addEventListener('animationend', (event) => {
        if (event.animationName === 'spot-progress') show((current + 1) % spots.length);
    });
    hero.classList.add('is-auto');

    // Máy nghiêng nhẹ theo con trỏ trên thiết bị có chuột.
    if (reducedMotion.matches || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    hero.addEventListener(
        'pointermove',
        (event) => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const box = hero.getBoundingClientRect();
                hero.style.setProperty('--look-x', ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
                hero.style.setProperty('--look-y', ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
            });
        },
        { passive: true },
    );
    hero.addEventListener('pointerleave', () => {
        hero.style.setProperty('--look-x', '0');
        hero.style.setProperty('--look-y', '0');
    });
}
