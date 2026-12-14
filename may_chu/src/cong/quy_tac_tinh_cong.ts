// Quy tac tinh cong 1 ngay cho 1 nhan vien — HAM THUAN, khong cham CSDL.
// Tach rieng de kiem thu duoc tung tinh huong (di muon, ve som, ca dem, ngay le...).
//
// Thu tu uu tien khi xac dinh trang thai ngay:
//   1. Don nghi phep DA DUYET trum ngay  -> nghi_phep
//   2. Ngay le                            -> ngay_le
//   3. Khong thuoc cac ngay lam cua ca    -> nghi_tuan
//   4. Don cong tac DA DUYET trum ngay    -> cong_tac
//   5. Don lam Remote DA DUYET trum ngay  -> lam_remote
//   6. Co lan quet hop le                 -> co_mat
//   7. Con lai                            -> vang
//
// VI SAO `cong_tac` VA `lam_remote` DUNG O BUOC 4-5 chu khong som hon:
//   - Sau `nghi_phep`: hai don trum cung mot ngay la du lieu mau thuan, va nghi phep la thu
//     nguoi lao dong duoc huong — no thang.
//   - Sau `ngay_le`: cong tac / Remote trum mot ngay le thi nguoi do van duoc huong ngay le.
//   - Sau `nghi_tuan`: cong tac / Remote vao ngay nghi tuan khong bien ngay do thanh ngay cong.
//     Neu ho that su lam viec hom do thi co lan quet, va OT duoc tinh theo don lam them
//     (xem duoi).
//
// OT KHONG TU SINH TU GIO QUET. Xem `phut_lam_them_da_duyet`.
import {
  moc_thoi_gian, moc_thoi_gian_bac_kinh, phut_giao_nhau, so_phut, thu_trong_tuan,
} from '../tien_ich/thoi_gian.ts';

/**
 * Khung gio rieng cho MOT thu trong tuan. Dung cho che do lam viec pho bien o Viet Nam:
 * T2-T6 lam ca ngay, rieng sang thu Bay 08:00-12:00 VAN LA GIO CHUAN (khong phai OT).
 * Thu khong khai o day thi dung khung gio goc cua ca.
 */
export interface CaTheoThu {
  /** 0=CN, 1=T2, ... 6=T7 */
  thu: number;
  gio_vao: string;
  gio_ra: string;
  nghi_tu: string | null;
  nghi_den: string | null;
  phut_du_cong: number;
}

/**
 * Mot khoang lam them DA DUYET trong ngay, lay tu `don_tu` loai `lam_them`.
 *
 * HAN CHE DA BIET: hai cot nay la kieu `time` va CSDL rang buoc `gio_ket_thuc > gio_bat_dau`,
 * nen mot khoang OT VAT QUA NUA DEM khong khai duoc bang mot don. Ca qua dem muon khai OT sau
 * nua dem thi phai lap hai don, moi don mot ngay.
 */
export interface KhoangLamThem {
  gio_bat_dau: string;
  gio_ket_thuc: string;
}

export interface CaLam {
  gio_vao: string;
  gio_ra: string;
  nghi_tu: string | null;
  nghi_den: string | null;
  dung_sai_muon_phut: number;
  dung_sai_som_phut: number;
  /**
   * KHONG CON THAM GIA TINH OT ke tu ban "OT phai dang ky".
   *
   * Nguong nay sinh ra de loc nhieu cho mot phep SUY DOAN tu dong ("o lai qua 30 phut thi coi
   * nhu lam them"). Khi can cu la mot don da duyet thi loc nua la sai: mot don 20 phut duoc
   * duyet ma ra 0 phut OT thi khong ai giai thich duoc.
   *
   * Cot trong CSDL van giu de khong mat gia tri da khai, nhung o nhap tren trang Ca lam da bo:
   * mot o nhap khong dieu khien gi la o nhap noi doi voi nguoi quan tri.
   */
  nguong_ot_phut: number;
  qua_dem: boolean;
  phut_du_cong: number;
  cac_ngay_lam: number[];
  /** Ghi de khung gio theo thu. Rong / thieu = ca dung mot khung gio cho moi ngay lam. */
  theo_thu?: CaTheoThu[];
}

/**
 * Ca hieu luc cho mot ngay cu the: ap khung gio rieng cua thu do neu co khai.
 *
 * Chi ghi de gio vao/ra, gio nghi va nguong du cong. Dung sai, nguong OT va danh sach
 * ngay lam VAN lay tu ca goc — day la chinh sach chung, khong doi theo thu.
 */
export function ca_cua_ngay(ca: CaLam | null, ngay: string): CaLam | null {
  if (ca === null || ca.theo_thu === undefined || ca.theo_thu.length === 0) return ca;
  const thu = thu_trong_tuan(ngay);
  const rieng = ca.theo_thu.find((t) => t.thu === thu);
  if (rieng === undefined) return ca;
  return {
    ...ca,
    gio_vao: rieng.gio_vao,
    gio_ra: rieng.gio_ra,
    nghi_tu: rieng.nghi_tu,
    nghi_den: rieng.nghi_den,
    phut_du_cong: rieng.phut_du_cong,
  };
}

export type TrangThaiNgay =
  'vang' | 'co_mat' | 'nghi_phep' | 'nghi_khong_luong' | 'ngay_le' | 'nghi_tuan'
  | 'cong_tac' | 'lam_remote' | 'lam_bu' | 'ngoai_le';

