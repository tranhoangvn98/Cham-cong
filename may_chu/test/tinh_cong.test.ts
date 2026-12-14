// Kiem thu quy tac tinh cong — phan sinh ra tien luong, phai chac tung tinh huong.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env['JWT_SECRET'] ??= 'khoa_kiem_thu_du_dai_de_khong_bi_tu_choi_0001';
process.env['DATABASE_URL'] ??= 'postgres://khong_dung@localhost:5432/khong_dung';
process.env['DEVICE_TZ_OFFSET_HOURS'] ??= '7';

// Kieu chi ton tai luc bien dich nen import tinh duoc; gia tri phai import dong
// vi module cau_hinh doc bien moi truong khi nap.
import type { CaLam, KhoangLamThem } from '../src/cong/quy_tac_tinh_cong.ts';

const { tinh_cong_ngay, khoang_lay_quet, ca_cua_ngay, buoi_lam_bu_da_lam, ngay_ngoai_thoi_gian_lam_viec } = await import('../src/cong/quy_tac_tinh_cong.ts');
const { moc_thoi_gian } = await import('../src/tien_ich/thoi_gian.ts');

/** Ca hanh chinh 08:00-17:00, nghi trua 12:00-13:30, T2-T6. */
const CA_HC = {
  gio_vao: '08:00', gio_ra: '17:00',
  nghi_tu: '12:00', nghi_den: '13:30',
  dung_sai_muon_phut: 5, dung_sai_som_phut: 5, nguong_ot_phut: 30,
  qua_dem: false, phut_du_cong: 420, cac_ngay_lam: [1, 2, 3, 4, 5],
} satisfies CaLam;

// 2026-08-06 la Thu Nam (ngay lam viec). 2026-08-08 la Thu Bay (nghi tuan).
const T5 = '2026-08-06';
const T7 = '2026-08-08';

function q(ngay: string, ...gio: string[]) {
  return gio.map((g) => moc_thoi_gian(ngay, g));
}

/** Mot don lam them da duyet, viet gon cho de doc trong bai kiem. */
function ot(...cap: [string, string][]): KhoangLamThem[] {
  return cap.map(([gio_bat_dau, gio_ket_thuc]) => ({ gio_bat_dau, gio_ket_thuc }));
}

function co_ban(ngay: string, ca: CaLam | null, quet: Date[]) {
  return {
    ngay, ca, quet,
    nghi_phep: null, ngay_le: null, giai_trinh: null, cong_tac: null,
    lam_remote: false, ve_som: false,
    lam_them: [] as KhoangLamThem[],
  };
}

test('ngay du cong binh thuong: 08:00-17:00 = 540 phut tho - 90 nghi = 450', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '17:00')));
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.phut_lam, 450);
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.phut_ve_som, 0);
  assert.equal(kq.phut_ot, 0);
  assert.equal(kq.so_cong, 1);
});

test('den som khong duoc tinh them cong (kep vao khung ca)', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '07:00', '17:00')));
  assert.equal(kq.phut_lam, 450, 'den som 1 tieng khong lam tang cong');
  assert.equal(kq.phut_muon, 0);
});

test('di muon trong dung sai 5 phut: khong tinh phat', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:05', '17:00')));
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.phut_lam, 445);
});

test('di muon vuot dung sai: chi tinh phan vuot', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:20', '17:00')));
  assert.equal(kq.phut_muon, 15, '20 phut muon - 5 phut dung sai');
  assert.equal(kq.phut_lam, 430);
  assert.match(kq.ghi_chu ?? '', /Di muon 15 phut/);
});

// Nguong moi (chu cong ty chot): dung_sai 10 -> ca 08:00 tinh muon TU 08:11:00. Giay truoc do
// KHONG tinh (so_phut lam tron xuong).
const CA_HC_10 = { ...CA_HC, dung_sai_muon_phut: 10 } satisfies CaLam;

test('nguong 08:11:00 — 08:10:59 chua tinh muon', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC_10, q(T5, '08:10:59', '17:00')));
  assert.equal(kq.phut_muon, 0, '08:10:59 van trong dung sai (lam tron xuong = 10 phut)');
});

test('nguong 08:11:00 — dung 08:11:00 tinh muon 1 phut', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC_10, q(T5, '08:11:00', '17:00')));
  assert.equal(kq.phut_muon, 1, 'tu 08:11:00 bat dau tinh vi pham');
});

test('nguong 08:11:00 — 08:06 khong con bi tinh muon', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC_10, q(T5, '08:06', '17:00')));
  assert.equal(kq.phut_muon, 0, '08:06 nam trong dung sai 10 phut');
});

test('ve som vuot dung sai: ghi nhan ve som nhung KHONG tru cong (con o buoi chieu)', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '16:00')));
  assert.equal(kq.phut_ve_som, 55, '60 phut som - 5 phut dung sai');
  assert.equal(kq.phut_lam, 390, 'so phut lam thuc te van la 390');
  assert.equal(kq.so_cong, 1, 've luc 16:00 van co mat ca hai buoi -> du cong, chi bi phat tien');
});

test('di muon nhieu nhung du ca hai buoi: du cong (khong tru cong, phat tien tinh ben luong)', () => {
  // Vao 09:08 (muon > 1 tieng), lam den 17:00: van co mat ca buoi sang lan buoi chieu.
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '09:08', '17:00')));
  assert.equal(kq.so_cong, 1, 'di muon khong lam tut so cong');
  assert.match(kq.ghi_chu ?? '', /Di muon 63 phut/);
});

test('chi lam buoi chieu (vao 14:00): nghi ca sang -> 0.5 cong', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '14:00', '17:00')));
  assert.equal(kq.so_cong, 0.5, 'vang han buoi sang, du buoi chieu');
});

test('chi lam buoi sang, ve luc 12:00 (nghi ca chieu): 0.5 cong', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '12:00')));
  assert.equal(kq.so_cong, 0.5, 'du buoi sang, vang han buoi chieu');
});

// ==================================================================================
// OT CHI TINH KHI CO DON LAM THEM DA DUYET.
//
// Truoc ban nay, o lai qua `nguong_ot_phut` la tu dong thanh OT. Mot he thong tu ket
// luan "o lai muon = lam them" la tu tao ra nghia vu tra tien tu mot lan quet the —
// va tren du lieu that, gio quet cuoi cung thuong la luc roi toa nha chu khong phai
// luc ngung lam viec.
// ==================================================================================

