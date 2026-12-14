// Tinh lai bang cong + luong CNY sau khi doi quy tac tang ca nhan su TQ.
//
//   - Tren NGAY LAM VIEC cua nhan su lich 'tq': so phut OT lay tu GIO TAN CA den lan QUET RA
//     cuoi cung trong ngay (don da duyet chi la dieu kien duoc huong, KHONG lay moc gio khai
//     bao lam can cu) — xem `phut_lam_them_da_duyet` trong quy_tac_tinh_cong.ts.
//   - Ngay nghi / ngay le: van dung moc khai bao, doi tu gio Bac Kinh (+8) ve moc he thong (+7).
//   - Tinh lai ngay cho 5 nhan su TQ tu 01/11 den 14/12/2026 (ky 11 + 12 con 'nhap');
//     ky 10 da duyet KHONG dung.
//   - Tinh lai phieu luong CNY ky 11 + 12 (giu cac khoan sua tay / nhap tay).
//
// Chay: docker compose cp trien_khai/tinh_lai_ot_tq_bac_kinh.mjs may_chu:/tmp/
//       docker compose exec -T may_chu node /tmp/tinh_lai_ot_tq_bac_kinh.mjs
const { truy_van } = await import('/app/may_chu/dist/csdl/ket_noi.js');
const { tinh_lai_khoang } = await import('/app/may_chu/dist/cong/tinh_cong.js');
const { tinh_ky_luong_cny } = await import('/app/may_chu/dist/luong/ky_luong_cny.js');

const TU = '2026-11-01';
const DEN = '2026-12-14';

const ds_nv = await truy_van(
  `select id, ma_nv from nhan_vien
    where che_do_luong = 'tq' and dang_hoat_dong = true order by ma_nv`,
);
for (const nv of ds_nv) {
  const so = await tinh_lai_khoang(TU, DEN, nv.id);
  console.log('Tinh lai cong', nv.ma_nv, '->', so, 'dong');
}

const ds_ky = await truy_van(
  `select id, thang, trang_thai from ky_luong where thang in ('2026-11','2026-12') order by thang`,
);
for (const ky of ds_ky) {
  if (ky.trang_thai !== 'nhap') {
    console.log('Bo qua ky', ky.thang, '— trang thai', ky.trang_thai);
    continue;
  }
  const kq = await tinh_ky_luong_cny(ky.id, ky.thang);
  console.log('Tinh lai luong CNY', ky.thang, JSON.stringify(kq));
  const phieu = await truy_van(
    `select nv.ma_nv, p.phut_ot, p.tien_ot, p.tong_thu_nhap, p.thuc_linh
       from phieu_luong_cny p join nhan_vien nv on nv.id = p.nhan_vien_id
      where p.ky_luong_id = $1 order by nv.ma_nv`,
    [ky.id],
  );
  console.log(' ', JSON.stringify(phieu));
}
process.exit(0);