export interface DauVaoTinhCong {
  /** 'YYYY-MM-DD' */
  ngay: string;
  /**
   * Lich nghi le cua noi lam viec ('vn' | 'tq'). Voi 'tq' (nhan su Trung Quoc), gio NGUOI NHAP
   * trong don (tang ca, giai trinh) la GIO BAC KINH (+8) — xem `moc_gio_nhap`.
   */
  lich_nghi_ma?: string;
  ca: CaLam | null;
  /** Cac moc quet HOP LE trong ngay, da sap xep tang dan. */
  quet: Date[];
  /**
   * Muc SO NGOAI LE ap dung cho nguoi nay trong ngay nay (neu co).
   *
   *  - mien_di_muon / mien_ve_som: bo qua luat mat nua ngay cong khi di muon / ve som qua 30 phut.
   *  - mien_vang: khong quet may thi khong phai vang — duoc tinh 1 cong, khong bi tru phep.
   *
   * Bo trong (undefined) = khong co ngoai le, tinh nhu thuong. Khai RIENG o dau vao chu khong
   * doc CSDL de ham nay giu nguyen tinh THUAN.
   */
  ngoai_le?: {
    mien_di_muon: boolean;
    mien_ve_som: boolean;
    mien_vang: boolean;
    ghi_chu: string | null;
  } | null;
  /** Don nghi phep da duyet trum ngay nay (neu co). */
  nghi_phep: { loai: string; nua_ngay: boolean } | null;
  ngay_le: { huong_luong: boolean } | null;
  /** Don giai trinh quen quet DA DUYET — ghi de gio vao/ra. */
  giai_trinh: { gio_vao_de_xuat: string | null; gio_ra_de_xuat: string | null } | null;
  /**
   * Don di cong tac DA DUYET trum ngay nay (neu co).
   *
   * KHONG PHAI NGAY VANG. Nguoi di cong tac khong quet the o van phong, nen truoc khi co
   * nhanh nay ho hien la vang — va ke toan nhin bang cong do thi tru cong that.
   */
  cong_tac: { noi_den: string | null } | null;
  /**
   * Don lam Remote DA DUYET trum ngay nay (neu co). Giong cong tac: ngay lam tu xa duoc mot
   * cong tron, khong bi ghi vang vi khong quet may o van phong. Xet SAU cong tac de khi ca hai
   * don trum cung mot ngay (du lieu mau thuan) thi cong tac thang.
   */
  lam_remote?: boolean;
  /**
   * Don xin ve som DA DUYET cho dung ngay nay (neu co). Khi do luat "ve som qua 30 phut mat
   * nua ngay cong buoi chieu" (ap tu 01/09/2026) duoc MIEN — giong muc mien_ve_som cua so
   * ngoai le. Khong lam thay doi gi khac: gio ra that van duoc ghi nhan nhu thuong.
   */
  ve_som?: boolean;
  /**
   * Cac khoang lam them DA DUYET trum ngay nay. Rong = khong dang ky gi, va khi do OT = 0
   * du nguoi do o lai bao lau.
   */
  lam_them: KhoangLamThem[];
}

export interface KetQuaTinhCong {
  trang_thai: TrangThaiNgay;
  gio_vao: Date | null;
  gio_ra: Date | null;
  phut_lam: number;
  phut_muon: number;
  phut_ve_som: number;
  phut_ot: number;
  so_cong: number;
  co_dieu_chinh: boolean;
  ghi_chu: string | null;
}

/** Ngay lam viec mac dinh khi nhan vien chua duoc gan ca: Thu 2 - Thu 6. */
const NGAY_LAM_MAC_DINH = [1, 2, 3, 4, 5];
/** So phut cong chuan mac dinh khi chua gan ca (8h - 1h nghi trua). */
const PHUT_DU_CONG_MAC_DINH = 420;

/**
 * Tu ngay nay (ky luong thang 9), di muon / ve som QUA `PHUT_DUNG_SAI_MOI` phut mat nua ngay
 * cong: sau 08:31 vao lam (ca 08:00) mat buoi sang; ve truoc 16:59 (ca tan 17:30) mat buoi
 * chieu. Trong 30 phut thi khong anh huong gi. Chi ap cho ngay HAI BUOI (ca co gio nghi trua).
 *
 * Viec bo phai di muon cu (50k / tru nua ngay luong) nam ben `tham_so_luong` (phat_di_muon_bat
 * = false tu 2026-09-01) — o day chi lo phan CONG.
 */
const TU_NGAY_MAT_NUA_NGAY = '2026-09-01';
/** So phut di muon / ve som duoc dung sai theo chinh sach moi. */
const PHUT_DUNG_SAI_MOI = 30;

/**
 * Ngay co nam NGOAI khoang lam viec cua nhan vien khong.
 *
 * Nhan vien vao lam SAU mot ngay (vi du sau ngay nghi le) thi khong duoc cong cua ngay do;
 * nguoi da nghi viec truoc ngay do cung vay. Truoc day `tinh_lai_ngay` khong kiem dieu nay
 * nen nguoi moi vao van duoc ghi cong cho ngay le truoc khi ho vao (Loi 4, BC so 02).
 *
 * `ngay_vao` / `ngay_nghi_viec` null hoac rong = khong biet -> khong chan gi (hanh vi cu).
 */
