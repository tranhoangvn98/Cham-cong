// Sinh phieu luong cho ca mot ky tu du lieu cham cong da co.
//
// Tach khoi tuyen HTTP de kiem duoc bang CSDL that ma khong phai di qua route, va de
// lich chay dinh ky sau nay goi lai duoc.
import { truy_van, truy_van_mot, trong_giao_dich } from '../csdl/ket_noi.ts';
import { khoang_thang, danh_sach_ngay, thu_trong_tuan } from '../tien_ich/thoi_gian.ts';
import { OFFSET_MAY_MS, cau_hinh } from '../cau_hinh.ts';
import { tinh_phieu_luong, type BacThue, type ThamSoLuong } from './tinh_luong.ts';
import { tach_phut_ot, type NgayOt } from './tach_phut_ot.ts';
import type { CachTinhKhoan, LoaiKhoan } from './khoan.ts';
import { khoan_tu_chinh_sach, gop_chinh_sach, type DongChinhSach } from './chinh_sach.ts';
import {
  tinh_phat_di_muon, gio_sang_phut, nop_truoc_han, yeu_cau_don_mien_cua_thang,
  type CauHinhDiMuon,
} from './phat_di_muon.ts';

/** Mot dong chinh sach doc tu CSDL — them `nhan_vien_id` de nhom lai. */
interface DongChinhSachDb extends DongChinhSach {
  nhan_vien_id: string;
}

/** He so cong cua thu Bay khi `t7_nua_cong` bat: nua ngay lam = nua cong. */
export const HE_SO_T7_NUA_CONG = 0.5;

/** Cach tra luong cua cong ty — khong phai tham so phap ly, nhung cung theo bo hieu luc. */
export interface ChinhSachTra {
  /** Cong chuan CO DINH cua thang. 0 = dem theo lich (so ngay lam viec that). */
  cong_chuan_thang: number;
  /** Lam tron thuc linh den boi so nay khi tra. 0 = khong lam tron. */
  lam_tron_den: number;
  /** Ty le luong thu viec tren luong cung (0.85 = 85%). */
  ty_le_thu_viec: number;
  /** Cau hinh phat di muon (gio da quy ve phut tu 00:00). */
  di_muon: CauHinhDiMuon;
  /** Han gui don di muon, phut tu 00:00 (07:30 -> 450). */
  di_muon_han_don_phut: number;
  /**
   * Thu Bay tinh 0,5 cong (ca cong chuan lan cong thuc). Mac dinh bat theo chinh sach cong ty:
   * thu Bay lam nua ngay thi tinh nua ngay cong, nen mot ngay thu Bay chi con dang gia mot
   * nua mot ngay lam viec binh thuong o CA HAI ve cua ty le luong theo cong.
   */
  t7_nua_cong: boolean;
}

/**
 * Tu thang nay tro di, di muon / ve som QUA 30 phut da bi tru NUA NGAY CONG o bang cong
 * (`quy_tac_tinh_cong`). Vi vay khoan tru tien `tru_nua_ngay` KHONG duoc sinh nua — sinh them
 * la tru hai lan mot loi.
 */
const THANG_NUA_NGAY_DA_TRU_TRONG_CONG = '2026-09';

/** Tham so phap ly co hieu luc tai ngay dau cua ky. */
export async function tham_so_cho_thang(thang: string): Promise<
  { id: string; ts: ThamSoLuong; cs: ChinhSachTra } | null
> {
  const { tu } = khoang_thang(thang);
  const d = await truy_van_mot<Record<string, unknown>>(
    `select * from tham_so_luong
      where hieu_luc_tu <= $1
      order by hieu_luc_tu desc limit 1`,
    [tu],
  );
  if (d === null) return null;

  const bac = await truy_van<BacThue>(
    `select bac, tu_muc::float8 as tu_muc, den_muc::float8 as den_muc,
            thue_suat::float8 as thue_suat
       from bac_thue_tncn where tham_so_id = $1 order by bac`,
    [d['id']],
  );

  return {
    id: String(d['id']),
    cs: {
      cong_chuan_thang: Number(d['cong_chuan_thang'] ?? 0),
      lam_tron_den: Number(d['lam_tron_den'] ?? 0),
      ty_le_thu_viec: Number(d['ty_le_thu_viec'] ?? 0.85),
      di_muon: {
        bat: Boolean(d['phat_di_muon_bat'] ?? false),
        moc_50k_phut: gio_sang_phut(String(d['di_muon_moc_50k'] ?? '08:11')),
        moc_nua_ngay_phut: gio_sang_phut(String(d['di_muon_moc_nua_ngay'] ?? '08:30')),
        muc_50k: Number(d['di_muon_muc_50k'] ?? 50000),
        mien_moi_thang: Number(d['di_muon_mien_moi_thang'] ?? 3),
        // Ky 11/2026 con mien tu dong (chi dao 03/12/2026); tu ky 12/2026 phai co don truoc han.
        yeu_cau_don_mien: yeu_cau_don_mien_cua_thang(thang),
      },
      di_muon_han_don_phut: gio_sang_phut(String(d['di_muon_han_don'] ?? '07:30')),
      t7_nua_cong: Boolean(d['t7_nua_cong'] ?? true),
    },
    ts: {
      luong_co_so: Number(d['luong_co_so']),
      luong_toi_thieu_vung: Number(d['luong_toi_thieu_vung']),
      ty_le_bhxh_nld: Number(d['ty_le_bhxh_nld']),
      ty_le_bhyt_nld: Number(d['ty_le_bhyt_nld']),
      ty_le_bhtn_nld: Number(d['ty_le_bhtn_nld']),
      ty_le_bhxh_nsdld: Number(d['ty_le_bhxh_nsdld']),
      ty_le_bhyt_nsdld: Number(d['ty_le_bhyt_nsdld']),
      ty_le_bhtn_nsdld: Number(d['ty_le_bhtn_nsdld']),
      giam_tru_ban_than: Number(d['giam_tru_ban_than']),
      giam_tru_phu_thuoc: Number(d['giam_tru_phu_thuoc']),
      bac_thue: bac,
      he_so_ot_ngay_thuong: Number(d['he_so_ot_ngay_thuong'] ?? 1.5),
      he_so_ot_nghi_tuan: Number(d['he_so_ot_nghi_tuan'] ?? 2),
      he_so_ot_ngay_le: Number(d['he_so_ot_ngay_le'] ?? 3),
    },
  };
}

/** Thu Bay theo quy uoc `thu_trong_tuan`: 0=CN, 1=T2, ... 6=T7. */
const THU_BAY = 6;

/**
 * So ngay cong CHUAN cua thang cho mot ca lam: dem ngay trong tuan thuoc `cac_ngay_lam`,
 * tru ngay le da khai.
 *
 * Dem theo lich that chu khong lay 26 ngay co dinh: thang 28 ngay va thang 31 ngay co so
 * ngay lam viec khac nhau, dung mot con so chung la sai luong theo cong.
 *
 * `he_so_t7` = trong so cua mot ngay thu Bay (mac dinh 1). Cong ty tinh thu Bay nua cong thi
 * truyen 0,5 — khi do mot thu Bay lam viec chi cong 0,5 vao mau so, khop voi tu so cung tinh
 * thu Bay 0,5 o `tinh_ky_luong`. Neu khong hai ve se lech va luong theo cong sai.
 */
