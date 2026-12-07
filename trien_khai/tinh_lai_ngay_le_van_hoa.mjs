// Tinh lai ngay le "Ngay Van hoa Viet Nam" 24/11 — chay TRONG container may_chu.
//   1. Kiem tra ngay_le da khai cho lich 'vn' chua (migration 122 / cau lenh SQL).
//   2. Tinh lai bang cong ngay 24/11 cho TOAN BO nhan vien dang hoat dong:
//      co quet -> 'ngay_le' 1 cong; vang -> 'ngay_le' 1 cong (huong luong).
//      Nguoi DA NGHI trong thang (ngay nghi viec >= 24/11) van phai co ngay le —
//      ho con phieu luong thang cuoi nen tinh rieng (tinh_lai_khoang chi lay nguoi
//      dang hoat dong).
//   3. Tinh lai phieu luong ky 2026-11 neu ky con 'nhap' (giu cac khoan sua tay).
//
// Chay: docker compose cp trien_khai/tinh_lai_ngay_le_van_hoa.mjs may_chu:/tmp/
//       docker compose exec -T may_chu node /tmp/tinh_lai_ngay_le_van_hoa.mjs
const { truy_van, truy_van_mot } = await import('/app/may_chu/dist/csdl/ket_noi.js');
const { tinh_lai_khoang, tinh_lai_ngay } = await import('/app/may_chu/dist/cong/tinh_cong.js');
const { tinh_ky_luong } = await import('/app/may_chu/dist/luong/ky_luong.js');

const NGAY = '2026-11-24';
const THANG = '2026-11';

const le = await truy_van_mot(
  `select ngay::text as ngay, ten, huong_luong, lich_ma
     from ngay_le where ngay = $1 and lich_ma = 'vn'`,
  [NGAY],
);
if (le === null) {
  console.error(`CHUA khai ngay_le ${NGAY} cho lich 'vn' — dung lai, khong tinh lai.`);
  process.exit(1);
}
console.log('Ngay le:', JSON.stringify(le));

const so = await tinh_lai_khoang(NGAY, NGAY);
console.log(`Tinh lai cong ${NGAY}: ${so} dong (nhan vien x ngay) da xu ly`);

// Nguoi da nghi viec trong thang: `tinh_lai_khoang` bo qua, nhung thang cuoi van tra luong.
const da_nghi = await truy_van(
  `select id, ma_nv from nhan_vien
    where dang_hoat_dong = false and ngay_vao <= $1
      and (ngay_nghi_viec is null or ngay_nghi_viec >= $1)`,
  [NGAY],
);
for (const nv of da_nghi) {
  await tinh_lai_ngay(nv.id, NGAY);
  console.log('Tinh lai cho nguoi da nghi:', nv.ma_nv);
}

const dem = await truy_van(
  `select trang_thai, count(*)::int as so, sum(so_cong)::float8 as tong_cong
     from bang_cong_ngay where ngay = $1 group by 1 order by 1`,
  [NGAY],
);
console.log('Bang cong sau tinh lai:', JSON.stringify(dem));

const ky = await truy_van_mot(
  `select id, thang, trang_thai from ky_luong where thang = $1`,
  [THANG],
);
if (ky === null) {
  console.log(`KHONG co ky luong ${THANG} — bo qua buoc phieu luong.`);
  process.exit(0);
}
console.log('Ky luong:', JSON.stringify(ky));
if (ky.trang_thai !== 'nhap') {
  console.log('DUNG: ky khong o trang thai nhap, khong tinh lai phieu.');
  process.exit(0);
}

const so_phieu = await tinh_ky_luong(ky.id, ky.thang);
console.log('Tinh lai phieu luong:', so_phieu, 'phieu');

const tong = await truy_van_mot(
  `select count(*)::int as so_phieu,
          sum(so_ngay_cong_chuan)::float8 as tong_chuan,
          sum(so_ngay_cong_thuc)::float8 as tong_thuc,
          sum(thuc_linh)::float8 as tong_thuc_linh
     from phieu_luong where ky_luong_id = $1`,
  [ky.id],
);
console.log('Tong hop:', JSON.stringify(tong));
process.exit(0);