export function ngay_ngoai_thoi_gian_lam_viec(
  ngay: string,
  ngay_vao: string | null,
  ngay_nghi_viec: string | null,
): boolean {
  if (ngay_vao !== null && ngay_vao !== '' && ngay < ngay_vao) return true;
  if (ngay_nghi_viec !== null && ngay_nghi_viec !== '' && ngay > ngay_nghi_viec) return true;
  return false;
}

/**
 * Khoang thoi gian can lay lan quet cho mot ngay cong.
 *
 * Ca thuong: dung dung ngay theo lich (00:00 -> 24:00 gio may).
 * Ca qua dem: mo rong tu 3h truoc gio vao den 5h sau gio ra cua ngay hom sau.
 *
 * HAN CHE DA BIET: OT qua nua dem cua ca ngay se KHONG duoc tinh vao ngay hom truoc.
 * Muon tinh, nhan su phai khai mot ca 'qua_dem' cho nguoi do.
 */
export function khoang_lay_quet(ngay: string, ca_goc: CaLam | null): { tu: Date; den: Date } {
  // Ca qua dem khong duoc phep khai khung gio rieng theo thu (CSDL chan bang trigger),
  // nen o day resolve chi de nhat quan — nhanh qua_dem luon dung khung gio goc.
  const ca = ca_cua_ngay(ca_goc, ngay);
  if (ca !== null && ca.qua_dem) {
    return {
      tu: new Date(moc_thoi_gian(ngay, ca.gio_vao).getTime() - 3 * 3600_000),
      den: new Date(moc_thoi_gian(ngay, ca.gio_ra, 1).getTime() + 5 * 3600_000),
    };
  }
  return { tu: moc_thoi_gian(ngay, '00:00'), den: moc_thoi_gian(ngay, '00:00', 1) };
}

/**
 * So phut LAM THEM DUOC TINH: phan GIAO giua thoi gian co mat that va cac khoang da dang ky
 * trong don `lam_them` DA DUYET (kem ket qua OT da duyet — loc o tinh_cong.ts), DA TRU GIO NGHI.
 *
 * GIAO chu khong phai mot trong hai, va ca hai chieu deu co ly do:
 *   - Dang ky ma khong lam thi khong duoc tra. Don la KE HOACH, khong phai ket qua.
 *   - Lam ma khong dang ky thi khong duoc tra. Day la yeu cau nghiep vu, va no cung dung
 *     BLLD 2019 Dieu 107: lam them gio phai co su dong y cua nguoi lao dong — mot he thong tu
 *     ket luan "o lai muon = lam them" la tu tao ra nghia vu tra tien tu mot lan quet the.
 *
 * NGOAI LE (YC 09/10/2026): khi KHONG CO LUOT QUET nao trong ngay (OT ngoai van phong, may
 * hong, ngay le khong quet the) thi tinh theo GIO DANG KY — vi ket qua OT da duyet kem anh
 * chup minh chung CHINH LA bang chung lam viec. Van tru gio nghi trua de khong tra tien cho
 * buoi nghi.
 *
 * RIENG NHAN SU TRUNG QUOC (YC 14/12/2026): tren NGAY LAM VIEC, so phut tang ca lay THEO GIO
 * QUET RA THUC TE — tu gio tan ca den lan quet ra cuoi cung — KHONG lay moc gio khai bao trong
 * don lam can cu (don da duyet chi la dieu kien duoc huong OT). Khai bao lech gio / lech mui gio
 * khong con lam sai so phut tang ca. Ngay khong lam viec (nghi tuan / ngay le) van dung moc
 * khai bao, vi khong co "gio tan ca" de lam moc.
 *
 * TRU GIO NGHI tren dung doan da kep. Voi OT sau gio tan ca thi khong khac gi (17:30-19:00
 * khong cham gio nghi trua), nhung mot don lam them CA NGAY le hay CA NGAY Chu nhat ma khong
 * tru thi thanh tra tien cho 90 phut nghi trua.
 *
 * Cac khoang duoc HOP NHAT truoc khi cong: hai don chong nhau trong cung mot ngay khong duoc
 * tinh hai lan.
 */
/**
 * Moc gio do NGUOI NHAP vao don (gio bat dau/ket thuc OT, gio giai trinh): nhan su Trung Quoc
 * (`lich_nghi_ma = 'tq'`) nhap theo dong ho BAC KINH (+8); cac lich khac theo gio may cham cong
 * (+7). Doi ve cung mot moc tuyet doi truoc khi so voi lan quet that.
 */
function moc_gio_nhap(ngay: string, gio: string, cong_ngay: number, lich_nghi_ma: string): Date {
  return lich_nghi_ma === 'tq'
    ? moc_thoi_gian_bac_kinh(ngay, gio, cong_ngay)
    : moc_thoi_gian(ngay, gio, cong_ngay);
}