test('OT: o lai den 19:00 nhung KHONG co don -> 0 OT, va phai co ghi chu', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '19:00')));
  assert.equal(kq.phut_ot, 0, 'khong dang ky thi khong duoc tinh');
  assert.equal(kq.phut_lam, 450, 'cong chuan van kep trong khung ca');
  assert.match(kq.ghi_chu ?? '', /khong co don lam them/, 'khong duoc im lang');
  assert.match(kq.ghi_chu ?? '', /120 phut/, 'phai noi ro o lai bao lau');
});

test('OT: co don 17:00-19:00 va o lai den 19:00 -> 120 phut', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '19:00')),
    lam_them: ot(['17:00', '19:00']),
  });
  assert.equal(kq.phut_ot, 120);
  assert.equal(kq.phut_lam, 450, 'OT khong cong vao cong chuan');
  assert.equal(kq.so_cong, 1);
});

test('OT la GIAO: dang ky 17:00-19:00 nhung ve luc 18:00 -> chi 60 phut', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '18:00')),
    lam_them: ot(['17:00', '19:00']),
  });
  assert.equal(kq.phut_ot, 60, 'don la ke hoach, khong phai ket qua');
});

test('OT la GIAO: dang ky nhung khong o lai -> 0 phut', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '17:00')),
    lam_them: ot(['17:00', '19:00']),
  });
  assert.equal(kq.phut_ot, 0);
});

test('OT: hai don chong nhau trong mot ngay khong duoc tinh hai lan', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '20:00')),
    lam_them: ot(['17:00', '18:30'], ['18:00', '20:00']),
  });
  assert.equal(kq.phut_ot, 180, 'hop nhat thanh 17:00-20:00, khong phai 90 + 120');
});

test('OT: don 20 phut van duoc tinh — nguong_ot_phut khong con chan', () => {
  // Nguong ton tai de loc nhieu cho mot phep suy doan tu dong. Khi can cu la mot don
  // da duyet thi loc nua la sai: khong ai giai thich duoc "duyet roi ma van 0 phut".
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '17:20')),
    lam_them: ot(['17:00', '17:20']),
  });
  assert.equal(kq.phut_ot, 20);
});

test('OT: don trum gio nghi trua phai TRU gio nghi', () => {
  // Don lam them ca ngay (ngay le), 08:00-17:00 = 540 phut, tru 90 phut nghi trua.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '17:00')),
    ngay_le: { huong_luong: true },
    lam_them: ot(['08:00', '17:00']),
  });
  assert.equal(kq.phut_ot, 450, 'khong duoc tra tien cho 90 phut nghi trua');
});

test('OT: ket qua duyet nhung KHONG co luot quet -> tinh theo gio dang ky (YC 09/10/2026)', () => {
  // Nguoi lam OT ngay le ma khong quet the (may hong / lam ngoai van phong). Ket qua OT
  // da duyet kem anh minh chung -> phut OT = gio dang ky, tru gio nghi trua.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    ngay_le: { huong_luong: true },
    lam_them: ot(['08:00', '17:00']),
  });
  assert.equal(kq.trang_thai, 'ngay_le');
  assert.equal(kq.phut_ot, 450, '08:00-17:00 tru 90 phut nghi trua');
  assert.equal(kq.so_cong, 1, 'ngay le huong luong van 1 cong');
});

test('OT: khong quet ca ngay thuong -> van vang, nhung OT theo gio dang ky duoc tinh', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    lam_them: ot(['17:00', '19:00']),
  });
  assert.equal(kq.trang_thai, 'vang');
  assert.equal(kq.so_cong, 0);
  assert.equal(kq.phut_ot, 120, 'ket qua duyet la bang chung lam viec');
});

test('OT: khong quet nhung dang ky ngoai gio nghi trua thi khong tru gi', () => {
  // Thu Bay: khoang OT 08:00-12:00 nam TRUOC gio nghi trua -> khong tru phut nao.
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_HC, []),
    lam_them: ot(['08:00', '12:00']),
  });
  assert.equal(kq.trang_thai, 'nghi_tuan');
  assert.equal(kq.phut_ot, 240);
});

// ----------------------------------------------------------------------------------
// NHAN SU TRUNG QUOC (lich nghi le 'tq'): gio nhap trong don la GIO BAC KINH (+8),
// con lan quet / moc he thong la mui gio may cham cong (+7). Don 18:00-19:33 Bac Kinh
// phai doi ve 17:00-18:33 gio he thong truoc khi giao voi thoi gian co mat.
// ----------------------------------------------------------------------------------
const CA_TQ = {
  gio_vao: '08:00', gio_ra: '17:00',
  nghi_tu: '11:00', nghi_den: '12:30',
  dung_sai_muon_phut: 5, dung_sai_som_phut: 5, nguong_ot_phut: 30,
  qua_dem: false, phut_du_cong: 420, cac_ngay_lam: [0, 1, 2, 3, 4, 5, 6],
} satisfies CaLam;

test('OT TQ: don ghi gio Bac Kinh 18:00-19:33, quet ra 18:33 he thong -> 93 phut (khong phai 33)', () => {
  // So lieu that cua Van Anh 12/11/2026: quet 07:55:42 - 18:33:24 (gio he thong +7);
  // tren tab TQ hien thi 08:55:42 - 19:33:24 gio Bac Kinh.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_TQ, q(T5, '07:55:42', '18:33:24')),
    lich_nghi_ma: 'tq',
    lam_them: ot(['18:00', '19:33']),
  });
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.phut_ot, 93, '17:00 -> 18:33:24 gio he thong = 93 phut 24 giay');
});

test('OT TQ: cung don do nhung KHONG co lich tq -> van tinh 33 phut (logic VN khong doi)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_TQ, q(T5, '07:55:42', '18:33:24')),
    lich_nghi_ma: 'vn',
    lam_them: ot(['18:00', '19:33']),
  });
  assert.equal(kq.phut_ot, 33, '18:00 -> 18:33:24 gio he thong');
});

test('OT TQ: khong co lan quet -> van tru gio nghi theo gio Bac Kinh da doi', () => {
  // Ca ngay nghi le, khong quet: tinh theo gio dang ky (17:00-18:33 gio he thong) = 93 phut.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_TQ, []),
    lich_nghi_ma: 'tq',
    ngay_le: { huong_luong: true },
    lam_them: ot(['18:00', '19:33']),
  });
  assert.equal(kq.trang_thai, 'ngay_le');
  assert.equal(kq.phut_ot, 93);
});

