-- ============================================================================
-- 123 — Tiền tăng ca khối lương CNY: MỌI giờ tăng ca ×1,5 lương giờ.
--
-- YC chủ doanh nghiệp 14/12/2026: nhân sự Trung Quốc (che_do_luong = 'tq') được
-- trả tiền tăng ca, nhưng CHỈ MỘT hệ số 1,5 cho mọi giờ — không phân biệt ngày
-- thường / Chủ nhật / ngày lễ như khối VND (×1,5 / ×2 / ×3).
--
--   * `phut_ot` lấy từ bang_cong_ngay — đã qua đơn lam_them + kết quả OT duyệt
--     (giống hệt luồng Việt Nam).
--   * `tien_ot` = (lương cứng + phụ cấp) / (công chuẩn × 8) × (phút / 60) × 1,5.
--   * Cột tính toán ghi đè mỗi lần tính lại; phiếu cũ mặc định 0.
-- ============================================================================

alter table phieu_luong_cny
  add column if not exists phut_ot integer not null default 0,
  add column if not exists tien_ot  numeric(14,2) not null default 0;
