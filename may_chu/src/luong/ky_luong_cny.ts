// Sinh phieu luong CNY cho nhom nhan su che_do_luong = 'tq'.
//
// Tach hoan toan khoi tinh_ky_luong (VND): nhom nay tra bang CNY, KHONG BHXH/thue TNCN Viet Nam.
// Cong thuc theo cong y het VND:  luong theo cong = (luong co ban + phu cap) x (cong thuc / cong chuan)
// Dung CHUNG cham cong (bang_cong_ngay) va CHUNG quy tac cong chuan (ke ca thu Bay nua cong).
import { truy_van, trong_giao_dich } from '../csdl/ket_noi.ts';
import { khoang_thang } from '../tien_ich/thoi_gian.ts';
import {
  HE_SO_T7_NUA_CONG, cong_chuan_ap_dung, ngay_cong_chuan, tham_so_cho_thang,
} from './ky_luong.ts';
import { tom_tat_cny, type DongNguoiCny, type KetQuaTinhCny } from './ket_qua_cny.ts';

/** Lam tron ve 2 chu so thap phan (CNY co jiao/fen). */
function cny(n: number): number {
  return Math.round(n * 100) / 100;
}

interface DongNhanVienCny extends DongNguoiCny {
  nhan_vien_id: string;
  luong_co_ban: number;
  phu_cap: number;
  cac_ngay_lam: number[];
  so_cong: number;
  lich_nghi_ma: string;
  /** Ghi de T7 theo khoi: true = nua cong, false = du cong, null = theo tham so chung. */
  t7_nua_cong_khoi: boolean | null;
  /** Cong chuan co dinh RIENG cua nguoi nay. 0/null = theo khoi > tham so > lich. */
  cong_chuan_rieng: number | null;
  /** Cong chuan co dinh cua khoi. 0/null = theo tham so > lich. */
  cong_chuan_khoi: number | null;
}

/**
 * Tinh lai toan bo phieu luong CNY cua mot ky.
 *
 * GIU LAI phan nguoi sua tay (thuong, phu_cap_khac, tru_khac, ghi_chu) — giong tinh_ky_luong VND.
 * Tra ve so phieu da tinh + danh sach nguoi CHUA co quyet dinh luong (phieu 0 dong).
 */