test('OT TQ: KHONG can cu gio khai bao — khai 17:00-18:45 nhung quet ra 19:10 -> 130 phut', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_TQ, q(T5, '08:00', '19:10')),
    lich_nghi_ma: 'tq',
    lam_them: ot(['17:00', '18:45']),
  });
  assert.equal(kq.phut_ot, 130, 'gio tan ca 17:00 -> quet ra 19:10, bo qua moc cuoi 18:45 trong don');
});

test('OT TQ: khai den 20:30 nhung quet ra 18:45 -> chi 105 phut (theo gio checkout)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_TQ, q(T5, '08:00', '18:45')),
    lich_nghi_ma: 'tq',
    lam_them: ot(['18:00', '20:30']),
  });
  assert.equal(kq.phut_ot, 105, 'khong tra theo gio khai bao 20:30');
});

test('OT TQ ngay NGHI (CN voi ca T2-T7): dung moc khai bao, khong co gio tan ca lam moc', () => {
  const CN = '2026-08-09';
  const kq = tinh_cong_ngay({
    ...co_ban(CN, { ...CA_TQ, cac_ngay_lam: [1, 2, 3, 4, 5, 6] }, q(CN, '09:00', '11:00')),
    lich_nghi_ma: 'tq',
    lam_them: ot(['09:00', '11:00']),
  });
  // Don gio Bac Kinh 09:00-11:00 = 08:00-10:00 gio he thong; quet 09:00-11:00 -> giao 60 phut.
  assert.equal(kq.phut_ot, 60);
});

test('nhieu lan quet trong ngay: lay som nhat va muon nhat', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '12:01', '13:29', '17:02')));
  assert.equal(kq.gio_vao?.getTime(), moc_thoi_gian(T5, '08:00').getTime());
  assert.equal(kq.gio_ra?.getTime(), moc_thoi_gian(T5, '17:02').getTime());
  assert.equal(kq.phut_lam, 450);
});

test('chi co 1 lan quet: khong tinh duoc gio lam, co ghi chu canh bao', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00')));
  assert.equal(kq.phut_lam, 0);
  assert.equal(kq.so_cong, 0);
  assert.match(kq.ghi_chu ?? '', /thieu gio ra/);
});

test('khong co lan quet nao trong ngay lam viec: vang', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, []));
  assert.equal(kq.trang_thai, 'vang');
  assert.equal(kq.so_cong, 0);
  assert.equal(kq.gio_vao, null);
});

test('nghi trua chi bi tru khi khoang lam that su trum gio nghi', () => {
  // Lam buoi sang 08:00-11:30, khong trum 12:00-13:30
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '11:30')));
  assert.equal(kq.phut_lam, 210, 'khong bi tru 90 phut nghi trua');
  assert.equal(kq.so_cong, 0.5);
});

test('nghi trua bi tru mot phan khi ra giua gio nghi', () => {
  // 08:00 -> 12:30: tho 270 phut, giao voi nghi (12:00-12:30) = 30 phut
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:00', '12:30')));
  assert.equal(kq.phut_lam, 240);
});

test('chua gan ca: chi tinh tong thoi gian, khong phat muon/som', () => {
  const kq = tinh_cong_ngay(co_ban(T5, null, q(T5, '09:30', '18:00')));
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.phut_lam, 510);
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.phut_ve_som, 0);
  assert.equal(kq.phut_ot, 0);
  assert.equal(kq.so_cong, 1);
  assert.match(kq.ghi_chu ?? '', /chua duoc gan ca/);
});

test('chua gan ca: van tinh OT neu co don da duyet', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, null, q(T5, '09:30', '18:00')),
    lam_them: ot(['17:00', '18:00']),
  });
  assert.equal(kq.phut_ot, 60, 'khong co ca thi khong co gio nghi de tru');
});

test('ngay nghi tuan khong quet: nghi_tuan, 0 cong', () => {
  const kq = tinh_cong_ngay(co_ban(T7, CA_HC, []));
  assert.equal(kq.trang_thai, 'nghi_tuan');
  assert.equal(kq.so_cong, 0);
});

test('lam viec ngay nghi tuan KHONG co don: 0 OT, ghi chu noi ro', () => {
  const kq = tinh_cong_ngay(co_ban(T7, CA_HC, q(T7, '09:00', '12:00')));
  assert.equal(kq.trang_thai, 'nghi_tuan');
  assert.equal(kq.phut_lam, 180, 'van ghi nhan da co mat bao lau');
  assert.equal(kq.phut_ot, 0, 'nhung khong tra tien khi chua dang ky');
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.so_cong, 0);
  assert.match(kq.ghi_chu ?? '', /nghi tuan/);
  assert.match(kq.ghi_chu ?? '', /khong co don lam them/);
});

test('lam viec ngay nghi tuan CO don: tinh phan da dang ky', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_HC, q(T7, '09:00', '12:00')),
    lam_them: ot(['09:00', '12:00']),
  });
  assert.equal(kq.trang_thai, 'nghi_tuan');
  assert.equal(kq.phut_ot, 180);
  assert.equal(kq.so_cong, 0, 'ngay nghi tuan van khong sinh cong chuan');
});

test('ngay le huong luong: 1 cong du khong di lam', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    ngay_le: { huong_luong: true },
  });
  assert.equal(kq.trang_thai, 'ngay_le');
  assert.equal(kq.so_cong, 1);
});

// ----------------------------------------------------------------------------------
// Nguoi vao sau mot ngay (vd sau ngay nghi le) KHONG duoc cong cua ngay do — Loi 4 BC 02.

test('ngay_ngoai_thoi_gian_lam_viec: truoc ngay vao thi loai, sau ngay vao thi tinh', () => {
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-01', '2026-09-05', null), true);
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-05', '2026-09-05', null), false);
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-06', '2026-09-05', null), false);
});

test('ngay_ngoai_thoi_gian_lam_viec: sau ngay nghi viec thi loai', () => {
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-20', '2026-09-01', '2026-09-18'), true);
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-18', '2026-09-01', '2026-09-18'), false);
});

test('ngay_ngoai_thoi_gian_lam_viec: ngay vao/nghi trong thi khong chan gi', () => {
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-10', null, null), false);
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-10', '', ''), false);
  assert.equal(ngay_ngoai_thoi_gian_lam_viec('2026-09-10', '2026-09-01', '2026-09-30'), false);
});

test('lam viec ngay le KHONG co don: 0 OT, ghi chu noi ro', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '17:00')),
    ngay_le: { huong_luong: true },
  });
  assert.equal(kq.trang_thai, 'ngay_le');
  assert.equal(kq.so_cong, 1);
  assert.equal(kq.phut_lam, 450, 'van ghi nhan da lam bao lau');
  assert.equal(kq.phut_ot, 0);
  assert.match(kq.ghi_chu ?? '', /khong co don lam them/);
});

