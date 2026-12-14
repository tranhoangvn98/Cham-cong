// Tinh lai phieu luong CNY (co TIEN TANG CA x1,5) cho cac ky con 'nhap' — chay TRONG container.
//   1. Migration 123 phai da chay (cot phut_ot / tien_ot tren phieu_luong_cny).
//   2. Goi tinh_ky_luong_cny cho tung ky 'nhap' — giu nguyen thuong / phu cap khac / tru khac
//      va so lieu nhap tay (so chuyen keo xe, so xe dong, so video).
//
// Chay: docker compose cp trien_khai/tinh_lai_cny_tang_ca.mjs may_chu:/tmp/
//       docker compose exec -T may_chu node /tmp/tinh_lai_cny_tang_ca.mjs
const { truy_van, truy_van_mot } = await import('/app/may_chu/dist/csdl/ket_noi.js');
const { tinh_ky_luong_cny } = await import('/app/may_chu/dist/luong/ky_luong_cny.js');

const cot = await truy_van(
  `select column_name from information_schema.columns
    where table_name = 'phieu_luong_cny' and column_name in ('phut_ot','tien_ot')`,
);
if (cot.length !== 2) {
  console.error('CHUA co cot phut_ot/tien_ot — migration 123 chua chay. Dung lai.');
  process.exit(1);
}

const ds_ky = await truy_van(
  `select id, thang, trang_thai from ky_luong where trang_thai = 'nhap' order by thang`,
);
for (const ky of ds_ky) {
  const kq = await tinh_ky_luong_cny(ky.id, ky.thang);
  console.log(`Ky ${ky.thang} (${ky.trang_thai}):`, JSON.stringify(kq));
  const tong = await truy_van(
    `select nv.ma_nv, p.phut_ot, p.tien_ot, p.tong_thu_nhap, p.thuc_linh
       from phieu_luong_cny p join nhan_vien nv on nv.id = p.nhan_vien_id
      where p.ky_luong_id = $1 order by nv.ma_nv`,
    [ky.id],
  );
  console.log(' ', JSON.stringify(tong));
  const cap = await truy_van_mot(
    `select count(*)::int as so_phieu, sum(phut_ot)::int as tong_phut_ot,
            sum(tien_ot)::float8 as tong_tien_ot, sum(thuc_linh)::float8 as tong_thuc_linh
       from phieu_luong_cny where ky_luong_id = $1`,
    [ky.id],
  );
  console.log('  Tong hop:', JSON.stringify(cap));
}
process.exit(0);
