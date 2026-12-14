// Doc du lieu tu CSDL -> goi quy tac tinh cong -> ghi bang_cong_ngay + su kien ERP.
import { truy_van, truy_van_mot, trong_giao_dich } from '../csdl/ket_noi.ts';
import { ghi_su_kien } from '../su_kien/hop_thu_di.ts';
import { cong_ngay, danh_sach_ngay, ngay_dia_phuong, thu_trong_tuan } from '../tien_ich/thoi_gian.ts';
import {
  ca_cua_ngay,
  khoang_lay_quet,
  tinh_cong_ngay,
  buoi_lam_bu_da_lam,
  giu_ot_ngay_mien_cham_cong,
  ngay_ngoai_thoi_gian_lam_viec,
  type CaLam,
  type CaTheoThu,
  type KetQuaTinhCong,
  type KhoangLamThem,
} from './quy_tac_tinh_cong.ts';
import { chieu_quet, type ChieuMay } from './chieu_quet.ts';
import { lay_ngoai_le } from './so_ngoai_le.ts';
import {
  loc_bam_dup,
  suy_luan_ra_vao,
  type KetQuaRaVao,
  type LanQuetCoChieu,
} from './ra_vao.ts';

/** Thu Bay theo quy uoc `thu_trong_tuan`: 0=CN ... 6=T7. */
const THU_BAY = 6;
/** Cong toi da cua mot thu Bay thuong (nua ngay lam = nua cong). Trung HE_SO_T7_NUA_CONG ben luong. */
const HE_SO_T7 = 0.5;

interface DongNhanVien {
  id: string;
  ma_nv: string;
  ma_erp: string | null;
  ca_lam_id: string | null;
  /** Lich nghi le theo noi lam viec (mac dinh 'vn'). */
  lich_nghi_ma: string;
  /** Ghi de T7 theo khoi: true = nua cong, false = du cong, null = theo tham so chung. */
  t7_nua_cong_khoi: boolean | null;
  /**
   * Mien cham cong: nguoi khong quet may (khoi VP Lang Son, tai khoan he thong...). Bat theo
   * KHOI hoac theo TUNG NGUOI — khong co mat thi khong phai VANG.
   */
  mien_cham_cong: boolean;
  /** Ngay vao lam / ngay nghi viec ('YYYY-MM-DD') — chan tinh cong ngoai khoang lam viec. */
  ngay_vao: string | null;
  ngay_nghi_viec: string | null;
}

async function nap_ca(ca_lam_id: string | null): Promise<CaLam | null> {
  if (ca_lam_id === null) return null;
  const ca = await truy_van_mot<CaLam>(
    `select gio_vao, gio_ra, nghi_tu, nghi_den,
            dung_sai_muon_phut, dung_sai_som_phut, nguong_ot_phut,
            qua_dem, phut_du_cong, cac_ngay_lam
       from ca_lam where id = $1`,
    [ca_lam_id],
  );
  if (ca === null) return null;
  // Khung gio rieng theo thu (vd sang thu Bay). Khong co dong nao = ca dung mot khung
  // gio cho moi ngay lam, y het hanh vi truoc khi co bang nay.
  ca.theo_thu = await truy_van<CaTheoThu>(
    `select thu, gio_vao, gio_ra, nghi_tu, nghi_den, phut_du_cong
       from ca_lam_theo_thu where ca_lam_id = $1 order by thu`,
    [ca_lam_id],
  );
  return ca;
}

/**
 * Tinh lai bang cong cua mot nhan vien trong mot ngay.
 * Bo qua neu ngay do da chot (khoa so luong) — tru khi `bo_qua_chot` = true.
 * Tra ve ket qua da ghi, hoac null neu khong tinh (nhan vien khong ton tai / da chot).
 */
