// Cong viec chay dinh ky.
//
// VI SAO BAT BUOC PHAI CO: nguoi VANG ca ngay khong he co lan quet nao, nen khong co
// gi kich hoat tinh cong cho ho. Neu khong chay viec nay, ngay vang se KHONG BAO GIO
// xuat hien tren bang cong va ke toan se tuong ho khong thieu cong.
import { cau_hinh, OFFSET_MAY_MS } from '../cau_hinh.ts';
import { trong_giao_dich, truy_van, truy_van_mot, thuc_thi } from '../csdl/ket_noi.ts';
import { chot_ngay_hom_qua } from '../cong/tinh_cong.ts';
import { dam_bao_quy_trinh_tu_qd } from '../thoi_viec/quy_trinh.ts';
import { quet_quy_trinh_thoi_viec } from '../thoi_viec/tu_dong.ts';
import { don_su_kien_cu } from './hop_thu_di.ts';
import { ma_viec_nhac_han, quet_nhac_han } from '../hop_dong/nhac_han.ts';
import { ma_viec_sap_xep, sap_xep_kho } from '../ho_so/sap_xep_tep.ts';
import { quet_va_xu_ly_ngay } from '../ra_vao/xu_ly.ts';
import { dong_bo_khoa_cua } from '../ra_vao/khoa_cua.ts';
import { quet_vi_pham } from '../vi_pham/phat_hien.ts';
import { gom_va_xu_ly_thang } from '../ky_luat/xu_ly.ts';
import { email_nhac_loi } from '../ky_luat/nhac_email.ts';
import { ghi_nhan, ma_viec_dong_bo, moc_dong_bo, quet } from '../sharepoint/dong_bo.ts';
import { quet_email_cho } from './gui_email_thong_bao.ts';
import { quet_qua_han } from '../viec/cham_han.ts';
import { sinh_viec_dinh_ky } from '../viec/dinh_ky.ts';
import { khi_hop_dong_sap_het, quet_don_cho_duyet } from '../viec/workflow.ts';
import { dong_bo_nguoi_ms365_da_cap_phep, graph_da_cau_hinh } from '../nhan_su/ms365.ts';
import { bao_het_han_lay_y_kien, dong_y_kien_het_han } from '../ho_thu_y_kien/nghiep_vu.ts';
import { dong_bo_hang_ngay, GIO_DONG_BO_MAY } from '../adms/dong_bo_may.ts';
import { nhac_bo_sung } from '../ho_so/bo_sung.ts';
import { cap_nhat_email_nhan_su } from '../nhan_su/dong_bo_email.ts';
import { quet_nghi_viec_chua_khoa } from '../nhan_su/quet_nghi_viec.ts';
import { bo_sung_ma_tu_dong } from '../dinh_danh/bo_sung_ma.ts';
import { kiem_tra_ung_dung_ms365 } from '../nhan_su/kiem_tra_ung_dung_ms365.ts';
import { gui_chuong_ngon_ngu } from './gui_chuong_ngon_ngu.ts';
import { tai_khoan_cua_nhan_vien, tai_khoan_nhan_su } from './thong_bao_day.ts';
import { cong_ngay, khoang_thang, ngay_dia_phuong, ngay_viet } from '../tien_ich/thoi_gian.ts';

/** Chu ky kiem tra. Khong dung cron: chi can do dung ngay/gio moi vong. Khai duoc trong .env. */
const CHU_KY_PHUT = cau_hinh.lich_chu_ky_phut;

/** Gio (theo mui gio may cham cong) bat dau chay viec cuoi ngay. */
const GIO_CHAY = 1;

/** Gio (theo mui gio may cham cong) gui email nhac loi ky luat — mac dinh 17h, cau hinh duoc. */
const GIO_NHAC = cau_hinh.ky_luat.gio_nhac;

/**
 * Gio kiem tra ung dung bat buoc M365: hai cua so moi ngay, giong lich quet giay phep.
 *
 * Bao cao Microsoft cap nhat theo tuan chu khong theo gio, nen chay buoi sang la du. Cua so
 * thu hai de mot lan loi mang/quyen tam thoi khong lam mat ca ngay du lieu.
 */
const GIO_KIEM_TRA_UNG_DUNG = [8, 13];

let bo_hen: NodeJS.Timeout | null = null;

/**
 * Nhan mot cong viec. Tra ve true neu instance nay gianh duoc viec (nen chay),
 * false neu viec da duoc chay truoc do.
 *
 * `insert ... on conflict do nothing` la nguyen tu, nen nhieu instance chay song song
 * thi dung mot instance thuc su lam viec.
 */
async function nhan_viec(ma_viec: string): Promise<boolean> {
  const so = await thuc_thi(
    'insert into cong_viec_da_chay(ma_viec) values ($1) on conflict (ma_viec) do nothing',
    [ma_viec],
  );
  return so > 0;
}

/**
 * Don so ghi cong viec cu.
 *
 * Khoa cua viec dong bo SharePoint la mot O 15 PHUT, tuc ~92 dong moi ngay. Cac viec khac deu
 * la mot dong moi ngay nen truoc day bang nay khong can don. Them mot nguon sinh dong deu deu
 * ma khong don la de lai mot cho phinh len mai mai — nho, nhung khong bao gio dung lai.
 *
 * Giu 7 ngay: du de doc lai `ket_qua` cua nhung vong gan day khi go loi.
 */
async function don_viec_cu(): Promise<void> {
  await thuc_thi(
    `delete from cong_viec_da_chay
      where ma_viec like 'dong_bo_sharepoint:%' and chay_luc < now() - interval '7 days'`,
  );
}