test('nghi phep co luong: 1 cong; nua ngay: 0.5 cong', () => {
  const ca_ngay = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'phep_nam', nua_ngay: false },
  });
  assert.equal(ca_ngay.trang_thai, 'nghi_phep');
  assert.equal(ca_ngay.so_cong, 1);

  const nua = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'phep_nam', nua_ngay: true },
  });
  assert.equal(nua.so_cong, 0.5);
});

test('nghi phep ma van den lam, khong co don lam them: 0 OT', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '12:00')),
    nghi_phep: { loai: 'phep_nam', nua_ngay: false },
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
  assert.equal(kq.phut_ot, 0);
  assert.match(kq.ghi_chu ?? '', /khong co don lam them/);
});

test('nghi khong luong ca ngay: 0 cong, nhan rieng', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'khong_luong', nua_ngay: false },
  });
  // Nghi khong luong co nhan rieng, khong gop vao 'nghi_phep' (Loi 6, BC so 02).
  assert.equal(kq.trang_thai, 'nghi_khong_luong');
  assert.equal(kq.so_cong, 0);
});

test('nghi khong luong NUA ngay: 0 cong (khong tra du 0,5)', () => {
  // Loi 5, BC so 02: truoc day nua ngay khong luong duoc 0,5 cong -> tra du. Phai la 0.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'khong_luong', nua_ngay: true },
  });
  assert.equal(kq.trang_thai, 'nghi_khong_luong');
  assert.equal(kq.so_cong, 0);
});

test('nghi phep CO luong nua ngay: 0,5 cong', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'phep_nam', nua_ngay: true },
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
  assert.equal(kq.so_cong, 0.5);
});

test('nghi phep uu tien cao hon ngay le', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'phep_nam', nua_ngay: false },
    ngay_le: { huong_luong: true },
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
});

test('don giai trinh da duyet ghi de gio vao/ra — KHONG danh dau sua tay', () => {
  // Quen quet ra, chi co 1 moc 08:00; giai trinh de xuat ra 17:00
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00')),
    giai_trinh: { gio_vao_de_xuat: null, gio_ra_de_xuat: '17:00' },
  });
  // Don giai trinh da duyet la logic he thong (tai lap duoc), khong phai sua tay.
  assert.equal(kq.co_dieu_chinh, false);
  assert.equal(kq.phut_lam, 450);
  assert.equal(kq.so_cong, 1);
  assert.match(kq.ghi_chu ?? '', /giai trinh/);
});

test('giai trinh ca hai moc khi quen quet ca ngay — KHONG danh dau sua tay', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    giai_trinh: { gio_vao_de_xuat: '08:00', gio_ra_de_xuat: '17:00' },
  });
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.phut_lam, 450);
  assert.equal(kq.co_dieu_chinh, false);
  assert.match(kq.ghi_chu ?? '', /giai trinh/);
});

// ---------------------------------------------------------------- ca dem
const CA_DEM = {
  gio_vao: '22:00', gio_ra: '06:00',
  nghi_tu: '02:00', nghi_den: '02:30',
  dung_sai_muon_phut: 5, dung_sai_som_phut: 5, nguong_ot_phut: 30,
  qua_dem: true, phut_du_cong: 420, cac_ngay_lam: [1, 2, 3, 4, 5],
} satisfies CaLam;

test('ca dem: quet 22:00 hom truoc, 06:00 hom sau = 480 phut - 30 nghi = 450', () => {
  const quet = [moc_thoi_gian(T5, '22:00'), moc_thoi_gian(T5, '06:00', 1)];
  const kq = tinh_cong_ngay(co_ban(T5, CA_DEM, quet));
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.phut_lam, 450);
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.so_cong, 1);
});

test('ca dem: di muon tinh dung theo gio vao 22:00', () => {
  const quet = [moc_thoi_gian(T5, '22:30'), moc_thoi_gian(T5, '06:00', 1)];
  const kq = tinh_cong_ngay(co_ban(T5, CA_DEM, quet));
  assert.equal(kq.phut_muon, 25);
});

test('ca dem: nghi giua ca (02:00-02:30 ngay hom sau) bi tru dung', () => {
  const quet = [moc_thoi_gian(T5, '22:00'), moc_thoi_gian(T5, '03:00', 1)];
  const kq = tinh_cong_ngay(co_ban(T5, CA_DEM, quet));
  // 22:00 -> 03:00 = 300 phut tho, tru 30 phut nghi = 270
  assert.equal(kq.phut_lam, 270);
});

test('ca dem: don lam them sau nua dem thuoc ngay hom sau', () => {
  // Khoang dang ky '06:00'-'08:00' nho hon gio vao ca (22:00) nen duoc hieu la ngay hom sau —
  // cung quy uoc voi gio nghi giua ca.
  const quet = [moc_thoi_gian(T5, '22:00'), moc_thoi_gian(T5, '08:00', 1)];
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_DEM, quet),
    lam_them: ot(['06:00', '08:00']),
  });
  assert.equal(kq.phut_ot, 120);
});

test('khoang_lay_quet: ca thuong dung dung mot ngay theo lich', () => {
  const k = khoang_lay_quet(T5, CA_HC);
  assert.equal(k.tu.getTime(), moc_thoi_gian(T5, '00:00').getTime());
  assert.equal(k.den.getTime(), moc_thoi_gian(T5, '00:00', 1).getTime());
});

test('khoang_lay_quet: ca dem mo rong sang ngay hom sau', () => {
  const k = khoang_lay_quet(T5, CA_DEM);
  assert.equal(k.tu.getTime(), moc_thoi_gian(T5, '19:00').getTime(), '3h truoc gio vao');
  assert.equal(k.den.getTime(), moc_thoi_gian(T5, '11:00', 1).getTime(), '5h sau gio ra');
});

// ==================================================================================
// Khung gio rieng theo thu — che do T2-T6 ca ngay + SANG THU BAY (hop dong lao dong
// pho bien o Viet Nam: 08:00-12:00 va 13:30-17:30, thu Bay chi lam buoi sang).
// Khong co co che nay thi moi thu Bay ca cong ty bi ghi "ve som 330 phut".
// ==================================================================================