export async function tinh_lai_ngay(
  nhan_vien_id: string,
  ngay: string,
  bo_qua_chot = false,
): Promise<KetQuaTinhCong | null> {
  const nv = await truy_van_mot<DongNhanVien>(
    `select nv.id, nv.ma_nv, nv.ma_erp, nv.ca_lam_id,
            coalesce(nlv.lich_nghi_ma, 'vn') as lich_nghi_ma,
            kh.t7_nua_cong as t7_nua_cong_khoi,
            (nv.mien_cham_cong or coalesce(kh.mien_cham_cong, false)) as mien_cham_cong,
            to_char(nv.ngay_vao, 'YYYY-MM-DD') as ngay_vao,
            to_char(nv.ngay_nghi_viec, 'YYYY-MM-DD') as ngay_nghi_viec
       from nhan_vien nv
       left join noi_lam_viec nlv on nlv.id = nv.noi_lam_viec_id
       left join khoi kh on kh.id = nv.khoi_id
      where nv.id = $1`,
    [nhan_vien_id],
  );
  if (nv === null) return null;

  // Ngay nam NGOAI khoang lam viec cua nhan vien (truoc ngay vao / sau ngay nghi viec):
  // khong duoc co o cong. Xoa o cu neu du lieu truoc day sinh nham — nhu loi "nhan vien vao
  // sau ngay nghi le van duoc tinh cong 2 ngay le" (Loi 4, BC so 02).
  if (ngay_ngoai_thoi_gian_lam_viec(ngay, nv.ngay_vao, nv.ngay_nghi_viec)) {
    await trong_giao_dich(async (khach) => {
      await khach.query(
        'delete from bang_cong_ngay where nhan_vien_id = $1 and ngay = $2',
        [nhan_vien_id, ngay],
      );
    });
    return null;
  }

  // NGAY TUONG LAI: chua the ket luan VANG (nguoi di lam chua quet thi chua phai vang). Mot lan
  // tinh lai theo khoang cu sinh dong 'vang' cho ca thang chua toi. Nhung ngay le / nghi phep
  // cua ngay tuong lai VAN ghi binh thuong — duyet don nghi phep som thi bang cong phai thay.
  const ngay_tuong_lai = ngay > ngay_dia_phuong(new Date());

  // --- LAM BU (YC-03): ngay nay la NGAY NGUON duoc nghi? Cong cua no = 0 — da PHAN BO ve cac
  // BUOI lam bu tren cac ngay_bu (vd 31/8 phan ve chieu T7 22/8 + 29/8). Khong tu cong o day,
  // khong con nam trong tu so. (Cong duoc kiem tren chinh cac ngay_bu — xem khoi kq ben duoi.)
  // Chi ap lam bu cho nhan vien theo LICH VN (nghi le 31/8 la sap xep phia VN). Nguoi theo lich
  // khac (vd Kho TQ — 31/8 khong phai le, van di lam) KHONG bi zero cong ngay nguon.
  const lam_bu = nv.lich_nghi_ma === 'vn'
    ? await truy_van_mot<{ id: string }>('select id from ngay_lam_bu where ngay_nghi = $1', [ngay])
    : null;
  const la_ngay_bu = nv.lich_nghi_ma === 'vn'
    && (await truy_van_mot<{ co: boolean }>(
      'select exists(select 1 from buoi_lam_bu where ngay = $1) as co', [ngay]))?.co === true;

  // Cau hinh lam bu la quyet dinh LICH toan cong ty. Khi tinh lai CUONG BUC (bo_qua_chot — chi
  // endpoint "Tinh lai lam bu" truyen), cho ghi de CA ngay dang khoa / sua-tay — NHUNG chi dung
  // cac ngay lam bu cua nguoi theo lich VN (nguon nghi bu + cac ngay_bu T7). Ngay thuong va
  // nguoi theo lich khac (vd Kho TQ) VAN giu khoa: khong bi tinh lai lam mat du lieu tay. Nho vay
  // ap lam bu bang LOGIC, khong con phai mo khoa bang_cong_ngay bang tay.
  const cho_ghi_de = bo_qua_chot && (lam_bu !== null || la_ngay_bu);

  if (!cho_ghi_de) {
    const da_chot = await truy_van_mot<{ da_chot: boolean }>(
      'select da_chot from bang_cong_ngay where nhan_vien_id = $1 and ngay = $2',
      [nhan_vien_id, ngay],
    );
    if (da_chot?.da_chot === true) return null;
  }

  if (lam_bu !== null) {
    const kq_lb: KetQuaTinhCong = {
      trang_thai: 'lam_bu', gio_vao: null, gio_ra: null,
      phut_lam: 0, phut_muon: 0, phut_ve_som: 0, phut_ot: 0,
      so_cong: 0, co_dieu_chinh: false,
      ghi_chu: 'Ngày nghỉ bù — công đã phân bổ về các buổi làm bù (thứ Bảy)',
    };
    await trong_giao_dich(async (khach) => {
      await khach.query(
        `insert into bang_cong_ngay
           (nhan_vien_id, ngay, ca_lam_id, trang_thai, gio_vao, gio_ra,
            phut_lam, phut_muon, phut_ve_som, phut_ot, so_cong, co_dieu_chinh, ghi_chu, tinh_luc)
         values ($1,$2,$3,'lam_bu',null,null,0,0,0,0,$4,false,$5, now())
         on conflict (nhan_vien_id, ngay) do update set
           ca_lam_id = excluded.ca_lam_id, trang_thai = 'lam_bu',
           gio_vao = null, gio_ra = null, phut_lam = 0, phut_muon = 0, phut_ve_som = 0,
           phut_ot = 0, so_cong = excluded.so_cong, co_dieu_chinh = false,
           ghi_chu = excluded.ghi_chu, tinh_luc = now()
         where bang_cong_ngay.da_chot = false or $6`,
        [nhan_vien_id, ngay, nv.ca_lam_id, kq_lb.so_cong, kq_lb.ghi_chu, cho_ghi_de],
      );
      await ghi_su_kien('bang_cong.da_chot', {
        nhan_vien_id, ma_nv: nv.ma_nv, ma_erp: nv.ma_erp, ngay,
        trang_thai: 'lam_bu', phut_lam: 0, phut_muon: 0, phut_ve_som: 0, phut_ot: 0,
        so_cong: kq_lb.so_cong,
      }, khach);
    });
    return kq_lb;
  }

  const ca = await nap_ca(nv.ca_lam_id);
  const khoang = khoang_lay_quet(ngay, ca);

  // Chi tinh cac lan quet DUOC TIN: may quet (tu_dong) hoac nhan su da duyet.
  // Lan quet bang dien thoai dang 'cho_duyet' khong duoc tinh cong.
  // Lay them serial + trang_thai (Status) + chieu cua may de suy luan ra/vao van phong.
  const quet = await truy_van<{
    thoi_diem: Date;
    thiet_bi_serial: string | null;
    trang_thai: number | null;
    chieu_may: ChieuMay | null;
  }>(
    `select lq.thoi_diem, lq.thiet_bi_serial, lq.trang_thai, tb.chieu as chieu_may
       from lan_quet lq
       left join thiet_bi tb on tb.serial = lq.thiet_bi_serial
      where lq.nhan_vien_id = $1
        and lq.thoi_diem >= $2 and lq.thoi_diem < $3
        and lq.trang_thai_duyet in ('tu_dong','da_duyet')
      order by lq.thoi_diem`,
    [nhan_vien_id, khoang.tu, khoang.den],
  );

  const nghi_phep = await truy_van_mot<{ loai: string; nua_ngay: boolean }>(
    `select loai, nua_ngay
       from don_nghi_phep
      where nhan_vien_id = $1 and trang_thai = 'da_duyet'
        and tu_ngay <= $2 and den_ngay >= $2
      order by tao_luc desc limit 1`,
    [nhan_vien_id, ngay],
  );

  // Ngay le theo LICH cua noi lam viec: lam o VN dung lich VN, lam o TQ dung lich TQ.
  const ngay_le = await truy_van_mot<{ huong_luong: boolean }>(
    'select huong_luong from ngay_le where ngay = $1 and lich_ma = $2',
    [ngay, nv.lich_nghi_ma],
  );

  // Don di cong tac DA DUYET trum ngay nay. Khong co thi ngay do tinh nhu binh thuong.
  const cong_tac = await truy_van_mot<{ noi_den: string | null }>(
    `select noi_den
       from don_tu
      where nhan_vien_id = $1 and loai = 'cong_tac' and trang_thai = 'da_duyet'
        and tu_ngay <= $2 and coalesce(den_ngay, tu_ngay) >= $2
      order by tao_luc desc limit 1`,
    [nhan_vien_id, ngay],
  );

  // Don lam Remote DA DUYET trum ngay nay: ngay lam tu xa duoc mot cong tron, khong phai vang.
  const lam_remote = await truy_van_mot<{ id: string }>(
    `select id
       from don_tu
      where nhan_vien_id = $1 and loai = 'lam_remote' and trang_thai = 'da_duyet'
        and tu_ngay <= $2 and coalesce(den_ngay, tu_ngay) >= $2
      order by tao_luc desc limit 1`,
    [nhan_vien_id, ngay],
  );

  // Don xin ve som DA DUYET dung ngay nay: mien luat "ve som qua 30 phut mat nua ngay cong".
  const ve_som = await truy_van_mot<{ id: string }>(
    `select id
       from don_tu
      where nhan_vien_id = $1 and loai = 've_som' and trang_thai = 'da_duyet'
        and tu_ngay = $2
      order by tao_luc desc limit 1`,
    [nhan_vien_id, ngay],
  );

  // Don LAM THEM DA DUYET trum ngay nay. Khong co don thi OT = 0 du o lai bao lau.
  //
  // MOI (17/09/2026): don OT duyet hai cap moi duoc DANG KY; chi khi KET QUA OT (anh chup
  // minh chung) duoc tbks/admin duyet thi phut OT moi duoc tinh. `exists` duoi day la moc
  // chot do — mot don da_duyet ma chua nop ket qua, hoac ket qua chua duyet, thi OT = 0.
  //
  // `to_char(...,'HH24:MI')` chu khong de kieu `time` tra ve nguyen: `quy_tac_tinh_cong` la
  // ham thuan va nhan chuoi 'HH:MM' o moi cho khac (gio ca, gio nghi, gio giai trinh). Tra ve
  // mot kieu khac chi cho rieng cho nay la mot cho de lech.
  const lam_them = await truy_van<KhoangLamThem>(
    `select to_char(d.gio_bat_dau, 'HH24:MI')  as gio_bat_dau,
            to_char(d.gio_ket_thuc, 'HH24:MI') as gio_ket_thuc
       from don_tu d
      where d.nhan_vien_id = $1 and d.loai = 'lam_them' and d.trang_thai = 'da_duyet'
        and d.tu_ngay <= $2 and coalesce(d.den_ngay, d.tu_ngay) >= $2
        and d.gio_bat_dau is not null and d.gio_ket_thuc is not null
        and exists (
          select 1 from ket_qua_ot k
           where k.don_tu_id = d.id and k.trang_thai = 'da_duyet'
        )
      order by d.gio_bat_dau`,
    [nhan_vien_id, ngay],
  );

  const giai_trinh = await truy_van_mot<{
    gio_vao_de_xuat: string | null;
    gio_ra_de_xuat: string | null;
  }>(
    `select gio_vao_de_xuat, gio_ra_de_xuat
       from don_giai_trinh
      where nhan_vien_id = $1 and ngay = $2 and trang_thai = 'da_duyet'
      limit 1`,
    [nhan_vien_id, ngay],
  );

  // So ngoai le trum ngay nay ap dung cho nguoi nay (neu co).
  const ngoai_le = await lay_ngoai_le(nhan_vien_id, ngay);

  const kq = tinh_cong_ngay({
    ngay,
    lich_nghi_ma: nv.lich_nghi_ma,
    ca,
    quet: quet.map((q) => q.thoi_diem),
    nghi_phep,
    ngay_le,
    giai_trinh,
    cong_tac,
    lam_remote: lam_remote !== null,
    ve_som: ve_som !== null,
    lam_them,
    ngoai_le,
  });

  // --- MIEN CHAM CONG + NGAY TUONG LAI: khong ket luan VANG.
  //
  // Khoi VP Lang Son / tai khoan he thong khong quet may, nen moi ngay deu bi ket luan 'vang':
  // 27 ngay vang mot thang, mot phieu vi pham mot thang, mot ho so ky luat mot thang — tat ca
  // deu la rac sinh tu mot gia dinh sai. Ngay TUONG LAI cung vay: chua het ngay thi chua the
  // noi ai vang, ma mot lan tinh lai theo khoang cu sinh ca thang day vang.
  //
  // Chi bo dong VANG; giu ngay le / nghi tuan / nghi phep vi do la su that cua lich va ngay le
  // dang duoc tra luong.
  //
  // NGOAI LE (loi OT khong vao luong, 02/11/2026): nguoi MIEN CHAM CONG van co the co OT da
  // duyet (don + ket qua OT duoc TBKS/Admin duyet, kem anh minh chung). Ket qua OT da duyet CHINH
  // LA bang chung lam viec, khong duoc xoa — truoc day dong 'vang' bi xoa nen `phut_ot` bien mat
  // va OT khong bao gio vao bang luong cua khoi VP Lang Son. Nay: co OT thi GIU dong, chuyen
  // trang thai sang 'co_mat' voi 0 cong (khong ket luan cong vi khong quet may) — so_cong = 0
  // nen khong doi tien luong; `phut_ot` di tiep vao phieu luong; khong bi dem la VANG nen khong
  // sinh vi pham / ky luat oan.
  if (kq.trang_thai === 'vang' && (nv.mien_cham_cong || ngay_tuong_lai)) {
    if (giu_ot_ngay_mien_cham_cong(nv.mien_cham_cong, kq.phut_ot)) {
      kq.trang_thai = 'co_mat';
      kq.phut_lam = kq.phut_ot;
      const them = 'Chi ghi nhan OT da duyet (nguoi mien cham cong, khong quet may)';
      kq.ghi_chu = kq.ghi_chu === null || kq.ghi_chu === '' ? them : `${kq.ghi_chu}; ${them}`;
    } else {
      await trong_giao_dich(async (khach) => {
        await khach.query(
          `delete from bang_cong_ngay
            where nhan_vien_id = $1 and ngay = $2 and da_chot = false`,
          [nhan_vien_id, ngay],
        );
      });
      return null;
    }
  }

  // --- LAM BU (YC-03): ngay nay la NGAY BU (thu Bay duoc chi dinh bu cho mot ngay nguon)?
  // Cong THEM 0,5 moi buoi lam bu DA LAM tren chinh ngay nay:
  //   - co mat dung buoi (sang: vao truoc 12h; chieu: ra tu 13h tro di) hoac ca ngay -> 0,5
  //   - nghi phep CO luong da duyet trum buoi -> 0,5 (mien lam bu)
  //   - nghi khong luong / vang -> 0
  // Chan tran 1,0 (nua ngay T7 + buoi bu). Nguon (ngay_nghi) da = 0 o tren.
  const buoi_bu = nv.lich_nghi_ma === 'vn'
    ? await truy_van<{ buoi: string }>('select buoi from buoi_lam_bu where ngay = $1', [ngay])
    : [];
  if (buoi_bu.length > 0) {
    const gio_hcm = (d: Date | null): number | null =>
      d === null ? null : new Date(d.getTime() + 7 * 3_600_000).getUTCHours();
    const gv = gio_hcm(kq.gio_vao);
    const gr = gio_hcm(kq.gio_ra);
    let them = 0;
    for (const b of buoi_bu) {
      if (buoi_lam_bu_da_lam(b.buoi as 'sang' | 'chieu', kq.trang_thai, gv, gr, kq.so_cong)) {
        them += 0.5;
      }
    }
    if (them > 0) {
      kq.so_cong = Math.min(1, kq.so_cong + them);
      kq.ghi_chu = kq.ghi_chu === null || kq.ghi_chu === ''
        ? `+${them} công làm bù`
        : `${kq.ghi_chu}; +${them} công làm bù`;
    }
  }

  // T7 = NUA NGAY CONG: mot thu Bay thuong (KHONG lam bu) toi da huong he_so_t7 = 0,5 cong.
  // Truoc day bang_cong luu cong THO theo ca (ca "Hanh chinh" khai T7 08:00-12:00 nguong 210 ->
  // lam ca sang T7 ra 1,0), khien chi tiet cong hien 1,0 — le voi bang luong (da cap 0,5) va cong
  // chuan (dem T7 = 0,5). Cap o day de MOT con so `so_cong` dung nghia "cong da huong" o moi noi
  // (chi tiet cong, KPI, xuat, luong). NGAY BU (buoi_bu > 0) da +0,5 de dat 1,0 nen KHONG cap.
  if (buoi_bu.length === 0 && thu_trong_tuan(ngay) === THU_BAY && kq.so_cong > HE_SO_T7) {
    // T7 nua cong theo KHOI cua nguoi nay (ngoai le kho_hn du cong DA DUYET); null = theo
    // tham so chung toan cong ty.
    const t7_nua_cong = nv.t7_nua_cong_khoi ?? (await truy_van_mot<{ v: boolean }>(
      `select coalesce(t7_nua_cong, true) as v from tham_so_luong
        where hieu_luc_tu <= $1 order by hieu_luc_tu desc limit 1`,
      [ngay],
    ))?.v ?? true;
    if (t7_nua_cong) kq.so_cong = HE_SO_T7;
  }

  await trong_giao_dich(async (khach) => {
    await khach.query(
      `insert into bang_cong_ngay
         (nhan_vien_id, ngay, ca_lam_id, trang_thai, gio_vao, gio_ra,
          phut_lam, phut_muon, phut_ve_som, phut_ot, so_cong, co_dieu_chinh, ghi_chu, tinh_luc)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now())
       on conflict (nhan_vien_id, ngay) do update set
         ca_lam_id     = excluded.ca_lam_id,
         trang_thai    = excluded.trang_thai,
         gio_vao       = excluded.gio_vao,
         gio_ra        = excluded.gio_ra,
         phut_lam      = excluded.phut_lam,
         phut_muon     = excluded.phut_muon,
         phut_ve_som   = excluded.phut_ve_som,
         phut_ot       = excluded.phut_ot,
         so_cong       = excluded.so_cong,
         co_dieu_chinh = excluded.co_dieu_chinh,
         ghi_chu       = excluded.ghi_chu,
         tinh_luc      = now()
       where bang_cong_ngay.da_chot = false or $14`,
      [
        nhan_vien_id, ngay, nv.ca_lam_id, kq.trang_thai, kq.gio_vao, kq.gio_ra,
        kq.phut_lam, kq.phut_muon, kq.phut_ve_som, kq.phut_ot, kq.so_cong,
        kq.co_dieu_chinh, kq.ghi_chu, cho_ghi_de,
      ],
    );

    await ghi_su_kien('bang_cong.da_chot', {
      nhan_vien_id,
      ma_nv: nv.ma_nv,
      ma_erp: nv.ma_erp,
      ngay,
      trang_thai: kq.trang_thai,
      phut_lam: kq.phut_lam,
      phut_muon: kq.phut_muon,
      phut_ve_som: kq.phut_ve_som,
      phut_ot: kq.phut_ot,
      so_cong: kq.so_cong,
    }, khach);
  });

  // Suy luan ra/vao van phong (Phuong an A: chi DO, KHONG tru cong). Tach khoi giao dich tinh
  // cong o tren — mot loi o day khong duoc lam hong bang_cong_ngay da ghi.
  try {
    const ca_ngay = ca_cua_ngay(ca, ngay);
    const lan_quet: LanQuetCoChieu[] = quet.map((q) => ({
      thoi_diem: q.thoi_diem,
      // May chua khai chieu (hoac lan quet khong gan may) -> 'hai_chieu', doc theo Status.
      // chi_co_status_0 = false: hai cua that da khai 'vao'/'ra' nen Status bi bo qua o do; may
      // 'hai_chieu' con lai (Cua chinh) chi vai lan quet, khong dang ke.
      chieu: chieu_quet(q.chieu_may ?? 'hai_chieu', q.trang_thai ?? 0, false),
      thiet_bi: q.thiet_bi_serial,
    }));
    const rv = suy_luan_ra_vao(loc_bam_dup(lan_quet), ngay, ca_ngay);
    await ghi_ra_vao(nhan_vien_id, ngay, rv);
  } catch (loi) {
    console.error(
      `[ra_vao] loi nhan vien ${nhan_vien_id} ngay ${ngay}:`, (loi as Error).message,
    );
  }

  return kq;
}

