// Tong hop ket qua tinh luong CNY cua mot ky — HAM THUAN, tach rieng de test khong can CSDL.
//
// "Thieu luong" = nguoi thuoc nhom che_do_luong='tq' nhung KHONG co dong quyet_dinh_luong_cny
// con hieu luc trong ky -> phieu se ra 0 dong. Truoc 03/12/2026 he thong lang le sinh phieu 0
// ma khong bao, nen ke toan khong biet vi sao bang luong trong.

export interface DongNguoiCny {
  ma_nv: string;
  /** true = co quyet dinh luong CNY hieu luc trong ky. */
  co_luong: boolean;
}

export interface KetQuaTinhCny {
  so_phieu: number;
  so_thieu_luong: number;
  /** Ma nhan vien chua co quyet dinh luong — de man hinh chi ro ai can bo sung. */
  ma_nv_thieu_luong: string[];
}

export function tom_tat_cny(rows: readonly DongNguoiCny[]): KetQuaTinhCny {
  const thieu = rows.filter((r) => !r.co_luong);
  return {
    so_phieu: rows.length,
    so_thieu_luong: thieu.length,
    ma_nv_thieu_luong: thieu.map((r) => r.ma_nv),
  };
}