export function ngay_cong_chuan(
  tu: string,
  den: string,
  cac_ngay_lam: number[],
  ngay_le: Set<string>,
  he_so_t7 = 1,
): number {
  let so = 0;
  for (const ng of danh_sach_ngay(tu, den)) {
    if (ngay_le.has(ng)) continue;
    const thu = thu_trong_tuan(ng);
    if (!cac_ngay_lam.includes(thu)) continue;
    so += thu === THU_BAY ? he_so_t7 : 1;
  }
  return so;
}

/**
 * Cong chuan CO DINH theo thu tu uu tien: NGUOI > KHOI > tham so chung > dem theo lich.
 * 0 hoac null = khong ghi de o cap do (YC HR 07/10/2026: Kho 25 cong/thang, mot so nguoi
 * 30 cong/thang theo quyet dinh rieng).
 */
export function cong_chuan_ap_dung(
  rieng: number | null,
  khoi: number | null,
  tham_so: number,
  theo_lich: number,
): number {
  if (rieng !== null && rieng > 0) return rieng;
  if (khoi !== null && khoi > 0) return khoi;
  if (tham_so > 0) return tham_so;
  return theo_lich;
}

/**
 * Cong CHUAN va cong THUC hien thi tren phieu luong (man hinh, email, xuat XLSX/ERP).
 *
 * YC HR 09/10/2026: thang co ngay le huong luong thi cong phai CONG CA NGAY LE — vi du thang
 * 9/2026: 22 ngay lam + 2 ngay le = 24, khop voi tong cong tren bang cong. Khong duoc hien 22.
 *
 * - Cong chuan RIENG / KHOI / tham so chung la con so CO DINH (VD Kho 25, mot so nguoi 30)
 *   — KHONG cong them ngay le. Chi con so dem THEO LICH (da tru ngay le) moi cong lai `so_cong_le`.
 * - `so_cong` truyen vao da gom cong ngay le (bang_cong_ngay ghi so_cong=1 cho ngay le).
 * - Tien luong KHONG dung ham nay: tinh toan tien van dung `chuan` va `min(so_cong, chuan)`
 *   nhu cu, nen luong cua moi nguoi khong doi — chi con so in ra doi cho dung voi bang cong.
 */
export function cong_hien_thi(
  so_cong: number,
  chuan: number,
  so_cong_le: number,
  co_ghi_de: boolean,
  ep_du_cong: boolean,
): { chuan_hien_thi: number; thuc_hien_thi: number } {
  const chuan_hien_thi = co_ghi_de ? chuan : chuan + so_cong_le;
  const thuc_hien_thi = ep_du_cong ? chuan_hien_thi : Math.min(so_cong, chuan_hien_thi);
  return { chuan_hien_thi, thuc_hien_thi };
}

interface DongNhanVien {
  nhan_vien_id: string;
  /** Luong co ban theo quyet dinh luong (chinh thuc). Null = chua co quyet dinh. */
  luong_ql: number | null;
  /** Phu cap theo quyet dinh luong. */
  phu_cap_ql: number;
  /** Luong co ban ghi trong hop dong dang hieu luc. */
  luong_hd: number | null;
  /** Muc khai dong bao hiem theo quyet dinh luong. Null = dong theo luong that. */
  luong_dong_bh_ql: number | null;
  cac_ngay_lam: number[];
  so_cong: number;
  /** So ngay co cong DU 1 — dung cho phu cap an trua (xem chinh_sach.ts). */
  so_ngay_du_cong: number;
  /** Tong cong cua cac ngay le huong luong trong ky (hien thi, khong dung tinh tien). */
  so_cong_le: number;
  phut_ot: number;
  so_nguoi_phu_thuoc: number;
  loai_hop_dong: string | null;
  /** Lich nghi le theo noi lam viec (mac dinh 'vn'). */
  lich_nghi_ma: string;
  /** Moc phat 50k RIENG cua nguoi nay ('HH:MM:SS'). Null = dung moc chung cong ty. */
  di_muon_moc_50k: string | null;
  /** Moc tru nua ngay RIENG cua nguoi nay ('HH:MM:SS'). Null = dung moc chung cong ty. */
  di_muon_moc_nua_ngay: string | null;
  /** Mac dinh luong NET cua ho so — dung SEED cho phieu moi (co that su nam tren phieu). */
  luong_net: boolean;
  /** Khoi cua nguoi nay (YC 02 phan A) — de ap chinh sach phu cap cap khoi. Null = chua gan. */
  khoi_id: string | null;
  /** Ghi de T7 theo khoi: true = nua cong, false = du cong, null = theo tham so chung. */
  t7_nua_cong_khoi: boolean | null;
  /** Ghi de he so OT ngay thuong theo khoi (ngoai le da duyet). Null = theo tham so chung. */
  he_so_ot_thuong_khoi: string | null;
  /** Cong chuan co dinh RIENG cua nguoi nay. 0/null = theo khoi > tham so > lich. */
  cong_chuan_rieng: number | null;
  /** Cong chuan co dinh cua khoi. 0/null = theo tham so > lich. */
  cong_chuan_khoi: number | null;
  /** So ngay nghi huong luong moi thang — tru vao cong chuan DEM THEO LICH (YC 03/12/2026). */
  so_ngay_nghi_thang: number;
}

/**
 * Cong chuan sau khi tru NGAY NGHI THANG (YC 03/12/2026): moi thang nguoi lao dong duoc nghi N
 * ngay huong luong, tru vao cong chuan theo lich. Nghi it hon dinh muc thi phan lam them KHONG
 * tu dong thanh luong (chan tran o `Math.min(so_cong, chuan)`); muon huong them phai co don tang ca.
 */
export function tru_ngay_nghi_thang(chuan_theo_lich: number, so_ngay_nghi: number): number {
  return Math.max(0, chuan_theo_lich - Math.max(0, so_ngay_nghi));
}

/**
 * Tinh lai toan bo phieu luong cua mot ky.
 *
 * GIU LAI phan nguoi sua tay (thuong, tru khac, ghi chu): tinh lai vi cham cong doi thi
 * khong duoc phep xoa mat khoan thuong ke toan da nhap. Muon bo thi sua ve 0 bang tay.
 *
 * Tra ve so phieu da tinh.
 */
