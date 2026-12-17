# Tài liệu StockFlow

Mục lục theo chủ đề. Bắt đầu từ [README của dự án](../README.md) nếu bạn mới xem lần đầu.

## Tổng quan và kiến trúc
- [Project details](project-details.md): tính năng đầy đủ, mô hình dữ liệu, hướng dẫn API, phân quyền endpoint
- [Lộ trình và rà soát sản phẩm](storefront-roadmap.md)
- [Phạm vi cửa hàng công nghệ](tech-store.md)
- [Độ tin cậy khi đặt hàng](storefront-quality-and-reliability.md): Idempotency-Key, test PostgreSQL
- [Phát triển giao diện](frontend-development.md) · [Kế hoạch chuyển sang Angular](angular-migration-plan.md)

## Hiệu năng và dữ liệu
- [Báo cáo tối ưu SQL](sql-optimization-report.md), kèm các file đo trong [sql/](sql/)

## Tài khoản và bảo mật
- [Siết chặt đăng nhập, quyền demo và OTP](auth-hardening.md)
- [Xác thực email đăng ký](email-verification.md) · [Đăng nhập Google](google-login.md)
- [Khôi phục tài khoản vận hành](operator-account-recovery.md)
- [Hồ sơ khách hàng](customer-profile.md) · [Tài khoản và dịch vụ sau bán hàng](account-aftercare.md)

## Danh mục và sản phẩm
- [Danh mục nhiều cấp và thương hiệu](catalog-categories-and-brands.md) · [Hoàn thiện danh mục và logo](catalog-completion-and-brand-logos.md)
- [Quản lý danh mục](category-management.md)
- [Menu và tìm theo giá](catalog-discovery.md) · [Thanh trượt lọc giá](price-filter.md) · [Lọc theo thông số](catalog-specification-filter.md) · [Gợi ý khi gõ tìm kiếm](search-suggestions.md)
- [Trang chi tiết sản phẩm](retail-product-detail.md) · [Chi tiết và mô tả](product-details.md) · [Rà soát mô tả](product-description-review.md)
- [Ảnh sản phẩm](product-images.md) · [Thư viện ảnh](product-gallery.md)
- [Một model, nhiều phiên bản và màu](product-models-versions-and-colors.md) · [Thông số và màu sắc](product-specifications-and-colors.md) · [Quản lý phiên bản và màu](product-configuration-management.md)
- [Đánh giá của khách](product-reviews.md)
- [Logo thương hiệu](local-brand-logos.md) · [Nguồn logo](brand-logo-sources.md)

## Giỏ hàng, đặt hàng và thanh toán
- [Giữ giỏ khi tải lại và tự cập nhật đơn](cart-and-order-sync.md)
- [Checkout có thông tin nhận hàng](checkout-delivery.md) · [Thanh toán khi nhận hàng (COD)](cash-on-delivery.md)
- [VNPay Sandbox](vnpay-sandbox.md) · [VNPay IPN](vnpay-ipn.md)

## Vận chuyển và chi nhánh
- [Giao hàng qua GHN](ghn-sandbox.md)
- [Bản đồ chi nhánh, trang Kho & chi nhánh](storefront-map.md)

## Giao diện
- [Khu trưng bày trang chủ](storefront-showcase.md)
- [Giao diện sáng và tối](appearance-settings.md) · [Nhận diện màu xanh](blue-theme.md)

## Tích hợp và triển khai
- [Chatbot AI](chatbot.md)
- [Gửi email trên Render và chạy test trước khi deploy](email-delivery-render.md)

## Nghiệm thu từng giai đoạn
Ghi lại kết quả kiểm thử tại thời điểm hoàn thành mỗi giai đoạn; số liệu là lịch sử, không phải trạng thái hiện tại.
- [Web demo](web-demo-verification.md)
- [Storefront và dashboard](storefront-dashboard-verification.md)
- [Hoàn thiện portfolio](milestone6-verification.md)
- [Đối chiếu yêu cầu môn học](course-requirements-review.md)