/** Ca theo hop dong: T2-T7, rieng T7 chi 08:00-12:00 va tinh 0,5 cong. */
const CA_HD = {
  gio_vao: '08:00', gio_ra: '17:30',
  nghi_tu: '12:00', nghi_den: '13:30',
  dung_sai_muon_phut: 5, dung_sai_som_phut: 5, nguong_ot_phut: 30,
  qua_dem: false, phut_du_cong: 480, cac_ngay_lam: [1, 2, 3, 4, 5, 6],
  theo_thu: [
    { thu: 6, gio_vao: '08:00', gio_ra: '12:00', nghi_tu: null, nghi_den: null, phut_du_cong: 480 },
  ],
} satisfies CaLam;

test('theo thu: T2-T6 van dung khung gio goc cua ca', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HD, q(T5, '08:00', '17:30')));
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.phut_lam, 480, '570 phut tho - 90 phut nghi trua');
  assert.equal(kq.phut_ve_som, 0);
  assert.equal(kq.so_cong, 1);
});

test('theo thu: sang T7 lam du 08:00-12:00 -> KHONG ve som, 0,5 cong', () => {
  const kq = tinh_cong_ngay(co_ban(T7, CA_HD, q(T7, '08:00', '12:00')));
  assert.equal(kq.trang_thai, 'co_mat', 'T7 nam trong cac_ngay_lam nen la ngay di lam');
  assert.equal(kq.phut_lam, 240, 'khung gio T7 khong co gio nghi trua');
  assert.equal(kq.phut_ve_som, 0, 've luc 12:00 la dung gio tan ca cua thu Bay');
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.phut_ot, 0);
  assert.equal(kq.so_cong, 0.5, '240 phut / nguong 480 -> nua cong');
});

test('theo thu: T7 ve som that (11:00) van ghi nhan ve som nhung KHONG tru cong', () => {
  const kq = tinh_cong_ngay(co_ban(T7, CA_HD, q(T7, '08:00', '11:00')));
  assert.equal(kq.phut_ve_som, 55, '60 phut som - 5 phut dung sai');
  assert.equal(kq.phut_lam, 180, 'so phut lam thuc te van la 180');
  assert.equal(kq.so_cong, 0.5, 'T7 mot buoi: co mat thi du 0,5 cong, ve som chi bi phat tien');
});

test('theo thu: lam qua trua T7 KHONG co don -> 0 OT', () => {
  const kq = tinh_cong_ngay(co_ban(T7, CA_HD, q(T7, '08:00', '14:00')));
  assert.equal(kq.phut_lam, 240, 'kep trong khung ca: chi tinh toi 12:00');
  assert.equal(kq.phut_ot, 0);
  assert.match(kq.ghi_chu ?? '', /khong co don lam them/);
});

test('theo thu: lam qua trua T7 CO don -> tinh theo don', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_HD, q(T7, '08:00', '14:00')),
    lam_them: ot(['12:00', '14:00']),
  });
  assert.equal(kq.phut_lam, 240);
  assert.equal(kq.phut_ot, 120, 'khung gio T7 khong khai gio nghi nen khong tru gi');
});

test('theo thu: khong khai thu nao thi ca chay y het truoc day', () => {
  const khong_khai = { ...CA_HD, theo_thu: [] } satisfies CaLam;
  const kq = tinh_cong_ngay(co_ban(T7, khong_khai, q(T7, '08:00', '12:00')));
  assert.equal(kq.phut_ve_som, 325, '17:30 - 12:00 = 330 phut, tru 5 phut dung sai');
  assert.equal(kq.so_cong, 0.5, '240 phut lam / nguong 480');
});

test('theo thu: ngay le van uu tien hon khung gio rieng', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_HD, q(T7, '08:00', '12:00')),
    ngay_le: { huong_luong: true },
  });
  assert.equal(kq.trang_thai, 'ngay_le');
  assert.equal(kq.phut_ot, 0, 'lam ngay le ma khong dang ky thi khong tinh OT');
  assert.equal(kq.so_cong, 1);
});

test('ca_cua_ngay: tra dung khung gio cua thu, khong doi dung sai va ngay lam', () => {
  const t7 = ca_cua_ngay(CA_HD, T7);
  assert.equal(t7?.gio_ra, '12:00');
  assert.equal(t7?.nghi_tu, null);
  assert.equal(t7?.dung_sai_muon_phut, 5, 'chinh sach chung, khong doi theo thu');
  assert.deepEqual(t7?.cac_ngay_lam, [1, 2, 3, 4, 5, 6]);

  const t5 = ca_cua_ngay(CA_HD, T5);
  assert.equal(t5?.gio_ra, '17:30', 'thu khong khai -> khung gio goc');
  assert.equal(ca_cua_ngay(null, T7), null);
});

// ==================================================================== ngay di cong tac
//
// Truoc khi co nhanh nay, mot nguoi di cong tac ca tuan hien la VANG ca tuan: khong co lan
// quet nao, va bo tinh cong khong biet ly do. Ke toan nhin bang do thi tru cong that.

test('cong tac: khong co lan quet nao van duoc mot cong, khong phai vang', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    cong_tac: { noi_den: 'Hà Nội' },
  });
  assert.equal(kq.trang_thai, 'cong_tac');
  assert.equal(kq.so_cong, 1);
  assert.equal(kq.phut_muon, 0, 'khong co gio chuan de doi chieu thi khong duoc phat di muon');
  assert.equal(kq.phut_ve_som, 0);
  assert.match(kq.ghi_chu ?? '', /Hà Nội/, 'ghi chu phai noi di dau');
});

test('cong tac: khong co noi den van chay, ghi chu goi la "Di cong tac"', () => {
  const kq = tinh_cong_ngay({ ...co_ban(T5, CA_HC, []), cong_tac: { noi_den: null } });
  assert.equal(kq.trang_thai, 'cong_tac');
  assert.equal(kq.so_cong, 1);
});

test('cong tac: co quet the trong ngay cong tac thi ghi chu lai, khong bao loi', () => {
  // Ghe qua van phong roi di la chuyen binh thuong. Mot lan quet trong ngay cong tac la thong
  // tin, khong phai loi.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '09:00')),
    cong_tac: { noi_den: 'Đà Nẵng' },
  });
  assert.equal(kq.trang_thai, 'cong_tac');
  assert.equal(kq.so_cong, 1);
  assert.match(kq.ghi_chu ?? '', /quet the/i);
});

test('cong tac: co don lam them thi van tinh OT', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '19:00')),
    cong_tac: { noi_den: 'Hải Phòng' },
    lam_them: ot(['17:00', '19:00']),
  });
  assert.equal(kq.trang_thai, 'cong_tac');
  assert.equal(kq.so_cong, 1);
  assert.equal(kq.phut_ot, 120);
});

