// Chay trong container may_chu: khoa dang nhap + thu hoi phien + rut toan bo giay phep
// cho cac tai khoan Microsoft cua nguoi DA NGHI. Dung dung ham nghiep vu trong ms365.ts
// (go vai tro Entra -> khoa -> revoke phien -> rut giay phep). Idempotent.
//   docker compose cp <tep> may_chu:/tmp/ && docker compose exec -T may_chu node /tmp/<tep>
const { chan_dang_nhap_va_rut_giay_phep } = await import('/app/may_chu/dist/nhan_su/ms365.js');

const dsUpn = [
  ['NVVP05260003', 'minhhangxnk@tranhoangvietnam.com'],  // nghi 28/11, bi bat lai + cap lai giay phep
  ['NVVP09260002', 'minhhuyen.kd@tranhoangvietnam.com'], // nghi 16/11
  ['NVVP09260005', 'hoangviet.kd@tranhoangvietnam.com'], // nghi 21/11
  ['NVVP01260001', 'quyen.kt@tranhoangvietnam.com'],     // da khoa, con license Teams Exploratory
];

let loi = 0;
for (const [ma, upn] of dsUpn) {
  try {
    await chan_dang_nhap_va_rut_giay_phep(upn);
    console.log(`OK   ${ma} ${upn}`);
  } catch (e) {
    loi += 1;
    console.error(`LOI  ${ma} ${upn}: ${e.message}`);
  }
}
console.log(`xong: ${dsUpn.length - loi}/${dsUpn.length} thanh cong`);
process.exit(loi === 0 ? 0 : 1);
