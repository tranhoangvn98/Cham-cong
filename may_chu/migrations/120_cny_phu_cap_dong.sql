-- Module: PHU CAP DONG KHOI LUONG CNY (HR cung cap 03/12/2026).
--
-- Cac khoan tinh TU DONG tu bang cong / so lieu nhap tay tren phieu:
--   - Phu cap an trua 13 te moi NGAY CO MAT (ke ca ngay chi 0,5 cong)  -> pc_an_trua
--   - Hoa hong keo xe: tren 40 chuyen/thang thuong 500 te            -> hoa_hong_keo_xe
--     (so chuyen nhap tay: so_chuyen_keo_xe)
--   - Dong xe: tren 12 xe/thang, moi xe 100 te + 300 te khi du
--     video (so video >= so xe)                                       -> pc_dong_xe
--     (nhap tay: so_xe_dong, so_video_dong)
--   - Di muon 31-60 phut tru 20 te/lan; tren 60 phut tru 50 te/lan   -> tru_di_muon
--     (dem tu bang_cong_ngay.phut_muon; muc cao THAY THE, khong cong don)
--
-- Cac cot nhap tay duoc GIU khi tinh lai (giong thuong/phu_cap_khac/tru_khac).
-- Cot tinh toan ghi de moi lan tinh.
alter table phieu_luong_cny
  add column so_chuyen_keo_xe  integer,
  add column so_xe_dong        integer,
  add column so_video_dong     integer,
  add column pc_an_trua        numeric(14,2) not null default 0,
  add column hoa_hong_keo_xe   numeric(14,2) not null default 0,
  add column pc_dong_xe        numeric(14,2) not null default 0,
  add column so_lan_muon_30    integer not null default 0,
  add column so_lan_muon_60    integer not null default 0,
  add column tru_di_muon       numeric(14,2) not null default 0;

alter table phieu_luong_cny
  add constraint phieu_luong_cny_so_chuyen_check
    check (so_chuyen_keo_xe is null or so_chuyen_keo_xe >= 0),
  add constraint phieu_luong_cny_so_xe_check
    check (so_xe_dong is null or so_xe_dong >= 0),
  add constraint phieu_luong_cny_so_video_check
    check (so_video_dong is null or so_video_dong >= 0);