test('cong tac: NGHI PHEP thang cong tac', () => {
  // Hai don trum cung mot ngay la du lieu mau thuan. Nghi phep la thu nguoi lao dong duoc
  // huong nen no thang — va con so cong khong bi tinh hai lan.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'phep_nam', nua_ngay: false },
    cong_tac: { noi_den: 'Hà Nội' },
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
});

test('cong tac: NGAY LE thang cong tac', () => {
  // Cong tac trum mot ngay le thi nguoi do van duoc huong ngay le.
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    ngay_le: { huong_luong: true },
    cong_tac: { noi_den: 'Hà Nội' },
  });
  assert.equal(kq.trang_thai, 'ngay_le');
});

test('cong tac: NGAY NGHI TUAN thang cong tac', () => {
  // Cong tac vao ngay nghi tuan khong bien ngay do thanh ngay cong. Neu that su lam viec hom
  // do thi co lan quet, va OT tinh theo don lam them da duyet.
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_HC, []),
    cong_tac: { noi_den: 'Hà Nội' },
  });
  assert.equal(kq.trang_thai, 'nghi_tuan');
  assert.equal(kq.so_cong, 0);
});

// ==================================================================== ngay lam Remote
//
// Giong cong tac: nguoi lam tu xa khong quet may o van phong, nen khong co don da duyet thi ho
// hien la VANG ca ngay va ke toan tru cong that. Don duyet phai bien ngay do thanh mot cong tron.

test('lam remote: khong co lan quet nao van duoc mot cong, khong phai vang', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    lam_remote: true,
  });
  assert.equal(kq.trang_thai, 'lam_remote');
  assert.equal(kq.so_cong, 1);
  assert.equal(kq.phut_muon, 0, 'khong co gio chuan de doi chieu thi khong duoc phat di muon');
  assert.equal(kq.phut_ve_som, 0);
  assert.match(kq.ghi_chu ?? '', /Remote/);
});

test('lam remote: co quet may trong ngay chi ghi chu, khong bao loi', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '09:00')),
    lam_remote: true,
  });
  assert.equal(kq.trang_thai, 'lam_remote');
  assert.equal(kq.so_cong, 1);
  assert.match(kq.ghi_chu ?? '', /quẹt máy/i);
});

test('lam remote: NGHI PHEP thang', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'phep_nam', nua_ngay: false },
    lam_remote: true,
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
});

test('lam remote: CONG TAC thang (uu tien hon khi ca hai trum cung ngay)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    cong_tac: { noi_den: 'Hà Nội' },
    lam_remote: true,
  });
  assert.equal(kq.trang_thai, 'cong_tac');
});

test('lam remote: NGAY NGHI TUAN thang — khong thanh ngay cong', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_HC, []),
    lam_remote: true,
  });
  assert.equal(kq.trang_thai, 'nghi_tuan');
  assert.equal(kq.so_cong, 0);
});

// ==================================================================== don xin ve som
//
// Don `ve_som` DA DUYET mien luat "ve som qua 30 phut mat nua ngay cong" — giong muc
// mien_ve_som cua so ngoai le. Gio ra that van ghi nhan nhu thuong.

test('don ve som: da duyet thi ve som qua 30 phut khong mat nua ngay cong', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, q(T5_T9, '08:00', '16:10')),
    ve_som: true,
  });
  assert.equal(kq.so_cong, 1, 'co don da duyet -> khong mat nua ngay cong buoi chieu');
  assert.match(kq.ghi_chu ?? '', /về sớm đã duyệt/);
  assert.match(kq.ghi_chu ?? '', /Ve som 45 phut/);
});

test('don ve som: khong co don thi ve som qua 30 phut van mat nua ngay nhu cu', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, q(T5_T9, '08:00', '16:10')),
    ve_som: false,
  });
  assert.equal(kq.so_cong, 0.5);
  assert.match(kq.ghi_chu ?? '', /Mất nửa ngày công buổi chiều/);
});

test('don ve som: khong mien phat DI MUON — chi mien phan ve som', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, q(T5_T9, '08:45', '16:10')),
    ve_som: true,
  });
  assert.equal(kq.so_cong, 0.5, 'di muon qua 30 phut van mat buoi sang, don ve som khong cuu duoc');
  assert.match(kq.ghi_chu ?? '', /Mất nửa ngày công buổi sáng/);
});

// ================================================================ lam bu (YC-03)
test('lam bu — di lam CHIEU thu Bay (ra >= 13h) -> duoc 0,5 buoi chieu', () => {
  assert.equal(buoi_lam_bu_da_lam('chieu', 'co_mat', 8, 17, 0.5), true);
});

test('lam bu — chi lam SANG thu Bay (ra ~12h) -> KHONG duoc buoi chieu', () => {
  assert.equal(buoi_lam_bu_da_lam('chieu', 'co_mat', 8, 12, 0.5), false);
});

test('lam bu — nghi PHEP co luong da duyet -> duoc mien (0,5) ca sang lan chieu', () => {
  assert.equal(buoi_lam_bu_da_lam('chieu', 'nghi_phep', null, null, 0.5), true);
  assert.equal(buoi_lam_bu_da_lam('sang', 'nghi_phep', null, null, 0.5), true);
});

test('lam bu — nghi KHONG luong / vang -> KHONG duoc cong buoi bu', () => {
  assert.equal(buoi_lam_bu_da_lam('chieu', 'nghi_khong_luong', null, null, 0), false);
  assert.equal(buoi_lam_bu_da_lam('chieu', 'vang', null, null, 0), false);
});

test('lam bu — co mat CA NGAY (so_cong >= 1) -> ca hai buoi deu duoc', () => {
  assert.equal(buoi_lam_bu_da_lam('sang', 'co_mat', 8, 18, 1), true);
  assert.equal(buoi_lam_bu_da_lam('chieu', 'co_mat', 8, 18, 1), true);
});

test('lam bu — buoi SANG: vao truoc 12h -> duoc; vao chieu -> khong', () => {
  assert.equal(buoi_lam_bu_da_lam('sang', 'co_mat', 8, null, 0.5), true);
  assert.equal(buoi_lam_bu_da_lam('sang', 'co_mat', 14, null, 0.5), false);
});

