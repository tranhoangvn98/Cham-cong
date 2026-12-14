// Quet nguoi DA NGHI ma tai khoan ERP1 / Microsoft 365 van con mo — va TU XU LY.
//
// VI SAO PHAI CO JOB NAY: nghiep vu nghi viec ghi su kien vao hop thu di, nhung mot su kien
// "da gui thanh cong" chi chung minh BEN NHAN DA TRA LOI 2xx — khong chung minh tai khoan da
// bi khoa. Ba kieu loi da tung xay ra that o he thong nay:
//   * hop thu di tac, su kien nam im (xem v1.122.9) — nguoi nghi van dang nhap duoc;
//   * ben nhan tra 2xx nhung xu ly loi nghiep vu cua no;
//   * su kien bi danh dau bo qua bang tay (vu Quynh Anh, vu ERP147) roi khong ai nhac lai;
//   * UPN luu sai (thieu dau cham) -> PATCH 404, tai khoan that van mo (11/2026).
// Khong co job nay thi ca bon deu chi lo ra khi da qua muon.
//
// Nguon "da nghi" la trang thai trong CHINH he thong cham cong (`dang_hoat_dong = false`) —
// do la noi nghiep vu nghi viec duoc ghi. Moi ngay (lich_chay.ts) job doi chieu trang thai
// THAT tu Entra; thay tai khoan nao con mo / con giay phep thi TU chan dang nhap, thu hoi
// phien, rut giay phep (neu UPN luu sai thi thao tac tren UPN that tim duoc roi sua lai ho
// so). Con lai viec gi khong tu sua duoc (ERP1, Graph loi) moi bao chuong cho HR/admin.
import { cau_hinh } from '../cau_hinh.ts';
import { truy_van } from '../csdl/ket_noi.ts';
import { lay_token_graph } from '../su_kien/gui_email.ts';
import { gui_ngam } from '../su_kien/thong_bao_day.ts';
import { chuan_ngon_ngu, tra_chuoi, type NgonNgu } from '../chuoi/chi_muc.ts';
import { chan_dang_nhap_va_rut_giay_phep } from './ms365.ts';

const HET_GIO_MS = 20_000;

export interface TrangThaiM365 {
  /** Tai khoan co ton tai trong Entra khong. false = da xoa han, coi nhu da dong. */
  ton_tai: boolean;
  dang_mo: boolean;
  so_giay_phep: number;
}

export type LoiNghiViec = 'erp1_chua_khoa' | 'm365_con_mo' | 'm365_con_giay_phep' | 'm365_upn_sai';

/**
 * Danh gia mot tai khoan M365 — ham THUAN de khoa quy tac bang test.
 *
 * Tai khoan khong ton tai KHONG phai loi: xoa han tai khoan la cach dong chat hon khoa.
 * `m365_con_mo` va `m365_con_giay_phep` tach rieng vi cach sua khac nhau (mo khoa vs rut phep),
 * va mot tai khoan da khoa van co the con giay phep.
 */
export function loi_m365(t: TrangThaiM365): LoiNghiViec[] {
  if (!t.ton_tai) return [];
  const loi: LoiNghiViec[] = [];
  if (t.dang_mo) loi.push('m365_con_mo');
  if (t.so_giay_phep > 0) loi.push('m365_con_giay_phep');
  return loi;
}

/** Loi M365 co the TU SUA duoc: chan dang nhap + thu hoi phien + rut giay phep. */
export function co_loi_m365_tu_sua(loi: LoiNghiViec[]): boolean {
  return loi.some((l) => l === 'm365_con_mo' || l === 'm365_con_giay_phep' || l === 'm365_upn_sai');
}

/** Doc trang thai that cua mot tai khoan trong Entra. null = khong doc duoc (mang/quyen). */
async function doc_entra(upn: string): Promise<TrangThaiM365 | null> {
  if (!cau_hinh.ms365_nghi_viec.bat) return null;
  try {
    const token = await lay_token_graph();
    const res = await fetch(
      `${cau_hinh.mail.goc_graph}/users/${encodeURIComponent(upn)}`
      + '?$select=accountEnabled,assignedLicenses',
      { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(HET_GIO_MS) },
    );
    if (res.status === 404) return { ton_tai: false, dang_mo: false, so_giay_phep: 0 };
    if (!res.ok) return null;
    const j = (await res.json().catch(() => ({}))) as {
      accountEnabled?: boolean; assignedLicenses?: unknown[];
    };
    return {
      ton_tai: true,
      dang_mo: j.accountEnabled !== false,
      so_giay_phep: Array.isArray(j.assignedLicenses) ? j.assignedLicenses.length : 0,
    };
  } catch {
    return null;
  }
}