/**
 * Ghi ket qua suy luan ra/vao cua mot ngay-nguoi: upsert `ra_vao_ngay` va thay toan bo canh bao
 * cua ngay do trong `canh_bao_ra_vao`. Xoa truoc khi chen nen chay lai khong tich luy rac.
 */
async function ghi_ra_vao(
  nhan_vien_id: string, ngay: string, rv: KetQuaRaVao,
): Promise<void> {
  await trong_giao_dich(async (khach) => {
    await khach.query(
      `insert into ra_vao_ngay
         (nhan_vien_id, ngay, gio_den, gio_ra_ve, phut_ra_ngoai, so_phien_ra_ngoai,
          con_trong_van_phong, suy_doan, tinh_luc)
       values ($1,$2,$3,$4,$5,$6,$7,$8, now())
       on conflict (nhan_vien_id, ngay) do update set
         gio_den             = excluded.gio_den,
         gio_ra_ve           = excluded.gio_ra_ve,
         phut_ra_ngoai       = excluded.phut_ra_ngoai,
         so_phien_ra_ngoai   = excluded.so_phien_ra_ngoai,
         con_trong_van_phong = excluded.con_trong_van_phong,
         suy_doan            = excluded.suy_doan,
         tinh_luc            = now()`,
      [
        nhan_vien_id, ngay, rv.gio_den, rv.gio_ra_ve, rv.phut_ra_ngoai,
        rv.phien_ra_ngoai.length, rv.con_trong_van_phong, rv.suy_doan,
      ],
    );

    await khach.query(
      'delete from canh_bao_ra_vao where nhan_vien_id = $1 and ngay = $2',
      [nhan_vien_id, ngay],
    );
    for (const l of rv.loi) {
      await khach.query(
        `insert into canh_bao_ra_vao (nhan_vien_id, ngay, ma_loi, thoi_diem, mo_ta)
         values ($1,$2,$3,$4,$5)`,
        [nhan_vien_id, ngay, l.ma, l.thoi_diem, l.mo_ta],
      );
    }
  });
}