// --- Nua ngay nghi (phep/khong luong) + di lam nua ngay con lai (ap dung toan cong ty) ---
// Ngay THUONG hai buoi: nua ngay nghi phep + buoi con lai di lam thi buoi lam VAN duoc tinh cong.
test('nua ngay phep co luong + di lam buoi chieu -> 1.0 (0.5 phep + 0.5 chieu)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '13:27', '18:40')),
    nghi_phep: { loai: 'nam', nua_ngay: true },
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
  assert.equal(kq.so_cong, 1);
});

test('nua ngay phep co luong + KHONG di lam -> giu 0.5', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'nam', nua_ngay: true },
  });
  assert.equal(kq.so_cong, 0.5);
});

test('nghi KHONG luong nua ngay + di lam buoi chieu -> 0.5 (nhat quan, chi tinh buoi lam)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '13:27', '18:40')),
    nghi_phep: { loai: 'khong_luong', nua_ngay: true },
  });
  assert.equal(kq.trang_thai, 'nghi_khong_luong');
  assert.equal(kq.so_cong, 0.5);
});

test('nghi KHONG luong nua ngay + KHONG di lam -> 0 (khong tra du - Loi 5 BC-02)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'khong_luong', nua_ngay: true },
  });
  assert.equal(kq.so_cong, 0);
});

// Quet CHOM sang buoi kia vai phut khong duoc tinh tron ca buoi do: nua ngay nghi da duyet
// chi con mot buoi de kiem cong. Truong hop that: Trần Minh Anh 23/09/2026 — nghi khong
// luong nua ngay, quet 08:00-13:49 (sang tron + 19 phut chom sang buoi chieu) -> 0,5.
test('nghi khong luong nua ngay + quet chom sang buoi kia -> van 0.5, khong thanh 1', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '13:49')),
    nghi_phep: { loai: 'khong_luong', nua_ngay: true },
  });
  assert.equal(kq.trang_thai, 'nghi_khong_luong');
  assert.equal(kq.so_cong, 0.5);
});

test('nghi phep co luong nua ngay + di lam CA NGAY -> van chi 1.0 (khong vuot)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, q(T5, '08:00', '17:00')),
    nghi_phep: { loai: 'nam', nua_ngay: true },
  });
  assert.equal(kq.trang_thai, 'nghi_phep');
  assert.equal(kq.so_cong, 1);
});

test('phep ca ngay van 1.0 (fix nua ngay khong dung cham ngay ca ngay)', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5, CA_HC, []),
    nghi_phep: { loai: 'nam', nua_ngay: false },
  });
  assert.equal(kq.so_cong, 1);
});

test('T7 mot buoi (khong gio nghi): nua ngay phep + di lam sang -> giu 0.5, khong cong du', () => {
  const CA_T7 = {
    ...CA_HC, gio_ra: '12:00', nghi_tu: null, nghi_den: null,
    phut_du_cong: 480, cac_ngay_lam: [1, 2, 3, 4, 5, 6],
  } satisfies CaLam;
  const kq = tinh_cong_ngay({
    ...co_ban(T7, CA_T7, q(T7, '08:00', '12:10')),
    nghi_phep: { loai: 'nam', nua_ngay: true },
  });
  assert.equal(kq.so_cong, 0.5);
});

// ==================================================================================
// CHINH SACH CONG MOI TU 01/09/2026 (migration 097): di muon / ve som QUA 30 phut mat
// nua ngay cong. Trong 30 phut khong anh huong gi. Chi ap cho ngay HAI BUOI (co gio
// nghi trua); ngay truoc 01/09 giu quy tac cu. So ngoai le bo qua luat nay.
// ==================================================================================

const T5_T9 = '2026-09-03'; // Thu Nam, sau ngay ap dung chinh sach moi

test('chinh sach moi: di muon trong 30 phut van du cong', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_HC, q(T5_T9, '08:30', '17:00')));
  assert.equal(kq.so_cong, 1);
});

test('chinh sach moi: tu 08:31 vao lam mat nua ngay cong (buoi sang)', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_HC, q(T5_T9, '08:31', '17:00')));
  assert.equal(kq.so_cong, 0.5);
  assert.match(kq.ghi_chu ?? '', /Mất nửa ngày công buổi sáng/);
});

test('chinh sach moi: ve som trong 30 phut van du cong (ca tan 17:00 -> tu 16:30)', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_HC, q(T5_T9, '08:00', '16:30')));
  assert.equal(kq.so_cong, 1);
});

test('chinh sach moi: ve som qua 30 phut mat nua ngay cong (buoi chieu)', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_HC, q(T5_T9, '08:00', '16:29')));
  assert.equal(kq.so_cong, 0.5);
  assert.match(kq.ghi_chu ?? '', /Mất nửa ngày công buổi chiều/);
});

test('chinh sach moi: ca tan 17:30 — truoc 16:59 mat nua ngay, dung 17:00 van du (moc chu neu)', () => {
  const CA_1730 = { ...CA_HC, gio_ra: '17:30' } satisfies CaLam;
  const du = tinh_cong_ngay(co_ban(T5_T9, CA_1730, q(T5_T9, '08:00', '17:00')));
  assert.equal(du.so_cong, 1, 've 17:00 = ve som dung 30 phut -> du cong');
  const mat = tinh_cong_ngay(co_ban(T5_T9, CA_1730, q(T5_T9, '08:00', '16:59')));
  assert.equal(mat.so_cong, 0.5, 've truoc 16:59 -> mat nua ngay cong');
});

test('chinh sach moi: vua di muon vua ve som qua 30 phut cung ngay -> 0 cong', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_HC, q(T5_T9, '08:40', '16:20')));
  assert.equal(kq.so_cong, 0);
});

test('chinh sach moi: chi ap tu 01/09 — ngay truoc do giu quy tac cu', () => {
  const kq = tinh_cong_ngay(co_ban(T5, CA_HC, q(T5, '08:40', '17:00')));
  assert.equal(kq.so_cong, 1, 'truoc 01/09 di muon khong lam tut so cong');
});

test('chinh sach moi: T7 mot buoi (khong gio nghi trua) khong bi ap luat mat nua ngay', () => {
  const T7_T9 = '2026-09-05'; // thu Bay
  const kq = tinh_cong_ngay(co_ban(T7_T9, CA_HD, q(T7_T9, '08:45', '12:00')));
  assert.equal(kq.so_cong, 0.5, 'ngay mot buoi tinh theo so phut nhu cu');
});

test('chinh sach moi: ngoai le mien di muon — di muon qua 30 phut khong mat nua ngay', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, q(T5_T9, '08:45', '17:00')),
    ngoai_le: { mien_di_muon: true, mien_ve_som: false, mien_vang: false, ghi_chu: 'Bão Hà Nội' },
  });
  assert.equal(kq.so_cong, 1);
});