/** Mot tai khoan trong danh sach Entra — du de doi chieu TEN voi UPN. */
export interface UserEntra {
  displayName: string;
  userPrincipalName: string;
}

/** Bo dau tieng Viet + ha chu thuong + gop khoang trang de so khop ten. */
export function bo_dau_chuan_hoa(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tim UPN THAT cua mot nguoi khi UPN dang luu khong ton tai trong Entra.
 *
 * Chi tra khi ten khop DUY NHAT mot tai khoan VA UPN cua no khac UPN dang luu — nhieu
 * nguoi cung ten thi khong doan (tra null). Da gap that: he thong luu `minhhuyenkd@`
 * trong khi Entra la `minhhuyen.kd@` -> moi lan thu hoi PATCH 404, tai khoan that van mo.
 */
export function tim_upn_khac(ds: UserEntra[], ho_ten: string, upn_luu: string): string | null {
  const ten = bo_dau_chuan_hoa(ho_ten);
  if (ten === '') return null;
  const khac = ds.filter((u) => bo_dau_chuan_hoa(u.displayName) === ten)
    .filter((u) => u.userPrincipalName.toLowerCase() !== upn_luu.toLowerCase());
  return khac.length === 1 ? khac[0]!.userPrincipalName : null;
}

/** Doc toan bo tai khoan Entra (toi da 10 trang) — chi goi khi can doi chieu ten. */
async function tai_ds_entra(): Promise<UserEntra[] | null> {
  if (!cau_hinh.ms365_nghi_viec.bat) return null;
  try {
    const token = await lay_token_graph();
    const ds: UserEntra[] = [];
    let url: string | undefined =
      `${cau_hinh.mail.goc_graph}/users?$select=displayName,userPrincipalName&$top=999`;
    for (let trang = 0; trang < 10 && url !== undefined; trang++) {
      const res = await fetch(url, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(HET_GIO_MS),
      });
      if (!res.ok) return null;
      const j = (await res.json().catch(() => ({}))) as {
        value?: { displayName?: string; userPrincipalName?: string }[];
        '@odata.nextLink'?: string;
      };
      for (const u of j.value ?? []) {
        if (u.displayName !== undefined && u.userPrincipalName !== undefined) {
          ds.push({ displayName: u.displayName, userPrincipalName: u.userPrincipalName });
        }
      }
      url = j['@odata.nextLink'];
    }
    return ds;
  } catch {
    return null;
  }
}

export interface DongLoi {
  ma_nv: string;
  ho_ten: string;
  ngay_nghi_viec: string | null;
  upn: string | null;
  /** UPN THAT tim thay trong Entra khi UPN dang luu bi sai (loi `m365_upn_sai`). */
  upn_entra: string | null;
  loi: LoiNghiViec[];
  /** Loi khi lan tu sua vua roi (chan/rut that bai) — de nguoi xu ly biet vi sao. */
  loi_tu_sua: string | null;
  /** Tai khoan M365 khong doc duoc (chua co UPN, Graph loi) — can nguoi kiem tra tay. */
  khong_kiem_tra_duoc: boolean;
}

/** Mot tai khoan da duoc job TU chan dang nhap + rut giay phep trong vong nay. */
export interface DongDaTuSua {
  ma_nv: string;
  ho_ten: string;
  upn: string | null;
}

export interface KetQuaQuetNghiViec {
  so_da_nghi: number;
  /** Con ton dong sau khi tu sua — can nguoi xu ly. */
  so_loi: number;
  /** So tai khoan da tu chan + rut giay phep thanh cong trong vong nay. */
  so_da_tu_sua: number;
  so_khong_kiem_tra_duoc: number;
  ds: DongLoi[];
  ds_da_tu_sua: DongDaTuSua[];
}

/**
 * Mot vong quet. Khong nem loi ra ngoai: job lich khong duoc lam sap gi, va mot tai khoan loi
 * mang khong duoc che mat cac tai khoan con lai.
 */
