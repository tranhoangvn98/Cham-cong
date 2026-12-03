-- Dat NGAY NGHI HUONG LUONG CUA THANG cho nhom kho Trung Quoc (YC chu doanh nghiep 03/12/2026).
-- 3 nguoi nghi 2 ngay/thang; Huang Shu Ping nghi 3 ngay/thang.
-- Ngay nghi nay TRU VAO CONG CHUAN theo lich, KHONG tru quy phep nam, khong can don phep.
begin;

update nhan_vien
   set so_ngay_nghi_thang = 2
 where ma_nv in ('NVKTQ04250001', 'NVKTQ08260001', 'NVKTQ08260003');

update nhan_vien
   set so_ngay_nghi_thang = 3
 where ma_nv = 'NVKTQ08260002';

-- Nguoi khac phai bang 0 (mac dinh) — kiem tra khong dat nham.
select ma_nv, ho_ten, so_ngay_nghi_thang
  from nhan_vien
 where so_ngay_nghi_thang > 0
 order by ma_nv;

commit;
