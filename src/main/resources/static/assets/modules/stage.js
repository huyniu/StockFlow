/** Đầu trang: đổi giữa các thiết bị tách lớp. Lớp của máy đang xem ráp lại rồi máy kế tiếp bung ra bằng CSS. */
const AUTO_ADVANCE_MS = 5500;

export function initializeStage() {
    const stage = document.querySelector('.stage');
    if (!stage) return;
    const hero = stage.closest('.shop-hero');
    const buttons = [...stage.querySelectorAll('[data-stage-device]')];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer;
    let turn = 0;

    async function show(name) {
        const current = ++turn;
        buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.stageDevice === name)));
        const open = stage.querySelector('.stage-object:not([hidden])');
        if (open.dataset.device !== name && !reducedMotion.matches) {
            const closing = [...open.querySelectorAll('.stage-part')].map((part) =>
                part.animate(
                    { transform: 'translateZ(calc(var(--i) * (var(--shut) - var(--gap))))' },
                    { duration: 320, easing: 'cubic-bezier(0.6, 0, 0.8, 0.4)', fill: 'forwards' },
                ),
            );
            await Promise.allSettled(closing.map((animation) => animation.finished));
            closing.forEach((animation) => animation.cancel());
        }
        // Bấm liên tiếp: chỉ lượt cuối được đổi hình.
        if (current !== turn) return;
        stage.querySelectorAll('.stage-object').forEach((object) => {
            object.hidden = object.dataset.device !== name;
        });
    }

    function advance() {
        // Chỉ tự đổi khi khách đang ở đầu trang; đã cuộn thì hình đang ráp theo tay cuộn.
        if (document.hidden || window.scrollY > 40 || !hero.offsetParent || hero.matches(':hover, :focus-within')) return;
        const index = buttons.findIndex((button) => button.getAttribute('aria-pressed') === 'true');
        void show(buttons[(index + 1) % buttons.length].dataset.stageDevice);
    }

    buttons.forEach((button) =>
        button.addEventListener('click', () => {
            // Khách đã tự chọn thì dừng hẳn việc tự đổi.
            window.clearInterval(timer);
            void show(button.dataset.stageDevice);
        }),
    );
    if (!reducedMotion.matches) timer = window.setInterval(advance, AUTO_ADVANCE_MS);
}
