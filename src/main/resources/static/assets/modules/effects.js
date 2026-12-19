import { app } from '/assets/modules/context.js';

/** Hiệu ứng khi mua hàng. Tất cả chỉ là phần nhìn: tắt đi thì chức năng vẫn chạy như thường. */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let morph = Promise.resolve();

const onScreen = (element) => {
    const box = element?.getBoundingClientRect();
    return box && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight ? box : null;
};

/** Ảnh trên thẻ phóng thẳng thành ảnh của trang chi tiết. */
export function morphToProduct(link, navigate) {
    const photo = link.querySelector('.product-card-img');
    if (!document.startViewTransition || reducedMotion.matches || !onScreen(photo)) return navigate();
    let navigation;
    photo.style.viewTransitionName = 'product-photo';
    const transition = document.startViewTransition(() => {
        photo.style.viewTransitionName = '';
        // Không chờ dữ liệu: khung trang chi tiết đã có sẵn ảnh của thẻ.
        navigation = navigate();
        navigation.catch(() => {});
        document.querySelector('.skeleton-detail-image')?.style.setProperty('view-transition-name', 'product-photo');
    });
    transition.ready.catch(() => {});
    morph = transition.finished.catch(() => {});
    return transition.updateCallbackDone.then(() => navigation);
}

/** Thay nội dung giữa chừng sẽ cắt ngang chuyển cảnh, nên trang chi tiết chờ lời hứa này trước khi vẽ. */
export const morphFinished = () => morph;

/** Ảnh sản phẩm bay theo đường cong vào nút giỏ hàng đang nhìn thấy. */
export function flyToCart(id) {
    if (reducedMotion.matches) return;
    const photo = app.state.shopTab === 'product'
        ? document.querySelector('#shop-product-main-image')
        : [...document.querySelectorAll('[data-product-link][data-product-id="' + Number(id) + '"] .product-card-img')].find(onScreen);
    const button = [...document.querySelectorAll('.shop-header .cart-trigger, .bottom-nav [data-action="open-cart"]')].find(onScreen);
    const target = onScreen(button);
    const from = onScreen(photo);
    if (!from || !target) return;

    const size = Math.min(from.width, from.height, 180);
    const x = from.left + from.width / 2 - size / 2;
    const y = from.top + from.height / 2 - size / 2;
    const moveX = target.left + target.width / 2 - (x + size / 2);
    const moveY = target.top + target.height / 2 - (y + size / 2);
    const carrier = document.createElement('div');
    carrier.className = 'cart-flight';
    carrier.setAttribute('aria-hidden', 'true');
    carrier.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
    const copy = document.createElement('img');
    copy.src = photo.currentSrc || photo.src;
    copy.alt = '';
    carrier.append(copy);
    document.body.append(carrier);
    // Trục ngang và trục dọc chạy khác nhịp nên đường bay cong.
    const timing = { duration: 720, fill: 'forwards' };
    carrier.animate({ transform: ['none', `translateX(${moveX}px)`] }, { ...timing, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' });
    copy.animate(
        [
            { transform: 'none', opacity: 1 },
            { transform: `translateY(${moveY * 0.25 - 46}px) scale(0.72) rotate(8deg)`, opacity: 1, offset: 0.45 },
            { transform: `translateY(${moveY}px) scale(0.12) rotate(24deg)`, opacity: 0.5 },
        ],
        { ...timing, easing: 'ease-in' },
    ).finished.catch(() => {}).then(() => {
        carrier.remove();
        button.animate({ transform: ['none', 'scale(1.24)', 'scale(0.94)', 'none'] }, { duration: 420, easing: 'ease-out' });
    });
}

export function initializeEffects() {
    if (reducedMotion.matches) return;

    // Bấm tim: trái tim nảy lên khi vừa được lưu.
    document.addEventListener('click', (event) => {
        const heart = event.target.closest('[data-action="toggle-wishlist"]');
        if (!heart) return;
        requestAnimationFrame(() => {
            if (heart.getAttribute('aria-pressed') !== 'true') return;
            heart.querySelector('svg')?.animate(
                { transform: ['scale(0.5)', 'scale(1.45) rotate(-10deg)', 'scale(0.9)', 'scale(1)'] },
                { duration: 520, easing: 'ease-out' },
            );
        });
    });

    // Thẻ nghiêng theo con trỏ và có đốm sáng đi theo.
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    document.addEventListener(
        'pointermove',
        (event) => {
            const card = event.target.closest?.('.product-card');
            if (!card || frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const box = card.getBoundingClientRect();
                const x = (event.clientX - box.left) / box.width;
                const y = (event.clientY - box.top) / box.height;
                card.style.setProperty('--tilt-x', ((0.5 - y) * 7).toFixed(2) + 'deg');
                card.style.setProperty('--tilt-y', ((x - 0.5) * 9).toFixed(2) + 'deg');
                card.style.setProperty('--spot-x', (x * 100).toFixed(1) + '%');
                card.style.setProperty('--spot-y', (y * 100).toFixed(1) + '%');
            });
        },
        { passive: true },
    );
}