function phut_lam_them_da_duyet(
  vao: Date | null,
  ra: Date | null,
  ngay: string,
  ca: CaLam | null,
  lam_them: readonly KhoangLamThem[],
  lich_nghi_ma: string,
  la_ngay_lam: boolean,
): number {
  if (lam_them.length === 0) return 0;

  // Nhan su Trung Quoc tren NGAY LAM VIEC: OT = tu GIO TAN CA den lan QUET RA thuc te. Moc gio
  // khai bao trong don khong tham gia tinh so phut (don chi la dieu kien duoc huong OT).
  if (lich_nghi_ma === 'tq' && la_ngay_lam && ca !== null && ra !== null) {
    const ca_ra = moc_thoi_gian(ngay, ca.gio_ra, ca.qua_dem ? 1 : 0);
    if (ra.getTime() <= ca_ra.getTime()) return 0;
    return Math.max(0, so_phut(ca_ra, ra) - phut_nghi_giao(ca_ra, ra, ngay, ca));
  }

  const khoang: { tu: number; den: number }[] = [];
  for (const d of lam_them) {
    // Ca qua dem: khoang dang ky nam truoc gio vao ca thi thuoc ngay hom sau — cung quy uoc
    // voi `phut_nghi_giao`.
    const cong_ngay = ca !== null && ca.qua_dem && d.gio_bat_dau < ca.gio_vao ? 1 : 0;
    const tu = moc_gio_nhap(ngay, d.gio_bat_dau, cong_ngay, lich_nghi_ma).getTime();
    const den = moc_gio_nhap(ngay, d.gio_ket_thuc, cong_ngay, lich_nghi_ma).getTime();
    if (den > tu) khoang.push({ tu, den });
  }
  if (khoang.length === 0) return 0;

  khoang.sort((a, b) => a.tu - b.tu);
  const hop_nhat: { tu: number; den: number }[] = [khoang[0] as { tu: number; den: number }];
  for (let i = 1; i < khoang.length; i++) {
    const k = khoang[i] as { tu: number; den: number };
    const cuoi = hop_nhat[hop_nhat.length - 1] as { tu: number; den: number };
    if (k.tu <= cuoi.den) cuoi.den = Math.max(cuoi.den, k.den);
    else hop_nhat.push({ tu: k.tu, den: k.den });
  }

  let tong = 0;
  if (vao === null || ra === null) {
    // Ket qua OT DA DUYET nhung khong co luot quet trong ngay — tinh theo gio dang ky, tru
    // gio nghi trua. (YC 09/10/2026: duyet ket qua OT phai nhay vao bang luong.)
    for (const k of hop_nhat) {
      const a = new Date(k.tu);
      const b = new Date(k.den);
      tong += Math.max(0, so_phut(a, b) - phut_nghi_giao(a, b, ngay, ca));
    }
    return tong;
  }
  for (const k of hop_nhat) {
    // Kep vao thoi gian co mat that, roi tru gio nghi TREN DUNG DOAN DA KEP.
    const a = new Date(Math.max(vao.getTime(), k.tu));
    const b = new Date(Math.min(ra.getTime(), k.den));
    if (b.getTime() <= a.getTime()) continue;
    tong += Math.max(0, so_phut(a, b) - phut_nghi_giao(a, b, ngay, ca));
  }
  return tong;
}

const RONG: Omit<KetQuaTinhCong, 'trang_thai' | 'so_cong' | 'ghi_chu'> = {
  gio_vao: null,
  gio_ra: null,
  phut_lam: 0,
  phut_muon: 0,
  phut_ve_som: 0,
  phut_ot: 0,
  co_dieu_chinh: false,
};

/**
 * Ngay KHONG co luot quet, ket qua la 'vang', nhung nguoi nay MIEN CHAM CONG va co OT DA DUYET:
 * phai GIU dong de `phut_ot` di tiep vao bang luong.
 *
 * Vi sao: khoi VP Lang Son / tai khoan he thong khong quet may — `tinh_cong.ts` bo dong 'vang'
 * de khong sinh 27 ngay vang rac moi thang. Nhung don + ket qua OT da duoc TBKS/Admin duyet kem
 * anh minh chung la bang chung lam viec; xoa dong la xoa luon phut OT, OT khong bao gio vao
 * luong (loi phat hien 02/11/2026).
 */
export function giu_ot_ngay_mien_cham_cong(mien_cham_cong: boolean, phut_ot: number): boolean {
  return mien_cham_cong && phut_ot > 0;
}

