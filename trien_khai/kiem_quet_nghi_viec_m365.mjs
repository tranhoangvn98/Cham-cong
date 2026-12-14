// Chay trong container may_chu: quet nguoi da nghi ma tai khoan ERP1/M365 con mo.
// LUU Y: tu 14/12/2026 job TU XU LY — thay tai khoan M365 con mo / con giay phep thi
// goi chan dang nhap + rut giay phep ngay (khong con chi bao dong). Chi in ket qua.
const { quet_nghi_viec_chua_khoa } = await import('/app/may_chu/dist/nhan_su/quet_nghi_viec.js');

const kq = await quet_nghi_viec_chua_khoa();
console.log(JSON.stringify({
  so_da_nghi: kq.so_da_nghi,
  so_da_tu_sua: kq.so_da_tu_sua,
  so_loi: kq.so_loi,
  so_khong_kiem_tra_duoc: kq.so_khong_kiem_tra_duoc,
  ds_da_tu_sua: kq.ds_da_tu_sua,
  ds: kq.ds,
}, null, 2));
// Cho luong gui chuong (gui_ngam) kip ghi CSDL truoc khi thoat.
await new Promise((r) => setTimeout(r, 1500));
process.exit(0);
