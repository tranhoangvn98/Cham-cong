// Phat di muon theo chinh sach cong ty (bat/tat trong tham so luong).
//
// Ham THUAN, khong CSDL — cung ly do voi tinh_luong.ts / khoan.ts: tinh sai la mat tien that,
// nen tach ra de kiem duoc bang bang so.
//
// Quy tac (ban giam doc chot):
//   - Gio vao chuan 08:00. Vao trong [moc_50k, moc_nua_ngay) (08:11–08:29) -> phat muc_50k/lan.
//   - Vao tu moc_nua_ngay tro di (>= 08:30) -> tang "nua ngay".
//   - Moi nguoi duoc mien `mien_moi_thang` lan/thang NEU co don di muon gui truoc han (07:30)
//     va vao <= moc_nua_ngay (08:30). Vi tang 50k la [08:11, 08:30) nen dieu kien "<= 08:30"
//     luon dung cho tang nay; tang nua ngay (>= 08:30) KHONG bao gio duoc mien.
//
// LUU Y (tu ky luong 2026-09): tang "nua ngay" KHONG con quy ra TIEN o day — bang cong da tru
// nua ngay CONG (`quy_tac_tinh_cong`, so_cong 0,5) theo dung luat "di muon qua 30 phut mat nua
// ngay cong". `so_lan_nua_ngay` van duoc dem de bao cao; `ky_luong.ts` chi sinh khoan tru tien
// cho tang 50k (sinh them khoan `tru_nua_ngay` nua la tru hai lan mot loi).

/** Mot ngay di muon da quy ve gio dia phuong (phut tính từ 00:00) + co don hop le hay khong. */
export interface NgayDiMuon {
  /** Gio vao trong ngay, tinh bang phut tu 00:00 theo gio may cham cong. */
  phut_trong_ngay: number;
  /** Co don di muon DA DUYET, gui truoc han cho ngay do. */
  co_don_truoc_han: boolean;
}

export interface CauHinhDiMuon {
  bat: boolean;
  /** Moc bat dau phat 50k, phut tu 00:00 (08:10 -> 490). */
  moc_50k_phut: number;
  /** Moc bat dau tru nua ngay, phut tu 00:00 (08:30 -> 510). */
  moc_nua_ngay_phut: number;
  /** So tien phat moi lan o tang 50k. */
  muc_50k: number;
  /** So lan duoc mien moi thang (chi ap cho tang 50k). */
  mien_moi_thang: number;
  /**
   * Viec mien `mien_moi_thang` lan/thang co BAT BUOC don di muon duyet truoc han khong.
   *
   *  - true (mac dinh): phai co don gui truoc han — chinh sach chuan.
   *  - false: mien tu dong khong can don (giai doan an han truoc khi bat buoc lam don).
   *
   * Thieu = true, de tuong thich ban cu va cac cho tinh tay khong khai truong nay.
   */
  yeu_cau_don_mien?: boolean;
}

export interface KetQuaDiMuon {
  /** Tong so lan roi vao tang 50k (truoc khi mien). */
  so_lan_50k: number;
  /** So lan tang 50k THUC BI PHAT (da tru phan duoc mien). */
  so_lan_50k_phat: number;
  /** So lan tang nua ngay (khong bao gio duoc mien, chi de BAO CAO — bang cong tu tru cong). */
  so_lan_nua_ngay: number;
  /** So lan da duoc mien. */
  so_lan_mien: number;
  /** Tien phat tang 50k = so_lan_50k_phat * muc_50k. */
  tien_50k: number;
}

const RONG: KetQuaDiMuon = {
  so_lan_50k: 0, so_lan_50k_phat: 0, so_lan_nua_ngay: 0, so_lan_mien: 0, tien_50k: 0,
};

/**
 * Tu thang nay tro di, viec mien `mien_moi_thang` lan di muon/thang BAT BUOC phai co don xin
 * phep duyet truoc han (07:30).
 *
 * Chi dao 03/12/2026: ky 11/2026 VAN mien tu dong nhu giai doan chuyen tiep; tu ky 12/2026 moi
 * quay lai chinh sach chuan (co don moi duoc mien).
 *
 * So sanh chuoi 'YYYY-MM' — dinh dang co dinh nen thu tu chuoi trung thu tu thoi gian.
 */
export const THANG_BAT_BUOC_DON_DI_MUON = '2026-12';

/** Ky luong `thang` ('YYYY-MM') co bat buoc don duyet truoc han moi duoc mien khong. */
export function yeu_cau_don_mien_cua_thang(thang: string): boolean {
  return thang >= THANG_BAT_BUOC_DON_DI_MUON;
}

/** Tinh phat di muon cho MOT nguoi trong MOT thang. */
export function tinh_phat_di_muon(ngay: readonly NgayDiMuon[], ch: CauHinhDiMuon): KetQuaDiMuon {
  if (!ch.bat) return { ...RONG };

  let so_50k = 0;
  let so_nua = 0;
  let so_50k_co_don = 0;

  for (const d of ngay) {
    if (d.phut_trong_ngay >= ch.moc_nua_ngay_phut) {
      so_nua++;
    } else if (d.phut_trong_ngay >= ch.moc_50k_phut) {
      so_50k++;
      if (d.co_don_truoc_han) so_50k_co_don++;
    }
  }

  // Giai doan an han (yeu_cau_don_mien = false): mien ap cho MOI lan tang 50k, khong doi don.
  // Chinh sach chuan (mac dinh): chi mien lan co don gui truoc han.
  const so_du_dieu_kien_mien = (ch.yeu_cau_don_mien ?? true) ? so_50k_co_don : so_50k;
  const mien = Math.min(so_du_dieu_kien_mien, Math.max(0, ch.mien_moi_thang));
  const so_lan_50k_phat = so_50k - mien;

  return {
    so_lan_50k: so_50k,
    so_lan_50k_phat,
    so_lan_nua_ngay: so_nua,
    so_lan_mien: mien,
    tien_50k: so_lan_50k_phat * ch.muc_50k,
  };
}

/** Doi chuoi gio PG 'HH:MM[:SS]' sang so phut tu 00:00. Sai dinh dang -> 0. */
export function gio_sang_phut(gio: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(gio);
  if (m === null) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Don xin di muon co nop TRUOC HAN cua NGAY DI MUON hay khong.
 *
 * Han la gio `han_phut` (mac dinh 07:30) cua chinh ngay di muon, theo gio may cham cong
 * (`offset_gio` = DEVICE_TZ_OFFSET_HOURS).
 *
 * Vi sao phai so sanh ca NGAY lan GIO: truoc day chi so `(tao_luc + offset)::time <= han` nen
 * mot don gui TU TOI HOM TRUOC (vd 22:16 ngay 23/10 cho ngay 24/10) bi coi la "gui sau 07:30"
 * va bi tu choi — nguoi nop don truoc gan mot ngay van bi tinh la di muon khong phep.
 *
 * Don gui sau ngay di muon (ngay gui > ngay di muon) KHONG hop le: xin phep truoc moi co nghia.
 */
export function nop_truoc_han(
  tao_luc: Date,
  tu_ngay: string,
  offset_gio: number,
  han_phut: number,
): boolean {
  const dia = new Date(tao_luc.getTime() + offset_gio * 3_600_000);
  const ngay = dia.toISOString().slice(0, 10);
  if (ngay < tu_ngay) return true;
  if (ngay > tu_ngay) return false;
  return dia.getUTCHours() * 60 + dia.getUTCMinutes() <= han_phut;
}
