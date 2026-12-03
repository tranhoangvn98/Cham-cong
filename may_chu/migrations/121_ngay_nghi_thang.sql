-- Module: NGAY NGHI HUONG LUONG CUA THANG — tru vao CONG CHUAN, khong phai nghi phep nam.
--
-- YC chu doanh nghiep 03/12/2026 (nhom kho Trung Quoc):
--   - LI CHENG ZHEN, XIAZIFENG, HUANG LI HUA: nghi 2 ngay/thang.
--   - Huang Shu Ping: nghi 3 ngay/thang.
-- Day la NGAY NGHI CUA THANG: cong chuan cua thang giam tuong ung (vd lich 30 ngay -> 28),
-- KHONG tru quy phep nam, khong can don phep. Nghi it hon dinh muc thi phan lam them KHONG tu
-- dong thanh luong (chan tran 100%) — muon huong them phai co don xin tang ca (lam_them).
--
-- Chi ap dung khi KHONG co cong chuan ghi de (rieng/khoi/tham so): khi da ghi de, do la con so
-- co dinh HR tu dat nen khong tru them.

alter table nhan_vien
  add column if not exists so_ngay_nghi_thang numeric(4,2) not null default 0
    check (so_ngay_nghi_thang >= 0 and so_ngay_nghi_thang <= 31);

comment on column nhan_vien.so_ngay_nghi_thang is
  'So ngay nghi huong luong moi thang (tru vao cong chuan theo lich). 0 = khong co. Khong tru quy phep nam.';