export async function quet_nghi_viec_chua_khoa(): Promise<KetQuaQuetNghiViec> {
  // CHI KIEM HE THONG DA NOI. Chua khai `ERP1_WEBHOOK_URL` thi he thong CHUA TUNG bao ERP1
  // lan nao — coi do la loi se sinh mot canh bao dung-su-that nhung vo dung moi ngay cho moi
  // nguoi da nghi, va cach chac chan nhat de nhan su bo qua canh bao that.
  const kiem_erp1 = cau_hinh.erp1.webhook_url !== '';
  const kiem_m365 = cau_hinh.ms365_nghi_viec.bat;
  if (!kiem_erp1 && !kiem_m365) {
    return { so_da_nghi: 0, so_loi: 0, so_da_tu_sua: 0, so_khong_kiem_tra_duoc: 0, ds: [], ds_da_tu_sua: [] };
  }

  const ds = await truy_van<{
    ma_nv: string; ho_ten: string; ngay_nghi_viec: string | null;
    email: string | null; email_microsoft: string | null; erp1_da_bao: number;
  }>(
    `select nv.ma_nv, nv.ho_ten, nv.ngay_nghi_viec::text as ngay_nghi_viec,
            nv.email, nd.email_microsoft,
            (select count(*)::int from hop_thu_di h
              where h.loai_su_kien = 'erp1.nhan_su.nghi_viec'
                and h.gui_luc is not null
                and h.du_lieu->>'ma_nv' = nv.ma_nv) as erp1_da_bao
       from nhan_vien nv
       left join nguoi_dung nd on nd.nhan_vien_id = nv.id
      where nv.dang_hoat_dong = false
      order by nv.ngay_nghi_viec desc nulls last, nv.ma_nv`,
  );

  const kq: KetQuaQuetNghiViec = {
    so_da_nghi: ds.length, so_loi: 0, so_da_tu_sua: 0, so_khong_kiem_tra_duoc: 0,
    ds: [], ds_da_tu_sua: [],
  };

  // Danh sach Entra tai LUOI (chi khi gap UPN 404 dau tien): dung de doi chieu ten khi
  // UPN dang luu khong ton tai — phan biet "tai khoan da xoa han" (binh thuong) voi
  // "UPN luu sai, tai khoan that van mo duoi UPN khac" (lo hong da gap that 11/2026).
  let dsEntra: UserEntra[] | null | undefined;

  for (const d of ds) {
    const loi: LoiNghiViec[] = [];
    let upn_entra: string | null = null;

    // ERP1: chua co su kien gui thanh cong nghia la chua ai bao ERP1 khoa tai khoan.
    if (kiem_erp1 && d.erp1_da_bao === 0) loi.push('erp1_chua_khoa');

    // M365: doc trang thai THAT tu Entra, khong suy tu su kien.
    const upn = (d.email_microsoft ?? d.email ?? '').trim();
    let khong_kiem_tra_duoc = false;
    if (kiem_m365) {
      if (upn === '' || !upn.includes('@')) {
        khong_kiem_tra_duoc = true;
      } else {
        const tt = await doc_entra(upn);
        if (tt === null) {
          khong_kiem_tra_duoc = true;
        } else if (!tt.ton_tai) {
          // UPN luu khong co trong Entra. Neu tim thay dung NGUOI NAY duoi UPN khac va
          // tai khoan that con mo / con giay phep -> loi that, sua UPN roi thu hoi lai.
          dsEntra ??= await tai_ds_entra();
          const upnKhac = dsEntra === null ? null : tim_upn_khac(dsEntra, d.ho_ten, upn);
          if (upnKhac !== null) {
            const that = await doc_entra(upnKhac);
            if (that === null) khong_kiem_tra_duoc = true;
            else if (that.ton_tai && (that.dang_mo || that.so_giay_phep > 0)) {
              loi.push('m365_upn_sai');
              upn_entra = upnKhac;
            }
          }
        } else {
          loi.push(...loi_m365(tt));
        }
      }
    }

    // TU XU LY: nguoi da nghi ma tai khoan con mo / con giay phep -> chan dang nhap +
    // thu hoi phien + rut giay phep NGAY trong vong quet. Neu UPN luu sai thi thao tac
    // tren UPN that tim duoc, roi sua lai UPN trong ho so de lan sau khong sai tiep.
    let loi_tu_sua: string | null = null;
    let da_tu_sua = false;
    if (co_loi_m365_tu_sua(loi)) {
      const upnDich = upn_entra ?? upn;
      try {
        await chan_dang_nhap_va_rut_giay_phep(upnDich);
        // Doc lai trang thai THAT sau khi sua: Graph co the tu choi ngam hoac giay phep
        // duoc gan lai. null = khong doc duoc -> tin lan goi sua vua thanh cong.
        const sau = await doc_entra(upnDich);
        const conLai = sau !== null && sau.ton_tai ? loi_m365(sau) : [];
        if (conLai.length > 0) {
          loi.splice(0, loi.length, ...conLai);
        } else {
          if (upn_entra !== null) {
            try {
              await sua_upn_ho_so(d.ma_nv, upn, upn_entra);
            } catch (loiUpn) {
              console.warn(`[quet nghi viec] khong sua duoc UPN ${d.ma_nv}: `
                + `${(loiUpn as Error).message}`);
            }
          }
          da_tu_sua = true;
          loi.length = 0;
        }
      } catch (loiSua) {
        loi_tu_sua = (loiSua as Error).message.slice(0, 300);
      }
    }

    if (da_tu_sua) {
      kq.so_da_tu_sua += 1;
      kq.ds_da_tu_sua.push({
        ma_nv: d.ma_nv,
        ho_ten: d.ho_ten,
        upn: upn_entra ?? (upn === '' ? null : upn),
      });
      continue;
    }

    if (loi.length === 0 && !khong_kiem_tra_duoc) continue;
    if (loi.length > 0) kq.so_loi += 1;
    else kq.so_khong_kiem_tra_duoc += 1;

    kq.ds.push({
      ma_nv: d.ma_nv,
      ho_ten: d.ho_ten,
      ngay_nghi_viec: d.ngay_nghi_viec,
      upn: upn === '' ? null : upn,
      upn_entra,
      loi,
      loi_tu_sua,
      khong_kiem_tra_duoc,
    });
  }

  if (kq.so_loi > 0) await bao_hr(kq);
  return kq;
}