/** Nha viec ra de vong sau thu lai (dung khi viec that bai). */
async function nha_viec(ma_viec: string): Promise<void> {
  await thuc_thi('delete from cong_viec_da_chay where ma_viec = $1', [ma_viec]);
}

async function ghi_ket_qua(ma_viec: string, ket_qua: string): Promise<void> {
  await thuc_thi('update cong_viec_da_chay set ket_qua = $2 where ma_viec = $1', [ma_viec, ket_qua]);
}

/**
 * Doi chieu va day kho tep sang SharePoint. Chay MOI VONG.
 *
 * Tach thanh ham rieng de doc ra ngay la no KHONG nam sau cua chan gio cuoi ngay.
 */
async function dong_bo_sharepoint(
  bay_gio: Date, ghi_log: (s: string, ...t: unknown[]) => void,
): Promise<void> {
  // MOI VONG, khong phai moi ngay mot lan.
  //
  // Truoc day khoa la `dong_bo_sharepoint:<ngay>`, tuc mot lan mot ngay. Hau qua: nap mot tep
  // luc 13:00 chi GHI NHAN la co viec can day, con vong quet cua hom nay da chay xong tu 01:00
  // — nen tep phai cho den 01:00 SANG MAI. Ca mot ngay, va nguoi nap tep khong co cach nao
  // biet. Da gap dung tinh huong nay tren may that.
  //
  // Chay moi vong khong sao: `ghi_nhan` la upsert, `quet` chi cham dong co hai cot lech
  // nhau, va khong con viec thi `quet` ket thuc sau MOT cau SQL co chi muc — khong mot luot
  // goi Graph nao. Xem `moc_dong_bo`.
  //
  // `ghi_nhan` luon chay, `quet` chi day that khi SHAREPOINT_BAT_DAY=1. Nghia la bang trang
  // thai luon dung va xem duoc duong dan se la gi TRUOC khi bat dong bo.
  const ma_sp = ma_viec_dong_bo(moc_dong_bo(bay_gio, CHU_KY_PHUT));
  if (await nhan_viec(ma_sp)) {
    await don_viec_cu();
    try {
      const gn = await ghi_nhan();
      const q = await quet();
      await ghi_ket_qua(ma_sp,
        `xet ${String(gn.so_xet)}, doi ${String(gn.so_doi)}, con viec ${String(q.so_con_viec)}, `
        + `day ${String(q.so_day)}, xoa ${String(q.so_xoa)}, loi ${String(q.so_loi)}`
        + (q.chi_dem ? ' (chi dem, chua bat SHAREPOINT_BAT_DAY)' : ''));
      if (q.so_day > 0 || q.so_xoa > 0) {
        ghi_log(`[lich] SharePoint: day ${String(q.so_day)}, xoa ${String(q.so_xoa)}`);
      }
      if (q.so_loi > 0) {
        ghi_log(`[lich] CANH BAO SharePoint: ${String(q.so_loi)} tep loi. `
          + 'Xem He thong -> Kho tep ho so.');
      }
    } catch (loi) {
      await nha_viec(ma_sp);
      ghi_log(`[lich] LOI khi dong bo SharePoint: ${(loi as Error).message}`);
    }
  }

  // Don hop thu di da gui, moi tuan mot lan.
}

/**
 * Quet quyet dinh nghi viec CHUA vao quy trinh: tao quy trinh thoi viec ngay khi phat hien.
 *
 * Khong con cho den `ngay_nghi_viec`: QD co the phat hanh truoc han bao truoc ca thang, va
 * nhan vien phai co checklist ban giao NGAY trong thoi han do — khong phai doi den sau lastday.
 * `hoi_to = ngay_nghi_viec < hom_nay` (QD cu / he thong tung loi) thi bo qua muc nhan vien.
 *
 * Nhan viec NGUYEN TU cho TUNG quyet dinh bang mot UPDATE danh dau `nghi_viec_dang_chay_luc`
 * (for update skip locked) — nhieu instance chay song song khong xu ly trung, va neu may chet
 * giua chung thi sau 5 phut quyet dinh duoc lay lai (giong `dang_xu_ly` cua worker van ban).
 * Chi khi xong moi dat `nghi_viec_da_chay_luc`; that bai thi nha danh dau de vong sau thu lai.
 */