export async function tinh_ky_luong(ky_luong_id: string, thang: string): Promise<number> {
  const ts = await tham_so_cho_thang(thang);
  if (ts === null) {
    throw new Error(`Chưa khai tham số lương có hiệu lực cho tháng ${thang}.`);
  }
  const { tu, den } = khoang_thang(thang);

  // He so cong thu Bay: 0,5 neu cong ty bat `t7_nua_cong`, con lai 1. Dung o CA HAI ve —
  // tu so (sum cong thuc duoi day) va mau so (`ngay_cong_chuan`) — de ty le khong lech.
  const he_so_t7 = ts.cs.t7_nua_cong ? HE_SO_T7_NUA_CONG : 1;

  // Di muon qua 30 phut da mat nua ngay CONG tu thang 9/2026 -> khong sinh khoan tru tien
  // `tru_nua_ngay` nua (tru hai lan mot loi).
  const nua_ngay_da_tru_trong_cong = thang >= THANG_NUA_NGAY_DA_TRU_TRONG_CONG;

  // Ngay le theo TUNG LICH (vn/tq...): mot ngay co the la le o lich nay ma khong phai lich kia.
  // Nhan vien lam o VN dung lich VN, lam o TQ dung lich TQ (theo noi lam viec).
  const le = await truy_van<{ ngay: string; lich_ma: string }>(
    `select to_char(ngay, 'YYYY-MM-DD') as ngay, lich_ma from ngay_le
      where ngay >= $1 and ngay <= $2`,
    [tu, den],
  );
  const le_theo_lich = new Map<string, Set<string>>();
  for (const r of le) {
    const s = le_theo_lich.get(r.lich_ma) ?? new Set<string>();
    s.add(r.ngay);
    le_theo_lich.set(r.lich_ma, s);
  }
  const le_cua = (lich: string): Set<string> => le_theo_lich.get(lich) ?? new Set<string>();

  // Muc luong: uu tien quyet dinh luong moi nhat co hieu luc trong/truoc ky; khong co thi
  // lay luong ghi trong hop dong dang hieu luc. Thu viec -> 85% (xu ly o duoi).
  const ds = await truy_van<DongNhanVien>(
    `select nv.id                                            as nhan_vien_id,
            ql.luong_co_ban::float8                                as luong_ql,
            coalesce(ql.phu_cap, 0)::float8                        as phu_cap_ql,
            ql.luong_dong_bh::float8                               as luong_dong_bh_ql,
            hd.luong_co_ban::float8                                as luong_hd,
            coalesce(cl.cac_ngay_lam, '{1,2,3,4,5}')               as cac_ngay_lam,
            coalesce(bc.so_cong, 0)::float8                        as so_cong,
            coalesce(bc.so_ngay_du_cong, 0)::int                   as so_ngay_du_cong,
            coalesce(bc.so_cong_le, 0)::float8                     as so_cong_le,
            coalesce(bc.phut_ot, 0)::int                           as phut_ot,
            coalesce(pt.so_nguoi, 0)::int                          as so_nguoi_phu_thuoc,
            hd.loai                                               as loai_hop_dong,
            coalesce(nlv.lich_nghi_ma, 'vn')                      as lich_nghi_ma,
            nv.di_muon_moc_50k::text                              as di_muon_moc_50k,
            nv.di_muon_moc_nua_ngay::text                         as di_muon_moc_nua_ngay,
            nv.luong_net                                          as luong_net,
            nv.khoi_id::text                                      as khoi_id,
            kh.t7_nua_cong                                        as t7_nua_cong_khoi,
            kh.he_so_ot_ngay_thuong::text                         as he_so_ot_thuong_khoi,
            nv.cong_chuan_thang::float8                           as cong_chuan_rieng,
            kh.cong_chuan_thang::float8                           as cong_chuan_khoi,
            nv.so_ngay_nghi_thang::float8                         as so_ngay_nghi_thang
       from nhan_vien nv
       left join ca_lam cl on cl.id = nv.ca_lam_id
       left join noi_lam_viec nlv on nlv.id = nv.noi_lam_viec_id
       left join khoi kh on kh.id = nv.khoi_id
       left join lateral (
         select luong_co_ban, phu_cap, luong_dong_bh from quyet_dinh_luong
          where nhan_vien_id = nv.id and hieu_luc_tu <= $2
          order by hieu_luc_tu desc limit 1
       ) ql on true
       left join lateral (
         select luong_co_ban, loai from hop_dong_lao_dong
          where nhan_vien_id = nv.id and trang_thai = 'hieu_luc'
            and hieu_luc_tu <= $2 and (hieu_luc_den is null or hieu_luc_den >= $1)
          order by hieu_luc_tu desc limit 1
       ) hd on true
       left join lateral (
         -- Cong thuc = tong cong tung ngay, moi ngay CAP theo chuan ngay do (khong the huong hon
         -- chuan cua ngay). Ngay thuong toi da 1; thu Bay toi da he so $3 (0,5 khi nua cong) — ai
         -- lam ca chieu thu Bay (so_cong=1) van chi tinh 0,5 vi thu Bay la nua ngay, phan lam them
         -- KHONG doi thanh cong (la lam bu / OT). Nho vay cong thuc KHONG BAO GIO vuot cong chuan.
         -- Dung LEAST (cap), KHONG nhan (nhan se thanh 0,5 x 0,5 = 0,25 — sai). OT khong bi anh huong.
         -- NGAY BU (YC-03): thu Bay duoc chi dinh lam bu duoc cap 1,0 (nua ngay T7 + buoi bu),
         -- can bang voi ngay nguon = 0 -> tong cong khong doi, chi dung lai quy gan tung ngay.
         select coalesce(sum(least(so_cong,
                   case when exists(select 1 from buoi_lam_bu bl where bl.ngay = bang_cong_ngay.ngay)
                          then 1
                        when extract(dow from ngay) = 6
                          -- T7: khoi ghi de (null = theo tham so chung $3).
                          then case when kh.t7_nua_cong is null then $3::numeric
                                    when kh.t7_nua_cong then 0.5::numeric else 1 end
                        else 1 end)), 0) as so_cong,
                -- So ngay cong DU 1 (so_cong = 1): ngay nua cong (0,5) khong duoc tinh an trua.
                coalesce(count(*) filter (where bang_cong_ngay.so_cong >= 1), 0) as so_ngay_du_cong,
                coalesce(sum(phut_ot), 0)                                    as phut_ot,
                -- So cong cua NGAY LE HUONG LUONG trong ky — cong vao chuan/thuc HIEN THI
                -- tren phieu (YC HR 09/10/2026: thang co le phai hien 24 = 22 lam + 2 le).
                coalesce(sum(bang_cong_ngay.so_cong)
                           filter (where bang_cong_ngay.trang_thai = 'ngay_le'), 0) as so_cong_le
           from bang_cong_ngay
          where nhan_vien_id = nv.id and ngay >= $1 and ngay <= $2
       ) bc on true
       left join lateral (
         select count(*) as so_nguoi from nguoi_phu_thuoc
          where nhan_vien_id = nv.id and da_dang_ky = true
            and (tu_thang is null or tu_thang <= $2)
            and (den_thang is null or den_thang >= $1)
       ) pt on true
      where nv.che_do_luong = 'vn'  -- nhom luong TQ (CNY) tinh o khoi rieng, khong vao bang VND
        and (
          -- Dang lam viec.
          nv.dang_hoat_dong = true
          -- Da nghi viec nhung ngay nghi nam TRONG ky: thang cuoi van phai tinh luong.
          -- Khong duoc mat phieu vi nhan su da bam "Cho nghi viec" som truoc khi chot ky.
          or (nv.ngay_nghi_viec is not null
              and nv.ngay_nghi_viec >= $1 and nv.ngay_nghi_viec <= $2)
          -- Hoac van con cong trong ky — phong ho nguoi bi cho nghi NHAM ma van di lam
          -- (tien le Quynh Anh 08/10/2026): con cong la con phai tra luong.
          or exists (
            select 1 from bang_cong_ngay bc2
             where bc2.nhan_vien_id = nv.id and bc2.ngay >= $1 and bc2.ngay <= $2
               and bc2.so_cong > 0
          )
        )
      order by nv.ma_nv`,
    [tu, den, he_so_t7],
  );

  // Phut OT THEO TUNG NGAY trong ky — de tach thanh ba loai (ngay thuong / CN / le) theo
  // lich nghi cua tung nguoi. Doc mot lan cho ca cong ty, khong phai mot truy van moi nguoi.
  const ot_theo_nguoi = new Map<string, NgayOt[]>();
  for (const r of await truy_van<{ nhan_vien_id: string; ngay: string; phut_ot: number }>(
    `select bc.nhan_vien_id, to_char(bc.ngay, 'YYYY-MM-DD') as ngay, bc.phut_ot
       from bang_cong_ngay bc
       join nhan_vien nv on nv.id = bc.nhan_vien_id
      where bc.ngay >= $1 and bc.ngay <= $2 and bc.phut_ot > 0
        and (nv.ngay_vao is null or bc.ngay >= nv.ngay_vao)`,
    [tu, den],
  )) {
    const ds_ot = ot_theo_nguoi.get(r.nhan_vien_id);
    if (ds_ot === undefined) ot_theo_nguoi.set(r.nhan_vien_id, [{ ngay: r.ngay, phut_ot: r.phut_ot }]);
    else ds_ot.push({ ngay: r.ngay, phut_ot: r.phut_ot });
  }

  // Chinh sach phu cap con hieu luc trong ky, cua CA cong ty, doc mot lan.
  //
  // `distinct on`: mot nguoi co the co nhieu dong cho cung mot khoan (dong cu da dong lai, dong
  // moi mo ra). Lay dong co `hieu_luc_tu` moi nhat — cung quy tac voi `quyet_dinh_luong`.
  const chinh_sach = await truy_van<DongChinhSachDb>(
    `select distinct on (cs.nhan_vien_id, cs.khoan_ma)
            cs.nhan_vien_id, cs.khoan_ma, cs.nguon_so_luong,
            cs.so_luong::float8 as so_luong, cs.so_tien::float8 as so_tien,
            cs.don_gia::float8 as don_gia, d.cach_tinh
       from chinh_sach_phu_cap cs
       join khoan_luong d on d.ma = cs.khoan_ma
      where cs.hieu_luc_tu <= $2
        and (cs.hieu_luc_den is null or cs.hieu_luc_den >= $1)
      order by cs.nhan_vien_id, cs.khoan_ma, cs.hieu_luc_tu desc`,
    [tu, den],
  );
  const theo_nguoi = new Map<string, DongChinhSach[]>();
  for (const c of chinh_sach) {
    const ds_c = theo_nguoi.get(c.nhan_vien_id);
    const dong: DongChinhSach = {
      khoan_ma: c.khoan_ma,
      cach_tinh: c.cach_tinh,
      nguon_so_luong: c.nguon_so_luong,
      so_luong: c.so_luong,
      so_tien: c.so_tien,
      don_gia: c.don_gia,
    };
    if (ds_c === undefined) theo_nguoi.set(c.nhan_vien_id, [dong]); else ds_c.push(dong);
  }

  // Chinh sach phu cap CAP KHOI (YC 02 phan A): mac dinh cho ca khoi. Ca nhan (028) DE len khoi.
  // Cung quy tac `distinct on` lay dong moi nhat con hieu luc trong ky.
  const chinh_sach_khoi = await truy_van<DongChinhSach & { khoi_id: string }>(
    `select distinct on (csk.khoi_id, csk.khoan_ma)
            csk.khoi_id, csk.khoan_ma, csk.nguon_so_luong,
            csk.so_luong::float8 as so_luong, csk.so_tien::float8 as so_tien,
            csk.don_gia::float8 as don_gia, d.cach_tinh
       from chinh_sach_phu_cap_khoi csk
       join khoan_luong d on d.ma = csk.khoan_ma
      where csk.hieu_luc_tu <= $2
        and (csk.hieu_luc_den is null or csk.hieu_luc_den >= $1)
      order by csk.khoi_id, csk.khoan_ma, csk.hieu_luc_tu desc`,
    [tu, den],
  );
  const theo_khoi = new Map<string, DongChinhSach[]>();
  for (const c of chinh_sach_khoi) {
    const ds_k = theo_khoi.get(c.khoi_id);
    const dong: DongChinhSach = {
      khoan_ma: c.khoan_ma,
      cach_tinh: c.cach_tinh,
      nguon_so_luong: c.nguon_so_luong,
      so_luong: c.so_luong,
      so_tien: c.so_tien,
      don_gia: c.don_gia,
    };
    if (ds_k === undefined) theo_khoi.set(c.khoi_id, [dong]); else ds_k.push(dong);
  }

  // HD thoi vu / cong tac vien KHONG huong phu cap KHOI (chu DN chot: thoi vu "khong co phu cap
  // gi het"). Van giu phu cap CA NHAN neu HR co khai rieng (la quyet dinh co y). Nho quy tac nay,
  // moi nguoi HD thoi vu tu dong bi bo phu cap khoi, khong phai de tay tung nguoi moi khi them
  // phu cap khoi moi.
  const HD_KHONG_PHU_CAP_KHOI = new Set(['thoi_vu', 'cong_tac_vien']);

  // Phu cap KHONG ap dung theo LOAI HOP DONG (chu DN chot):
  //   - thu viec: khong phu cap TRANG PHUC.
  //   - hoc viec / thuc tap: khong TRANG PHUC va khong TRANG DIEM.
  // Loc ca nguon khoi lan ca nhan (vd HR lo khai trang diem ca nhan cho hoc viec -> van bo).
  const KHOAN_TRU_THEO_HD: Record<string, ReadonlySet<string>> = {
    thu_viec: new Set(['pc_trang_phuc']),
    hoc_viec: new Set(['pc_trang_phuc', 'pc_trang_diem']),
  };

  // Gop chinh sach khoi + ca nhan cho mot nguoi: ca nhan DE len khoi theo khoan_ma (override
  // mien/doi muc/khoan rieng). Ca nhan muon MIEN mot khoan khoi thi mo dong ca nhan so_tien = 0.
  const chinh_sach_cua = (
    nhan_vien_id: string, khoi_id: string | null, loai_hop_dong: string | null,
  ): DongChinhSach[] => {
    const gop = gop_chinh_sach(
      theo_nguoi.get(nhan_vien_id) ?? [],
      khoi_id === null || (loai_hop_dong !== null && HD_KHONG_PHU_CAP_KHOI.has(loai_hop_dong))
        ? [] : (theo_khoi.get(khoi_id) ?? []),
    );
    const tru = loai_hop_dong !== null ? KHOAN_TRU_THEO_HD[loai_hop_dong] : undefined;
    return tru === undefined ? gop : gop.filter((d) => !tru.has(d.khoan_ma));
  };

  // ------------------------------------------------------------ ngay di muon cua ca cong ty
  // Doc mot lan moi ngay co gio vao trong ky, kem moc NOP DON (som nhat). Quy gio vao ve gio
  // may cham cong (OFFSET_MAY_MS) roi phan tang o buoc tinh phat.
  //
  // Moc nop don lay `min(tao_luc)` cua cac don da duyet: don gui nhieu lan thi ban SOM NHAT quyet
  // dinh — cung nghia voi truy van `exists` cu (co it nhat mot don truoc han).
  const han_don_phut = ts.cs.di_muon_han_don_phut;
  const muon_ngay = ts.cs.di_muon.bat
    ? await truy_van<{
        nhan_vien_id: string; ngay: string; gio_vao: Date;
        don_tao_luc: Date | null; ca_nghi_tu: string | null;
      }>(
        `select bc.nhan_vien_id, to_char(bc.ngay, 'YYYY-MM-DD') as ngay, bc.gio_vao,
                to_char(cl.nghi_tu, 'HH24:MI') as ca_nghi_tu,
                (select min(dt.tao_luc) from don_tu dt
                  where dt.nhan_vien_id = bc.nhan_vien_id
                    and dt.loai = 'di_muon' and dt.trang_thai = 'da_duyet'
                    and dt.tu_ngay = bc.ngay) as don_tao_luc
           from bang_cong_ngay bc
           left join ca_lam cl on cl.id = bc.ca_lam_id
          where bc.ngay >= $1 and bc.ngay <= $2 and bc.gio_vao is not null
            -- CHI xet di muon cho ngay CO MAT. Ngay nghi_phep / nghi_khong_luong / nghi_tuan /
            -- ngay_le du co quet the (vao lam not nua ngay, hoac quet le ngay nghi) KHONG phai
            -- di muon -> loai ra, khoi bi tru nua ngay oan (Loi 2, BC so 02).
            and bc.trang_thai = 'co_mat'
            -- SO NGOAI LE mien di muon (ngay bao, su kien bat kha khang): khong phat tien.
            -- Ban ghi 01/09/2026 dang tat phat nen truoc day cho nay khong can; bat lai phat
            -- thi phai ton trong so ngoai le, neu khong nguoi di lam trong ngay bao van bi
            -- tru 50.000d oan.
            and not exists (
              select 1 from so_ngoai_le s
               where s.ngay = bc.ngay and s.mien_di_muon = true
                 and (s.loai = 'tat_ca'
                      or exists (select 1 from so_ngoai_le_nhan_vien snv
                                  where snv.so_ngoai_le_id = s.id
                                    and snv.nhan_vien_id = bc.nhan_vien_id))
            )`,
        [tu, den],
      )
    : [];
  // THU VIEC — mien phat di muon 3 NGAY CONG DAU tinh tu ngay vao (mien HOAN TOAN: ca 50k lan
  // tru nua ngay). Lay 3 ngay co_mat dau doi (toan bo lich su, khong chi trong ky) cua tung nguoi
  // dang thu viec; ngay nam trong 3 ngay do se bi bo khoi danh sach di muon ben duoi.
  const thu_viec_ids = ds.filter((x) => x.loai_hop_dong === 'thu_viec').map((x) => x.nhan_vien_id);
  const mien_3_ngay_dau = new Map<string, Set<string>>();
  if (ts.cs.di_muon.bat && thu_viec_ids.length > 0) {
    const dau3 = await truy_van<{ nhan_vien_id: string; ngay: string }>(
      `select nhan_vien_id, ngay from (
         select bc.nhan_vien_id, to_char(bc.ngay, 'YYYY-MM-DD') as ngay,
                row_number() over (partition by bc.nhan_vien_id order by bc.ngay) as rn
           from bang_cong_ngay bc
           join nhan_vien nv on nv.id = bc.nhan_vien_id
          where bc.nhan_vien_id = any($1::uuid[]) and bc.trang_thai = 'co_mat'
            and (nv.ngay_vao is null or bc.ngay >= nv.ngay_vao)
       ) t where t.rn <= 3`,
      [thu_viec_ids],
    );
    for (const r of dau3) {
      const s = mien_3_ngay_dau.get(r.nhan_vien_id) ?? new Set<string>();
      s.add(r.ngay);
      mien_3_ngay_dau.set(r.nhan_vien_id, s);
    }
  }

  const muon_theo_nguoi = new Map<string, { phut_trong_ngay: number; co_don_truoc_han: boolean }[]>();
  for (const m of muon_ngay) {
    // Thu viec trong 3 ngay cong dau: mien phat di muon hoan toan -> bo qua ngay nay.
    const mien = mien_3_ngay_dau.get(m.nhan_vien_id);
    if (mien !== undefined && mien.has(m.ngay)) continue;
    const dia = new Date(m.gio_vao.getTime() + OFFSET_MAY_MS);
    const phut = dia.getUTCHours() * 60 + dia.getUTCMinutes();
    // Phan loai DI MUON vs NGHI CA SANG: chi tinh phat di muon khi quet dau (gio_vao) nam
    // TRONG ca sang, tuc truoc gio nghi trua cua ca. Neu nguoi do chi co mat SAU gio nghi trua
    // thi do la NGHI CA SANG (da tinh 0,5 cong o quy_tac_tinh_cong), KHONG phai di muon —
    // truoc day quet dau buoi chieu (vd 14:00) bi coi la "di muon >= 08:30" va phat oan nua ngay.
    const nghi_phut = m.ca_nghi_tu === null ? null : gio_sang_phut(m.ca_nghi_tu);
    if (nghi_phut !== null && phut >= nghi_phut) continue;
    // Don gui TRUOC HAN cua NGAY DI MUON: don gui toi hom truoc luon hop le, don gui trong
    // ngay phai truoc 07:30. Truoc day chi so gio trong ngay nen don gui 22h hom truoc bi coi
    // la "sau han" — xem `nop_truoc_han`.
    const co_don = m.don_tao_luc !== null
      && nop_truoc_han(m.don_tao_luc, m.ngay, cau_hinh.device_tz_offset_hours, han_don_phut);
    const ds_m = muon_theo_nguoi.get(m.nhan_vien_id) ?? [];
    ds_m.push({ phut_trong_ngay: phut, co_don_truoc_han: co_don });
    muon_theo_nguoi.set(m.nhan_vien_id, ds_m);
  }

  // UNG LUONG DA CHI cua thang: tong theo nguoi. Se thanh khoan tru 'da_tam_ung' (tu_chinh_sach)
  // trong phieu -> thuc linh da net phan da ung. Chi tinh khoan trang_thai='da_chi' (da giao tien).
  const ung_theo_nguoi = new Map<string, number>();
  for (const u of await truy_van<{ nhan_vien_id: string; tong: number }>(
    `select nhan_vien_id, sum(so_tien)::float8 as tong
       from ung_luong where thang = $1 and trang_thai = 'da_chi'
      group by nhan_vien_id`,
    [thang],
  )) {
    ung_theo_nguoi.set(u.nhan_vien_id, u.tong);
  }

  await trong_giao_dich(async (khach) => {
    // Don phieu CU cua nguoi khong con thuoc bang luong VND: chuyen sang che do luong TQ,
    // hoac da nghi TRUOC ky ma khong con cong nao trong ky. Nguoi nghi GIUA ky (ngay nghi nam
    // trong ky) hoac van con cong trong ky thi GIU NGUYEN phieu — ho phai duoc tinh luong
    // thang cuoi. Khong don thi phieu cu ket lai trong ky (vd nhan su Kho TQ da doi sang
    // CNY van hien o bang VND). Cascade xoa luon phieu_luong_khoan.
    await khach.query(
      `delete from phieu_luong
        where ky_luong_id = $1
          and nhan_vien_id not in (
            select nv.id from nhan_vien nv
             where nv.che_do_luong = 'vn'
               and (
                 nv.dang_hoat_dong = true
                 or (nv.ngay_nghi_viec is not null
                     and nv.ngay_nghi_viec >= $2 and nv.ngay_nghi_viec <= $3)
                 or exists (
                   select 1 from bang_cong_ngay bc2
                    where bc2.nhan_vien_id = nv.id and bc2.ngay >= $2 and bc2.ngay <= $3
                      and bc2.so_cong > 0
                 )
               ))`,
      [ky_luong_id, tu, den],
    );

    for (const nv of ds) {
      const he_so_t7_cua = (nv.t7_nua_cong_khoi ?? ts.cs.t7_nua_cong) ? HE_SO_T7_NUA_CONG : 1;
      // Ngay nghi huong luong cua thang (YC 03/12/2026): tru vao con so DEM THEO LICH. Khi HR
      // da dat cong chuan ghi de (rieng/khoi/tham so) thi do la con so co dinh — khong tru them.
      const theo_lich = tru_ngay_nghi_thang(ngay_cong_chuan(
        tu, den, nv.cac_ngay_lam, le_cua(nv.lich_nghi_ma), he_so_t7_cua,
      ), nv.so_ngay_nghi_thang);
      const chuan = cong_chuan_ap_dung(
        nv.cong_chuan_rieng, nv.cong_chuan_khoi, ts.cs.cong_chuan_thang, theo_lich,
      );
      // Cong chuan co ghi de (rieng/khoi/tham so) la so CO DINH — khong cong ngay le vao.
      const co_ghi_de_chuan = (nv.cong_chuan_rieng !== null && nv.cong_chuan_rieng > 0)
        || (nv.cong_chuan_khoi !== null && nv.cong_chuan_khoi > 0)
        || ts.cs.cong_chuan_thang > 0;

      // Muc luong ap dung. Thu viec (BLLD 2019 D.26): LUON huong 85% luong cung (P1 luong co
      // ban + P2 phu cap), lay tu quyet_dinh_luong. Chinh sach cong ty: MOI thu viec deu 85%
      // luong chinh thuc — nen muc chinh thuc phai khai o quyet_dinh_luong. Luong ghi thang tren
      // hop dong thu viec (neu co) KHONG dung de tinh: truoc day co nhanh "ghi de -> dung as-is"
      // nhung no lam nguoi thu viec co luong tren hop dong bi huong 100% ngoai y muon -> da bo.
      const official_base = nv.luong_ql ?? nv.luong_hd ?? 0;
      const official_pc = nv.phu_cap_ql;
      let luong_co_ban = official_base;
      let phu_cap = official_pc;
      if (nv.loai_hop_dong === 'thu_viec') {
        luong_co_ban = Math.round(official_base * ts.cs.ty_le_thu_viec);
        phu_cap = Math.round(official_pc * ts.cs.ty_le_thu_viec);
      }

      // Doc lai phan nguoi da sua tay de khong ghi de len.
      const cu = await khach.query<{
        id: string; thuong: string; phu_cap_khac: string; tru_khac: string;
        ep_du_cong: boolean; mien_phat: boolean; mien_thue: boolean; mien_bh: boolean;
        luong_net: boolean;
      }>(
        `select id, thuong, phu_cap_khac, tru_khac, ep_du_cong, mien_phat, mien_thue, mien_bh,
                luong_net
           from phieu_luong where ky_luong_id = $1 and nhan_vien_id = $2`,
        [ky_luong_id, nv.nhan_vien_id],
      );
      const phieu_cu = cu.rows[0];
      const thuong = Number(phieu_cu?.thuong ?? 0);
      const phu_cap_khac = Number(phieu_cu?.phu_cap_khac ?? 0);
      const tru_khac = Number(phieu_cu?.tru_khac ?? 0);
      // Admin da tich "mien phat": bo phan phat di muon tu dong (tru_di_muon/tru_nua_ngay).
      const mien_phat = Boolean(phieu_cu?.mien_phat ?? false);
      // Admin da tich "ep du cong" tren phieu nay: tra du luong thang, tuc cong thuc = cong
      // chuan trong cong thuc luong theo cong. Phu cap theo cong VAN theo cham cong that —
      // ep du cong la quyet dinh ve luong co ban, khong phai ve so ngay an trua.
      const ep_du_cong = Boolean(phieu_cu?.ep_du_cong ?? false);
      // Cong thuc KHONG BAO GIO vuot cong chuan (lam them ngay/gio ngoai chuan la OT, khong phai
      // cong). SQL da cap tung ngay; chan tran o day mot lan nua cho moi truong hop (vd lam CN/le).
      const cong_thuc = ep_du_cong ? chuan : Math.min(nv.so_cong, chuan);
      // Cong HIEN THI gom ca ngay le huong luong (24 = 22 lam + 2 le) — khop tong cong tren bang
      // cong. Tien van tinh theo `chuan`/`cong_thuc` (ngay lam that) nen luong khong doi.
      const { chuan_hien_thi, thuc_hien_thi } = cong_hien_thi(
        nv.so_cong, chuan, nv.so_cong_le, co_ghi_de_chuan, ep_du_cong,
      );
      // Admin tich "mien thue" / "mien BH": bo thue TNCN / mien dong bao hiem cho phieu nay.
      const mien_thue = Boolean(phieu_cu?.mien_thue ?? false);
      const mien_bh = Boolean(phieu_cu?.mien_bh ?? false);
      // Luong NET: co tren PHIEU la nguon su that (admin tich/bo tich tren bang luong). Phieu
      // moi (chua co dong cu) lay mac dinh theo ho so nhan_vien.luong_net.
      const luong_net = phieu_cu !== undefined ? Boolean(phieu_cu.luong_net) : nv.luong_net;

      // Phai co ID phieu TRUOC khi ap chinh sach, vi dong khoan tro ve phieu. Chua co thi tao
      // mot dong rong — cac con so duoc ghi o buoc cuoi, va ca vong nay nam trong mot giao
      // dich nen khong ai nhin thay trang thai giua chung.
      const phieu_id = phieu_cu?.id ?? (await khach.query<{ id: string }>(
        `insert into phieu_luong (ky_luong_id, nhan_vien_id) values ($1, $2)
         on conflict (ky_luong_id, nhan_vien_id)
           do update set ky_luong_id = excluded.ky_luong_id
         returning id`,
        [ky_luong_id, nv.nhan_vien_id],
      )).rows[0]!.id;

      // ---------------------------------------------------------- ap chinh sach phu cap
      //
      // Khoan nguoi dung GO TAY cho thang nay thang chinh sach: chinh sach khong sinh them
      // dong cho khoan da co dong go tay. Ghi de la ghi de, khong phai cong don.
      const go_tay = new Set(
        (await khach.query<{ khoan_ma: string }>(
          'select khoan_ma from phieu_luong_khoan where phieu_luong_id = $1 and tu_chinh_sach = false',
          [phieu_id],
        )).rows.map((r) => r.khoan_ma),
      );

      const sinh = khoan_tu_chinh_sach(
        chinh_sach_cua(nv.nhan_vien_id, nv.khoi_id, nv.loai_hop_dong),
        { so_cong: nv.so_cong, so_ngay_du_cong: nv.so_ngay_du_cong },
        go_tay,
      );

      // ---- Phat di muon TU DONG: dua thanh dong khoan `tru_di_muon` / `tru_nua_ngay` (danh muc
      // da co san). Chay chung co che voi chinh sach phu cap: tat cong tac -> so_lan = 0 ->
      // dong tu dong nay bien mat o buoc delete duoi. Nguoi da GO TAY khoan do thi ton trong.
      // Mien phat: khong sinh dong phat di muon nao — cac dong tu dong cu (neu co) se bi xoa
      // o buoc delete ben duoi vi khong con nam trong `sinh`.
      // Moc phat RIENG cua nguoi nay (khai o ho so nhan su) ghi de moc chung cong ty; khong
      // khai thi dung moc chung. Vd ERP100: ca vao 08:30 -> phat 50k tu 08:40, nua ngay tu 09:00.
      const cau_hinh_dm: CauHinhDiMuon = {
        ...ts.cs.di_muon,
        moc_50k_phut: nv.di_muon_moc_50k !== null
          ? gio_sang_phut(nv.di_muon_moc_50k) : ts.cs.di_muon.moc_50k_phut,
        moc_nua_ngay_phut: nv.di_muon_moc_nua_ngay !== null
          ? gio_sang_phut(nv.di_muon_moc_nua_ngay) : ts.cs.di_muon.moc_nua_ngay_phut,
      };
      const muon = mien_phat
        ? { so_lan_50k_phat: 0, tien_50k: 0, so_lan_nua_ngay: 0 }
        : tinh_phat_di_muon(muon_theo_nguoi.get(nv.nhan_vien_id) ?? [], cau_hinh_dm);
      if (muon.so_lan_50k_phat > 0 && !go_tay.has('tru_di_muon')) {
        sinh.push({
          khoan_ma: 'tru_di_muon', so_luong: muon.so_lan_50k_phat,
          don_gia: ts.cs.di_muon.muc_50k, so_tien: muon.tien_50k,
        });
      }
      // Tu ky luong 2026-09: di muon / ve som QUA 30 phut da bi tru NUA NGAY CONG ngay trong
      // bang cong (`quy_tac_tinh_cong`, so_cong = 0,5 hoac 0) — sinh them khoan `tru_nua_ngay`
      // nua la TRU DOI nua ngay luong. Chi giu tang 50k o day; so_lan_nua_ngay van duoc dem de
      // bao cao nhung khong quy ra tien.
      if (!nua_ngay_da_tru_trong_cong && muon.so_lan_nua_ngay > 0 && !go_tay.has('tru_nua_ngay')) {
        // `nua_ngay_luong`: so tien tinh lai theo luong ngay o tinh_phieu_luong; day chi can so_luong.
        sinh.push({
          khoan_ma: 'tru_nua_ngay', so_luong: muon.so_lan_nua_ngay, don_gia: null, so_tien: 0,
        });
      }

      // UNG LUONG da chi -> khoan tru 'da_tam_ung' (tu dong). Ton trong neu nguoi da GO TAY
      // khoan nay: khong ghi de con so ke toan da nhap. Ung doi (them/bot khoan da_chi) roi
      // tinh lai ky la con so nay tu cap nhat; ung bi go tay thi phai sua tay.
      const tong_ung = ung_theo_nguoi.get(nv.nhan_vien_id) ?? 0;
      if (tong_ung > 0 && !go_tay.has('da_tam_ung')) {
        sinh.push({ khoan_ma: 'da_tam_ung', so_luong: null, don_gia: null, so_tien: tong_ung });
      }

      // Chinh sach het hieu luc / bi ghi de thi dong may sinh ra phai BIEN MAT, khong de lai
      // mot khoan khong con can cu nao.
      await khach.query(
        `delete from phieu_luong_khoan
          where phieu_luong_id = $1 and tu_chinh_sach = true and khoan_ma <> all($2::text[])`,
        [phieu_id, sinh.map((x) => x.khoan_ma)],
      );
      for (const s of sinh) {
        await khach.query(
          `insert into phieu_luong_khoan
             (phieu_luong_id, khoan_ma, so_luong, don_gia, thanh_tien, tu_chinh_sach)
           values ($1,$2,$3,$4,$5,true)
           on conflict (phieu_luong_id, khoan_ma) do update set
             so_luong = excluded.so_luong, don_gia = excluded.don_gia,
             thanh_tien = excluded.thanh_tien
           -- CO Y TRUNG voi go_tay o tren: khoan_tu_chinh_sach() da khong sinh dong cho khoan
           -- da go tay, nen menh de nay khong chan gi trong luong hien tai. No o day de rang
           -- buoc "khong de len so nguoi da go" nam o lop gan du lieu nhat — day la tien that.
           -- Bo MOT trong hai lop thi test van xanh; bo ca hai thi do.
           where phieu_luong_khoan.tu_chinh_sach = true`,
          [phieu_id, s.khoan_ma, s.so_luong, s.don_gia, s.so_tien],
        );
      }

      // Cac khoan cua phieu: doc lai het (ca dong go tay lan dong tu chinh sach), gop voi dac
      // ta trong danh muc de biet cach tinh. Khoan da tat trong danh muc (`dang_dung = false`)
      // van giu lai o phieu da co — tat mot khoan la de khong THEM moi nua, khong phai de xoa
      // khoan da tinh cho nguoi ta.
      const khoan = (await khach.query<{
        ma: string; loai: LoaiKhoan; cach_tinh: CachTinhKhoan;
        don_gia: string | null; don_gia_danh_muc: string | null;
        chiu_thue: boolean; so_luong: string | null; so_tien: string | null;
      }>(
        `select d.ma, d.loai, d.cach_tinh,
                k.don_gia, d.don_gia as don_gia_danh_muc, d.chiu_thue,
                k.so_luong, k.thanh_tien as so_tien
           from phieu_luong_khoan k
           join khoan_luong d on d.ma = k.khoan_ma
          where k.phieu_luong_id = $1
          order by d.thu_tu, k.khoan_ma`,
        [phieu_id],
      )).rows.map((r) => ({
        ma: r.ma,
        loai: r.loai,
        cach_tinh: r.cach_tinh,
        don_gia: r.don_gia === null ? null : Number(r.don_gia),
        don_gia_danh_muc: r.don_gia_danh_muc === null ? null : Number(r.don_gia_danh_muc),
        chiu_thue: r.chiu_thue,
        so_luong: r.so_luong === null ? null : Number(r.so_luong),
        so_tien: r.so_tien === null ? null : Number(r.so_tien),
      }));

      // Thu viec va thuc tap/hoc viec KHONG dong BHXH bat buoc; admin tich "mien BH" cung mien.
      const dong_bao_hiem = !mien_bh
        && nv.loai_hop_dong !== 'thu_viec' && nv.loai_hop_dong !== 'hoc_viec';

      // OT tach theo LOAI NGAY (thuong / CN / le theo lich cua nguoi nay) + he so ngay thuong
      // theo khoi (kho_hn = 1.00 — ngoai le da duyet 17/09/2026; con lai theo tham so chung).
      const ot = tach_phut_ot(ot_theo_nguoi.get(nv.nhan_vien_id) ?? [], le_cua(nv.lich_nghi_ma));
      const he_so_ot_thuong = nv.he_so_ot_thuong_khoi === null
        ? (ts.ts.he_so_ot_ngay_thuong ?? 1.5)
        : Number(nv.he_so_ot_thuong_khoi);

      const kq = tinh_phieu_luong({
        luong_co_ban,
        phu_cap,
        luong_dong_bh: nv.luong_dong_bh_ql,
        dong_bao_hiem,
        mien_thue,
        luong_net,
        // Tien tinh theo ngay lam THAT (khong cong ngay le) — luong khong doi so voi truoc.
        so_ngay_cong_chuan: chuan,
        so_ngay_cong_thuc: cong_thuc,
        phut_ot: nv.phut_ot,
        he_so_ot: he_so_ot_thuong,
        phut_ot_nghi_tuan: ot.nghi_tuan,
        phut_ot_le: ot.le,
        thuong,
        phu_cap_khac,
        so_nguoi_phu_thuoc: nv.so_nguoi_phu_thuoc,
        tru_khac,
        khoan,
        lam_tron_den: ts.cs.lam_tron_den,
      }, ts.ts);

      await khach.query(
        `update phieu_luong set
           luong_co_ban = $2, phu_cap = $3,
           so_ngay_cong_chuan = $4, so_ngay_cong_thuc = $5, phut_ot = $6, he_so_ot = $7,
           luong_theo_cong = $8, tien_ot = $9, thuong = $10, phu_cap_khac = $11,
           tong_thu_nhap = $12, muc_dong_bh = $13,
           bhxh_nld = $14, bhyt_nld = $15, bhtn_nld = $16,
           bhxh_nsdld = $17, bhyt_nsdld = $18, bhtn_nsdld = $19,
           so_nguoi_phu_thuoc = $20, giam_tru_tong = $21, thu_nhap_tinh_thue = $22,
           thue_tncn = $23, tru_khac = $24, tong_tru = $25, thuc_linh = $26,
           luong_ngay = $27, khoan_thu_nhap = $28, khoan_tru = $29, thu_nhap_mien_thue = $30,
           thuc_linh_lam_tron = $31, loai_hop_dong = $32, luong_dong_bh = $33,
           luong_net = $34,
           phut_ot_nghi_tuan = $35, phut_ot_le = $36,
           tien_ot_thuong = $37, tien_ot_nghi_tuan = $38, tien_ot_le = $39,
           he_so_ot_nghi_tuan = $40, he_so_ot_le = $41,
           tinh_luc = now()
         where id = $1`,
        [
          phieu_id, luong_co_ban, phu_cap,
          // Ghi cong HIEN THI (gom ngay le) xuong phieu; tien da tinh o tren theo cong lam that.
          chuan_hien_thi, thuc_hien_thi, nv.phut_ot, he_so_ot_thuong,
          kq.luong_theo_cong, kq.tien_ot, thuong, phu_cap_khac,
          kq.tong_thu_nhap, kq.muc_dong_bh,
          kq.bhxh_nld, kq.bhyt_nld, kq.bhtn_nld,
          kq.bhxh_nsdld, kq.bhyt_nsdld, kq.bhtn_nsdld,
          nv.so_nguoi_phu_thuoc, kq.giam_tru_tong, kq.thu_nhap_tinh_thue,
          kq.thue_tncn, tru_khac, kq.tong_tru, kq.thuc_linh,
          kq.luong_ngay, kq.khoan_thu_nhap, kq.khoan_tru, kq.thu_nhap_mien_thue,
          kq.thuc_linh_lam_tron, nv.loai_hop_dong, kq.luong_dong_bh,
          luong_net,
          ot.nghi_tuan, ot.le,
          kq.tien_ot_thuong, kq.tien_ot_nghi_tuan, kq.tien_ot_le,
          ts.ts.he_so_ot_nghi_tuan ?? 2, ts.ts.he_so_ot_ngay_le ?? 3,
        ],
      );

      // Ghi lai so tien tung khoan. Cac khoan tinh theo cong thuc (`so_luong_x_don_gia`,
      // `nua_ngay_luong`) doi so khi cham cong doi hoac khi luong doi, nen phai ghi lai —
      // de nguyen la de phieu va tong cua no lech nhau.
      for (const k of kq.cac_khoan) {
        await khach.query(
          `update phieu_luong_khoan set don_gia = $3, thanh_tien = $4
            where phieu_luong_id = $1 and khoan_ma = $2`,
          [phieu_id, k.ma, k.don_gia, k.thanh_tien],
        );
      }
    }

    await khach.query(
      'update ky_luong set tham_so_id = $2, cap_nhat_luc = now() where id = $1',
      [ky_luong_id, ts.id],
    );
  });

  return ds.length;
}