/**
 * Sua UPN luu trong ho so ve UPN THAT tim thay trong Entra (khi UPN cu khong ton tai).
 * Chi update khi gia tri hien tai dung la gia tri SAI; ghi nhat ky thao tac de truy vet.
 */
async function sua_upn_ho_so(ma_nv: string, upn_cu: string, upn_moi: string): Promise<void> {
  await truy_van(
    `update nguoi_dung nd
        set email_microsoft = $2
       from nhan_vien nv
      where nd.nhan_vien_id = nv.id
        and nv.ma_nv = $1
        and (lower(coalesce(nd.email_microsoft, '')) = lower($3)
             or coalesce(nd.email_microsoft, '') = '')`,
    [ma_nv, upn_moi, upn_cu],
  );
  await truy_van(
    `update nhan_vien set email = $2
      where ma_nv = $1 and lower(coalesce(email, '')) = lower($3)`,
    [ma_nv, upn_moi, upn_cu],
  );
  await truy_van(
    `insert into nhat_ky_thao_tac (nguoi_dung_id, hanh_dong, thuc_the, thuc_the_id, chi_tiet)
     values (null, 'danh_ba.sua_upn_entra', 'nhan_vien', $1, $2::jsonb)`,
    [ma_nv, JSON.stringify({ tu: upn_cu, thanh: upn_moi, boi: 'quet_nghi_viec tu dong' })],
  );
}

/** Bao HR/admin danh sach tai khoan chua dong. Mot chuong cho ca danh sach, khong moi nguoi mot cai. */
async function bao_hr(kq: KetQuaQuetNghiViec): Promise<void> {
  const tai_khoan = await truy_van<{ id: string; ngon_ngu: string | null }>(
    `select id, ngon_ngu from nguoi_dung
      where dang_hoat_dong = true and vai_tro in ('admin', 'nhan_su')`,
  );
  if (tai_khoan.length === 0) return;

  const theo_ngon_ngu: Record<NgonNgu, string[]> = { vi: [], zh: [] };
  for (const t of tai_khoan) theo_ngon_ngu[chuan_ngon_ngu(t.ngon_ngu)].push(t.id);

  const mo_ta = (nn: NgonNgu): string => kq.ds
    .filter((d) => d.loi.length > 0)
    .map((d) => {
      const phan = d.loi
        .map((l) => tra_chuoi(nn, ma_khoa_loi(l), { upn: d.upn_entra ?? '' }))
        .join(', ');
      return `${d.ma_nv} ${d.ho_ten}: ${phan}`;
    })
    .join('; ');

  for (const nn of ['vi', 'zh'] as const) {
    const ids = theo_ngon_ngu[nn];
    if (ids.length === 0) continue;
    gui_ngam({
      nguoi_dung_ids: ids,
      tieu_de: tra_chuoi(nn, 'qn_tieu_de'),
      noi_dung: tra_chuoi(nn, 'qn_noi_dung', { so: kq.so_loi, danh_sach: mo_ta(nn) }),
      du_lieu: { man: 'nhan-vien' },
    });
  }
}

function ma_khoa_loi(
  loi: LoiNghiViec,
): 'qn_loi_erp1' | 'qn_loi_m365_mo' | 'qn_loi_m365_phep' | 'qn_loi_upn_sai' {
  if (loi === 'erp1_chua_khoa') return 'qn_loi_erp1';
  if (loi === 'm365_con_mo') return 'qn_loi_m365_mo';
  if (loi === 'm365_con_giay_phep') return 'qn_loi_m365_phep';
  return 'qn_loi_upn_sai';
}
