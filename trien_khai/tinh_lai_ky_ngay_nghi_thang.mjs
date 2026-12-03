// Tinh lai bang luong (VND + CNY) cho cac ky con 'nhap' — ap dung NGAY NGHI THANG (03/12/2026).
//
// Chay TRONG container may_chu:
//   docker compose cp trien_khai/tinh_lai_ky_ngay_nghi_thang.mjs may_chu:/app/
//   docker compose exec -T may_chu node /app/tinh_lai_ky_ngay_nghi_thang.mjs
const { truy_van } = await import('/app/may_chu/dist/csdl/ket_noi.js');
const { tinh_ky_luong } = await import('/app/may_chu/dist/luong/ky_luong.js');
const { tinh_ky_luong_cny } = await import('/app/may_chu/dist/luong/ky_luong_cny.js');

const cac_thang = process.argv.slice(2);
const thangs = cac_thang.length > 0 ? cac_thang : ['2026-11', '2026-12'];

for (const thang of thangs) {
  const ds = await truy_van(
    `select id, thang, trang_thai from ky_luong where thang = $1`, [thang],
  );
  const ky = ds[0];
  if (ky === undefined) {
    console.log(thang, 'KHONG CO KY');
    continue;
  }
  if (ky.trang_thai !== 'nhap') {
    console.log(thang, 'BO QUA — trang thai', ky.trang_thai);
    continue;
  }
  const so_vnd = await tinh_ky_luong(ky.id, ky.thang);
  const kq_cny = await tinh_ky_luong_cny(ky.id, ky.thang);
  console.log(thang, 'VND phieu:', so_vnd, '| CNY:', JSON.stringify(kq_cny));
}

const phieu = await truy_van(
  `select nv.ma_nv, nv.ho_ten, p.so_ngay_cong_chuan, p.so_ngay_cong_thuc,
          p.luong_theo_cong, p.thuc_linh
     from phieu_luong_cny p
     join nhan_vien nv on nv.id = p.nhan_vien_id
     join ky_luong kl on kl.id = p.ky_luong_id
    where kl.thang in ('2026-11', '2026-12')
    order by kl.thang, nv.ma_nv`,
);
console.log('Phieu CNY:');
for (const r of phieu) {
  console.log(' ', r.ma_nv, r.ho_ten, 'chuan', r.so_ngay_cong_chuan,
    'thuc', r.so_ngay_cong_thuc, 'luong', r.thuc_linh);
}
process.exit(0);
