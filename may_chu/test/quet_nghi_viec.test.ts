// Kiem quy tac danh gia tai khoan Microsoft cua nguoi DA NGHI.
//
// Sai quy tac nay thi mot trong hai chieu deu nguy hiem: bao dong gia moi ngay (roi khong ai
// doc canh bao that), hoac bo sot mot tai khoan con dang nhap duoc cua nguoi da roi cong ty.
import './moi_truong_kiem_thu.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { loi_m365, bo_dau_chuan_hoa, tim_upn_khac, co_loi_m365_tu_sua } =
  await import('../src/nhan_su/quet_nghi_viec.ts');

test('tai khoan con mo -> loi m365_con_mo', () => {
  assert.deepEqual(
    loi_m365({ ton_tai: true, dang_mo: true, so_giay_phep: 0 }),
    ['m365_con_mo'],
  );
});

test('tai khoan da khoa nhung con giay phep -> loi m365_con_giay_phep', () => {
  assert.deepEqual(
    loi_m365({ ton_tai: true, dang_mo: false, so_giay_phep: 2 }),
    ['m365_con_giay_phep'],
  );
});

test('con mo VA con giay phep -> bao ca hai (cach sua khac nhau)', () => {
  assert.deepEqual(
    loi_m365({ ton_tai: true, dang_mo: true, so_giay_phep: 1 }),
    ['m365_con_mo', 'm365_con_giay_phep'],
  );
});

test('da khoa va het giay phep -> khong loi', () => {
  assert.deepEqual(loi_m365({ ton_tai: true, dang_mo: false, so_giay_phep: 0 }), []);
});

test('tai khoan da xoa han -> khong phai loi (xoa la cach dong chat hon khoa)', () => {
  assert.deepEqual(loi_m365({ ton_tai: false, dang_mo: false, so_giay_phep: 0 }), []);
});

// ---------------------------------------------------------------------------------------------
// Job quet TU XU LY: loi M365 nao thi goi chan dang nhap + rut giay phep, khong chi bao dong.

test('co_loi_m365_tu_sua: con mo / con giay phep / UPN sai deu tu sua duoc', () => {
  assert.equal(co_loi_m365_tu_sua(['m365_con_mo']), true);
  assert.equal(co_loi_m365_tu_sua(['m365_con_giay_phep']), true);
  assert.equal(co_loi_m365_tu_sua(['m365_upn_sai']), true);
});

test('co_loi_m365_tu_sua: loi ERP1 hoac khong co loi thi khong phai viec cua M365', () => {
  assert.equal(co_loi_m365_tu_sua(['erp1_chua_khoa']), false);
  assert.equal(co_loi_m365_tu_sua([]), false);
});

// ---------------------------------------------------------------------------------------------
// UPN luu trong ho so bi sai (thieu dau cham...) -> PATCH 404 ma tai khoan that van mo.
// Da gap that 11/2026: he thong luu minhhuyenkd@ trong khi Entra la minhhuyen.kd@.

test('bo_dau_chuan_hoa: bo dau tieng Viet, ha chu thuong, gop khoang trang', () => {
  assert.equal(bo_dau_chuan_hoa('Nguyễn  Minh Huyền'), 'nguyen minh huyen');
  assert.equal(bo_dau_chuan_hoa('ĐOÀN Tường Vy'), 'doan tuong vy');
});

test('tim_upn_khac: ten khop duy nhat, UPN khac -> tra UPN that trong Entra', () => {
  const ds = [
    { displayName: 'Nguyễn Minh Huyền', userPrincipalName: 'minhhuyen.kd@tranhoangvietnam.com' },
    { displayName: 'Vũ Hoàng Việt', userPrincipalName: 'hoangviet.kd@tranhoangvietnam.com' },
  ];
  assert.equal(
    tim_upn_khac(ds, 'Nguyễn Minh Huyền', 'minhhuyenkd@tranhoangvietnam.com'),
    'minhhuyen.kd@tranhoangvietnam.com',
  );
});

test('tim_upn_khac: UPN dang luu dung thi khong co gi de sua', () => {
  const ds = [{ displayName: 'Nguyễn Minh Huyền', userPrincipalName: 'minhhuyen.kd@tranhoangvietnam.com' }];
  assert.equal(tim_upn_khac(ds, 'Nguyễn Minh Huyền', 'minhhuyen.kd@tranhoangvietnam.com'), null);
});

test('tim_upn_khac: nhieu nguoi cung ten -> khong doan', () => {
  const ds = [
    { displayName: 'Nguyễn Văn A', userPrincipalName: 'a1@tranhoangvietnam.com' },
    { displayName: 'Nguyễn Văn A', userPrincipalName: 'a2@tranhoangvietnam.com' },
  ];
  assert.equal(tim_upn_khac(ds, 'Nguyễn Văn A', 'a0@tranhoangvietnam.com'), null);
});

test('tim_upn_khac: khong co ten trong Entra (da xoa han) -> null', () => {
  const ds = [{ displayName: 'Ai Đó', userPrincipalName: 'ai.do@tranhoangvietnam.com' }];
  assert.equal(tim_upn_khac(ds, 'Nguyễn Văn A', 'a0@tranhoangvietnam.com'), null);
});

test('tim_upn_khac: khac dau / hoa thuong van khop', () => {
  const ds = [{ displayName: 'VU HOANG VIET', userPrincipalName: 'hoangviet.kd@tranhoangvietnam.com' }];
  assert.equal(
    tim_upn_khac(ds, 'Vũ Hoàng Việt', 'hoangvietkd@tranhoangvietnam.com'),
    'hoangviet.kd@tranhoangvietnam.com',
  );
});
