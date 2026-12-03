// Kiem phat di muon bang so tinh tay. Day la cho tru tien nguoi lao dong nen moi con so
// mong doi deu dan giai duoc.
import './moi_truong_kiem_thu.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  tinh_phat_di_muon, gio_sang_phut, nop_truoc_han, yeu_cau_don_mien_cua_thang,
} from '../src/luong/phat_di_muon.ts';

// 08:00 vao chuan; 08:10 bat dau 50k; 08:30 bat dau nua ngay.
const CH = {
  bat: true,
  moc_50k_phut: 8 * 60 + 10, // 490
  moc_nua_ngay_phut: 8 * 60 + 30, // 510
  muc_50k: 50000,
  mien_moi_thang: 3,
};

test('tat cong tac -> khong phat gi', () => {
  const kq = tinh_phat_di_muon(
    [{ phut_trong_ngay: 9 * 60, co_don_truoc_han: false }],
    { ...CH, bat: false },
  );
  assert.deepEqual(kq, {
    so_lan_50k: 0, so_lan_50k_phat: 0, so_lan_nua_ngay: 0, so_lan_mien: 0, tien_50k: 0,
  });
});

test('vao truoc 08:10 -> khong phat', () => {
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 8 * 60 + 0, co_don_truoc_han: false },  // 08:00
    { phut_trong_ngay: 8 * 60 + 9, co_don_truoc_han: false },  // 08:09
  ], CH);
  assert.equal(kq.so_lan_50k, 0);
  assert.equal(kq.so_lan_nua_ngay, 0);
});

test('08:10–08:29 -> tang 50k; 08:30 tro di -> tang nua ngay', () => {
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 8 * 60 + 10, co_don_truoc_han: false }, // 08:10 -> 50k
    { phut_trong_ngay: 8 * 60 + 29, co_don_truoc_han: false }, // 08:29 -> 50k
    { phut_trong_ngay: 8 * 60 + 30, co_don_truoc_han: false }, // 08:30 -> nua ngay
    { phut_trong_ngay: 9 * 60 + 0, co_don_truoc_han: false },  // 09:00 -> nua ngay
  ], CH);
  assert.equal(kq.so_lan_50k, 2);
  assert.equal(kq.so_lan_nua_ngay, 2);
  assert.equal(kq.so_lan_50k_phat, 2); // khong don -> khong mien
  assert.equal(kq.tien_50k, 100000);
});

test('BC01/L2 — moc 08:11: vao 08:10 KHONG phat, 08:11 moi phat', () => {
  // Moc chinh sach 08:11 (491 phut). Giay da bo o buoc quy ve phut, nen 08:10:xx = 490 < 491.
  const ch_0811 = { ...CH, moc_50k_phut: 8 * 60 + 11 }; // 491
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 8 * 60 + 10, co_don_truoc_han: false }, // 08:10 -> KHONG phat
    { phut_trong_ngay: 8 * 60 + 11, co_don_truoc_han: false }, // 08:11 -> phat 50k
  ], ch_0811);
  assert.equal(kq.so_lan_50k, 1);
  assert.equal(kq.so_lan_50k_phat, 1);
  assert.equal(kq.tien_50k, 50000);
});

test('mien toi da 3 lan/thang cho tang 50k co don', () => {
  const ngay = [
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: true },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: true },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: true },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: true },  // lan thu 4 co don van bi phat
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false }, // khong don -> phat
  ];
  const kq = tinh_phat_di_muon(ngay, CH);
  assert.equal(kq.so_lan_50k, 5);
  assert.equal(kq.so_lan_mien, 3);
  assert.equal(kq.so_lan_50k_phat, 2);
  assert.equal(kq.tien_50k, 100000);
});

test('don KHONG mien duoc tang nua ngay (>= 08:30)', () => {
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 9 * 60, co_don_truoc_han: true }, // co don nhung 09:00 -> van tru nua ngay
  ], CH);
  assert.equal(kq.so_lan_nua_ngay, 1);
  assert.equal(kq.so_lan_mien, 0);
});

test('giai doan an han (yeu_cau_don_mien=false): mien 3 lan/thang KHONG can don', () => {
  const ngay = [
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
  ];
  const kq = tinh_phat_di_muon(ngay, { ...CH, yeu_cau_don_mien: false });
  assert.equal(kq.so_lan_50k, 3);
  assert.equal(kq.so_lan_mien, 3);
  assert.equal(kq.so_lan_50k_phat, 0);
  assert.equal(kq.tien_50k, 0);
});

test('an han: qua 3 lan/thang thi tu lan thu 4 van phat du khong don', () => {
  const ngay = [
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
  ];
  const kq = tinh_phat_di_muon(ngay, { ...CH, yeu_cau_don_mien: false });
  assert.equal(kq.so_lan_mien, 3);
  assert.equal(kq.so_lan_50k_phat, 1);
  assert.equal(kq.tien_50k, 50000);
});

test('an han KHONG mien duoc tang nua ngay (>= 08:30)', () => {
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 9 * 60, co_don_truoc_han: false },
  ], { ...CH, yeu_cau_don_mien: false });
  assert.equal(kq.so_lan_nua_ngay, 1);
  assert.equal(kq.so_lan_mien, 0);
});

test('ky 11/2026 tinh theo mien tu dong: 2 lan muon khong don -> khong phat dong nao', () => {
  const ngay = [
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 25, co_don_truoc_han: false },
  ];
  const ky11 = { ...CH, yeu_cau_don_mien: yeu_cau_don_mien_cua_thang('2026-11') };
  const kq = tinh_phat_di_muon(ngay, ky11);
  assert.equal(kq.so_lan_mien, 2);
  assert.equal(kq.so_lan_50k_phat, 0);
  assert.equal(kq.tien_50k, 0);
});

