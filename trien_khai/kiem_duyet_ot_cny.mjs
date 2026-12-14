// KIEM THU CO HOAN TAC: duyet mot don tang ca cap 2 cua nhan su TQ, kiem tra bang luong CNY
// co tu cap nhat tien tang ca khong, roi HOAN TAC ve dung trang thai truoc khi thu.
//
// - Goi thang ham `quyet_don` (khong qua HTTP) nen KHONG gui chuong thong bao, KHONG ghi nhat ky
//   thao tac nguoi dung; chi ghi ket_qua_ot + doi trang thai don (se xoa/tra lai ngay sau do).
// - Neu don da co ket_qua_ot tu truoc -> DUNG, khong chay (tranh pha du lieu that).
//
// Chay: docker compose cp trien_khai/kiem_duyet_ot_cny.mjs may_chu:/tmp/
//       docker compose exec -T may_chu node /tmp/kiem_duyet_ot_cny.mjs
const { truy_van_mot, thuc_thi } = await import('/app/may_chu/dist/csdl/ket_noi.js');
const { quyet_don } = await import('/app/may_chu/dist/don_tu/nghiep_vu.js');
const { tinh_lai_khoang } = await import('/app/may_chu/dist/cong/tinh_cong.js');
const { tinh_lai_ky_luong_cua_ngay } = await import('/app/may_chu/dist/luong/ky_luong.js');

// Don OT cho duyet cap 2 cua HUANG LI HUA ngay 03/12/2026 (17:00-19:53).
const DON_ID = '127dec08-8ace-470d-b87f-3d7ecd5f4595';
// Tai khoan admin lam nguoi duyet (chi ghi vao don, se tra lai null khi hoan tac).
const ADMIN_ID = 'fdda54f3-3cd7-4e02-b520-5907b098a31e';

const don = await truy_van_mot(
  `select id, nhan_vien_id, tu_ngay::text as tu_ngay, den_ngay::text as den_ngay,
          trang_thai, nguoi_duyet_2_id, ghi_chu_duyet_2, quyet_2_luc
     from don_tu where id = $1`,
  [DON_ID],
);
if (don === null) {
  console.error('Khong tim thay don', DON_ID);
  process.exit(1);
}
const kq_cu = await truy_van_mot(
  'select count(*)::int as so from ket_qua_ot where don_tu_id = $1', [DON_ID]);
if (kq_cu.so > 0) {
  console.error('Don da co ket_qua_ot tu truoc — dung lai de khong pha du lieu that.');
  process.exit(1);
}
console.log('Don:', JSON.stringify(don));

const thang = don.tu_ngay.slice(0, 7);
async function chup(ten) {
  const bc = await truy_van_mot(
    `select trang_thai, so_cong::float8 as so_cong, phut_ot
       from bang_cong_ngay where nhan_vien_id = $1 and ngay = $2`,
    [don.nhan_vien_id, don.tu_ngay],
  );
  const p = await truy_van_mot(
    `select p.phut_ot, p.tien_ot::float8 as tien_ot,
            p.tong_thu_nhap::float8 as tong_thu_nhap, p.thuc_linh::float8 as thuc_linh
       from phieu_luong_cny p join ky_luong k on k.id = p.ky_luong_id
      where p.nhan_vien_id = $1 and k.thang = $2`,
    [don.nhan_vien_id, thang],
  );
  console.log(`[${ten}] bang_cong:`, JSON.stringify(bc), '| phieu CNY:', JSON.stringify(p));
  return { bc, p };
}

const truoc = await chup('TRUOC');

const kq = await quyet_don(
  DON_ID, 'da_duyet', ADMIN_ID, 'Kiểm thử tự động 14/12/2026 — hoàn tác ngay', 2,
  undefined, false, true,
);
console.log('quyet_don tra ve:', JSON.stringify(kq));
const so_ngay = await tinh_lai_khoang(don.tu_ngay, don.den_ngay ?? don.tu_ngay, don.nhan_vien_id);
const ky = await tinh_lai_ky_luong_cua_ngay(don.tu_ngay);
console.log('Tinh lai:', so_ngay, 'dong cong | ky luong:', ky);

const sau = await chup('SAU KHI DUYET');
const delta_phut = sau.p.phut_ot - truoc.p.phut_ot;
const delta_tien = Math.round((sau.p.tien_ot - truoc.p.tien_ot) * 100) / 100;

// ------------------------------- HOAN TAC
await thuc_thi('delete from ket_qua_ot where don_tu_id = $1', [DON_ID]);
await thuc_thi(
  `update don_tu set trang_thai = $2, nguoi_duyet_2_id = $3, ghi_chu_duyet_2 = $4,
                      quyet_2_luc = $5
    where id = $1`,
  [DON_ID, don.trang_thai, don.nguoi_duyet_2_id, don.ghi_chu_duyet_2, don.quyet_2_luc],
);
await tinh_lai_khoang(don.tu_ngay, don.den_ngay ?? don.tu_ngay, don.nhan_vien_id);
await tinh_lai_ky_luong_cua_ngay(don.tu_ngay);
const hoan_tac = await chup('SAU HOAN TAC');
const don_sau = await truy_van_mot(
  `select trang_thai, nguoi_duyet_2_id, ghi_chu_duyet_2, quyet_2_luc from don_tu where id = $1`,
  [DON_ID],
);

console.log('--- KET LUAN ---');
console.log('Don duoc dua ve:', JSON.stringify(don_sau));
console.log('Chenh lech khi duyet: phut_ot +', delta_phut, '| tien_ot +', delta_tien, 'CNY');

const khoi_phuc = JSON.stringify(hoan_tac) === JSON.stringify(truoc)
  && don_sau.trang_thai === don.trang_thai
  && don_sau.nguoi_duyet_2_id === don.nguoi_duyet_2_id
  && don_sau.ghi_chu_duyet_2 === don.ghi_chu_duyet_2
  && String(don_sau.quyet_2_luc) === String(don.quyet_2_luc);
const payroll_tang = delta_phut > 0 && delta_tien > 0;

console.log(payroll_tang
  ? 'PASS: duyet tang ca -> bang luong CNY TU CAP NHAT (phut + tien tang).'
  : 'FAIL: bang luong CNY KHONG doi sau khi duyet.');
console.log(khoi_phuc
  ? 'PASS: da hoan tac ve dung so lieu truoc khi thu.'
  : 'FAIL: hoan tac KHONG khop — kiem tra lai ngay!');
process.exit(payroll_tang && khoi_phuc ? 0 : 1);