export async function nghi_viec_den_han(
  hom_nay: string, ghi_log: (s: string, ...t: unknown[]) => void,
): Promise<void> {
  const dong = await truy_van<{
    id: string; ma: string; nhan_vien_id: string | null; ngay_nghi_viec: string;
    so_ky_hieu: string | null; thong_bao_id: string | null; ngay_phat_hanh: string | null;
  }>(
    `update thong_bao_nhap_ai
        set nghi_viec_dang_chay_luc = now()
      where id in (
        select id from thong_bao_nhap_ai
         where la_qd_nghi_viec
           and trang_thai = 'da_phat_hanh'
           and nghi_viec_da_chay_luc is null
           and (nghi_viec_dang_chay_luc is null
                or nghi_viec_dang_chay_luc < now() - interval '5 minutes')
         order by ngay_nghi_viec
         for update skip locked
      )
      returning id, ma, nhan_vien_id, ngay_nghi_viec::text, so_ky_hieu, thong_bao_id,
                to_char(cap_nhat_luc, 'YYYY-MM-DD') as ngay_phat_hanh`,
    [],
  );

  for (const d of dong) {
    if (d.nhan_vien_id === null) {
      await thuc_thi(
        `update thong_bao_nhap_ai
            set nghi_viec_da_chay_luc = now(), nghi_viec_dang_chay_luc = null
          where id = $1`,
        [d.id],
      );
      ghi_log(`[lich] nghi viec ${d.ma}: thieu nhan vien, danh dau da chay va bo qua`);
      continue;
    }
    // Chot bien cuc bo de TypeScript giu duoc thu hep (nhan_vien_id khac null) ben trong
    // callback cua giao dich — thu hep thuoc tinh khong lan vao closure.
    const nhan_vien_id = d.nhan_vien_id;
    try {
      const kq = await trong_giao_dich(async (khach) => {
        // Da cho nghi bang tay truoc do (nut thu cong): khong lam lai, tran bao cong phan
        // quyen hai lan cho cung mot nguoi.
        const nv = (await khach.query<{ dang_hoat_dong: boolean }>(
          'select dang_hoat_dong from nhan_vien where id = $1', [nhan_vien_id])).rows[0];
        if (nv === undefined) return { loai: 'thieu_nhan_vien' as const };
        if (!nv.dang_hoat_dong) return { loai: 'da_chay_truoc' as const };
        // Mot luong duy nhat: QD phat hanh la dua nguoi vao quy trinh thoi viec NGAY, kem
        // checklist ban giao. Ngay da qua thi danh dau hoi to (bo qua muc nhan vien).
        const qt = await dam_bao_quy_trinh_tu_qd(khach, nhan_vien_id, d.ngay_nghi_viec, {
          hoi_to: d.ngay_nghi_viec < hom_nay,
          quyet_dinh: {
            thong_bao_id: d.thong_bao_id,
            so_ky_hieu: d.so_ky_hieu,
            ngay: d.ngay_phat_hanh,
          },
        });
        if (qt.quy_trinh_id === null) {
          // Khong tao duoc thi KHONG danh dau da xu ly — vong sau thu lai.
          throw new Error('khong tao duoc quy trinh thoi viec tu quyet dinh');
        }
        return {
          loai: 'da_tao_quy_trinh' as const,
          quy_trinh_id: qt.quy_trinh_id,
          moi: qt.tao_moi_qt,
        };
      });
      await thuc_thi(
        `update thong_bao_nhap_ai
            set nghi_viec_da_chay_luc = now(), nghi_viec_dang_chay_luc = null
          where id = $1`,
        [d.id],
      );
      if (kq.loai === 'da_tao_quy_trinh') {
        ghi_log(`[lich] nghi viec ${d.ma}: dua vao quy trinh thoi viec — `
          + `${kq.quy_trinh_id ?? 'khong tao duoc'} (lastday ${d.ngay_nghi_viec})`);
        // Quyet dinh cu (phat hanh truoc khi co luong, hoac he thong tung loi): bao cho
        // nhan vien de ho biet mo Huong dan thoi viec va lam ban giao.
        if (kq.moi && kq.quy_trinh_id !== null) {
          await gui_chuong_ngon_ngu({
            nguoi_dung_ids: await tai_khoan_cua_nhan_vien(nhan_vien_id),
            tieu_de: 'tv_thong_bao_qd_tieu_de',
            noi_dung: 'tv_thong_bao_qd_noi_dung',
            tham_so: { ngay: ngay_viet(d.ngay_nghi_viec) },
            du_lieu: { man: 'thoi-viec', loai: 'thoi_viec', quy_trinh_id: kq.quy_trinh_id },
          });
        }
      } else if (kq.loai === 'da_chay_truoc') {
        ghi_log(`[lich] nghi viec ${d.ma}: nguoi nay da duoc cho nghi truoc do, bo qua`);
      } else {
        ghi_log(`[lich] nghi viec ${d.ma}: khong con nhan vien trong CSDL, bo qua`);
      }
    } catch (loi) {
      await thuc_thi(
        'update thong_bao_nhap_ai set nghi_viec_dang_chay_luc = null where id = $1', [d.id]);
      ghi_log(`[lich] LOI khi chay nghi viec ${d.ma}: ${(loi as Error).message}`);
    }
  }
}

