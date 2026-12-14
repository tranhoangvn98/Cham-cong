// Chay trong container may_chu: quet nguoi da nghi ma tai khoan ERP1/M365 con mo.
// KHONG xoa khoa lich, KHONG sua gi — chi in ket qua. Ham tu phat chuong neu co loi
// (ky vong 0 loi sau khi xu ly 14/12/2026).
const { quet_nghi_viec_chua_khoa } = await import('/app/may_chu/dist/nhan_su/quet_nghi_viec.js');

const kq = await quet_nghi_viec_chua_khoa();
console.log(JSON.stringify({
  so_da_nghi: kq.so_da_nghi,
  so_loi: kq.so_loi,
  so_khong_kiem_tra_duoc: kq.so_khong_kiem_tra_duoc,
  ds: kq.ds,
}, null, 2));
// Cho luong gui chuong (gui_ngam) kip ghi CSDL truoc khi thoat.
await new Promise((r) => setTimeout(r, 1500));
process.exit(0);