test('chinh sach moi: ngoai le mien ve som — ve som qua 30 phut khong mat nua ngay', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, q(T5_T9, '08:00', '16:10')),
    ngoai_le: { mien_di_muon: false, mien_ve_som: true, mien_vang: false, ghi_chu: null },
  });
  assert.equal(kq.so_cong, 1);
});

test('ngoai le mien vang: khong quet may duoc tinh 1 cong, khong phai vang', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, []),
    ngoai_le: { mien_di_muon: true, mien_ve_som: true, mien_vang: true, ghi_chu: 'Bão tại Hà Nội' },
  });
  assert.equal(kq.trang_thai, 'ngoai_le');
  assert.equal(kq.so_cong, 1);
  assert.match(kq.ghi_chu ?? '', /Bão tại Hà Nội/);
});

test('ngoai le mien vang khong bat: khong quet may van la vang 0 cong', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, []),
    ngoai_le: { mien_di_muon: true, mien_ve_som: true, mien_vang: false, ghi_chu: 'Chỉ miễn đi muộn' },
  });
  assert.equal(kq.trang_thai, 'vang');
  assert.equal(kq.so_cong, 0);
});

test('ngoai le mien vang: nguoi co quet van tinh cong theo gio quet nhu thuong', () => {
  const kq = tinh_cong_ngay({
    ...co_ban(T5_T9, CA_HC, q(T5_T9, '08:00', '17:00')),
    ngoai_le: { mien_di_muon: true, mien_ve_som: true, mien_vang: true, ghi_chu: 'Bão Hà Nội' },
  });
  assert.equal(kq.trang_thai, 'co_mat');
  assert.equal(kq.so_cong, 1);
});

// ==================================================================================
// CA VAO LAM MUON HON GIO CHUNG (migration 117, 02/11/2026). Ba nguoi duoc duyet vao 09:00 /
// 08:30 nhung GIO TAN CA VAN 17:30, moi thu khac y het ca chuan.
//
// Nguong du cong cua ca moi = so phut toi da - 60, giu dung do de cua ca chuan
// (08:00-17:30 nghi 90 phut = 480, dang khai 420):
//   09:00 -> 420 - 60 = 360 | 08:30 -> 450 - 60 = 390.
// De nguyen 420 thi buoi sang cua ca 09:00 (180 phut) tut xuong 0 cong thay vi 0,5.
// ==================================================================================

const CA_0830 = {
  ...CA_HC, gio_vao: '08:30', gio_ra: '17:30',
  dung_sai_muon_phut: 10, phut_du_cong: 390, cac_ngay_lam: [1, 2, 3, 4, 5, 6],
} satisfies CaLam;
const CA_0900 = {
  ...CA_HC, gio_vao: '09:00', gio_ra: '17:30',
  dung_sai_muon_phut: 10, phut_du_cong: 360, cac_ngay_lam: [1, 2, 3, 4, 5, 6],
} satisfies CaLam;

test('ca 09:00: du ca ngay van 1 cong', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_0900, q(T5_T9, '09:00', '17:30')));
  assert.equal(kq.phut_lam, 420);
  assert.equal(kq.phut_muon, 0);
  assert.equal(kq.so_cong, 1);
});

test('ca 09:00: 09:10 chua tinh muon, 09:11 bat dau tinh', () => {
  assert.equal(
    tinh_cong_ngay(co_ban(T5_T9, CA_0900, q(T5_T9, '09:10', '17:30'))).phut_muon, 0,
    '09:10 van trong dung sai 10 phut',
  );
  assert.equal(
    tinh_cong_ngay(co_ban(T5_T9, CA_0900, q(T5_T9, '09:11', '17:30'))).phut_muon, 1,
    'tu 09:11 bat dau tinh di muon',
  );
});

test('ca 09:00: dung 09:30 van du cong, 09:31 mat nua ngay', () => {
  assert.equal(
    tinh_cong_ngay(co_ban(T5_T9, CA_0900, q(T5_T9, '09:30', '17:30'))).so_cong, 1,
    'muon dung 30 phut chua mat cong',
  );
  const mat = tinh_cong_ngay(co_ban(T5_T9, CA_0900, q(T5_T9, '09:31', '17:30')));
  assert.equal(mat.so_cong, 0.5, 'qua 09:30 mat nua ngay cong buoi sang');
  assert.match(mat.ghi_chu ?? '', /Mất nửa ngày công buổi sáng/);
});

test('ca 08:30: 08:40 chua tinh muon, 08:41 bat dau tinh', () => {
  assert.equal(
    tinh_cong_ngay(co_ban(T5_T9, CA_0830, q(T5_T9, '08:40', '17:30'))).phut_muon, 0,
  );
  assert.equal(
    tinh_cong_ngay(co_ban(T5_T9, CA_0830, q(T5_T9, '08:41', '17:30'))).phut_muon, 1,
  );
});

test('ca 08:30: dung 09:00 van du cong, 09:01 mat nua ngay', () => {
  assert.equal(
    tinh_cong_ngay(co_ban(T5_T9, CA_0830, q(T5_T9, '09:00', '17:30'))).so_cong, 1,
  );
  const mat = tinh_cong_ngay(co_ban(T5_T9, CA_0830, q(T5_T9, '09:01', '17:30')));
  assert.equal(mat.so_cong, 0.5);
  assert.match(mat.ghi_chu ?? '', /Mất nửa ngày công buổi sáng/);
});

test('ca 09:00: chi lam buoi sang van 0,5 cong (nguong da ha theo ca)', () => {
  const kq = tinh_cong_ngay(co_ban(T5_T9, CA_0900, q(T5_T9, '09:00', '12:00')));
  assert.equal(kq.so_cong, 0.5, 'de nguong 420 thi 180 phut se ra 0 cong');
});

test('ca 09:00: sang thu Bay 09:00-12:00 la nua cong, khong bi coi la ve som', () => {
  const T7_T9 = '2026-09-05';
  const ca_t7 = {
    ...CA_0900,
    theo_thu: [
      { thu: 6, gio_vao: '09:00', gio_ra: '12:00', nghi_tu: null, nghi_den: null, phut_du_cong: 360 },
    ],
  } satisfies CaLam;
  const kq = tinh_cong_ngay(co_ban(T7_T9, ca_t7, q(T7_T9, '09:00', '12:00')));
  assert.equal(kq.phut_ve_som, 0);
  assert.equal(kq.so_cong, 0.5);
});
