-- ============================================================================
-- 122 — Ngày Văn hóa Việt Nam (24/11) là ngày lễ hưởng lương.
--
-- YC chu doanh nghiep 07/12/2026: 24/11 hang nam la ngay le huong luong.
--   * `huong_luong = true` -> bang cong ghi 1 cong cho ngay do (khong can quet).
--   * Chi khai cho lich 'vn': nhan vien lam o Trung Quoc dung lich 'tq',
--     KHONG nghi le VN (xem ghi chu o `tinh_cong.ts`).
--
-- `seed.ts` da dua 24/11 vao NGAY_LE_CO_DINH (cai moi tu sinh); tep nay bo sung
-- vao CSDL dang chay. Chay lai nhieu lan KHONG tao dong trung.
-- ============================================================================

insert into ngay_le(ngay, ten, huong_luong, lich_ma)
values
  (date '2026-11-24', 'Ngày Văn hóa Việt Nam', true, 'vn'),
  (date '2027-11-24', 'Ngày Văn hóa Việt Nam', true, 'vn')
on conflict (ngay, lich_ma) do nothing;