/** Tinh lai nhieu (nhan vien, ngay). Chay tuan tu de khong lam nghen pool ket noi. */
export async function tinh_lai_nhieu(
  cap: Iterable<{ nhan_vien_id: string; ngay: string }>,
  bo_qua_chot = false,
): Promise<number> {
  let so = 0;
  for (const c of cap) {
    try {
      const kq = await tinh_lai_ngay(c.nhan_vien_id, c.ngay, bo_qua_chot);
      if (kq !== null) so++;
    } catch (loi) {
      // Mot nhan vien loi khong duoc lam dung ca lo.
      console.error(
        `[tinh_cong] loi nhan vien ${c.nhan_vien_id} ngay ${c.ngay}:`,
        (loi as Error).message,
      );
    }
  }
  return so;
}

/**
 * Tinh lai toan bo nhan vien dang hoat dong trong khoang ngay.
 * Dung khi nhan su doi ca / them ngay le / duyet don hang loat.
 *
 * KHONG lay nguoi da nghi viec: mot nguoi bi danh dau nghi NHAM van con quet may va con dong
 * cong trong ky — dong do la bang chung de tra luong, va `tinh_lai_ngay` se xoa no vi nam sau
 * `ngay_nghi_viec`. Dong 'vang' mo coi cua nguoi da nghi duoc don ngay tai `cho_nghi_viec`.
 */