export function tinh_cong_ngay(dv: DauVaoTinhCong): KetQuaTinhCong {
  // Ap khung gio rieng cua thu (neu ca co khai) TRUOC moi phep tinh phia duoi.
  const ca = ca_cua_ngay(dv.ca, dv.ngay);
  const ngay_lam = ca?.cac_ngay_lam ?? NGAY_LAM_MAC_DINH;
  const nguong_du_cong = ca?.phut_du_cong ?? PHUT_DU_CONG_MAC_DINH;

  // --- Gio vao/ra hieu luc: uu tien don giai trinh da duyet ---
  let gio_vao: Date | null = dv.quet[0] ?? null;
  let gio_ra: Date | null = dv.quet.length > 0 ? (dv.quet[dv.quet.length - 1] ?? null) : null;
  // co_dieu_chinh (badge "sua tay") CHI dat boi viec sua tay truc tiep bang cong (PATCH), khong
  // phai boi don giai trinh da duyet (do la logic he thong, tai lap duoc). Nen o ham nay luon false.
  const co_dieu_chinh = false;
  const chu_thich: string[] = [];

  if (dv.giai_trinh !== null) {
    const gt = dv.giai_trinh;
    let ap_giai_trinh = false;
    if (gt.gio_vao_de_xuat !== null) {
      gio_vao = moc_gio_nhap(dv.ngay, gt.gio_vao_de_xuat, 0, dv.lich_nghi_ma ?? 'vn');
      ap_giai_trinh = true;
    }
    if (gt.gio_ra_de_xuat !== null) {
      const cong_ngay_ra = ca !== null && ca.qua_dem ? 1 : 0;
      gio_ra = moc_gio_nhap(dv.ngay, gt.gio_ra_de_xuat, cong_ngay_ra, dv.lich_nghi_ma ?? 'vn');
      ap_giai_trinh = true;
    }
    // Don giai trinh DA DUYET la LOGIC he thong, tai lap duoc khi tinh lai — KHONG phai sua tay.
    // Giu co_dieu_chinh = false de: (1) khong hien badge "sua tay"; (2) ngay nay VAN tinh lai duoc
    // (thu-hoi-duyet mo khoa cac ngay co_dieu_chinh=false roi ap lai dung don, idempotent). Chi
    // viec SUA TAY TRUC TIEP bang cong (PATCH /bang-cong) moi dat co_dieu_chinh = true.
    if (ap_giai_trinh) chu_thich.push('Da ap don giai trinh');
  }

  // Chi co 1 moc (quen quet ra) — khong the tinh so gio lam.
  const chi_mot_moc = gio_vao !== null && gio_ra !== null && gio_vao.getTime() === gio_ra.getTime();
  if (chi_mot_moc) chu_thich.push('Chi co 1 lan quet, thieu gio ra');

  // --- So phut co mat thuc te (chua doi chieu ca) ---
  const phut_co_mat = gio_vao !== null && gio_ra !== null ? so_phut(gio_vao, gio_ra) : 0;

  // OT cua ngay nay, dung chung cho moi nhanh: chi phan da dang ky VA that su co mat.
  const la_ngay_lam = dv.ngay_le === null && ngay_lam.includes(thu_trong_tuan(dv.ngay));
  const ot_da_duyet = phut_lam_them_da_duyet(
    gio_vao, gio_ra, dv.ngay, ca, dv.lam_them, dv.lich_nghi_ma ?? 'vn', la_ngay_lam,
  );

  // --- Ngoai le MIEN VANG (vd ngay bao): khong quet may -> khong phai vang. ---
  // Duoc tinh 1 cong va khong bi tru phep. Dat TRUOC nhanh nghi phep de mot don phep trum
  // ngay ngoai le cung duoc tinh thanh ngoai le — cong khong doi (1), nhung quy phep khong
  // bi tru (quy phep nam loai cac ngay nay ra o tuyen/toi.ts va tuyen/don_tu.ts).
  if ((dv.ngoai_le?.mien_vang ?? false) && dv.quet.length === 0) {
    const ly_do = dv.ngoai_le?.ghi_chu ?? null;
    if (ly_do !== null && ly_do !== '') chu_thich.push(`Ngoại lệ: ${ly_do}`);
    return {
      ...RONG,
      trang_thai: 'ngoai_le',
      phut_ot: ot_da_duyet,
      so_cong: 1,
      co_dieu_chinh,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 1: dang nghi phep da duyet ---
  if (dv.nghi_phep !== null) {
    const np = dv.nghi_phep;
    const la_khong_luong = np.loai === 'khong_luong';
    // Cong theo loai don:
    //   - KHONG luong  -> 0 (ca ngay lan nua ngay): nghi khong luong khong sinh cong. Truoc day
    //     nua ngay khong luong van duoc 0,5 -> TRA DU (Loi 5, BC so 02). Nua buoi lam that (neu co)
    //     duoc ghi nhan qua nhanh 'co mat', khong phai o day.
    //   - CO luong nua ngay -> 0,5 (nua buoi phep huong luong); ca ngay -> 1.
    let cong = la_khong_luong ? 0 : np.nua_ngay ? 0.5 : 1;

    // NUA NGAY NGHI + NUA NGAY DI LAM: tren ngay co HAI BUOI (ca co gio nghi trua), nua ngay con
    // lai NEU thuc su di lam thi buoi do van duoc tinh cong — AP DUNG CHUNG cho ca phep co luong
    // lan khong luong (nhat quan):
    //   - Phep CO luong nua ngay + di lam nua con lai -> 0,5 (phep) + 0,5 (buoi lam) = 1,0.
    //   - Nghi KHONG luong nua ngay + di lam nua con lai -> 0 + 0,5 (buoi lam) = 0,5.
    // Truoc day nhanh nay tra thang theo loai don va BO buoi lam that -> thiet cong nguoi lao
    // dong. Chi ap cho ngay hai buoi; thu Bay mot buoi (khong khai gio nghi) thi nua ngay nghi
    // da phu ca buoi T7 -> giu nguyen, khong cong them. Nghi khong luong ma KHONG di lam thi
    // cong_buoi_lam = 0 -> van 0 (khong tai pham Loi 5 BC-02: tra du 0,5 cho ngay khong lam).
    if (np.nua_ngay
        && ca !== null && ca.nghi_tu !== null && ca.nghi_den !== null
        && gio_vao !== null && gio_ra !== null) {
      const cong_ngay_ra_np = ca.qua_dem ? 1 : 0;
      const ca_bat_dau_np = moc_thoi_gian(dv.ngay, ca.gio_vao);
      const ca_ket_thuc_np = moc_thoi_gian(dv.ngay, ca.gio_ra, cong_ngay_ra_np);
      const vao_hl = gio_vao > ca_bat_dau_np ? gio_vao : ca_bat_dau_np;
      const ra_hl = gio_ra < ca_ket_thuc_np ? gio_ra : ca_ket_thuc_np;
      // Nua ngay nghi (phep hay khong luong) chi con MOT buoi de kiem cong -> buoi lam toi da
      // 0,5. KHONG chap cong_buoi_lam = 1: quy tac "co mat buoi nao tinh tron buoi do" (chot
      // cho ngay di lam binh thuong) khong duoc xoa nua ngay nghi DA DUYET — quet CHOM sang
      // buoi kia vai phut ma tinh tron la ca ngay (vd Trần Minh Anh 23/09/2026: nghi khong
      // luong nua ngay, quet 08:00-13:49 -> phai 0,5 chu khong phai 1).
      const cong_buoi_lam = Math.min(0.5, quy_ra_cong(
        phut_cong_theo_ca(vao_hl, ra_hl, dv.ngay, ca), ca.phut_du_cong,
      ));
      if (cong_buoi_lam > 0) {
        cong = Math.min(1, cong + cong_buoi_lam);
        chu_thich.push(`Nua ngay nghi + di lam nua ngay con lai (+${cong_buoi_lam} cong buoi lam)`);
      }
    }
    // Nghi KHONG luong phai co nhan rieng (enum truoc chi co 'nghi_phep' -> bi gop nham "Nghi
    // phep"). Moi ngay khong luong (ca ngay lan nua ngay, deu 0 cong) mang nhan 'nghi_khong_luong'
    // de ke toan/nhan vien phan biet phep CO luong voi KHONG luong tren bang cong.
    const trang_thai_ngay: TrangThaiNgay = la_khong_luong ? 'nghi_khong_luong' : 'nghi_phep';
    if (phut_co_mat > 0 && chu_thich.length === 0) chu_thich.push('Co quet the trong ngay nghi phep');
    if (phut_co_mat > 0 && ot_da_duyet === 0) {
      chu_thich.push(`O lai ${phut_co_mat} phut nhung khong co don lam them da duyet`);
    }
    return {
      ...RONG,
      trang_thai: trang_thai_ngay,
      gio_vao,
      gio_ra,
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      so_cong: cong,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 2: ngay le ---
  if (dv.ngay_le !== null) {
    const phut_lam = tru_gio_nghi(gio_vao, gio_ra, dv.ngay, ca);
    if (phut_lam > 0) {
      chu_thich.push(ot_da_duyet > 0
        ? 'Lam viec ngay le, tinh phan da dang ky vao OT'
        : `Lam viec ngay le ${phut_lam} phut nhung khong co don lam them da duyet`);
    }
    return {
      ...RONG,
      trang_thai: 'ngay_le',
      gio_vao,
      gio_ra,
      phut_lam,
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      so_cong: dv.ngay_le.huong_luong ? 1 : 0,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 3: khong phai ngay lam viec ---
  if (!ngay_lam.includes(thu_trong_tuan(dv.ngay))) {
    const phut_lam = tru_gio_nghi(gio_vao, gio_ra, dv.ngay, ca);
    if (phut_lam > 0) {
      chu_thich.push(ot_da_duyet > 0
        ? 'Lam viec ngay nghi tuan, tinh phan da dang ky vao OT'
        : `Lam viec ngay nghi tuan ${phut_lam} phut nhung khong co don lam them da duyet`);
    }
    return {
      ...RONG,
      trang_thai: 'nghi_tuan',
      gio_vao,
      gio_ra,
      phut_lam,
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      so_cong: 0,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 4: di cong tac da duyet ---
  //
  // Tinh MOT cong tron. Khong tinh di muon / ve som: khong co gio chuan de doi chieu voi mot
  // nguoi khong o van phong. Neu ho co quet the (ghe qua van phong roi di) thi ghi chu lai —
  // mot lan quet trong ngay cong tac la thong tin, khong phai loi.
  if (dv.cong_tac !== null) {
    const noi = dv.cong_tac.noi_den;
    chu_thich.push(noi === null || noi === '' ? 'Di cong tac' : `Di cong tac: ${noi}`);
    if (phut_co_mat > 0) chu_thich.push('Co quet the trong ngay cong tac');
    return {
      ...RONG,
      trang_thai: 'cong_tac',
      gio_vao,
      gio_ra,
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      so_cong: 1,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 5: lam Remote da duyet ---
  //
  // Giong cong tac: nguoi lam o xa khong quet may o van phong nen khong co gio chuan de doi
  // chieu — tinh MOT cong tron va khong tinh di muon / ve som. Co quet may thi chi ghi chu,
  // khong bao loi.
  if (dv.lam_remote === true) {
    chu_thich.push('Làm việc từ xa (Remote)');
    if (phut_co_mat > 0) chu_thich.push('Có quẹt máy trong ngày làm Remote');
    return {
      ...RONG,
      trang_thai: 'lam_remote',
      gio_vao,
      gio_ra,
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      so_cong: 1,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 6: vang mat ---
  if (gio_vao === null || gio_ra === null) {
    return {
      ...RONG,
      trang_thai: 'vang',
      so_cong: 0,
      // Ket qua OT da duyet kem anh minh chung van duoc tinh OT ke ca ngay khong quet
      // (YC 09/10/2026) — xem phut_lam_them_da_duyet.
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 7: co mat, chua gan ca -> chi tinh tong thoi gian, khong phat ---
  if (ca === null) {
    chu_thich.push('Nhan vien chua duoc gan ca lam viec');
    return {
      ...RONG,
      trang_thai: 'co_mat',
      gio_vao,
      gio_ra,
      phut_lam: phut_co_mat,
      phut_ot: ot_da_duyet,
      co_dieu_chinh,
      so_cong: quy_ra_cong(phut_co_mat, nguong_du_cong),
      ghi_chu: gop_chu_thich(chu_thich),
    };
  }

  // --- Nhanh 8: co mat, co ca -> tinh day du ---
  const cong_ngay_ra = ca.qua_dem ? 1 : 0;
  const ca_bat_dau = moc_thoi_gian(dv.ngay, ca.gio_vao);
  const ca_ket_thuc = moc_thoi_gian(dv.ngay, ca.gio_ra, cong_ngay_ra);

  // Kep thoi gian lam trong khung ca de loai nhieu quet som/muon bat thuong:
  // den truoc gio vao KHONG duoc tinh them cong.
  const vao_hieu_luc = gio_vao > ca_bat_dau ? gio_vao : ca_bat_dau;
  const ra_hieu_luc = gio_ra < ca_ket_thuc ? gio_ra : ca_ket_thuc;
  const tho = so_phut(vao_hieu_luc, ra_hieu_luc);
  // `phut_lam`: so phut lam THUC TE (da tru gio nghi) — chi de HIEN THI / doi chieu.
  const phut_lam = Math.max(0, tho - phut_nghi_giao(vao_hieu_luc, ra_hieu_luc, dv.ngay, ca));

  // `phut_cong`: so phut dung de TINH SO CONG, theo nguyen tac "co mat buoi nao du cong buoi
  // do" (BGD chot). DI MUON / VE SOM khong con lam tut so cong — chi NGHI HET MOT BUOI (khong
  // phep) moi giam cong. Phat di muon la khoan TRU TIEN rieng ben module luong, khong o day.
  const phut_cong = phut_cong_theo_ca(vao_hieu_luc, ra_hieu_luc, dv.ngay, ca);

  const muon = Math.max(0, so_phut(ca_bat_dau, gio_vao) - ca.dung_sai_muon_phut);
  const ve_som = Math.max(0, so_phut(gio_ra, ca_ket_thuc) - ca.dung_sai_som_phut);

  if (muon > 0) chu_thich.push(`Di muon ${muon} phut`);
  if (ve_som > 0) chu_thich.push(`Ve som ${ve_som} phut`);

  // --- Chinh sach moi tu ky luong thang 9 (xem TU_NGAY_MAT_NUA_NGAY o dau tep) ---
  // Di muon / ve som QUA 30 phut (tinh THO, khong tru dung sai cua ca) thi mat nua ngay cong
  // tuong ung. Chi ap cho ngay HAI BUOI: ngay mot buoi (vd sang thu Bay) van tinh theo so phut.
  // Hai muc mien: so ngoai le (mien_di_muon / mien_ve_som) va DON da duyet (ve_som).
  let cong_cuoi = quy_ra_cong(phut_cong, ca.phut_du_cong);
  const co_hai_buoi = ca.nghi_tu !== null && ca.nghi_den !== null;
  if (co_hai_buoi && dv.ngay >= TU_NGAY_MAT_NUA_NGAY) {
    const muon_tho = Math.max(0, so_phut(ca_bat_dau, gio_vao));
    const som_tho = Math.max(0, so_phut(gio_ra, ca_ket_thuc));
    let mat = 0;
    if (!(dv.ngoai_le?.mien_di_muon ?? false) && muon_tho > PHUT_DUNG_SAI_MOI) {
      mat += 0.5;
      chu_thich.push(`Mất nửa ngày công buổi sáng (đi muộn ${muon_tho} phút, quá 30 phút)`);
    }
    if (!(dv.ngoai_le?.mien_ve_som ?? false) && dv.ve_som !== true
      && som_tho > PHUT_DUNG_SAI_MOI) {
      mat += 0.5;
      chu_thich.push(`Mất nửa ngày công buổi chiều (về sớm ${som_tho} phút, quá 30 phút)`);
    }
    if (dv.ve_som === true && som_tho > 0) {
      chu_thich.push(`Về sớm ${som_tho} phút — có đơn xin về sớm đã duyệt, không mất công`);
    }
    if (mat > 0) cong_cuoi = Math.min(cong_cuoi, Math.max(0, 1 - mat));
  }

  // O lai ngoai gio ma khong co don thi KHONG tinh OT — nhung cung khong im lang. Nhan su can
  // thay con so nay de di doi chieu, chu khong phai de no bien mat.
  const sau_ca = so_phut(ca_ket_thuc, gio_ra);
  if (sau_ca > 0 && ot_da_duyet === 0) {
    chu_thich.push(`O lai ${sau_ca} phut sau gio tan ca nhung khong co don lam them da duyet`);
  }

  return {
    trang_thai: 'co_mat',
    gio_vao,
    gio_ra,
    phut_lam,
    phut_muon: muon,
    phut_ve_som: ve_som,
    phut_ot: ot_da_duyet,
    so_cong: cong_cuoi,
    co_dieu_chinh,
    ghi_chu: gop_chu_thich(chu_thich),
  };
}

/** Quy so phut lam thanh so cong: du nguong = 1, tu nua nguong = 0.5, con lai = 0. */
function quy_ra_cong(phut_lam: number, nguong: number): number {
  if (phut_lam >= nguong) return 1;
  if (phut_lam >= nguong / 2) return 0.5;
  return 0;
}

/** So phut nghi trua giao voi khoang lam viec. Tra 0 neu ca khong khai gio nghi. */
function phut_nghi_giao(tu: Date, den: Date, ngay: string, ca: CaLam | null): number {
  if (ca === null || ca.nghi_tu === null || ca.nghi_den === null) return 0;
  // Voi ca qua dem, gio nghi co the thuoc ngay hom sau neu nho hon gio vao.
  const cong_ngay = ca.qua_dem && ca.nghi_tu < ca.gio_vao ? 1 : 0;
  const nghi_bat_dau = moc_thoi_gian(ngay, ca.nghi_tu, cong_ngay);
  const nghi_ket_thuc = moc_thoi_gian(ngay, ca.nghi_den, cong_ngay);
  return phut_giao_nhau(tu, den, nghi_bat_dau, nghi_ket_thuc);
}

/** Tong thoi gian co mat da tru gio nghi trua — dung cho ngay le / nghi tuan. */
function tru_gio_nghi(vao: Date | null, ra: Date | null, ngay: string, ca: CaLam | null): number {
  if (vao === null || ra === null) return 0;
  return Math.max(0, so_phut(vao, ra) - phut_nghi_giao(vao, ra, ngay, ca));
}

/** Khoang [vao, ra] co GIAO THUC SU (> 0 phut) voi buoi [tu, den] khong. */
function co_mat_trong(vao: Date, ra: Date, tu: Date, den: Date): boolean {
  return vao.getTime() < den.getTime() && ra.getTime() > tu.getTime();
}

/**
 * So phut dung de TINH SO CONG theo nguyen tac "co mat buoi nao du cong buoi do" (BGD chot):
 * chia ngay lam thanh buoi sang / buoi chieu boi gio nghi trua; buoi nao nhan vien CO MAT (du
 * den muon hay ve som) thi tinh TRON so phut cua buoi do, buoi VANG han thi 0.
 *
 * Nho vay DI MUON / VE SOM khong lam tut so cong — chi NGHI HET MOT BUOI (khong phep) moi giam
 * cong. Phat di muon la khoan TRU TIEN rieng ben module luong, khong tinh o day. Truoc day
 * `so_cong` lay theo so phut lam thuc, nen den muon nhieu vua bi tru cong VUA bi phat tien —
 * mot lan di muon bi phat hai duong.
 *
 * Ca khong khai gio nghi trua (vd sang thu Bay) = mot buoi duy nhat: co mat thi du, vang thi 0.
 */
function phut_cong_theo_ca(vao: Date, ra: Date, ngay: string, ca: CaLam): number {
  const cong_ngay_ra = ca.qua_dem ? 1 : 0;
  const ca_vao = moc_thoi_gian(ngay, ca.gio_vao);
  const ca_ra = moc_thoi_gian(ngay, ca.gio_ra, cong_ngay_ra);

  // Ca mot khoi (khong khai gio nghi): co mat trong ca thi tinh tron, khong thi 0.
  if (ca.nghi_tu === null || ca.nghi_den === null) {
    return co_mat_trong(vao, ra, ca_vao, ca_ra) ? so_phut(ca_vao, ca_ra) : 0;
  }

  // Ca qua dem co the co gio nghi thuoc ngay hom sau — cung quy uoc voi `phut_nghi_giao`.
  const cong_ngay_nghi = ca.qua_dem && ca.nghi_tu < ca.gio_vao ? 1 : 0;
  const nghi_tu = moc_thoi_gian(ngay, ca.nghi_tu, cong_ngay_nghi);
  const nghi_den = moc_thoi_gian(ngay, ca.nghi_den, cong_ngay_nghi);

  let phut = 0;
  if (co_mat_trong(vao, ra, ca_vao, nghi_tu)) phut += so_phut(ca_vao, nghi_tu);   // buoi sang
  if (co_mat_trong(vao, ra, nghi_den, ca_ra)) phut += so_phut(nghi_den, ca_ra);   // buoi chieu
  return phut;
}

function gop_chu_thich(ds: string[]): string | null {
  return ds.length === 0 ? null : ds.join('; ');
}

/**
 * YC-03 — mot BUOI lam bu tren ngay_bu (thu Bay) co duoc tinh 0,5 cong khong.
 *
 * Quy tac (BGD chot): di lam dung buoi -> 0,5; nghi phep CO luong da duyet trum buoi -> 0,5
 * (mien lam bu); nghi khong luong / vang -> 0. `gio_vao_gio`/`gio_ra_gio` la GIO (0-23) theo
 * gio Viet Nam (Asia/Ho_Chi_Minh), null neu khong quet.
 */
export function buoi_lam_bu_da_lam(
  buoi: 'sang' | 'chieu',
  trang_thai: string,
  gio_vao_gio: number | null,
  gio_ra_gio: number | null,
  so_cong: number,
): boolean {
  if (trang_thai === 'nghi_phep') return true;
  if (trang_thai !== 'co_mat') return false;
  if (so_cong >= 1) return true;
  if (buoi === 'chieu') return gio_ra_gio !== null && gio_ra_gio >= 13;
  return gio_vao_gio !== null && gio_vao_gio < 12;
}