async function chay_mot_vong(ghi_log: (s: string, ...t: unknown[]) => void): Promise<void> {
  const bay_gio = new Date();
  const hom_nay = ngay_dia_phuong(bay_gio);
  const hom_qua = cong_ngay(hom_nay, -1);
  const gio_may = new Date(bay_gio.getTime() + OFFSET_MAY_MS).getUTCHours();

  // ------------------------------------------------------------ dong bo SharePoint
  // CHAY TRUOC CUA CHAN GIO, va do la co y.
  //
  // Cua chan `gio_may < GIO_CHAY` ton tai cho cac viec CUOI NGAY: phai cho may cham cong day
  // het log cua ngay hom truoc roi moi chot bang cong. Viec dong bo tep khong lien quan gi den
  // dieu do — no chi copy tep len SharePoint. De no sau cua chan nghia la moi dem co mot cua so
  // MOT TIENG khong dong bo gi, va mot tep nap luc 00:10 phai cho den 01:00.
  //
  // Thu tu voi viec sap xep kho tep KHONG con la rang buoc. Ban dau khoi nay dat sau viec sap
  // xep vi lo "sap xep doi ten thu muc thi duong dan vua tinh se lech". Doc lai `SQL_MONG_MUON`
  // thi khong phai: duong dan SharePoint tinh tu `ma_nv` / `ho_ten` va sieu du lieu van ban,
  // con `ten_luu` chi duoc dung de lay DUOI TEP — ma sap xep khong doi duoi tep.
  await dong_bo_sharepoint(bay_gio, ghi_log);

  // ------------------------------------------------------------ dong han lay y kien
  // CHAY MOI VONG (khong sau cua chan gio cuoi ngay): ban du thao van ban AI qua han lay y kien
  // (han_lay_y_kien <= bay gio) thi tu dong quay ve 'cho_duyet' de nhan su sua doi hoac ban hanh
  // chinh thuc, va bao popup cho Nhan su / Admin. Khoa theo NGAY+GIO nen nhieu instance khong
  // trung, nhung qua moi gio lai quet mot lan de khong truot han ca ngay.
  try {
    const ma_dong_han = `dong_han_lay_y_kien:${hom_nay}:${gio_may}`;
    if (await nhan_viec(ma_dong_han)) {
      try {
        const da_dong = await dong_y_kien_het_han();
        await ghi_ket_qua(ma_dong_han, `da dong ${da_dong.length} van ban`);
        if (da_dong.length > 0) {
          ghi_log(`[lich] lay y kien: dong ${da_dong.length} van ban het han`);
          await bao_het_han_lay_y_kien(da_dong);
        }
      } catch (loi) {
        await nha_viec(ma_dong_han);
        ghi_log(`[lich] LOI khi dong han lay y kien: ${(loi as Error).message}`);
      }
    }
  } catch (loi) {
    ghi_log(`[lich] LOI khi dong han lay y kien: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ khoa cua theo gio
  // CHAY MOI VONG, ca ngay (khong sau cua chan gio cuoi ngay): trang thai cua doi theo gio hanh
  // chinh. Chi gui lenh khi trang thai DOI, nen goi moi vong khong spam. An toan: khong may nao
  // co lich bat + lenh cau hinh thi ham ket thuc sau MOT cau SQL.
  try {
    const doi = await dong_bo_khoa_cua(bay_gio);
    if (doi > 0) ghi_log(`[lich] khoa cua: doi trang thai ${doi} may`);
  } catch (loi) {
    ghi_log(`[lich] LOI khi dong bo khoa cua: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ quet giay phep MS365
  // 08:00 va 13:00 (gio may cham cong): quet Graph xem co tai khoan nao MOI duoc cap
  // giay phep khong — co thi bao HR de tao de nghi them nhan su. Khoa theo ngay+gio nen
  // moi cua so chi chay mot lan; may nghi/loop tre thi vong dau tien sau gio do bu duoc.
  // Chua cau hinh Graph thi bo qua (KHONG nhan viec) de khi cau hinh xong con chay duoc.
  if (graph_da_cau_hinh()) {
    for (const gio_quet of [8, 13]) {
      if (gio_may < gio_quet) continue;
      const ma_quet = `ms365_quet_giay_phep:${hom_nay}:${gio_quet}`;
      if (await nhan_viec(ma_quet)) {
        try {
          const kq = await dong_bo_nguoi_ms365_da_cap_phep();
          await ghi_ket_qua(ma_quet,
            `thay ${String(kq.them_moi)} moi trong ${String(kq.tong)} nguoi da cap phep`);
          if (kq.them_moi > 0) {
            ghi_log(`[lich] MS365: ${String(kq.them_moi)} tai khoan moi duoc cap giay phep`);
          }
        } catch (loi) {
          await nha_viec(ma_quet);
          ghi_log(`[lich] LOI khi quet giay phep MS365: ${(loi as Error).message}`);
        }
      }
    }
  }

  // ------------------------------------------------------------ kiem tra ung dung bat buoc M365
  // 08:00 va 13:00 (gio may cham cong): doc bao cao su dung M365 (ky 30 ngay) + bao cao OneDrive
  // va ghi anh chup "da dung / chua thay" cho tung nguoi. Nguon duy nhat hien co de kiem tra
  // ung dung bat buoc ma khong can Intune — xem ghi chu dau `nhan_su/ung_dung_ms365.ts`.
  //
  // Loi mang/quyen KHONG xoa khoa: giu ket qua loi trong `cong_viec_da_chay` va de cua so sau
  // (hoac nut "Dong bo ngay") thu lai, thay vi goi Graph moi 15 phut.
  if (graph_da_cau_hinh()) {
    for (const gio_quet of GIO_KIEM_TRA_UNG_DUNG) {
      if (gio_may < gio_quet) continue;
      const ma_ud = `kiem_tra_ung_dung_ms365:${hom_nay}:${String(gio_quet)}`;
      if (await nhan_viec(ma_ud)) {
        try {
          const kq = await kiem_tra_ung_dung_ms365();
          await ghi_ket_qua(ma_ud,
            `kiem tra ${String(kq.so_nhan_vien)} nguoi, ${String(kq.so_nguoi_thieu)} nguoi thieu, `
            + `bao cao den ${kq.ngay_bao_cao ?? '?'}`
            + (kq.loi.length === 0 ? '' : ` · loi: ${kq.loi.join(' | ')}`));
          if (kq.so_nguoi_thieu > 0 || kq.loi.length > 0) {
            ghi_log(`[lich] ung dung M365: ${String(kq.so_nguoi_thieu)} nguoi thieu ung dung`
              + (kq.loi.length === 0 ? '' : ` · ${String(kq.loi.length)} nguon loi`));
          }
        } catch (loi) {
          await ghi_ket_qua(ma_ud, `loi: ${(loi as Error).message}`);
          ghi_log(`[lich] LOI khi kiem tra ung dung M365: ${(loi as Error).message}`);
        }
      }
    }
  }

  // ------------------------------------------------------------ dong bo may cham cong
  // 07:00 (gio may cham cong): doi chieu cap may VP voi nhau (user + khuon mat), khoa nguoi da
  // nghi viec tren moi may dang bat, roi XAC NHAN ket qua (ma_tra_ve + hoi lai may) — nhat ky
  // ghi lai gi da lam va con thieu gi. Khoa theo NGAY nen chi chay mot lan moi sang; may nghi/
  // loop tre thi vong dau tien sau 07:00 bu duoc. Dang ky MOI trong ngay thi da co duong
  // rieng (su kien OPERLOG -> dong_bo_sau_enroll).
  if (gio_may >= GIO_DONG_BO_MAY) {
    const ma_dbm = `dong_bo_may:${hom_nay}`;
    if (await nhan_viec(ma_dbm)) {
      ghi_log(`[lich] dong bo may: bat dau doi chieu (${String(GIO_DONG_BO_MAY)}:00)`);
      try {
        const kq = await dong_bo_hang_ngay(ghi_log);
        await ghi_ket_qua(ma_dbm, kq);
        ghi_log(`[lich] dong bo may: ${kq}`);
      } catch (loi) {
        await nha_viec(ma_dbm);
        ghi_log(`[lich] LOI khi dong bo may cham cong: ${(loi as Error).message}`);
      }
    }
  }

  // ------------------------------------------------------------ cong viec qua han
  // CHAY MOI VONG: trang thai "khong hoan thanh" phai doi dung gio han (deadline co gio),
  // khong doi den 1h sang hom sau. Mot cau UPDATE co chi muc mot phan nen re.
  try {
    const so = await quet_qua_han();
    if (so > 0) ghi_log(`[lich] cong viec: ${so} viec qua han chuyen thanh khong hoan thanh`);
  } catch (loi) {
    ghi_log(`[lich] LOI khi quet cong viec qua han: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ cap nhat email nhan su
  // MOT LAN MOI NGAY: moi luong gui thu deu bo qua nguoi khong co email, va ho khong nhan
  // duoc gi ma cung khong ai thay loi. Bu email tu tai khoan Microsoft (UPN that) cho nguoi
  // con trong, roi bao HR danh sach van thieu. Khoa theo ngay nen nhieu instance khong trung.
  const ma_email = `cap_nhat_email_nhan_su:${hom_nay}`;
  if (await nhan_viec(ma_email)) {
    try {
      const kq = await cap_nhat_email_nhan_su();
      await ghi_ket_qua(ma_email,
        `bu ${String(kq.so_bu)}/${String(kq.so_thieu)} email, con thieu ${String(kq.con_thieu.length)}`);
      if (kq.so_bu > 0 || kq.con_thieu.length > 0) {
        ghi_log(`[lich] email nhan su: bu ${String(kq.so_bu)} email, `
          + `con ${String(kq.con_thieu.length)} nguoi chua co email`);
      }
    } catch (loi) {
      await nha_viec(ma_email);
      ghi_log(`[lich] LOI khi cap nhat email nhan su: ${(loi as Error).message}`);
    }
  }

  // ------------------------------------------------------------ bo sung ma dinh danh
  // MOT LAN MOI NGAY, chay SAU viec bu email (de email vua bu kip vao bang ma trong cung luot).
  // Mot so duong van chi ghi cot cu tren ho so (email khi tao ho so/nhap CSV, pin_may khi khai
  // tay) — nguoi do co ma that nhung trang "Ma o cac he thong" van hien "Chua co ma". Job nay
  // chep cot cu sang bang ma (mot chieu) roi bao HR ai con thieu PIN / email.
  const ma_bs = `bo_sung_ma_dinh_danh:${hom_nay}`;
  if (await nhan_viec(ma_bs)) {
    try {
      const kq = await bo_sung_ma_tu_dong(ghi_log);
      await ghi_ket_qua(ma_bs,
        `bo sung ${String(kq.so_bu)} ma, con thieu ${String(kq.con_thieu.length)} nguoi, `
        + `xung dot ${String(kq.xung_dot.length)}`);
      if (kq.so_bu > 0 || kq.con_thieu.length > 0) {
        ghi_log(`[lich] ma dinh danh: bo sung ${String(kq.so_bu)} ma, `
          + `${String(kq.con_thieu.length)} nguoi con thieu, `
          + `${String(kq.so_thieu_erp1)} nguoi thieu ma ERP1`);
      }
      if (kq.con_thieu.length > 0) {
        const nhan = await tai_khoan_nhan_su();
        const ds = kq.con_thieu.slice(0, 15)
          .map((n) => `${n.ma_nv} (${n.thieu.join(', ')})`).join('; ');
        if (nhan.length > 0) {
          await gui_chuong_ngon_ngu({
            nguoi_dung_ids: nhan,
            tieu_de: 'ma_bs_tieu_de',
            noi_dung: 'ma_bs_noi_dung',
            tham_so: {
              so: kq.con_thieu.length,
              danh_sach: kq.con_thieu.length > 15 ? `${ds}…` : ds,
            },
            du_lieu: { man: 'ma-dinh-danh' },
          });
        }
      }
    } catch (loi) {
      await nha_viec(ma_bs);
      ghi_log(`[lich] LOI khi bo sung ma dinh danh: ${(loi as Error).message}`);
    }
  }

  // ------------------------------------------------------------ quet nguoi da nghi chua khoa
  // MOT LAN MOI NGAY: doi chieu trang thai THAT cua tung tai khoan (Entra) va su kien ERP1 da
  // gui, de bat bon kieu loi am tham: hop thu tac, ben nhan tra 2xx nhung khong khoa, su kien
  // bi danh dau bo qua bang tay, va UPN luu sai. Thay tai khoan nao con mo / con giay phep thi
  // TU chan dang nhap + thu hoi phien + rut giay phep (va sua UPN luu sai); chi con lai lop
  // khong tu sua duoc moi bao chuong cho HR.
  const ma_quet_nghi = `quet_nghi_viec_chua_khoa:${hom_nay}`;
  if (await nhan_viec(ma_quet_nghi)) {
    try {
      const kq = await quet_nghi_viec_chua_khoa();
      await ghi_ket_qua(ma_quet_nghi,
        `da nghi ${String(kq.so_da_nghi)}, tu sua ${String(kq.so_da_tu_sua)}, `
        + `loi ${String(kq.so_loi)}, khong kiem tra duoc ${String(kq.so_khong_kiem_tra_duoc)}`);
      if (kq.so_da_tu_sua > 0) {
        ghi_log(`[lich] nghi viec: da tu chan + rut giay phep ${String(kq.so_da_tu_sua)} tai khoan`);
      }
      if (kq.so_loi > 0) {
        ghi_log(`[lich] nghi viec: ${String(kq.so_loi)} tai khoan chua khoa du da nghi`);
      }
    } catch (loi) {
      await nha_viec(ma_quet_nghi);
      ghi_log(`[lich] LOI khi quet nghi viec chua khoa: ${(loi as Error).message}`);
    }
  }

  // ------------------------------------------------------------ nhac bo sung ho so
  // CHAY MOI VONG: ham tu kiem ky nhac 7 ngay va tu CHIEM QUYEN nhac bang mot cau UPDATE
  // nguyen tu, nen goi moi vong khong sinh email trung khi co nhieu instance. Yeu cau nao da
  // bo sung du thi tu dong dong (`da_du`) ngay tai day.
  try {
    const kq = await nhac_bo_sung(bay_gio);
    if (kq.so_email > 0 || kq.so_dong > 0) {
      ghi_log(`[lich] bo sung ho so: gui ${String(kq.so_email)} email nhac, `
        + `dong ${String(kq.so_dong)} yeu cau`);
    }
  } catch (loi) {
    ghi_log(`[lich] LOI khi nhac bo sung ho so: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ quy trinh thoi viec
  // CHAY MOI VONG: muc tu dong (reassign viec, kiem bao truoc, luong/phep/tro cap, moc 14
  // ngay) + canh bao den han chua khoa. Nhe vi chi quet quy trinh dang thuc hien.
  try {
    await quet_quy_trinh_thoi_viec(ghi_log);
  } catch (loi) {
    ghi_log(`[lich] LOI khi quet quy trinh thoi viec: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ email thong bao dang cho
  // Fire-and-forget o buoc ban hanh / dang thong bao co the mat sau crash. Vong nay quet lai
  // nhung dong chua gui duoc email — GUI MOI VONG, khong phai cho gio cuoi ngay.
  try {
    const so = await quet_email_cho();
    if (so > 0) ghi_log(`[lich] gui ${so} email thong bao dang cho`);
  } catch (loi) {
    ghi_log(`[lich] LOI khi quet email thong bao: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ email nhac loi ky luat
  // Gui luc GIO_NHAC (mac dinh 17h chieu, mui gio may) — KHONG ke chung me viec cuoi ngay chay
  // 1h sang, de nguoi nhan doc vao gio hanh chinh. Chay ca ngay tu GIO_NHAC tro di, nhung khoa
  // (`ky_luat_nhac_email:<o>` / `ky_luat_thang_tong_hop:<thang>`) dam bao MOI CUA SO chi gui mot
  // lan. Bao cao den HOM QUA (ngay da chot cuoi cung).
  // (a) Dinh ky <chu_ky> ngay/lan (mac dinh 3): thong ke loi <chu_ky> ngay gan nhat -> gui ngay
  //     dau cua so moi (vd 3 ngay/lan thi roi vao "ngay thu 4").
  // (b) Cuoi thang (ngay 01): gui TONG HOP CA THANG cua thang truoc.
  if (cau_hinh.ky_luat.che_do === 'nhac_nho' && gio_may >= GIO_NHAC) {
    const chu_ky_nhac = cau_hinh.ky_luat.chu_ky_nhac_ngay;

    const epoch_hq = Math.floor(Date.parse(`${hom_qua}T00:00:00Z`) / 86_400_000);
    const o_nhac = Math.floor(epoch_hq / chu_ky_nhac);
    const ma_nhac_email = `ky_luat_nhac_email:${o_nhac}`;
    if (await nhan_viec(ma_nhac_email)) {
      const tu = cong_ngay(hom_qua, -(chu_ky_nhac - 1));
      try {
        const r = await email_nhac_loi(tu, hom_qua);
        await ghi_ket_qua(ma_nhac_email,
          `${tu}..${hom_qua}: ${String(r.so_nguoi)} nguoi, `
          + `gui ${String(r.so_email_ca_nhan)} email, HR ${r.hr_gui ? 'co' : 'khong'}`);
        if (r.so_email_ca_nhan > 0 || r.hr_gui) {
          ghi_log(`[lich] ky luat: gui ${String(r.so_email_ca_nhan)} email nhac loi (${String(chu_ky_nhac)} ngay)`);
        }
      } catch (loi) {
        await nha_viec(ma_nhac_email);
        ghi_log(`[lich] LOI khi gui email nhac loi: ${(loi as Error).message}`);
      }
    }

    if (hom_nay.slice(8) === '01') {
      const thang_truoc = hom_qua.slice(0, 7);
      const { tu, den } = khoang_thang(thang_truoc);
      const ma_thang = `ky_luat_thang_tong_hop:${thang_truoc}`;
      if (await nhan_viec(ma_thang)) {
        try {
          const r = await email_nhac_loi(tu, den, { toan_thang: true });
          await ghi_ket_qua(ma_thang,
            `thang ${thang_truoc}: ${String(r.so_nguoi)} nguoi, `
            + `gui ${String(r.so_email_ca_nhan)} email, HR ${r.hr_gui ? 'co' : 'khong'}`);
          if (r.so_email_ca_nhan > 0 || r.hr_gui) {
            ghi_log(`[lich] ky luat: gui tong hop thang ${thang_truoc} (${String(r.so_email_ca_nhan)} email)`);
          }
        } catch (loi) {
          await nha_viec(ma_thang);
          ghi_log(`[lich] LOI khi gui tong hop thang: ${(loi as Error).message}`);
        }
      }
    }
  }

  // ------------------------------------------------------------ cac viec cuoi ngay
  // Chi chay sau GIO_CHAY de chac chan may da day het log cua ngay hom truoc.
  if (gio_may < GIO_CHAY) return;

  const ma_viec = `chot_ngay:${hom_qua}`;

  if (await nhan_viec(ma_viec)) {
    ghi_log(`[lich] chot bang cong ngay ${hom_qua} (gom ca nguoi vang)`);
    try {
      const so = await chot_ngay_hom_qua(bay_gio);
      await ghi_ket_qua(ma_viec, `da tinh ${so} dong`);
      ghi_log(`[lich] da tinh ${so} dong bang cong cho ${hom_qua}`);
    } catch (loi) {
      // Nha viec de vong sau thu lai — khong duoc bo qua im lang.
      await nha_viec(ma_viec);
      ghi_log(`[lich] LOI khi chot ngay ${hom_qua}: ${(loi as Error).message}`);
    }
  }

  // Tu xu ly canh bao ra/vao cua ngay hom qua: duoi nguong -> nhac nho (email + thong bao app),
  // tu nguong -> tao ho so vi_pham de nhan su doi chieu. Chay SAU chot_ngay vi chot_ngay moi la
  // buoc ghi canh_bao_ra_vao cua hom qua.
  const ma_ra_vao = `ra_vao_xu_ly:${hom_qua}`;
  if (await nhan_viec(ma_ra_vao)) {
    try {
      const so = await quet_va_xu_ly_ngay(hom_qua);
      await ghi_ket_qua(ma_ra_vao, `da xu ly ${so} canh bao`);
      if (so > 0) ghi_log(`[lich] da tu xu ly ${so} canh bao ra/vao ngay ${hom_qua}`);
    } catch (loi) {
      await nha_viec(ma_ra_vao);
      ghi_log(`[lich] LOI khi xu ly canh bao ra/vao ${hom_qua}: ${(loi as Error).message}`);
    }
  }

  // Quyet dinh nghi viec: dua MOI QD da phat hanh vao quy trinh thoi viec ngay khi phat
  // hien (khong cho den ngay nghi viec). Chay MOI VONG — chi quet QD chua danh dau nen re.
  // TRUOC DAY khoi nay bi long trong `catch` cua job ra/vao nen gan nhu khong bao gio chay.
  try {
    await nghi_viec_den_han(hom_nay, ghi_log);
  } catch (loi) {
    ghi_log(`[lich] LOI khi quet nghi viec den han: ${(loi as Error).message}`);
  }

  // Nhac han hop dong, moi ngay mot lan.
  //
  // Chay cung khung gio cuoi ngay, khong phai vao gio hanh chinh: `nhan_viec` chi cho MOT
  // instance chay, nhung neu de no chay ngay khi khoi dong may chu thi moi lan trien khai
  // lai trong ngay se... khong gui lai (da co ma viec cua ngay do), dung nhu mong doi.
  const ma_nhac = ma_viec_nhac_han(hom_nay);
  if (await nhan_viec(ma_nhac)) {
    try {
      const kq = await quet_nhac_han(hom_nay);
      await ghi_ket_qua(ma_nhac,
        `xet ${String(kq.so_hop_dong)} hop dong, nhac ${String(kq.so_gui)}`);
      if (kq.so_gui > 0) {
        ghi_log(`[lich] da nhac han ${String(kq.so_gui)} hop dong`);
      }
      // Workflow "hop dong sap het han": giao viec cho nguoi phu trach ho so neu co.
      await khi_hop_dong_sap_het({ so_hop_dong: kq.so_hop_dong, hom_nay });
    } catch (loi) {
      await nha_viec(ma_nhac);
      ghi_log(`[lich] LOI khi nhac han hop dong: ${(loi as Error).message}`);
    }
  }

  // ------------------------------------------------------------ cong viec dinh ky
  // Sinh cac viec lap lai den han trong ngay hom nay. Khoa chong trung
  // 'dinh_ky:<mau>:<ngay>' nen nhieu instance song song cung khong sinh trung.
  try {
    const so = await sinh_viec_dinh_ky(hom_nay);
    if (so > 0) ghi_log(`[lich] cong viec: sinh ${so} viec dinh ky`);
  } catch (loi) {
    ghi_log(`[lich] LOI khi sinh viec dinh ky: ${(loi as Error).message}`);
  }

  // ------------------------------------------------------------ workflow don cho duyet
  // Don con cho duyet qua lau thi giao viec nhac nguoi duyet — moi ngay mot lan.
  try {
    const so = await quet_don_cho_duyet(hom_nay);
    if (so > 0) ghi_log(`[lich] cong viec: tao ${so} viec nhac don cho duyet qua han`);
  } catch (loi) {
    ghi_log(`[lich] LOI khi quet don cho duyet: ${(loi as Error).message}`);
  }

  // Sap xep kho tep, moi ngay mot lan.
  //
  // Day la LUOI HUNG, khong phai duong chinh: doi ma nhan vien hay ho ten thi thu muc duoc
  // doi ngay tai cho. Nhung co BON cho sua duoc ma_nv/ho_ten (nhan su sua tay, nhap CSV,
  // dong bo ERP, API /api/v1), va mot cho quen goi la mot cho lech im lang mai mai. Lan quet
  // nay lam viec "quen mot cho" thanh "lech toi da mot ngay".
  //
  // An toan de chay hang ngay: tep da dung cho thi bo qua, va viec chi doi cho TRONG kho ho
  // so — khong xoa, khong ghi de.
  const ma_sap_xep = ma_viec_sap_xep(hom_nay);
  if (await nhan_viec(ma_sap_xep)) {
    try {
      const kq = await sap_xep_kho('that');
      await ghi_ket_qua(ma_sap_xep,
        `xet ${String(kq.so_xet)}, doi cho ${String(kq.so_doi_cho)}, `
        + `mat tep ${String(kq.so_mat_tep)}`);
      if (kq.so_doi_cho > 0) {
        ghi_log(`[lich] da sap xep ${String(kq.so_doi_cho)} tep vao dung thu muc`);
      }
      // Mat tep la chuyen PHAI co nguoi biet: co dong CSDL ma khong co tep tren dia.
      if (kq.so_mat_tep > 0 || kq.so_duong_dan_xau > 0) {
        ghi_log(`[lich] CANH BAO kho tep: ${String(kq.so_mat_tep)} tep mat, `
          + `${String(kq.so_duong_dan_xau)} duong dan xau. Chay `
          + '`npm run sap_xep_tep` de xem chi tiet.');
      }
    } catch (loi) {
      await nha_viec(ma_sap_xep);
      ghi_log(`[lich] LOI khi sap xep kho tep: ${(loi as Error).message}`);
    }
  }

  // Xu ly ky luat tu dong, MOI NGAY MOT LAN (chu cong ty chon: quet hang ngay, loi nhac nho gui
  // email luon). Gom vi pham cua thang HOM QUA (cong_ngay(-1)) — de tren ranh gioi thang van
  // chot dung thang truoc. Chay hang ngay cho tha ca thang hien tai: bat l01 nguoi vi pham la
  // ho so cap nhat, nguoi lao dong nhan email som (khong doi het thang).
  //
  // An toan khi chay lai moi ngay: `quet_vi_pham` dung `on conflict do nothing`;
  // `gom_va_xu_ly_thang` upsert theo (nguoi, ky, muc do), CAP NHAT LAI ho so tu dong theo so
  // lieu moi (di muon them thi tien phat tang), giu nguyen ho so nguoi da quyet, va KHONG gui
  // lai email/push da gui. Khoa `ky_luat_ngay:<hom qua>` dam bao mot ngay chi chay mot lan.
  const thang_kl = cong_ngay(hom_nay, -1).slice(0, 7);
  const ma_kl = `ky_luat_ngay:${cong_ngay(hom_nay, -1)}`;
  if (await nhan_viec(ma_kl)) {
    try {
      const ph = await quet_vi_pham(thang_kl, null);
      const gom = await gom_va_xu_ly_thang(thang_kl, { tu_dong: true });
      await ghi_ket_qua(ma_kl,
        `ky ${thang_kl}: phat hien ${String(ph.so_moi)} vi pham, gom ${String(gom.so_ho_so)} ho so `
        + `(nhac ${String(gom.so_nhac_nho)}, giam thuong ${String(gom.so_giam_thuong)}, `
        + `cho duyet ${String(gom.so_cho_duyet)})`);
      if (gom.so_cho_duyet > 0) {
        ghi_log(`[lich] ky luat ${thang_kl}: ${String(gom.so_cho_duyet)} ho so cho duyet`);
      }
    } catch (loi) {
      await nha_viec(ma_kl);
      ghi_log(`[lich] LOI khi xu ly ky luat ${thang_kl}: ${(loi as Error).message}`);
    }
  }


  const ma_don = `don_outbox:${hom_nay.slice(0, 7)}-tuan${Math.ceil(Number(hom_nay.slice(8)) / 7)}`;
  if (await nhan_viec(ma_don)) {
    try {
      const so = await don_su_kien_cu(30);
      await ghi_ket_qua(ma_don, `da don ${so} su kien`);
      if (so > 0) ghi_log(`[lich] da don ${so} su kien cu trong hop thu di`);
    } catch (loi) {
      await nha_viec(ma_don);
      ghi_log(`[lich] LOI khi don hop thu di: ${(loi as Error).message}`);
    }
  }
}

/** Bat bo lich. Goi mot lan khi khoi dong may chu. */
export function bat_lich(ghi_log: (s: string, ...t: unknown[]) => void = console.log): void {
  if (bo_hen !== null) return;

  const vong = (): void => {
    chay_mot_vong(ghi_log).catch((loi: unknown) => {
      ghi_log(`[lich] LOI khong mong doi: ${(loi as Error).message}`);
    });
  };

  bo_hen = setInterval(vong, CHU_KY_PHUT * 60 * 1000);
  bo_hen.unref();
  // Chay ngay mot vong khi khoi dong de bu ngay bi bo qua luc may chu dung.
  setTimeout(vong, 5_000).unref();
}

export function dung_lich(): void {
  if (bo_hen !== null) {
    clearInterval(bo_hen);
    bo_hen = null;
  }
}

/** Kiem tra ngay hom qua da duoc chot chua — dung cho endpoint /health chi tiet. */
export async function da_chot_hom_qua(bay_gio: Date = new Date()): Promise<boolean> {
  const hom_qua = cong_ngay(ngay_dia_phuong(bay_gio), -1);
  const dong = await truy_van_mot<{ ma_viec: string }>(
    'select ma_viec from cong_viec_da_chay where ma_viec = $1',
    [`chot_ngay:${hom_qua}`],
  );
  return dong !== null;
}