/** Ket qua cua `tinh_lai_ky_luong_cua_ngay`. */
export type KetQuaTinhLaiKyCuaNgay = 'da_tinh' | 'khong_co_ky' | 'ky_da_khoa';

/**
 * Tinh lai ky luong cua thang chua mot ngay — neu ky do con o trang thai 'nhap'.
 *
 * Dung khi cham cong doi SAU khi da tinh luong (vd duyet ket qua OT muon, duyet giai trinh,
 * sua tay bang cong): phieu luong phai tu theo, khong de ke toan quen bam "Tinh lương"
 * (Loi 2, BC so 02). Ky da gui duyet / duyet xong thi KHONG tu dong cham vao — tra ve
 * 'ky_da_khoa' de tuyen nhan su canh bao thu hoi duyet roi tinh lai.
 *
 * Tinh CA HAI bang: VND va CNY (nhom che_do_luong='tq' dung chung bang cong). Truoc 03/12/2026
 * chi tinh VND — cong doi ma phieu CNY dung im, ke toan phai nho bam "Tinh luong CNY" rieng.
 * Import DONG vi `ky_luong_cny.ts` import nguoc file nay (tranh vong lap module luc khoi dong).
 */
export async function tinh_lai_ky_luong_cua_ngay(ngay: string): Promise<KetQuaTinhLaiKyCuaNgay> {
  const thang = ngay.slice(0, 7);
  const ky = await truy_van_mot<{ id: string; trang_thai: string }>(
    'select id, trang_thai from ky_luong where thang = $1', [thang],
  );
  if (ky === null) return 'khong_co_ky';
  if (ky.trang_thai !== 'nhap') return 'ky_da_khoa';
  await tinh_ky_luong(ky.id, thang);
  const { tinh_ky_luong_cny } = await import('./ky_luong_cny.ts');
  await tinh_ky_luong_cny(ky.id, thang);
  return 'da_tinh';
}
