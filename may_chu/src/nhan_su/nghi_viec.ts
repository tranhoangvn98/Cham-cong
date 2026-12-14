// Nghiep vu cho nghi viec — dung chung cho ca nut thu cong (route /nghi-viec) lan lich
// chay dem (quyet dinh nghi viec den ngay hieu luc).
//
// Tat ca trong MOT transaction cua nguoi goi: khoa nhan vien, vo hieu hoa tai khoan, thu
// hoi moi token lam moi, ghi su kien bao cong phan quyen + bao Microsoft ra hop thu di.
// Tach cac buoc ra la de lai mot nguoi da nghi o he thong nay nhung van dang nhap duoc
// vao phan he khac trong cum — dung loai lo khong ai phat hien cho den khi qua muon.
import type { PoolClient } from 'pg';
import { OFFSET_MAY_MS } from '../cau_hinh.ts';
import { ghi_su_kien } from '../su_kien/hop_thu_di.ts';

export interface KetQuaNghiViec {
  ma_nv: string;
  /** Upn Microsoft se bi chan dang nhap. null = nguoi nay khong co tai khoan Microsoft. */
  upn: string | null;
}

/**
 * Cho mot nhan vien nghi viec. Giu lai lich su cham cong, chi tat hoat dong.
 *
 * PHAI goi TRONG mot transaction (xem `trong_giao_dich` trong csdl/ket_noi.ts). Tra null
 * neu khong tim thay nhan vien.
 */
export async function cho_nghi_viec(
  khach: PoolClient,
  nhan_vien_id: string,
  ngay_nghi: string | null,
): Promise<KetQuaNghiViec | null> {
  const dong = (
    await khach.query<{
      ma_nv: string; ma_erp: string | null; email: string | null; ngay_nghi_viec: string;
    }>(
      `update nhan_vien
          set dang_hoat_dong = false,
              ngay_nghi_viec = coalesce($2::date, current_date),
              cap_nhat_luc = now()
        where id = $1
        returning ma_nv, ma_erp, email, ngay_nghi_viec::text`,
      [nhan_vien_id, ngay_nghi],
    )
  ).rows[0];
  if (dong === undefined) return null;

  // Vo hieu hoa luon tai khoan dang nhap cua nguoi do.
  await khach.query('update nguoi_dung set dang_hoat_dong = false where nhan_vien_id = $1',
    [nhan_vien_id]);
  await khach.query(
    `update token_lam_moi set thu_hoi_luc = now()
      where thu_hoi_luc is null
        and nguoi_dung_id in (select id from nguoi_dung where nhan_vien_id = $1)`,
    [nhan_vien_id],
  );

  // Tat mau viec dinh ky JD — khong sinh viec moi cho nguoi da roi khoi cong ty.
  await khach.query(
    'update cong_viec_mau_dinh_ky set dang_bat = false where nhan_vien_id = $1 and dang_bat = true',
    [nhan_vien_id],
  );

  // Don phong ban kiem nhiem — nguoi da roi khoi cong ty khong nhan thong bao phong ban nao.
  await khach.query('delete from phong_ban_kiem_nhiem where nhan_vien_id = $1', [nhan_vien_id]);

  // Dong 'vang' cua nhung ngay SAU ngay lam viec cuoi: khong con la nguoi cua cong ty thi
  // khong the "vang". Lich chay dem chi tinh lai nguoi dang hoat dong, nen neu khong don o day
  // thi cac dong nay nam lai vinh vien va van hien trong bang cong thang.
  //
  // Chi xoa trang thai 'vang' cua ngay CHUA CHOT: dong da chot thuoc so da len luong. Nguoi bi
  // danh dau nghi NHAM van con dong 'co_mat' (do chinh ho quet ra) — do la bang chung de tra
  // luong, khong duoc dung toi.
  await khach.query(
    `delete from bang_cong_ngay
      where nhan_vien_id = $1 and ngay > $2::date and trang_thai = 'vang' and da_chot = false`,
    [nhan_vien_id, dong.ngay_nghi_viec],
  );

  // Bao cong phan quyen: ben do doi `nhan_su.trang_thai`, vo hieu hoa tai khoan cong VA
  // thu hoi moi phien dang song. Buoc cuoi la buoc quan trong nhat — `vo_hieu_hoa` chan
  // duoc dang nhap lai nhung khong chan duoc tab dang mo.
  await ghi_su_kien('nhan_su.nghi_viec', { ma_nv: dong.ma_nv }, khach);

  // ERP1 (ERP moi): nhan su kien de tu vo hieu hoa tai khoan ben do. Gui ca ma_erp va
  // email de ERP1 tu chon truong no quan ly; ngay_nghi_viec + luc de ERP1 ghi nhat ky.
  // `luc` theo mui gio cua may cham cong (gio dia phuong cua cong ty), khong theo may chu.
  await ghi_su_kien('erp1.nhan_su.nghi_viec', {
    ma_nv: dong.ma_nv,
    ma_erp: dong.ma_erp,
    email: dong.email,
    ngay_nghi_viec: dong.ngay_nghi_viec,
    luc: new Date(Date.now() + OFFSET_MAY_MS).toISOString(),
  }, khach);

  // Microsoft: chan dang nhap + rut giay phep. Chon UPN theo thu tu: email_microsoft cua
  // tai khoan -> email cua ho so (truong hop cu chi ghi o nhan_vien.email). Khong co dia chi
  // nao hop le thi bo qua — khong ghi su kien khong bao gio gui duoc (chi day bang hop thu vo ich).
  const tai_khoan = (
    await khach.query<{ email_microsoft: string | null }>(
      `select email_microsoft from nguoi_dung
        where nhan_vien_id = $1 and email_microsoft is not null and trim(email_microsoft) <> ''
        order by email_microsoft
        limit 1`,
      [nhan_vien_id],
    )
  ).rows[0];
  const upnHopLe = [tai_khoan?.email_microsoft, dong.email]
    .map((x) => (x ?? '').trim())
    .find((x) => x.includes('@'));
  const upn = upnHopLe ?? null;
  if (upn !== null) {
    await ghi_su_kien('ms365.nghi_viec', { ma_nv: dong.ma_nv, upn }, khach);
  }

  return { ma_nv: dong.ma_nv, upn };
}