test('ky 12/2026 giu logic cu: 2 lan muon khong don -> phat ca 2', () => {
  const ngay = [
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
    { phut_trong_ngay: 8 * 60 + 25, co_don_truoc_han: false },
  ];
  const ky12 = { ...CH, yeu_cau_don_mien: yeu_cau_don_mien_cua_thang('2026-12') };
  const kq = tinh_phat_di_muon(ngay, ky12);
  assert.equal(kq.so_lan_mien, 0);
  assert.equal(kq.so_lan_50k_phat, 2);
  assert.equal(kq.tien_50k, 100000);
});

test('bat buoc don (yeu_cau_don_mien=true): khong don -> khong mien', () => {
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 8 * 60 + 15, co_don_truoc_han: false },
  ], { ...CH, yeu_cau_don_mien: true });
  assert.equal(kq.so_lan_mien, 0);
  assert.equal(kq.so_lan_50k_phat, 1);
});

test('moc phat RIENG (ERP100): 08:40 moi phat 50k, 09:00 moi tru nua ngay', () => {
  const ch_erp100 = { ...CH, moc_50k_phut: 8 * 60 + 40, moc_nua_ngay_phut: 9 * 60 };
  const kq = tinh_phat_di_muon([
    { phut_trong_ngay: 8 * 60 + 20, co_don_truoc_han: false }, // 08:20 -> khong phat (< 08:40)
    { phut_trong_ngay: 8 * 60 + 45, co_don_truoc_han: false }, // 08:45 -> tang 50k
    { phut_trong_ngay: 9 * 60 + 5, co_don_truoc_han: false },  // 09:05 -> nua ngay
  ], ch_erp100);
  assert.equal(kq.so_lan_50k, 1);
  assert.equal(kq.so_lan_nua_ngay, 1);
  assert.equal(kq.so_lan_50k_phat, 1);
});

test('gio_sang_phut doc chuoi PG', () => {
  assert.equal(gio_sang_phut('08:10:00'), 490);
  assert.equal(gio_sang_phut('08:30'), 510);
  assert.equal(gio_sang_phut('07:30:00'), 450);
  assert.equal(gio_sang_phut('bậy'), 0);
});

// ============================================================ moc bat buoc don
// Chi dao 03/12/2026: ky 11/2026 mien tu dong 3 lan/thang (khong can don), tu ky 12/2026
// moi quay lai chinh sach chuan (phai co don duyet truoc 07:30).

test('yeu_cau_don_mien_cua_thang: ky 11/2026 mien tu dong, tu ky 12/2026 moi bat buoc don', () => {
  assert.equal(yeu_cau_don_mien_cua_thang('2026-09'), false);
  assert.equal(yeu_cau_don_mien_cua_thang('2026-10'), false);
  assert.equal(yeu_cau_don_mien_cua_thang('2026-11'), false);
  assert.equal(yeu_cau_don_mien_cua_thang('2026-12'), true);
  assert.equal(yeu_cau_don_mien_cua_thang('2027-01'), true);
});

// ============================================================ han nop don
// Gio may cham cong = +7. tao_luc la UTC nen phai tru 7 gio khi dung moc gio VN.

test('nop_truoc_han: don gui trong ngay phai truoc 07:30', () => {
  const ngay = '2026-10-24';
  // 07:29 VN = 00:29 UTC; 07:30 dung han = 00:30 UTC; 07:31 = 00:31 UTC.
  assert.equal(nop_truoc_han(new Date('2026-10-24T00:29:00Z'), ngay, 7, 450), true);
  assert.equal(nop_truoc_han(new Date('2026-10-24T00:30:00Z'), ngay, 7, 450), true);
  assert.equal(nop_truoc_han(new Date('2026-10-24T00:31:00Z'), ngay, 7, 450), false);
  // Gui 06:00 sang cung ngay -> hop le.
  assert.equal(nop_truoc_han(new Date('2026-10-23T23:00:00Z'), ngay, 7, 450), true);
});

test('nop_truoc_han: don gui TOI HOM TRUOC luon hop le (loi so sanh gio tran)', () => {
  // Ca that: don ngay 24/10 gui 23/10 22:16 gio VN = 23/10 15:16 UTC. Cach tinh cu
  // ((tao_luc + 7h)::time = 22:16 <= 07:30 -> sai) tu choi don nay.
  assert.equal(nop_truoc_han(new Date('2026-10-23T15:16:00Z'), '2026-10-24', 7, 450), true);
  // Gui 20 giay truoc nua dem cung van hop le.
  assert.equal(nop_truoc_han(new Date('2026-10-23T16:59:40Z'), '2026-10-24', 7, 450), true);
});

test('nop_truoc_han: don gui SAU ngay di muon thi khong hop le', () => {
  // 24/10 23:59 VN (= 24/10 16:59 UTC) cho ngay 24/10 -> cung ngay, sau han -> sai.
  assert.equal(nop_truoc_han(new Date('2026-10-24T16:59:00Z'), '2026-10-24', 7, 450), false);
  // Gui 25/10 cho ngay 24/10 -> sau ngay -> sai.
  assert.equal(nop_truoc_han(new Date('2026-10-25T01:00:00Z'), '2026-10-24', 7, 450), false);
});

test('nop_truoc_han: doi mui gio may = 0 van dung', () => {
  assert.equal(nop_truoc_han(new Date('2026-10-24T07:20:00Z'), '2026-10-24', 0, 450), true);
  assert.equal(nop_truoc_han(new Date('2026-10-24T07:40:00Z'), '2026-10-24', 0, 450), false);
});