export async function tinh_ky_luong_cny(
  ky_luong_id: string, thang: string,
): Promise<KetQuaTinhCny> {
  const ts = await tham_so_cho_thang(thang);
  if (ts === null) {
    throw new Error(`Chưa khai tham số lương có hiệu lực cho tháng ${thang}.`);
  }
  const { tu, den } = khoang_thang(thang);

  // Ngay le theo tung lich (giong tinh_ky_luong).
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

  // Nhan su che_do_luong = 'tq': muc luong CNY theo quyet_dinh_luong_cny moi nhat co hieu luc;
  // cong thuc = tong so_cong (KHONG nhan he so thu Bay — so_cong da phan anh nua ngay; he so thu
  // Bay chi cho cong chuan, nhu ben VND).
  const ds = await truy_van<DongNhanVienCny>(
    `select nv.id                                            as nhan_vien_id,
            nv.ma_nv,
            (ql.luong_co_ban is not null)                          as co_luong,
            coalesce(ql.luong_co_ban, 0)::float8                  as luong_co_ban,
            coalesce(ql.phu_cap, 0)::float8                       as phu_cap,
            coalesce(cl.cac_ngay_lam, '{1,2,3,4,5}')             as cac_ngay_lam,
            coalesce(bc.so_cong, 0)::float8                       as so_cong,
            coalesce(nlv.lich_nghi_ma, 'vn')                     as lich_nghi_ma,
            kh.t7_nua_cong                                        as t7_nua_cong_khoi,
            nv.cong_chuan_thang::float8                           as cong_chuan_rieng,
            kh.cong_chuan_thang::float8                           as cong_chuan_khoi
       from nhan_vien nv
       left join ca_lam cl on cl.id = nv.ca_lam_id
       left join noi_lam_viec nlv on nlv.id = nv.noi_lam_viec_id
       left join khoi kh on kh.id = nv.khoi_id
       left join lateral (
         select luong_co_ban, phu_cap from quyet_dinh_luong_cny
          where nhan_vien_id = nv.id and hieu_luc_tu <= $2
          order by hieu_luc_tu desc limit 1
       ) ql on true
       left join lateral (
         select coalesce(sum(so_cong), 0) as so_cong
           from bang_cong_ngay
          where nhan_vien_id = nv.id and ngay >= $1 and ngay <= $2
       ) bc on true
      where nv.che_do_luong = 'tq'
        and (
          nv.dang_hoat_dong = true
          -- Da nghi viec nhung ngay nghi nam TRONG ky: thang cuoi van phai tinh luong.
          or (nv.ngay_nghi_viec is not null
              and nv.ngay_nghi_viec >= $1 and nv.ngay_nghi_viec <= $2)
          -- Hoac van con cong trong ky (phong ho nguoi bi cho nghi NHAM ma van di lam).
          or exists (
            select 1 from bang_cong_ngay bc2
             where bc2.nhan_vien_id = nv.id and bc2.ngay >= $1 and bc2.ngay <= $2
               and bc2.so_cong > 0
          )
        )
      order by nv.ma_nv`,
    [tu, den],
  );

  await trong_giao_dich(async (khach) => {
    // Don phieu CU cua nguoi khong con thuoc nhom luong CNY (chuyen sang che do khac, hoac da
    // nghi TRUOC ky va khong con cong nao trong ky) — giong cau DELETE cua tinh_ky_luong VND,
    // de bang CNY khong giu phieu "ma" cua nguoi da roi khoi nhom. Nguoi nghi GIUA ky hoac con
    // cong trong ky thi GIU NGUYEN phieu (thang cuoi van duoc tra).
    await khach.query(
      `delete from phieu_luong_cny
        where ky_luong_id = $1
          and nhan_vien_id not in (
            select nv.id from nhan_vien nv
             where nv.che_do_luong = 'tq'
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
      // He so thu Bay CUA NGUOI NAY: khoi ghi de (ngoai le da duyet) de len tham so chung.
      // Cong chuan co dinh: NGUOI > KHOI > tham so chung > dem theo lich (YC HR 07/10/2026).
      const he_so_t7_cua = (nv.t7_nua_cong_khoi ?? ts.cs.t7_nua_cong) ? HE_SO_T7_NUA_CONG : 1;
      const chuan = cong_chuan_ap_dung(
        nv.cong_chuan_rieng, nv.cong_chuan_khoi, ts.cs.cong_chuan_thang,
        ngay_cong_chuan(tu, den, nv.cac_ngay_lam, le_cua(nv.lich_nghi_ma), he_so_t7_cua),
      );

      // Giu lai dieu chinh tay cua nguoi dung.
      const cu = await khach.query<{
        id: string; thuong: string; phu_cap_khac: string; tru_khac: string;
      }>(
        `select id, thuong, phu_cap_khac, tru_khac
           from phieu_luong_cny where ky_luong_id = $1 and nhan_vien_id = $2`,
        [ky_luong_id, nv.nhan_vien_id],
      );
      const phieu_cu = cu.rows[0];
      const thuong = Number(phieu_cu?.thuong ?? 0);
      const phu_cap_khac = Number(phieu_cu?.phu_cap_khac ?? 0);
      const tru_khac = Number(phieu_cu?.tru_khac ?? 0);

      const luong_theo_cong = chuan <= 0
        ? 0
        : cny((nv.luong_co_ban + nv.phu_cap) * (nv.so_cong / chuan));
      const tong_thu_nhap = cny(luong_theo_cong + thuong + phu_cap_khac);
      const thuc_linh = cny(tong_thu_nhap - tru_khac);

      await khach.query(
        `insert into phieu_luong_cny
           (ky_luong_id, nhan_vien_id, luong_co_ban, phu_cap, so_ngay_cong_chuan,
            so_ngay_cong_thuc, luong_theo_cong, thuong, phu_cap_khac, tru_khac,
            tong_thu_nhap, thuc_linh, tinh_luc)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
         on conflict (ky_luong_id, nhan_vien_id) do update set
           luong_co_ban = excluded.luong_co_ban, phu_cap = excluded.phu_cap,
           so_ngay_cong_chuan = excluded.so_ngay_cong_chuan,
           so_ngay_cong_thuc = excluded.so_ngay_cong_thuc,
           luong_theo_cong = excluded.luong_theo_cong,
           tong_thu_nhap = excluded.tong_thu_nhap, thuc_linh = excluded.thuc_linh,
           tinh_luc = now()`,
        [
          ky_luong_id, nv.nhan_vien_id, nv.luong_co_ban, nv.phu_cap, chuan,
          nv.so_cong, luong_theo_cong, thuong, phu_cap_khac, tru_khac,
          tong_thu_nhap, thuc_linh,
        ],
      );
    }
  });

  return tom_tat_cny(ds);
}
