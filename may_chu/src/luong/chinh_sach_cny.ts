// Chinh sach phu cap dong cua khoi luong CNY — HR cung cap 03/12/2026 (Zalo).
//
// Tach HAM THUAN khoi CSDL de test duoc (vung tien luong: moi con so phai co test dan giai).
// Sua chinh sach: chi sua hang so o day, khong sua cong thuc trong ky_luong_cny.ts.

export const CHINH_SACH_CNY = {
  /** Phu cap an trua moi NGAY CO MAT trong thang (ke ca ngay chi 0,5 cong). */
  an_trua_ngay: 13,
  /** Hoa hong keo xe: TREN 40 chuyen/thang (tu 41) thuong 500 te. */
  keo_xe_nguong: 40,
  keo_xe_thuong: 500,
  /** Dong xe: TREN 12 xe/thang (tu 13), moi xe 100 te; du video (so video >= so xe) +300 te. */
  dong_xe_nguong: 12,
  dong_xe_moi_xe: 100,
  dong_xe_video_thuong: 300,
  /**
   * Di muon: TREN 30 phut (31-60) tru 20 te/lan; TREN 60 phut tru 50 te/lan.
   * Muc 50 THAY THE muc 20 (khong cong don). Dung moc "sau" nen 30 va 60 phut chinh xac
   * khong bi phat.
   */
  muon_moc_1: 30,
  muon_phat_1: 20,
  muon_moc_2: 60,
  muon_phat_2: 50,
  /**
   * Tang ca: MOI gio tang ca = 1,5 lan luong gio (YC chu doanh nghiep 14/12/2026).
   * Khoi CNY KHONG tach he so ngay thuong / Chu nhat / ngay le nhu khoi VND.
   */
  he_so_ot: 1.5,
} as const;

/** Lam tron 2 chu so thap phan (tien CNY co hao). */
function lam_tron(n: number): number {
  return Math.round(n * 100) / 100;
}

export function tinh_pc_an_trua(so_ngay_co_mat: number): number {
  if (!(so_ngay_co_mat > 0)) return 0;
  return lam_tron(so_ngay_co_mat * CHINH_SACH_CNY.an_trua_ngay);
}

export function tinh_hoa_hong_keo_xe(so_chuyen: number | null): number {
  if (so_chuyen === null || so_chuyen <= CHINH_SACH_CNY.keo_xe_nguong) return 0;
  return CHINH_SACH_CNY.keo_xe_thuong;
}

export function tinh_pc_dong_xe(so_xe: number | null, so_video: number | null): number {
  if (so_xe === null || so_xe <= CHINH_SACH_CNY.dong_xe_nguong) return 0;
  let tien = so_xe * CHINH_SACH_CNY.dong_xe_moi_xe;
  if (so_video !== null && so_video >= so_xe) tien += CHINH_SACH_CNY.dong_xe_video_thuong;
  return lam_tron(tien);
}

export interface PhatDiMuon {
  so_lan_muon_30: number;
  so_lan_muon_60: number;
  tien: number;
}

/** `ds_phut_muon` = so phut di muon cua tung ngay trong ky (chi ngay co_mat, phut_muon > 0). */
export function tinh_phat_di_muon(ds_phut_muon: readonly number[]): PhatDiMuon {
  let so_lan_muon_30 = 0;
  let so_lan_muon_60 = 0;
  for (const phut of ds_phut_muon) {
    if (phut > CHINH_SACH_CNY.muon_moc_2) so_lan_muon_60 += 1;
    else if (phut > CHINH_SACH_CNY.muon_moc_1) so_lan_muon_30 += 1;
  }
  return {
    so_lan_muon_30,
    so_lan_muon_60,
    tien: lam_tron(
      so_lan_muon_30 * CHINH_SACH_CNY.muon_phat_1
      + so_lan_muon_60 * CHINH_SACH_CNY.muon_phat_2,
    ),
  };
}

/**
 * Tien tang ca CNY — HAM THUAN.
 *
 * Don gia gio = (luong co ban + phu cap) / (cong chuan x 8). Nhan voi so gio tang ca va
 * he so 1,5 DUY NHAT cho moi gio (ke ca gio lam trong Chu nhat / ngay le — YC 14/12/2026).
 * Cong chuan <= 0 (chua co lich) hoac khong co phut OT -> 0.
 */
export function tinh_tien_ot_cny(
  luong_co_ban: number,
  phu_cap: number,
  cong_chuan: number,
  phut_ot: number,
): number {
  if (!(cong_chuan > 0) || !(phut_ot > 0)) return 0;
  const don_gia_gio = (luong_co_ban + phu_cap) / (cong_chuan * 8);
  return lam_tron(don_gia_gio * (phut_ot / 60) * CHINH_SACH_CNY.he_so_ot);
}