export async function tinh_lai_khoang(
  tu: string,
  den: string,
  nhan_vien_id?: string,
  bo_qua_chot = false,
): Promise<number> {
  const ds_ngay = danh_sach_ngay(tu, den);
  const nv = nhan_vien_id !== undefined
    ? await truy_van<{ id: string }>('select id from nhan_vien where id = $1', [nhan_vien_id])
    : await truy_van<{ id: string }>('select id from nhan_vien where dang_hoat_dong = true');

  const cap: { nhan_vien_id: string; ngay: string }[] = [];
  for (const n of nv) for (const ng of ds_ngay) cap.push({ nhan_vien_id: n.id, ngay: ng });
  return tinh_lai_nhieu(cap, bo_qua_chot);
}

/**
 * Tinh lai ngay hom qua cho toan bo nhan vien — dung cho lich chay dem.
 * Can thiet vi nhung nguoi VANG khong he co lan quet nao nen khong co gi kich hoat
 * tinh cong; neu khong chay dinh ky thi ngay vang se khong xuat hien tren bang cong.
 */
export async function chot_ngay_hom_qua(hom_nay: Date = new Date()): Promise<number> {
  const hom_qua = cong_ngay(ngay_dia_phuong(hom_nay), -1);
  return tinh_lai_khoang(hom_qua, hom_qua);
}
