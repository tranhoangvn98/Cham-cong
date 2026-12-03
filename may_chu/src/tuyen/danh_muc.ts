// API danh muc cho webapp HR: phong ban, ca lam, nhan vien, thiet bi, dia diem,
// ngay le, nguoi dung. Toan bo yeu cau vai tro nhan_su tro len.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { truy_van, truy_van_mot, thuc_thi, trong_giao_dich } from '../csdl/ket_noi.ts';
import { can_admin, can_dang_nhap, can_nhan_su, nguoi_dung_hien_tai } from '../bao_mat/xac_thuc.ts';
import { bam_mat_khau, LoiMatKhau } from '../bao_mat/mat_khau.ts';
import { chan_quan_tri_cua_cu } from '../bao_mat/cong_sso.ts';
import { ket_qua_lenh_hien_thi, lenh_dong_bo_gio } from '../adms/giao_thuc.ts';
import { xep_lenh } from '../adms/tuyen.ts';
import { cau_hinh, OFFSET_MAY_MS } from '../cau_hinh.ts';
import { tinh_lai_khoang } from '../cong/tinh_cong.ts';
import { ghi_nhat_ky } from '../tien_ich/nhat_ky.ts';
import { ghi_su_kien } from '../su_kien/hop_thu_di.ts';
import { cho_nghi_viec } from '../nhan_su/nghi_viec.ts';
import { dam_bao_quy_trinh_tu_qd } from '../thoi_viec/quy_trinh.ts';
import { ngay_dia_phuong } from '../tien_ich/thoi_gian.ts';
import { dong_bo_thu_muc_nhan_vien } from '../ho_so/sap_xep_tep.ts';
import { PHAM_VI, la_pham_vi, sinh_khoa } from '../bao_mat/khoa_api.ts';
import { doc_danh_sach_ip } from '../tien_ich/dia_chi_ip.ts';
import {
  chuoi, chuoi_bat_buoc, gio, luan_ly, ngay, ngay_bat_buoc, so_nguyen, so_thuc,
  than, trong_tap, uuid, uuid_bat_buoc, LoiDauVao, LoiKhongTim, LoiXungDot,
} from '../tien_ich/kiem_tra.ts';
import {
  doi_soat, gan_bo_ma_nhan_su, gan_ma, ma_cua_nhan_vien, thu_hoi_ma, tim_theo_ma,
} from '../dinh_danh/nghiep_vu.ts';
import { CAC_HE_THONG, MA_CAC_HE_THONG } from '../dinh_danh/he_thong.ts';
import { cap_pin, doc_dai_pin, goi_y_pin } from '../dinh_danh/cap_pin.ts';
import { doi_chieu_may } from '../dinh_danh/doi_chieu_may.ts';
import { tao_ho_so_nhan_su } from '../nhan_su/tao_ho_so.ts';
import { dat_lai_mat_khau_ms365, graph_da_cau_hinh } from '../nhan_su/ms365.ts';
import { ten_phong_chuan } from '../nhan_su/ten_phong.ts';
import { LOAI_HOP_DONG_KHOI_TAO, kiem_hop_dong_khoi_tao } from '../nhan_su/hop_dong_khoi_tao.ts';
import { MA_VI_TRI } from '../nhan_su/vi_tri.ts';
import { dong_bo_vi_tri_ho_so } from '../to_chuc/ghi.ts';
import { lich_cua_may } from '../ra_vao/khoa_cua.ts';
import { chuan_ngon_ngu, tra_chuoi, type NgonNgu } from '../chuoi/chi_muc.ts';

// 'cho_duyet' co trong tap hop de admin co the ha ai do ve trang thai cho duyet, nhung
// KHONG duoc dung khi tao tai khoan moi bang tay (xem POST /nguoi-dung).
const VAI_TRO = ['admin', 'nhan_su', 'truong_phong', 'truong_phong_nhan_su',
  'nhan_vien', 'cho_duyet', 'tbks'] as const;

/**
 * Vai tro DOI phai gan voi mot ho so nhan vien.
 *
 * `truong_phong_nhan_su` nam trong danh sach nay: nguoi duoc quyen go ban goc giay to phap
 * ly cua nguoi khac thi nhat ky thao tac phai truy nguoc duoc ve mot con nguoi cu the, chu
 * khong dung lai o mot ten dang nhap.
 */
const VAI_TRO_CAN_HO_SO = ['nhan_vien', 'truong_phong', 'truong_phong_nhan_su'] as const;

function can_ho_so(v: string | null): boolean {
  return (VAI_TRO_CAN_HO_SO as readonly string[]).includes(v ?? '');
}
const VAI_TRO_TAO_MOI = ['admin', 'nhan_su', 'truong_phong', 'truong_phong_nhan_su',
  'nhan_vien', 'tbks'] as const;

export async function tuyen_danh_muc(app: FastifyInstance): Promise<void> {
  // =====================================================================  PHONG BAN
  app.get('/phong-ban', { preHandler: can_dang_nhap }, async () =>
    truy_van(
      `select pb.id, pb.ten, pb.truong_phong_id, nv.ho_ten as truong_phong,
              (select count(*) from nhan_vien x
                where x.phong_ban_id = pb.id and x.dang_hoat_dong = true)::int as so_nhan_vien
         from phong_ban pb
         left join nhan_vien nv on nv.id = pb.truong_phong_id
        order by pb.ten`,
    ),
  );

  app.post('/phong-ban', { preHandler: can_nhan_su }, async (req, res) => {
    const b = than(req.body);
    // Chuan hoa ten (IT -> Phòng IT, XNK -> Phòng XNK…) de khong sinh phong ban trung.
    const ten = ten_phong_chuan(chuoi_bat_buoc(b, 'ten', { toi_da: 120 }));
    const truong_phong_id = uuid(b, 'truong_phong_id');
    const dong = await ghi_bat_trung(
      () => truy_van_mot<{ id: string }>(
        'insert into phong_ban(ten, truong_phong_id) values ($1,$2) returning id',
        [ten, truong_phong_id],
      ),
      'Tên phòng ban đã tồn tại.',
    );
    return res.code(201).send(dong);
  });

  app.patch('/phong-ban/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body);
    const ten_tho = chuoi(b, 'ten', { toi_da: 120 });
    const ten = ten_tho === null ? null : ten_phong_chuan(ten_tho);
    const truong_phong_id = uuid(b, 'truong_phong_id');
    const so = await thuc_thi(
      `update phong_ban
          set ten = coalesce($2, ten),
              truong_phong_id = case when $3::boolean then $4::uuid else truong_phong_id end
        where id = $1`,
      [id, ten, Object.hasOwn(b, 'truong_phong_id'), truong_phong_id],
    );
    if (so === 0) throw new LoiKhongTim('Không tìm thấy phòng ban.');
    return { ok: true };
  });

  // =====================================================================  CA LAM
  app.get('/ca-lam', { preHandler: can_dang_nhap }, async () =>
    truy_van(
      `select c.id, c.ten, c.gio_vao, c.gio_ra, c.nghi_tu, c.nghi_den,
              c.dung_sai_muon_phut, c.dung_sai_som_phut, c.nguong_ot_phut,
              c.qua_dem, c.phut_du_cong, c.cac_ngay_lam, c.dang_hoat_dong,
              coalesce(
                (select json_agg(json_build_object(
                          'thu', t.thu, 'gio_vao', t.gio_vao, 'gio_ra', t.gio_ra,
                          'nghi_tu', t.nghi_tu, 'nghi_den', t.nghi_den,
                          'phut_du_cong', t.phut_du_cong) order by t.thu)
                   from ca_lam_theo_thu t where t.ca_lam_id = c.id),
                '[]'::json) as theo_thu
         from ca_lam c order by c.dang_hoat_dong desc, c.ten`,
    ),
  );

  app.post('/ca-lam', { preHandler: can_nhan_su }, async (req, res) => {
    const b = than(req.body);
    const ts = doc_ca_lam(b);
    const theo_thu = doc_ca_theo_thu(b);
    const dong = await trong_giao_dich(async (khach) => {
      const kq = await khach.query<{ id: string }>(
        `insert into ca_lam
           (ten, gio_vao, gio_ra, nghi_tu, nghi_den, dung_sai_muon_phut, dung_sai_som_phut,
            nguong_ot_phut, qua_dem, phut_du_cong, cac_ngay_lam)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        ts,
      );
      const id = kq.rows[0]?.id as string;
      await ghi_ca_theo_thu(khach, id, theo_thu);
      return { id };
    });
    return res.code(201).send(dong);
  });

  app.put('/ca-lam/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body);
    const ts = doc_ca_lam(b);
    const theo_thu = doc_ca_theo_thu(b);
    const so = await trong_giao_dich(async (khach) => {
      const kq = await khach.query(
        `update ca_lam set ten=$2, gio_vao=$3, gio_ra=$4, nghi_tu=$5, nghi_den=$6,
                dung_sai_muon_phut=$7, dung_sai_som_phut=$8, nguong_ot_phut=$9,
                qua_dem=$10, phut_du_cong=$11, cac_ngay_lam=$12
          where id=$1`,
        [id, ...ts],
      );
      if (kq.rowCount === 0) return 0;
      // Thay the toan bo: than yeu cau la nguon su that cho khung gio rieng cua ca nay.
      await khach.query('delete from ca_lam_theo_thu where ca_lam_id = $1', [id]);
      await ghi_ca_theo_thu(khach, id, theo_thu);
      return kq.rowCount ?? 0;
    });
    if (so === 0) throw new LoiKhongTim('Không tìm thấy ca làm việc.');
    // Doi quy tac ca -> bang cong cu da sai. Nhan su phai tinh lai chu dong
    // (POST /api/bang-cong/tinh-lai) vi co the anh huong hang nghin ngay.
    return { ok: true, luu_y: 'Đổi ca không tự tính lại bảng công cũ. Hãy dùng "Tính lại tháng" ở trang Bảng công.' };
  });

  app.delete('/ca-lam/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    // Khong xoa that (bang cong cu con tham chieu) — chi vo hieu hoa.
    const so = await thuc_thi('update ca_lam set dang_hoat_dong = false where id = $1', [id]);
    if (so === 0) throw new LoiKhongTim('Không tìm thấy ca làm việc.');
    return { ok: true };
  });

  // =====================================================================  NHAN VIEN
  // Danh sach khoi (YC 02 phan A) — cho form ho so + trang chinh sach phu cap theo khoi.
  app.get('/khoi', { preHandler: can_dang_nhap }, async () =>
    truy_van(
      `select id, ma, ma_ngan, ten, ghi_chu, dang_bat, mien_cham_cong
         from khoi order by ma`));

  /**
   * Bat/tat MIEN CHAM CONG cho ca khoi.
   *
   * Cai o day chu khong phai sua tung ho so: ca khoi VP Lang Son khong co may quet, va nguoi
   * vao sau tu dong duoc mien theo khoi thay vi cho nhan su nho tick.
   */
  app.patch('/khoi/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body);
    const mien = luan_ly(b, 'mien_cham_cong', null);
    if (mien === null) throw new LoiDauVao('Thiếu giá trị miễn chấm công.');
    const kq = await truy_van_mot<{ ma: string }>(
      'update khoi set mien_cham_cong = $2 where id = $1 returning ma',
      [id, mien],
    );
    if (kq === null) throw new LoiKhongTim('Không tìm thấy khối.');

    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'sua_khoi_mien_cham_cong', 'khoi', id,
      { ma: kq.ma, mien_cham_cong: mien }, req.ip);
    // Doi co thi bang cong thang nay phai theo: tat co -> sinh lai dong vang; bat co -> xoa
    // dong vang cu. Chi tinh lai nguoi CUA KHOI nay, khong quet ca cong ty.
    const hom_nay = ngay_dia_phuong(new Date());
    const tu = `${hom_nay.slice(0, 7)}-01`;
    const ds = await truy_van<{ id: string }>(
      'select id from nhan_vien where khoi_id = $1', [id]);
    for (const nv of ds) await tinh_lai_khoang(tu, hom_nay, nv.id);
    return { ok: true };
  });

  /**
   * Cap lai mat khau Microsoft 365 cho mot email DA CO tai khoan.
   *
   * Dung dung luc form "Them nhan vien" bao "Email ... da thuoc <ai do>": tai khoan da duoc
   * tao tu lan truoc (thuong la lan truoc bi mat phien giua chung), nen viec can lam la dat lai
   * mat khau khoi tao de ban giao — KHONG tao tai khoan thu hai, KHONG cap them giay phep.
   */
  app.post('/nhan-vien/cap-lai-mat-khau-ms365', { preHandler: can_nhan_su }, async (req) => {
    const email = chuoi_bat_buoc(than(req.body), 'email', { toi_da: 200 }).trim().toLowerCase();
    if (!email.includes('@')) throw new LoiDauVao('Email không hợp lệ.');
    if (!graph_da_cau_hinh()) {
      throw new LoiDauVao('Máy chủ chưa cấu hình Microsoft 365 (thiếu MS_TENANT_ID/CLIENT/SECRET).');
    }
    const kq = await dat_lai_mat_khau_ms365(email).catch((loi: unknown) => {
      // Loi tu Graph (403 thieu quyen, 404 khong co tai khoan, 400 mat khau khong hop le…) —
      // nem thang thong diep that de nguoi lam ho so biet duong xu ly, khong tra "Lỗi hệ thống".
      throw new LoiDauVao((loi as Error).message);
    });
    const nv = await truy_van_mot<{ id: string; ho_ten: string }>(
      'select id, ho_ten from nhan_vien where lower(email) = lower($1) limit 1', [email]);
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'cap_lai_mat_khau_ms365', 'nhan_vien',
      nv?.id ?? null, { email, dang_bi_khoa: kq.dang_bi_khoa }, req.ip);
    return {
      upn: email, mat_khau: kq.mat_khau, dang_bi_khoa: kq.dang_bi_khoa,
      ho_ten: nv?.ho_ten ?? null,
    };
  });

  app.get('/nhan-vien', { preHandler: can_dang_nhap }, async (req) => {
    const q = req.query as Record<string, unknown>;
    const tim = chuoi(q, 'tim', { toi_da: 100 });
    const chi_dang_lam = luan_ly(q, 'chi_dang_lam', true);
    return truy_van(
      `select nv.id, nv.ma_nv, nv.ho_ten, nv.pin_may, nv.ma_erp, nv.ngay_vao,
              nv.so_dien_thoai, nv.email, nv.chuc_danh, nv.vi_tri, nv.duoc_cham_cong_dien_thoai, nv.dang_hoat_dong,
              nv.phong_ban_id, pb.ten as phong_ban,
              nv.ca_lam_id, cl.ten as ca_lam,
              nv.noi_lam_viec_id, nlv.ten as noi_lam_viec, nlv.lich_nghi_ma,
              nv.che_do_luong, nv.khoi_id, k.ten as khoi,
              nv.cong_chuan_thang, nv.so_ngay_nghi_thang,
              nv.mien_cham_cong, coalesce(k.mien_cham_cong, false) as khoi_mien_cham_cong,
              coalesce((select json_agg(json_build_object('id', pb2.id, 'ten', pb2.ten)
                                          order by pb2.ten)
                          from phong_ban_kiem_nhiem pbk
                          join phong_ban pb2 on pb2.id = pbk.phong_ban_id
                         where pbk.nhan_vien_id = nv.id), '[]') as phong_ban_kiem_nhiem,
              -- Mã ở các hệ thống (mã mới nhất mỗi hệ thống) — danh sách cần thấy ngay ai còn
              -- thiếu mã ERP1 / mã ERP cũ, thay vì phải mở từng hồ sơ.
              coalesce((select jsonb_object_agg(x.he_thong, x.ma)
                          from (select distinct on (h.he_thong) h.he_thong, h.ma
                                  from ma_dinh_danh h
                                 where h.nhan_vien_id = nv.id and h.hieu_luc_den is null
                                 order by h.he_thong, h.hieu_luc_tu desc) x), '{}'::jsonb)
                as ma_he_thong,
              (nd.id is not null) as co_tai_khoan
         from nhan_vien nv
         left join phong_ban pb on pb.id = nv.phong_ban_id
         left join ca_lam    cl on cl.id = nv.ca_lam_id
         left join noi_lam_viec nlv on nlv.id = nv.noi_lam_viec_id
         left join khoi k on k.id = nv.khoi_id
         left join nguoi_dung nd on nd.nhan_vien_id = nv.id
        where ($1::boolean is not true or nv.dang_hoat_dong = true)
          and ($2::text is null
               or nv.ho_ten ilike '%' || $2 || '%'
               or nv.ma_nv  ilike '%' || $2 || '%'
               or nv.pin_may = $2)
        order by nv.dang_hoat_dong desc, nv.ho_ten`,
      [chi_dang_lam, tim],
    );
  });

  app.post('/nhan-vien', { preHandler: can_nhan_su }, async (req, res) => {
    const b = than(req.body);
    const ts = doc_nhan_vien(b, true, false);
    // Mot luong duy nhat (26/10/2026): nguoi co quyen nhan su tu them, khong qua buoc duyet.
    // Cac o duoi day la phan con lai cua luong "de nghi" cu, gop thang vao form.
    const ms365_da_co = luan_ly(b, 'ms365_da_co', false) === true;
    const serial_may_cua = chuoi(b, 'serial_may_cua', { toi_da: 64 })
      ?? chuoi(b, 'thiet_bi_serial', { toi_da: 64 });
    const loai_hop_dong = trong_tap(b, 'loai_hop_dong', LOAI_HOP_DONG_KHOI_TAO, { bat_buoc: false });
    const thoi_han_nhap = so_nguyen(b, 'thoi_han_thang', { min: 1, max: 60 });
    kiem_hop_dong_khoi_tao(loai_hop_dong, thoi_han_nhap);
    // Chi hop dong chinh thuc moi co ki han; cac loai khac bo qua so nguoi dung gui len.
    const thoi_han_thang = loai_hop_dong === 'xac_dinh' ? thoi_han_nhap : null;
    const vi_tri_ids = doc_vi_tri_ids(b) ?? [];
    const kq = await tao_ho_so_nhan_su({
      ma_nv: ts[0] === null ? null : String(ts[0]),
      ho_ten: String(ts[1]),
      pin_may: ts[2] === null ? null : String(ts[2]),
      ma_erp: ts[3] === null ? null : String(ts[3]),
      phong_ban_id: ts[4] === null ? null : String(ts[4]),
      ca_lam_id: ts[5] === null ? null : String(ts[5]),
      ngay_vao: ts[6] === null ? null : String(ts[6]),
      so_dien_thoai: ts[7] === null ? null : String(ts[7]),
      email: ts[8] === null ? null : String(ts[8]),
      duoc_cham_cong_dien_thoai: ts[9] === true,
      noi_lam_viec_id: ts[10] === null ? null : String(ts[10]),
      che_do_luong: String(ts[11] ?? 'vn'),
      khoi_id: ts[12] === null ? null : String(ts[12]),
      chuc_danh: ts[13] === null ? null : String(ts[13]),
      vi_tri: ts[14] === null ? null : String(ts[14]),
      cong_chuan_thang: ts[15] === null ? null : Number(ts[15]),
      so_ngay_nghi_thang: ts[17] === null ? null : Number(ts[17]),
      mien_cham_cong: ts[16] === true,
      tu_cap_pin: luan_ly(b, 'tu_cap_pin', false) === true,
      thiet_bi_serial: serial_may_cua,
      // Nguoi da co tai khoan Microsoft (chon tu danh sach da cap giay phep) thi khong tao lai:
      // tao lai se dung do UPN va co the cap nham giay phep cho nguoi khac.
      tao_tk_ms365: luan_ly(b, 'tao_tk_ms365', false) === true && !ms365_da_co,
      ms365_da_co,
      tao_tk_he_thong: luan_ly(b, 'tao_tk_he_thong', false) === true,
      loai_hop_dong,
      thoi_han_thang,
      vi_tri_ids,
      ma_erp1: chuoi(b, 'ma_erp1', { toi_da: 40 }),
      // Nguoi nhan thong bao tai khoan Microsoft + mat khau khoi tao (de ban giao).
      nguoi_tao_id: nguoi_dung_hien_tai(req).sub,
    });

    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'tao_nhan_vien', 'nhan_vien',
      kq.id, { ma_nv: kq.ma_nv }, req.ip);

    // Phong ban kiem nhiem (neu co): ghi sau khi tao ho so thanh cong.
    const ngon_ngu = await ngon_ngu_hien_tai(req);
    const kiem_nhiem = doc_kiem_nhiem(
      b, ts[4] === null ? null : String(ts[4]), ngon_ngu,
    );
    if (kiem_nhiem !== null && kiem_nhiem.length > 0) {
      await chan_ton_tai_phong(kiem_nhiem, ngon_ngu);
      await thuc_thi(
        `insert into phong_ban_kiem_nhiem(nhan_vien_id, phong_ban_id)
         select $1, x from unnest($2::uuid[]) as x on conflict do nothing`,
        [kq.id, kiem_nhiem],
      );
    }

    const ket_qua: Record<string, unknown> = {
      id: kq.id, ma_nv: kq.ma_nv, pin_may: kq.pin_cap, may_da_day: kq.may_da_day,
      viec_id: kq.viec_id,
      so_vi_tri_to_chuc: kq.so_vi_tri_to_chuc,
      so_dau_viec_dinh_ky: kq.so_dau_viec_dinh_ky,
    };
    if (kq.canh_bao.length > 0) ket_qua['canh_bao'] = kq.canh_bao;
    if (kq.tai_khoan_ms365 !== null) {
      ket_qua['tai_khoan_ms365'] = {
        ...kq.tai_khoan_ms365,
        ghi_chu: 'Tài khoản Microsoft sẽ được tạo trong giây lát. Tên đăng nhập + mật khẩu khởi '
          + 'tạo đã gửi vào chuông thông báo của bạn (và chỉ hiện ở đây một lần) — bàn giao cho '
          + 'nhân viên; nhân viên bắt buộc đổi mật khẩu ở lần đăng nhập đầu.',
      };
    }
    if (kq.tai_khoan_he_thong !== null) {
      ket_qua['tai_khoan_he_thong'] = {
        ...kq.tai_khoan_he_thong,
        ghi_chu: 'Tài khoản đăng nhập hệ thống được tạo tự động. Mật khẩu chỉ hiện lần này — '
          + 'nhân viên sẽ đổi ở lần đăng nhập đầu.',
      };
    }
    return res.code(201).send(ket_qua);
  });

  app.put('/nhan-vien/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body);
    const ts = doc_nhan_vien(b, true);
    const ma_moi = String(ts[0]);
    const ten_moi = String(ts[1]);
    const vi_tri_moi = ts[14] === null ? null : String(ts[14]);
    // Doc truoc transaction de bao loi dau vao som (khong vao giao dich roi moi phat hien).
    const ngon_ngu = await ngon_ngu_hien_tai(req);
    const kiem_nhiem = doc_kiem_nhiem(
      b, ts[4] === null ? null : String(ts[4]), ngon_ngu,
    );
    if (kiem_nhiem !== null) await chan_ton_tai_phong(kiem_nhiem, ngon_ngu);

    const kq = await ghi_bat_trung(
      () => trong_giao_dich(async (khach) => {
        // Doc gia tri CU trong cung transaction, `for update`: khong the co ai doi ten xen vao
        // giua luc doc va luc ghi roi ta gui di mot su kien mo ta cai da khong con dung.
        const cu = (
          await khach.query<{ ma_nv: string; ho_ten: string; mien_cham_cong: boolean }>(
            'select ma_nv, ho_ten, mien_cham_cong from nhan_vien where id = $1 for update',
            [id],
          )
        ).rows[0];
        if (cu === undefined) return { thay: false, doi_ma: false, doi_mien: false };

        await khach.query(
          `update nhan_vien set ma_nv=$2, ho_ten=$3, pin_may=$4, ma_erp=$5, phong_ban_id=$6,
                  ca_lam_id=$7, ngay_vao=$8, so_dien_thoai=$9, email=$10,
                  duoc_cham_cong_dien_thoai=$11, noi_lam_viec_id=$12, che_do_luong=$13,
                  khoi_id=$14, chuc_danh=$15, vi_tri=$16, cong_chuan_thang=$17,
                  mien_cham_cong=$18, so_ngay_nghi_thang=$19,
                  cap_nhat_luc=now()
            where id=$1`,
          [id, ...ts],
        );

        // Co cau to chuc: dong bo bac vi tri tu ho so sang bang vi_tri + gan nhan vien.
        await dong_bo_vi_tri_ho_so(khach, id, vi_tri_moi);

        // Phong ban kiem nhiem: than yeu cau la nguon su that — thay the toan bo.
        if (kiem_nhiem !== null) {
          await khach.query('delete from phong_ban_kiem_nhiem where nhan_vien_id = $1', [id]);
          if (kiem_nhiem.length > 0) {
            await khach.query(
              `insert into phong_ban_kiem_nhiem(nhan_vien_id, phong_ban_id)
               select $1, x from unnest($2::uuid[]) as x on conflict do nothing`,
              [id, kiem_nhiem],
            );
          }
        }

        // CHI gui khi ho ten THAT SU doi. Moi lan bam Lưu deu gui mot su kien thi hop thu day
        // nhung dong khong noi len dieu gi, va nguoi doc nhat ky ben cong het nhin ra lan doi
        // ten that.
        if (cu.ho_ten !== ten_moi && cu.ma_nv === ma_moi) {
          await ghi_su_kien('nhan_su.doi_ten', { ma_nv: ma_moi, ho_ten: ten_moi }, khach);
        }
        return {
          thay: true, doi_ma: cu.ma_nv !== ma_moi, ma_cu: cu.ma_nv,
          doi_mien: cu.mien_cham_cong !== (ts[16] === true),
        };
      }),
      'Mã nhân viên hoặc PIN máy đã được dùng cho người khác.',
    );
    if (!kq.thay) throw new LoiKhongTim('Không tìm thấy nhân viên.');

    // Vua doi co MIEN CHAM CONG -> bang cong thang nay phai theo: bat co thi bo dong 'vang'
    // da sinh, tat co thi tinh lai de co dong 'vang' tro lai.
    if (kq.doi_mien) {
      const hom_nay = ngay_dia_phuong(new Date());
      await tinh_lai_khoang(`${hom_nay.slice(0, 7)}-01`, hom_nay, id);
    }

    // Ten thu muc kho tep mang ma nhan vien va ho ten, nen doi hai truong do thi thu muc
    // phai doi theo. KHONG nem loi neu doi cho that bai: `ho_so_tep.ten_luu` van tro dung
    // cho cu nen moi tep van doc duoc, va lan quet dinh ky se sua ten thu muc sau.
    await dong_bo_thu_muc_nhan_vien(id, (m) => { req.log.info(m); });

    // DOI `ma_nv` — hop dong voi cong KHONG co dong tu nao cho viec nay.
    //
    // `ma_nv` la khoa noi hai he thong (`nhan_su.ma` ben cong). Doi no o day thi ban ghi ben
    // cong van mang ma cu, va tai khoan dang nhap cua nguoi do van tro vao ban ghi mang ma cu.
    //
    // Da can nhac va BO hai cach chua:
    //  - Gui `nhan_su.da_tao` voi ma moi: tao them mot ban ghi khong ai tro toi, con tai khoan
    //    van dinh vao ban ghi cu. Them rac, khong sua duoc gi.
    //  - Gui `nghi_viec` ma cu + `da_tao` ma moi: `nghi_viec` VO HIEU HOA tai khoan va thu hoi
    //    moi phien. Doi ma nhan vien khong duoc phep da mot nguoi ra khoi he thong.
    //
    // Nen: khong bia ra su kien, ma ghi lai that ro de co nguoi doi chieu bang tay.
    if (kq.doi_ma) {
      req.log.warn(
        { id, ma_cu: kq.ma_cu, ma_moi },
        'doi ma_nv: ban ghi ben cong van mang ma cu, phai doi chieu bang tay',
      );
      await ghi_nhat_ky(
        nguoi_dung_hien_tai(req).sub, 'doi_ma_nv_lech_cong', 'nhan_vien', id,
        { ma_cu: kq.ma_cu, ma_moi, ghi_chu: 'Cong chua duoc bao — doi chieu bang tay' }, req.ip,
      );
    }

    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'sua_nhan_vien', 'nhan_vien', id, null, req.ip);

    const canh_bao = await ghi_ma_dinh_danh(id, b);
    return canh_bao.length === 0 ? { ok: true } : { ok: true, canh_bao };
  });

  /**
   * XOA HAN mot ho so. Dung de don du lieu thu, khong dung cho nguoi that.
   *
   * Ba hang rao, va moi cai chan mot kieu mat mat khac nhau:
   *
   *   1. PHAI DA CHO NGHI VIEC. Xoa la buoc thu hai co y, khong phai mot nut canh nut sua.
   *   2. KHONG DUOC CO PHIEU LUONG. Da tra luong cho ai thi ho so nguoi do o lai vinh vien —
   *      do la chung tu, khong phai du lieu tien ich.
   *   3. KHONG DUOC CON TAI KHOAN dang nhap. Go tai khoan truoc la mot quyet dinh ve quyen.
   *
   * Va no BAO TRUOC se mat gi: `xac_nhan` khong dat thi chi dem, khong xoa. Xoa mot nhan vien
   * keo theo 21 bang cascade (bang cong, don tu, ho so, KPI...) va set null o 5 bang khac —
   * lan quet o lai nhung thanh vo chu. Con so do phai nhin thay TRUOC khi bam.
   */
  app.delete('/nhan-vien/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const xac_nhan = luan_ly(than(req.body ?? {}), 'xac_nhan', false) === true;

    const nv = await truy_van_mot<{ ma_nv: string; ho_ten: string; dang_hoat_dong: boolean }>(
      'select ma_nv, ho_ten, dang_hoat_dong from nhan_vien where id = $1', [id]);
    if (nv === null) throw new LoiKhongTim('Không tìm thấy nhân viên.');

    const dem = await truy_van_mot<{
      quet: number; cong: number; luong: number; tai_khoan: number; tep: number; don: number;
    }>(
      `select (select count(*) from lan_quet        where nhan_vien_id = $1)::int as quet,
              (select count(*) from bang_cong_ngay  where nhan_vien_id = $1)::int as cong,
              (select count(*) from phieu_luong     where nhan_vien_id = $1)::int as luong,
              (select count(*) from nguoi_dung      where nhan_vien_id = $1)::int as tai_khoan,
              (select count(*) from ho_so_tep       where nhan_vien_id = $1)::int as tep,
              (select count(*) from don_tu          where nhan_vien_id = $1)::int as don`,
      [id]);

    const se_mat = {
      lan_quet_thanh_vo_chu: dem?.quet ?? 0,
      bang_cong_ngay: dem?.cong ?? 0,
      tep_ho_so: dem?.tep ?? 0,
      don_tu: dem?.don ?? 0,
    };

    if (nv.dang_hoat_dong) {
      throw new LoiXungDot(
        `"${nv.ma_nv} — ${nv.ho_ten}" đang làm việc. Cho nghỉ việc trước rồi mới xóa được — `
        + 'xóa là bước thứ hai có ý, không phải một nút cạnh nút sửa.');
    }
    if ((dem?.luong ?? 0) > 0) {
      throw new LoiXungDot(
        `"${nv.ma_nv} — ${nv.ho_ten}" có ${String(dem?.luong ?? 0)} phiếu lương. Đã trả lương `
        + 'cho ai thì hồ sơ người đó ở lại vĩnh viễn — đó là chứng từ. Dùng Cho nghỉ việc.');
    }
    if ((dem?.tai_khoan ?? 0) > 0) {
      throw new LoiXungDot(
        `"${nv.ma_nv} — ${nv.ho_ten}" còn tài khoản đăng nhập. Gỡ tài khoản trước — đó là một `
        + 'quyết định về quyền truy cập, không phải hệ quả phụ của việc xóa hồ sơ.');
    }

    if (!xac_nhan) {
      return { da_xoa: false, ma_nv: nv.ma_nv, ho_ten: nv.ho_ten, se_mat,
        luu_y: 'Chưa xóa gì. Gửi lại kèm xac_nhan = true để xóa thật.' };
    }

    await thuc_thi('delete from nhan_vien where id = $1', [id]);
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'xoa_nhan_vien', 'nhan_vien', id,
      { ma_nv: nv.ma_nv, ho_ten: nv.ho_ten, ...se_mat }, req.ip);
    return { da_xoa: true, ma_nv: nv.ma_nv, ho_ten: nv.ho_ten, se_mat };
  });

  /** Cho nghi viec: giu lai lich su cham cong, chi tat hoat dong. */
  app.post('/nhan-vien/:id/nghi-viec', { preHandler: can_admin }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body ?? {});
    const ngay_nghi = ngay(b, 'ngay_nghi_viec');
    const ket_qua = await trong_giao_dich(async (khach) => {
      const kq = await cho_nghi_viec(khach, id, ngay_nghi);
      if (kq === null) return null;
      // MOT LUONG DUY NHAT: nghỉ không bàn giao vẫn đề lại một quy trình ĐÃ ĐÓNG để báo
      // cáo không còn lỗ hổng "nghỉ việc mà không có quy trình". Mọi mục được bỏ qua kèm
      // lý do; tài khoản đã khóa ngay ở trên nên không phụ thuộc Cổng 2.
      try {
        await khach.query('savepoint quy_trinh_nghi');
        const ngay_dung = ngay_nghi ?? ngay_dia_phuong(new Date());
        const qt = await dam_bao_quy_trinh_tu_qd(khach, id, ngay_dung, {
          hoi_to: true, nguon_tao: 'nghi_khong_ban_giao',
        });
        if (qt.quy_trinh_id !== null) {
          await khach.query(
            `update muc_checklist
                set trang_thai = 'bo_qua',
                    ghi_chu = 'Nghỉ không bàn giao — Nhân sự xác nhận đóng hồ sơ'
              where quy_trinh_id = $1
                and loai_tu_dong in ('nhan_vien','tu_dong','script_cuoi')
                and trang_thai in ('chua','dang')`,
            [qt.quy_trinh_id],
          );
          await khach.query(
            `update quy_trinh_thoi_viec
                set trang_thai = 'da_khoa', lastday_da_chot = true,
                    ngay_lam_viec_cuoi = coalesce(ngay_lam_viec_cuoi, $2::date),
                    nguon_tao = 'nghi_khong_ban_giao',
                    admin_duyet2_id = $3, admin_duyet2_luc = now(), cap_nhat_luc = now()
              where id = $1`,
            [qt.quy_trinh_id, ngay_dung, nguoi_dung_hien_tai(req).sub],
          );
        }
        await khach.query('release savepoint quy_trinh_nghi');
      } catch (loi) {
        // Không để việc ghi nhận quy trình làm hỏng thao tác nghỉ khẩn cấp. Phải rollback
        // về savepoint, nếu không transaction đã ở trạng thái aborted và COMMIT sẽ hỏng.
        await khach.query('rollback to savepoint quy_trinh_nghi');
        req.log.warn({ err: loi }, 'khong ghi duoc quy trinh nghi khong ban giao');
      }
      return kq;
    });
    if (ket_qua === null) throw new LoiKhongTim('Không tìm thấy nhân viên.');
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'cho_nghi_viec', 'nhan_vien', id, null, req.ip);
    return { ok: true };
  });

  /**
   * Dat / xoa ngay chinh thuc cua mot nhan vien.
   *
   * Nhan su ghi "chinh thuc tu ngay X" khi het thu viec. Cot `ngay_chinh_thuc` tham gia
   * tinh quy phep va ho so — tach thanh route rieng de khoi phai gui nguyen ho so qua PUT
   * (PUT de trang cac truong khong gui).
   */
  app.patch('/nhan-vien/:id/ngay-chinh-thuc', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body ?? {});
    const ngay_chinh_thuc = ngay(b, 'ngay_chinh_thuc');
    const kq = await truy_van_mot<{ ma_nv: string; ho_ten: string }>(
      `update nhan_vien
          set ngay_chinh_thuc = $2, cap_nhat_luc = now()
        where id = $1
        returning ma_nv, ho_ten`,
      [id, ngay_chinh_thuc],
    );
    if (kq === null) throw new LoiKhongTim('Không tìm thấy nhân viên.');
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'sua_ngay_chinh_thuc', 'nhan_vien', id,
      { ngay_chinh_thuc }, req.ip);
    return { ok: true };
  });

  // =====================================================================  MA DINH DANH
  //
  // Mot nguoi di qua nhieu he thong va moi he thong goi ho bang mot ma khac. Nhom route nay la
  // cho nhan su NHIN THAY va SUA bang do — truoc day cac ma nam rai rac trong nhung o nho tren
  // form ho so, va khong cho nao noi duoc "ma nay dang thuoc ai".

  /** Bang dac ta cac he thong — de giao dien khong go tay danh sach. */
  app.get('/ma-dinh-danh/he-thong', { preHandler: can_dang_nhap }, async () =>
    CAC_HE_THONG.map((h) => ({
      ma: h.ma, ten: h.ten, nhom: h.nhom, nhieu_ma: h.nhieu_ma, on_dinh: h.on_dinh,
      cot_cu: h.cot_cu,
    })));

  /** Tim nguoi theo MOT MA BAT KY, ke ca ma da dong lai. */
  app.get('/ma-dinh-danh/tim', { preHandler: can_nhan_su }, async (req) => {
    const q = chuoi(req.query as Record<string, unknown>, 'q', { toi_da: 200 });
    return q === null ? [] : tim_theo_ma(q);
  });

  /** Doi soat bang dinh danh voi cac cot cu tren `nhan_vien`. */
  app.get('/ma-dinh-danh/doi-soat', { preHandler: can_nhan_su }, async () => {
    const lech = await doi_soat();
    return { so_lech: lech.length, chi_tiet: lech };
  });

  app.get('/nhan-vien/:id/ma-dinh-danh', { preHandler: can_dang_nhap }, async (req) => {
    const id = lay_id(req);
    const ca_lich_su = luan_ly(req.query as Record<string, unknown>, 'ca_lich_su', false);
    return ma_cua_nhan_vien(id, ca_lich_su === true);
  });

  app.post('/nhan-vien/:id/ma-dinh-danh', { preHandler: can_nhan_su }, async (req, res) => {
    const id = lay_id(req);
    const b = than(req.body);
    const he_thong = trong_tap(b, 'he_thong', MA_CAC_HE_THONG, { bat_buoc: true }) as string;
    const ma = chuoi_bat_buoc(b, 'ma', { toi_da: 200 });

    // `ma_nv` chi doi duoc tu form ho so: doi no con keo theo doi ten thu muc kho tep tren dia
    // va duong dan tren SharePoint (`dong_bo_thu_muc_nhan_vien`). Cho sua o hai cho la de mot
    // cho quen lam phan con lai.
    const dt = CAC_HE_THONG.find((h) => h.ma === he_thong);
    if (dt?.chi_tu_form_ho_so === true) {
      throw new LoiDauVao(
        `${dt.ten} chỉ đổi được ở form hồ sơ nhân viên, không đổi ở đây — đổi mã nhân viên `
        + 'còn kéo theo đổi tên thư mục kho tệp và đường dẫn trên SharePoint.',
      );
    }
    // Mac dinh KHONG thu hoi ma cua nguoi khac. Nguoi goi phai noi ro — day la thao tac chuyen
    // danh tinh giua hai con nguoi, khong phai mot o nhap lieu binh thuong.
    const thu_hoi = luan_ly(b, 'thu_hoi_cua_nguoi_khac', false) === true;
    const ghi_chu = chuoi(b, 'ghi_chu', { toi_da: 500 });

    const kq = await gan_ma(id, he_thong, ma, {
      nguon: 'nguoi_khai', ghi_chu, thu_hoi_cua_nguoi_khac: thu_hoi,
    });
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'gan_ma_dinh_danh', 'nhan_vien', id,
      { he_thong, ma, ket_cuc: kq.ket_cuc }, req.ip);
    return res.code(201).send(kq);
  });

  /** Dong mot ma lai. Khong xoa dong — lich su la ly do bang nay ton tai. */
  app.delete('/ma-dinh-danh/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const ghi_chu = chuoi(than(req.body ?? {}), 'ghi_chu', { toi_da: 500 });
    await thu_hoi_ma(id, ghi_chu);
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'thu_hoi_ma_dinh_danh', 'ma_dinh_danh',
      id, null, req.ip);
    return { ok: true };
  });

  // =====================================================================  THIET BI
  app.get('/thiet-bi', { preHandler: can_dang_nhap }, async () =>
    truy_van(
      `select id, serial, ten, vi_tri, dang_bat, phien_ban_firmware, dia_chi_ip,
              thay_lan_cuoi, pin_tu, pin_den, khoi_id,
              (thay_lan_cuoi is not null
               and thay_lan_cuoi > now() - ($1 || ' seconds')::interval) as dang_online,
              (select count(*) from lenh_thiet_bi l
                where l.thiet_bi_serial = thiet_bi.serial and l.gui_luc is null)::int as lenh_cho
         from thiet_bi order by ten`,
      [String(cau_hinh.may_offline_sau_giay)],
    ),
  );

  app.post('/thiet-bi', { preHandler: can_nhan_su }, async (req, res) => {
    const b = than(req.body);
    const serial = chuoi_bat_buoc(b, 'serial', { toi_da: 64 });
    const ten = chuoi_bat_buoc(b, 'ten', { toi_da: 120 });
    const vi_tri = chuoi(b, 'vi_tri', { toi_da: 120 }) ?? 'Van phong';
    // Dai PIN: khai ngay luc them may thi khong ai phai nho quay lai dat sau — va cap PIN cho
    // nguoi dau tien cua may do da dung dai ngay tu dau.
    const dai = doc_dai_pin(so_nguyen(b, 'pin_tu'), so_nguyen(b, 'pin_den'));
    const dong = await ghi_bat_trung(
      () => truy_van_mot<{ id: string }>(
        `insert into thiet_bi(serial, ten, vi_tri, pin_tu, pin_den)
         values ($1,$2,$3,$4,$5) returning id`,
        [serial, ten, vi_tri, dai?.tu ?? null, dai?.den ?? null],
      ),
      'Serial máy này đã được khai báo.',
    );
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'khai_bao_may', 'thiet_bi',
      dong?.id ?? null, { serial }, req.ip);
    return res.code(201).send(dong);
  });

  app.patch('/thiet-bi/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body);
    // `pin_tu`/`pin_den` di CUNG NHAU: gui mot trong hai thi `doc_dai_pin` bao loi, gui ca hai
    // thi doi ca hai, khong gui gi thi giu nguyen. Rang buoc `check` cua bang cung doi the.
    const co_dai = b['pin_tu'] !== undefined || b['pin_den'] !== undefined;
    const dai = co_dai ? doc_dai_pin(so_nguyen(b, 'pin_tu'), so_nguyen(b, 'pin_den')) : null;
    const so = await thuc_thi(
      `update thiet_bi
          set ten = coalesce($2, ten),
              vi_tri = coalesce($3, vi_tri),
              dang_bat = coalesce($4, dang_bat),
              pin_tu = case when $5::boolean then $6::int else pin_tu end,
              pin_den = case when $5::boolean then $7::int else pin_den end
        where id = $1`,
      [id, chuoi(b, 'ten', { toi_da: 120 }), chuoi(b, 'vi_tri', { toi_da: 120 }),
        luan_ly(b, 'dang_bat'), co_dai, dai?.tu ?? null, dai?.den ?? null],
    );
    if (so === 0) throw new LoiKhongTim('Không tìm thấy thiết bị.');
    return { ok: true };
  });

  /**
   * Xoa han mot may da ngung dung.
   *
   * PHAI TAT TRUOC. Xoa mot may dang chay thi no bat dau an 401 va khong ai biet vi sao — hai
   * buoc bat nguoi xoa nhin thay may do da ngung nhan du lieu truoc khi go han.
   *
   * LICH SU QUET O LAI. `lan_quet.thiet_bi_serial` la chu tu do, khong co khoa ngoai, nen bang
   * cong cu van nguyen ven va van tra loi duoc "lan quet nay tu may nao". Chi ban ghi khai bao
   * may va cac lenh chua gui la mat — dung nhung thu khong con nghia khi may khong con.
   */
  app.delete('/thiet-bi/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const may = await truy_van_mot<{ serial: string; ten: string; dang_bat: boolean }>(
      'select serial, ten, dang_bat from thiet_bi where id = $1', [id]);
    if (may === null) throw new LoiKhongTim('Không tìm thấy thiết bị.');
    if (may.dang_bat) {
      throw new LoiXungDot(
        `Máy "${may.ten}" đang bật. Tắt máy trước rồi mới xóa — để chắc chắn nó đã ngừng nhận `
        + 'dữ liệu, thay vì đột nhiên bị từ chối 401 mà không ai biết vì sao.',
      );
    }

    const kq = await trong_giao_dich(async (khach) => {
      const quet = await khach.query<{ so: number }>(
        'select count(*)::int as so from lan_quet where thiet_bi_serial = $1', [may.serial]);
      const lenh = await khach.query(
        'delete from lenh_thiet_bi where thiet_bi_serial = $1', [may.serial]);
      await khach.query('delete from thiet_bi where id = $1', [id]);
      return {
        so_lan_quet_giu_lai: Number(quet.rows[0]?.so ?? 0),
        so_lenh_da_xoa: lenh.rowCount ?? 0,
      };
    });

    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'xoa_thiet_bi', 'thiet_bi', id,
      { serial: may.serial, ...kq }, req.ip);
    return { ok: true, ...kq };
  });

  /**
   * De nghi mot PIN con trong cho may nay. KHONG ghi gi.
   *
   * De nguoi dung nhin thay so truoc khi quyet dinh — cap PIN la viec se phai cai tay len may,
   * nen ho can biet so do la gi truoc khi bam.
   */
  app.get('/thiet-bi/:serial/pin-goi-y', { preHandler: can_nhan_su }, async (req) =>
    goi_y_pin(lay_serial_param(req)));

  /**
   * He thong CAP mot PIN cho nhan vien, theo dai cua may.
   *
   * Chieu di la he-thong -> may: he thong chon so, nguoi phu trach cai dung so do len may. Nguoc
   * lai — nguoi khai may tu nghi so roi go lai vao phan mem — la duong chac chan den cham cong
   * sai ten khi co nhieu may.
   */
  app.post('/nhan-vien/:id/cap-pin', { preHandler: can_nhan_su }, async (req, res) => {
    const id = lay_id(req);
    const b = than(req.body);
    const serial = chuoi_bat_buoc(b, 'thiet_bi_serial', { toi_da: 64 });
    const kq = await cap_pin(id, serial);
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'cap_pin_may', 'nhan_vien', id,
      { pin: kq.pin, thiet_bi_serial: serial }, req.ip);
    return res.code(201).send(kq);
  });

  /** Nap mot nhan vien xuong may (tao user tren may theo PIN). */
  app.post('/thiet-bi/:serial/nap-nhan-vien', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    const b = than(req.body);
    const nhan_vien_id = uuid(b, 'nhan_vien_id', { bat_buoc: true }) as string;

    const nv = await truy_van_mot<{ pin_may: string | null; ho_ten: string }>(
      'select pin_may, ho_ten from nhan_vien where id = $1',
      [nhan_vien_id],
    );
    if (nv === null) throw new LoiKhongTim('Không tìm thấy nhân viên.');

    // PIN lay tu BANG MA DINH DANH, hop voi cot cu — dung nguon ma bo tiep nhan ADMS dung.
    // Mot nguoi co the co NHIEU PIN (moi may mot PIN), va cot `pin_may` chi chua duoc mot;
    // nap nham PIN cua may khac thi nguoi do quet vao may nay khong ai nhan ra.
    const tu_bang = await truy_van<{ ma: string }>(
      `select ma from ma_dinh_danh
        where nhan_vien_id = $1 and he_thong = 'may_cham_cong' and hieu_luc_den is null
        order by hieu_luc_tu`,
      [nhan_vien_id],
    );
    const cac_pin = [...new Set([
      ...tu_bang.map((x) => x.ma),
      ...(nv.pin_may === null || nv.pin_may.trim() === '' ? [] : [nv.pin_may]),
    ])];

    if (cac_pin.length === 0) {
      throw new LoiDauVao('Nhân viên chưa có PIN máy. Hãy gán PIN trước.');
    }
    const pin_chon = chuoi(b, 'pin', { toi_da: 32 });
    if (pin_chon !== null && !cac_pin.includes(pin_chon)) {
      throw new LoiDauVao(
        `PIN "${pin_chon}" không thuộc nhân viên này. Các PIN đang có: ${cac_pin.join(', ')}.`);
    }
    // Nhieu PIN ma khong noi ro nap cai nao thi KHONG DOAN — doan sai o day nghia la nguoi do
    // quet vao may nay ma khong khop duoc ai, va khong co gi bao.
    if (pin_chon === null && cac_pin.length > 1) {
      throw new LoiDauVao(
        `Nhân viên có ${String(cac_pin.length)} PIN đang dùng (${cac_pin.join(', ')}). `
        + 'Chọn PIN cần nạp xuống máy này.');
    }
    const pin_nap = pin_chon ?? cac_pin[0] as string;

    await bat_buoc_co_may(serial);
    // Ten tren may ZKTeco chi hien duoc ASCII — bo dau de khong ra ky tu la.
    const ten_may = bo_dau(nv.ho_ten).slice(0, 24);
    const id = await xep_lenh(
      serial,
      `DATA UPDATE USERINFO PIN=${pin_nap}\tName=${ten_may}\tPri=0\tPasswd=\tCard=\tGrp=1\tTZ=0000000000000000`,
    );
    return { ok: true, lenh_id: id, luu_y: 'Máy sẽ nhận lệnh ở lần kết nối kế tiếp (thường dưới 10 giây).' };
  });

  app.delete('/thiet-bi/:serial/nhan-vien/:pin', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    const pin = String((req.params as Record<string, string>)['pin'] ?? '').trim();
    if (pin.length === 0 || pin.length > 32) throw new LoiDauVao('PIN không hợp lệ.');
    await bat_buoc_co_may(serial);
    const id = await xep_lenh(serial, `DATA DELETE USERINFO PIN=${pin}`);
    return { ok: true, lenh_id: id };
  });

  /** Dong bo dong ho may theo gio server — lech gio la nguyen nhan pho bien nhat lam sai cong. */
  app.post('/thiet-bi/:serial/dong-bo-gio', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    const id = await xep_lenh(serial, lenh_dong_bo_gio(new Date(), OFFSET_MAY_MS));
    return { ok: true, lenh_id: id };
  });

  /** Yeu cau may gui lai toan bo log chua dong bo (dung khi nghi mat du lieu). */
  app.post('/thiet-bi/:serial/gui-lai-log', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    const id = await xep_lenh(serial, 'CHECK');
    return { ok: true, lenh_id: id, luu_y: 'Bản ghi trùng sẽ tự bị bỏ qua nhờ khóa chống trùng.' };
  });

  /** Yeu cau may day len DANH SACH USER dang enroll (de doi chieu PIN <-> nguoi he thong). */
  app.post('/thiet-bi/:serial/lay-nguoi-dung', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    // Bang khong luu loai may (acc/att) nen gui CA HAI cu phap: may tu choi lenh khong hieu
    // (Return=-629) va thuc thi lenh dung. att: `DATA QUERY USERINFO` -> ket qua vao /cdata.
    // acc (kiem soat ra vao): `DATA QUERY tablename=user,...` -> ket qua vao /querydata.
    const id_acc = await xep_lenh(serial, 'DATA QUERY tablename=user,fielddesc=*,filter=*');
    const id_att = await xep_lenh(serial, 'DATA QUERY USERINFO');
    return {
      ok: true, lenh_id: id_acc, lenh_id_att: id_att,
      luu_y: 'Máy sẽ đẩy danh sách user ở lần kết nối kế tiếp (thường dưới 10 giây). '
        + 'Chờ ~15 giây rồi mở lại danh sách để đối chiếu.',
    };
  });

  /**
   * Danh sach user THUC trong may, DOI CHIEU voi mapping he thong (theo PIN toan cuc).
   * `khop`: 'khop' (ten khop) | 'lech' (PIN thuoc nguoi KHAC trong he thong — DO) |
   *         'co_quet_chua_gan' (chua gan ma CO nguoi quet — luot quet dang bi bo) |
   *         'chua_gan' (may co user nhung he thong chua gan PIN nay) | 'da_nghi' (PIN cua
   *         nguoi da nghi viec) | 'khong_ten' (may khong gui ten nen khong so duoc).
   */
  app.get('/thiet-bi/:serial/nguoi-dung', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    const danh_sach = await doi_chieu_may(serial);
    const dem = (tt: string): number => danh_sach.filter((u) => u.khop === tt).length;
    return {
      serial,
      so_lech: dem('lech') + dem('co_quet_chua_gan'),
      so_chua_gan: dem('chua_gan'),
      so_da_nghi: dem('da_nghi'),
      so_ten_khac: dem('ten_khac'),
      danh_sach,
    };
  });

  // ------------------------------------------------------------ khoa cua theo gio
  /** Lich chan VAO ngoai gio cua mot may. */
  app.get('/thiet-bi/:serial/khoa-cua', { preHandler: can_admin }, async (req) => {
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    return lich_cua_may(serial);
  });

  /** Luu lich chan VAO. CHI chan chieu vao — loi ra phai tu do bang phan cung (PCCC). */
  app.put('/thiet-bi/:serial/khoa-cua', { preHandler: can_admin }, async (req) => {
    const nd = nguoi_dung_hien_tai(req);
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    const b = than(req.body);
    const bat = luan_ly(b, 'bat', false) === true;
    const gio_mo = gio(b, 'gio_mo') ?? '07:00';
    const gio_dong = gio(b, 'gio_dong') ?? '19:00';
    const cuoi_tuan_chan = luan_ly(b, 'cuoi_tuan_chan', true) === true;
    const lenh_mo = chuoi(b, 'lenh_mo', { toi_da: 300 }) ?? '';
    const lenh_chan = chuoi(b, 'lenh_chan', { toi_da: 300 }) ?? '';

    await thuc_thi(
      `insert into khoa_cua_lich(thiet_bi_serial, bat, gio_mo, gio_dong, cuoi_tuan_chan,
                                 lenh_mo, lenh_chan)
       values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (thiet_bi_serial) do update set
         bat = excluded.bat, gio_mo = excluded.gio_mo, gio_dong = excluded.gio_dong,
         cuoi_tuan_chan = excluded.cuoi_tuan_chan, lenh_mo = excluded.lenh_mo,
         lenh_chan = excluded.lenh_chan, cap_nhat_luc = now()`,
      [serial, bat, gio_mo, gio_dong, cuoi_tuan_chan, lenh_mo, lenh_chan],
    );
    await ghi_nhat_ky(nd.sub, 'luu_khoa_cua', 'thiet_bi', serial, { bat }, req.ip);
    return { ok: true };
  });

  /** Gui thu MOT lenh (mo/chan) xuong may ngay de kiem chung tren may that. */
  app.post('/thiet-bi/:serial/khoa-cua/test', { preHandler: can_admin }, async (req) => {
    const nd = nguoi_dung_hien_tai(req);
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    const b = than(req.body);
    const lenh = chuoi_bat_buoc(b, 'lenh', { toi_da: 300, toi_thieu: 1 });
    const id = await xep_lenh(serial, lenh);
    await ghi_nhat_ky(nd.sub, 'test_khoa_cua', 'thiet_bi', serial, { lenh }, req.ip);
    return { ok: true, lenh_id: id };
  });

  // --- Kham pha cau truc bang access-control (timezone/door/userauthorize...) qua ADMS ---
  /** Ra lenh may day noi dung mot bang len (de xem cau truc, soan DATA UPDATE khung gio). */
  app.post('/thiet-bi/:serial/truy-van-bang', { preHandler: can_admin }, async (req) => {
    const nd = nguoi_dung_hien_tai(req);
    const serial = lay_serial_param(req);
    await bat_buoc_co_may(serial);
    const b = than(req.body);
    const bang_tho = chuoi_bat_buoc(b, 'bang', { toi_da: 40, toi_thieu: 1 });
    // Chi cho ten bang an toan (chu, so, gach duoi) — tranh chen vao lenh.
    const bang = bang_tho.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (bang === '') throw new LoiDauVao('Tên bảng không hợp lệ.');
    const id = await xep_lenh(serial, `DATA QUERY tablename=${bang},fielddesc=*,filter=*`);
    await ghi_nhat_ky(nd.sub, 'truy_van_bang_may', 'thiet_bi', serial, { bang }, req.ip);
    return {
      ok: true, lenh_id: id, bang,
      luu_y: 'Máy sẽ đẩy nội dung bảng ở lần kết nối kế tiếp (~10-15s). Chờ rồi bấm "Xem kết quả".',
    };
  });

  /** Doc noi dung THO cac bang may da day len (moi bang mot ban moi nhat). */
  app.get('/thiet-bi/:serial/du-lieu-tho', { preHandler: can_admin }, async (req) => {
    const serial = lay_serial_param(req);
    return truy_van(
      `select bang, noi_dung, so_dong, luc from may_du_lieu_tho
        where thiet_bi_serial = $1 order by luc desc`,
      [serial],
    );
  });

  /**
   * Xin log theo KHOANG NGAY, khong phu thuoc con tro dong bo cua may.
   *
   * VI SAO KHAC `gui-lai-log`: `CHECK` hoi may "con gi CHUA GUI khong". Con tro "da gui toi dau"
   * nam TRONG MAY, khong nam o he thong nay — nen mot may tung noi vao mot may chu ADMS khac co
   * the da danh dau toan bo log la da gui. Luc do `CHECK` tra ve 0 ban ghi: khong phai hong, ma
   * la may tin rang no khong con gi. Doi dia chi may chu thuong lam may quen con tro do, nhung
   * tuy firmware — khong co gi bao dam.
   *
   * `DATA QUERY ATTLOG` KHONG hoi "con gi chua gui" ma hoi "dua toi log tu ngay A den ngay B".
   * Do la duong duy nhat lay lai du lieu cu qua ADMS khi con tro cua may da chay qua.
   *
   * HAI DONG MAY DUNG HAI BO LENH: may cham cong (att) hieu `DATA QUERY ATTLOG` kem khoang
   * ngay; may kiem soat ra vao (acc) tu choi lenh do (ma -629) va chi hieu
   * `DATA QUERY tablename=transaction,...`. Bang khong luu loai may nen gui CA HAI (giong
   * `lay-nguoi-dung`): may tu choi lenh khong hieu va thuc thi lenh dung. Bang transaction
   * cua may acc chi chua ban ghi CHUA DONG BO — no khong ho tro hoi theo khoang ngay — nen
   * hai moc ngay chi co hieu luc voi may att.
   *
   * Ho tro TUY FIRMWARE. May khong hieu thi bao loi o *Lich su lenh*, va duong chac chan con lai
   * la xuat ra USB roi nhap tep — xem KET-NOI-MAY-ZKTECO.md.
   *
   * KHONG CO DUONG NAO NHAN LENH TU DO, va do la co y. Hai moc ngay di qua `ngay_bat_buoc` (dang
   * YYYY-MM-DD, ngay khong ton tai bi chan) roi moi duoc ghep vao chuoi lenh. Mot route "gui lenh
   * bat ky" se tien hon nhieu, va cung la mot duong cho phep dat `CLEAR DATA` xuong may cham cong.
   */
  app.post('/thiet-bi/:serial/lay-log', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    const b = than(req.body);
    const tu = ngay_bat_buoc(b, 'tu');
    const den = ngay_bat_buoc(b, 'den');
    if (den < tu) throw new LoiDauVao('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
    await bat_buoc_co_may(serial);

    // Cac truong cua lenh ADMS phan tach bang TAB, giong `DATA UPDATE USERINFO`.
    const id_att = await xep_lenh(
      serial,
      `DATA QUERY ATTLOG StartTime=${tu} 00:00:00\tEndTime=${den} 23:59:59`,
    );
    // Cu phap dong acc: may tu choi lenh nay hay lenh att kia tuy dong may (-629), va
    // thuc thi cai no hieu. Ket qua transaction ve /iclock/querydata roi vao bang cong.
    const id_acc = await xep_lenh(serial, 'DATA QUERY tablename=transaction,fielddesc=*,filter=*');
    return {
      ok: true,
      lenh_id: id_att,
      lenh_id_acc: id_acc,
      luu_y: 'Máy nhận lệnh ở lần kết nối kế tiếp. Bản ghi trùng tự bị bỏ qua. '
        + 'Máy kiểm soát ra vào không hỗ trợ khoảng ngày: nó đẩy các bản ghi CHƯA ĐỒNG BỘ '
        + 'của chính nó. Firmware cũ có thể không hỗ trợ lệnh nào — xem kết quả ở Lịch sử lệnh.',
    };
  });

  // ------------------------------------------------------------ khoa API tich hop
  //
  // Chi admin. Khoa API mo duong vao du lieu cham cong va ho so nhan su cua ca cong ty
  // bang mot chuoi ky tu — cap cho ai la mot quyet dinh ngang voi cap tai khoan quan tri.
  app.get('/khoa-api', { preHandler: can_admin }, async () => truy_van(
    `select k.id, k.ten, k.tien_to, k.pham_vi, k.dang_bat, k.het_han, k.ip_cho_phep,
            k.ghi_chu, k.tao_luc, k.dung_lan_cuoi, k.so_lan_dung, nd.ten_dang_nhap as tao_boi
       from khoa_api k
       left join nguoi_dung nd on nd.id = k.tao_boi
      order by k.tao_luc desc`,
  ));

  app.post('/khoa-api', { preHandler: can_admin }, async (req, res) => {
    const b = than(req.body);
    const ten = chuoi_bat_buoc(b, 'ten', { toi_da: 100 });
    const ghi_chu = chuoi(b, 'ghi_chu', { toi_da: 500 });
    const ip_cho_phep = chuoi(b, 'ip_cho_phep', { toi_da: 500 });
    const het_han = ngay(b, 'het_han');

    const tho = b['pham_vi'];
    const pham_vi = Array.isArray(tho) ? tho.map(String) : [];
    const sai = pham_vi.filter((p) => !la_pham_vi(p));
    if (sai.length > 0) {
      throw new LoiDauVao(`Phạm vi không hợp lệ: ${sai.join(', ')}. Hợp lệ: ${PHAM_VI.join(', ')}.`);
    }
    if (pham_vi.length === 0) {
      throw new LoiDauVao('Phải chọn ít nhất một phạm vi, nếu không khóa không gọi được gì.');
    }
    // Khai IP sai dinh dang thi bao NGAY luc tao, khong doi den luc ben tich hop goi vao
    // roi mo ho khong hieu vi sao bi 403.
    if (ip_cho_phep !== null && ip_cho_phep.trim() !== '') {
      doc_danh_sach_ip(ip_cho_phep, 'ip_cho_phep');
    }

    const { khoa, ma_bam, tien_to } = sinh_khoa();
    const dong = await truy_van_mot<{ id: string }>(
      `insert into khoa_api (ten, ma_bam, tien_to, pham_vi, het_han, ip_cho_phep, ghi_chu, tao_boi)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [ten, ma_bam, tien_to, pham_vi, het_han, ip_cho_phep, ghi_chu,
        nguoi_dung_hien_tai(req).sub],
    );
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'tao_khoa_api', 'khoa_api',
      dong?.id ?? null, { ten, pham_vi }, req.ip);

    // `khoa` tra ve DUY NHAT lan nay. CSDL chi giu ma bam nen khong the lay lai — mat thi
    // thu hoi va tao cai moi.
    return res.code(201).send({ id: dong?.id ?? null, ten, pham_vi, khoa });
  });

  app.patch('/khoa-api/:id', { preHandler: can_admin }, async (req) => {
    const id = uuid_bat_buoc(req.params as Record<string, unknown>, 'id');
    const b = than(req.body);
    const dang_bat = b['dang_bat'];
    if (typeof dang_bat !== 'boolean') throw new LoiDauVao('Cần trường "dang_bat" (true/false).');
    const dong = await truy_van_mot<{ id: string; ten: string }>(
      'update khoa_api set dang_bat = $2 where id = $1 returning id, ten', [id, dang_bat],
    );
    if (dong === null) throw new LoiKhongTim('Không tìm thấy khóa API.');
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, dang_bat ? 'bat_khoa_api' : 'tat_khoa_api',
      'khoa_api', id, { ten: dong.ten }, req.ip);
    return { id, dang_bat };
  });

  app.delete('/khoa-api/:id', { preHandler: can_admin }, async (req) => {
    const id = uuid_bat_buoc(req.params as Record<string, unknown>, 'id');
    const dong = await truy_van_mot<{ ten: string }>(
      'delete from khoa_api where id = $1 returning ten', [id],
    );
    if (dong === null) throw new LoiKhongTim('Không tìm thấy khóa API.');
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'xoa_khoa_api', 'khoa_api', id,
      { ten: dong.ten }, req.ip);
    return { da_xoa: true };
  });

  /** Nhat ky goi cua mot khoa — de doi chieu khi ben tich hop bao khong lay duoc du lieu. */
  app.get('/khoa-api/:id/nhat-ky', { preHandler: can_admin }, async (req) => {
    const id = uuid_bat_buoc(req.params as Record<string, unknown>, 'id');
    return truy_van(
      `select duong_dan, phuong_thuc, ma_tra_ve, dia_chi_ip, mili_giay, tao_luc
         from nhat_ky_api where khoa_api_id = $1 order by id desc limit 200`,
      [id],
    );
  });

  app.get('/thiet-bi/:serial/lenh', { preHandler: can_nhan_su }, async (req) => {
    const serial = lay_serial_param(req);
    const dong = await truy_van<{
      id: number; lenh: string; tao_luc: Date; gui_luc: Date | null;
      ma_tra_ve: number | null; bao_luc: Date | null;
    }>(
      `select id, lenh, tao_luc, gui_luc, ma_tra_ve, bao_luc
         from lenh_thiet_bi where thiet_bi_serial = $1
        order by id desc limit 100`,
      [serial],
    );
    // Tinh san phan loai de Lich su lenh hien DUNG nghia ma may tra: 423 cua DATA QUERY la
    // thanh cong (du lieu ve qua querydata), -629 la may khong hieu lenh (cap lenh kep).
    return dong.map((d) => ({ ...d, ket_qua: ket_qua_lenh_hien_thi(d.ma_tra_ve, d.lenh) }));
  });

  // =====================================================================  DIA DIEM (geofence)
  app.get('/dia-diem', { preHandler: can_dang_nhap }, async () =>
    truy_van('select id, ten, vi_do, kinh_do, ban_kinh_m, dang_hoat_dong from dia_diem order by ten'),
  );

  app.post('/dia-diem', { preHandler: can_nhan_su }, async (req, res) => {
    const b = than(req.body);
    const dong = await truy_van_mot<{ id: string }>(
      'insert into dia_diem(ten, vi_do, kinh_do, ban_kinh_m) values ($1,$2,$3,$4) returning id',
      [
        chuoi_bat_buoc(b, 'ten', { toi_da: 120 }),
        so_thuc(b, 'vi_do', { bat_buoc: true, min: -90, max: 90 }),
        so_thuc(b, 'kinh_do', { bat_buoc: true, min: -180, max: 180 }),
        so_nguyen(b, 'ban_kinh_m', { min: 20, max: 20000, mac_dinh: cau_hinh.geofence_ban_kinh_m }),
      ],
    );
    return res.code(201).send(dong);
  });

  app.patch('/dia-diem/:id', { preHandler: can_nhan_su }, async (req) => {
    const id = lay_id(req);
    const b = than(req.body);
    const so = await thuc_thi(
      `update dia_diem set ten = coalesce($2, ten), vi_do = coalesce($3, vi_do),
              kinh_do = coalesce($4, kinh_do), ban_kinh_m = coalesce($5, ban_kinh_m),
              dang_hoat_dong = coalesce($6, dang_hoat_dong)
        where id = $1`,
      [
        id,
        chuoi(b, 'ten', { toi_da: 120 }),
        so_thuc(b, 'vi_do', { min: -90, max: 90 }),
        so_thuc(b, 'kinh_do', { min: -180, max: 180 }),
        so_nguyen(b, 'ban_kinh_m', { min: 20, max: 20000 }),
        luan_ly(b, 'dang_hoat_dong'),
      ],
    );
    if (so === 0) throw new LoiKhongTim('Không tìm thấy địa điểm.');
    return { ok: true };
  });

  // =====================================================================  NGAY LE
  app.get('/ngay-le', { preHandler: can_dang_nhap }, async (req) => {
    const q = req.query as Record<string, unknown>;
    const nam = so_nguyen(q, 'nam', { min: 2000, max: 2100 });
    const lich = typeof q['lich_ma'] === 'string' ? String(q['lich_ma']) : null;
    return truy_van(
      `select ngay, ten, huong_luong, lich_ma, ke_hoach_id from ngay_le
        where ($1::int is null or extract(year from ngay) = $1)
          and ($2::text is null or lich_ma = $2)
        order by ngay, lich_ma`,
      [nam, lich],
    );
  });

  app.post('/ngay-le', { preHandler: can_nhan_su }, async (req, res) => {
    const b = than(req.body);
    const ng = ngay_bat_buoc(b, 'ngay');
    const lich = typeof b['lich_ma'] === 'string' && b['lich_ma'] !== '' ? String(b['lich_ma']) : 'vn';
    await thuc_thi(
      `insert into ngay_le(ngay, ten, huong_luong, lich_ma) values ($1,$2,$3,$4)
       on conflict (ngay, lich_ma) do update set ten = excluded.ten, huong_luong = excluded.huong_luong`,
      [ng, chuoi_bat_buoc(b, 'ten', { toi_da: 120 }), luan_ly(b, 'huong_luong', true), lich],
    );
    // Ngay le doi trang thai ngay do -> tinh lai ngay lap tuc.
    const so = await tinh_lai_khoang(ng, ng);
    return res.code(201).send({ ok: true, da_tinh_lai: so });
  });

  app.delete('/ngay-le/:ngay', { preHandler: can_nhan_su }, async (req) => {
    const p = req.params as Record<string, string>;
    const q = req.query as Record<string, unknown>;
    const ng = ngay_bat_buoc({ ngay: p['ngay'] }, 'ngay');
    const lich = typeof q['lich_ma'] === 'string' && q['lich_ma'] !== '' ? String(q['lich_ma']) : 'vn';
    const so = await thuc_thi('delete from ngay_le where ngay = $1 and lich_ma = $2', [ng, lich]);
    if (so === 0) throw new LoiKhongTim('Không tìm thấy ngày lễ.');
    await tinh_lai_khoang(ng, ng);
    return { ok: true };
  });

  // =====================================================================  NGUOI DUNG
  app.get('/nguoi-dung', { preHandler: can_admin }, async () =>
    truy_van(
      `select nd.id, nd.ten_dang_nhap, nd.vai_tro, nd.dang_hoat_dong, nd.phai_doi_mat_khau,
              nd.dang_nhap_cuoi, nd.nhan_vien_id, nd.email_microsoft, nd.duyet_luc,
              nd.quyen_quan_tri,
              nv.ho_ten, nv.ma_nv, nd2.ten_dang_nhap as duyet_boi_ten
         from nguoi_dung nd
         left join nhan_vien nv on nv.id = nd.nhan_vien_id
         left join nguoi_dung nd2 on nd2.id = nd.duyet_boi
        -- Cho duyet len dau: day la viec admin can lam, khong phai thu de lan trong danh sach.
        order by (nd.vai_tro = 'cho_duyet') desc, nd.ten_dang_nhap`,
    ),
  );

  app.post('/nguoi-dung', { preHandler: can_admin }, async (req, res) => {
    chan_quan_tri_cua_cu();
    const b = than(req.body);
    const ten_dang_nhap = chuoi_bat_buoc(b, 'ten_dang_nhap', { toi_da: 100, toi_thieu: 3 });
    if (!/^[a-zA-Z0-9._-]+$/.test(ten_dang_nhap)) {
      throw new LoiDauVao('Tên đăng nhập chỉ được gồm chữ không dấu, số và các ký tự . _ -');
    }
    const mat_khau = chuoi_bat_buoc(b, 'mat_khau', { toi_da: 200 });
    const vai_tro = trong_tap(b, 'vai_tro', VAI_TRO_TAO_MOI, { bat_buoc: true }) as typeof VAI_TRO_TAO_MOI[number];
    const nhan_vien_id = uuid(b, 'nhan_vien_id');

    if (can_ho_so(vai_tro) && nhan_vien_id === null) {
      throw new LoiDauVao('Vai trò nhân viên / trưởng phòng phải gắn với một nhân viên.');
    }

    let hash: string;
    try {
      hash = await bam_mat_khau(mat_khau);
    } catch (loi) {
      if (loi instanceof LoiMatKhau) throw new LoiDauVao(loi.message);
      throw loi;
    }

    const dong = await ghi_bat_trung(
      () => truy_van_mot<{ id: string }>(
        `insert into nguoi_dung(ten_dang_nhap, mat_khau_hash, vai_tro, nhan_vien_id)
         values ($1,$2,$3,$4) returning id`,
        [ten_dang_nhap, hash, vai_tro, nhan_vien_id],
      ),
      'Tên đăng nhập đã tồn tại, hoặc nhân viên này đã có tài khoản.',
    );
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'tao_tai_khoan', 'nguoi_dung',
      dong?.id ?? null, { ten_dang_nhap, vai_tro }, req.ip);
    return res.code(201).send(dong);
  });

  /** Dat lai mat khau ho nhan vien (nguoi dung bat buoc doi o lan dang nhap sau). */
  app.post('/nguoi-dung/:id/dat-lai-mat-khau', { preHandler: can_admin }, async (req) => {
    chan_quan_tri_cua_cu();
    const id = lay_id(req);
    const b = than(req.body);
    const mat_khau = chuoi_bat_buoc(b, 'mat_khau_moi', { toi_da: 200 });

    let hash: string;
    try {
      hash = await bam_mat_khau(mat_khau);
    } catch (loi) {
      if (loi instanceof LoiMatKhau) throw new LoiDauVao(loi.message);
      throw loi;
    }

    const so = await thuc_thi(
      `update nguoi_dung
          set mat_khau_hash = $2, phai_doi_mat_khau = true, so_lan_sai = 0, khoa_den = null
        where id = $1`,
      [id, hash],
    );
    if (so === 0) throw new LoiKhongTim('Không tìm thấy tài khoản.');
    // Cat moi phien dang mo cua nguoi do.
    await thuc_thi(
      'update token_lam_moi set thu_hoi_luc = now() where nguoi_dung_id = $1 and thu_hoi_luc is null',
      [id],
    );
    await ghi_nhat_ky(nguoi_dung_hien_tai(req).sub, 'dat_lai_mat_khau', 'nguoi_dung', id, null, req.ip);
    return { ok: true };
  });

  app.patch('/nguoi-dung/:id', { preHandler: can_admin }, async (req) => {
    const id = lay_id(req);
    const nd = nguoi_dung_hien_tai(req);
    const b = than(req.body);
    const dang_hoat_dong = luan_ly(b, 'dang_hoat_dong');
    const vai_tro = trong_tap(b, 'vai_tro', VAI_TRO);
    // Chuoi rong = go lien ket voi Microsoft; vang mat = khong doi.
    const co_doi_email = Object.hasOwn(b, 'email_microsoft');
    const email_microsoft = co_doi_email ? doc_email_microsoft(b) : null;

    // Chan tu khoa chinh minh ra khoi he thong.
    if (id === nd.sub && (dang_hoat_dong === false || (vai_tro !== null && vai_tro !== 'admin'))) {
      throw new LoiDauVao('Không thể tự vô hiệu hóa hoặc tự hạ quyền tài khoản đang dùng.');
    }

    // Vai tro `nhan_vien` va `truong_phong` BAT BUOC gan voi mot ho so nhan vien: pham vi
    // du lieu cua ho duoc tinh tu ho so do (xem `pham_vi_nhan_vien`). Khong gan thi khong
    // biet ho duoc xem cua ai. CSDL cung co rang buoc CHECK cho viec nay.
    //
    // Truoc day cho di thang xuong CSDL: rang buoc no ra loi 23514, khong ai bat, va nguoi
    // dung nhan "Loi he thong" — mot loi hoan toan doan truoc duoc lai hien ra nhu su co.
    let nhan_vien_gan: string | null = null;
    if (can_ho_so(vai_tro)) {
      const hien = await truy_van_mot<{ nhan_vien_id: string | null; ten: string; email_ms: string | null }>(
        `select nhan_vien_id, ten_dang_nhap as ten, email_microsoft as email_ms
           from nguoi_dung where id = $1`, [id]);
      if (hien === null) throw new LoiKhongTim('Không tìm thấy tài khoản.');

      if (hien.nhan_vien_id === null) {
        // Cho phep chi dinh thang ho so (o chon trong hop thoai Phan quyen), hoac tu doi
        // chieu theo email/alias trong so ma dinh danh — dung cach he thong van noi tai khoan
        // Microsoft voi ho so nhan vien luc tao.
        nhan_vien_gan = uuid(b, 'nhan_vien_id');
        if (nhan_vien_gan !== null) {
          const nv = await truy_van_mot<{ id: string }>(
            'select id from nhan_vien where id = $1 and dang_hoat_dong = true',
            [nhan_vien_gan]);
          if (nv === null) {
            throw new LoiDauVao('Không tìm thấy hồ sơ nhân viên đang làm việc với mã này.');
          }
          const da_gan = await truy_van_mot<{ ten_dang_nhap: string }>(
            'select ten_dang_nhap from nguoi_dung where nhan_vien_id = $1 and id <> $2',
            [nhan_vien_gan, id]);
          if (da_gan !== null) {
            throw new LoiXungDot(
              `Hồ sơ nhân viên này đã gắn với tài khoản "${da_gan.ten_dang_nhap}". `
              + 'Gỡ liên kết ở tài khoản đó trước khi gắn sang tài khoản này.');
          }
        } else {
          const theo_email = await truy_van_mot<{ id: string }>(
            `select distinct nv.id
               from nhan_vien nv
              where nv.dang_hoat_dong = true
                and (
                  lower(nv.email) in (lower($1), lower(coalesce($2, '')))
                  or exists (
                    select 1 from ma_dinh_danh md
                     where md.nhan_vien_id = nv.id and md.hieu_luc_den is null
                       and md.he_thong = 'microsoft_email'
                       and md.ma_chuan in (lower($1), lower(coalesce($2, '')))
                  )
                )
              limit 1`,
            [hien.ten, hien.email_ms],
          );
          nhan_vien_gan = theo_email?.id ?? null;
        }
        if (nhan_vien_gan === null) {
          throw new LoiDauVao(
            'Vai trò này cần một hồ sơ nhân viên để biết người đó được xem dữ liệu của ai. '
            + 'Hãy chọn hồ sơ trong ô bên dưới, hoặc tạo nhân viên ở trang Nhân viên với '
            + `email đúng bằng "${hien.ten}" rồi cấp quyền lại.`,
          );
        }
      }
    }

    const so = await ghi_bat_trung(
      () => thuc_thi(
        `update nguoi_dung
            set dang_hoat_dong = coalesce($2, dang_hoat_dong),
                vai_tro = coalesce($3, vai_tro),
                nhan_vien_id = coalesce($7::uuid, nhan_vien_id),
                email_microsoft = case when $4 then $5 else email_microsoft end,
                -- Ghi lai ai phan quyen, luc nao: chi khi vua thoat khoi trang thai cho duyet.
                duyet_boi = case when vai_tro = 'cho_duyet' and $3::text is not null
                                  and $3 <> 'cho_duyet' then $6::uuid else duyet_boi end,
                duyet_luc = case when vai_tro = 'cho_duyet' and $3::text is not null
                                  and $3 <> 'cho_duyet' then now() else duyet_luc end
          where id = $1`,
        [id, dang_hoat_dong, vai_tro, co_doi_email, email_microsoft, nd.sub, nhan_vien_gan],
      ),
      'Email Microsoft này đã gán cho tài khoản khác.',
    );
    if (so === 0) throw new LoiKhongTim('Không tìm thấy tài khoản.');
    if (dang_hoat_dong === false) {
      await thuc_thi(
        'update token_lam_moi set thu_hoi_luc = now() where nguoi_dung_id = $1 and thu_hoi_luc is null',
        [id],
      );
    }
    await ghi_nhat_ky(nd.sub, 'sua_tai_khoan', 'nguoi_dung', id, { dang_hoat_dong, vai_tro }, req.ip);
    return { ok: true };
  });

  /**
   * Cap / thu hoi quyen XEM man hinh quan tri cho mot TRUONG PHONG. Chi admin. Co nay CHI co y
   * nghia voi vai tro 'truong_phong' (admin/nhan_su von da co quyen), va CHI mo goc nhin XEM —
   * moi thao tac van do guard can_nhan_su/can_admin chan. Nguoi dung phai dang nhap lai (hoac tai
   * lai trang) de webapp nhan co moi.
   */
  app.patch('/nguoi-dung/:id/quyen-quan-tri', { preHandler: can_admin }, async (req) => {
    const id = lay_id(req);
    const nd = nguoi_dung_hien_tai(req);
    const b = than(req.body);
    const cho_phep = luan_ly(b, 'quyen_quan_tri', false) as boolean;

    const dong = await truy_van_mot<{ vai_tro: string }>(
      'select vai_tro from nguoi_dung where id = $1', [id],
    );
    if (dong === null) throw new LoiKhongTim('Không tìm thấy tài khoản.');
    if (dong.vai_tro !== 'truong_phong') {
      throw new LoiDauVao(
        'Quyền xem quản trị chỉ áp dụng cho vai trò Trưởng phòng. Admin và Nhân sự vốn đã có quyền.',
      );
    }

    await thuc_thi(
      `update nguoi_dung
          set quyen_quan_tri = $2,
              quyen_quan_tri_boi = case when $2 then $3::uuid else null end,
              quyen_quan_tri_luc = case when $2 then now() else null end
        where id = $1`,
      [id, cho_phep, nd.sub],
    );
    await ghi_nhat_ky(nd.sub, cho_phep ? 'cap_quyen_quan_tri' : 'thu_quyen_quan_tri',
      'nguoi_dung', id, { quyen_quan_tri: cho_phep }, req.ip);
    return { ok: true, quyen_quan_tri: cho_phep };
  });

  // =====================================================================  NHAT KY
  app.get('/nhat-ky', { preHandler: can_admin }, async (req) => {
    const q = req.query as Record<string, unknown>;
    const gioi_han = so_nguyen(q, 'gioi_han', { min: 1, max: 500, mac_dinh: 100 }) ?? 100;
    return truy_van(
      `select nk.id, nk.hanh_dong, nk.thuc_the, nk.thuc_the_id, nk.chi_tiet,
              nk.dia_chi_ip, nk.luc, nd.ten_dang_nhap
         from nhat_ky_thao_tac nk
         left join nguoi_dung nd on nd.id = nk.nguoi_dung_id
        order by nk.luc desc limit $1`,
      [gioi_han],
    );
  });
}

// ============================================================================ tien ich

function lay_id(req: { params: unknown }): string {
  const p = req.params as Record<string, string>;
  return uuid({ id: p['id'] }, 'id', { bat_buoc: true }) as string;
}

function lay_serial_param(req: { params: unknown }): string {
  const p = req.params as Record<string, string>;
  const s = String(p['serial'] ?? '').trim();
  if (s.length === 0 || s.length > 64) throw new LoiDauVao('Serial máy không hợp lệ.');
  return s;
}

/**
 * May phai CO KHAI va DANG BAT thi moi xep lenh xuong duoc.
 *
 * `dang_bat` la dieu kien bat buoc chu khong phai chi tiet: cong `/iclock` chi nhan may co
 * `dang_bat = true`, nen mot lenh xep cho may dang tat se KHONG BAO GIO duoc nhan. Truoc day
 * route van bao "đã xếp lệnh" va lenh nam lai mai mai — tren VPS that co dung mot dong nhu the,
 * xep cho may `THU001` tu 07/08 va khong ai biet.
 */
async function bat_buoc_co_may(serial: string): Promise<void> {
  const may = await truy_van_mot<{ id: string; ten: string; dang_bat: boolean }>(
    'select id, ten, dang_bat from thiet_bi where serial = $1', [serial]);
  if (may === null) throw new LoiKhongTim('Chưa khai báo máy có serial này.');
  if (!may.dang_bat) {
    throw new LoiXungDot(
      `Máy "${may.ten}" đang tắt nên không nhận lệnh — cổng máy chỉ tiếp máy đang bật. `
      + 'Bật máy ở trang Thiết bị rồi xếp lệnh lại.',
    );
  }
}

/** Doi loi vi pham UNIQUE (23505) thanh LoiXungDot co thong diep de hieu. */
/**
 * Doi loi trung khoa cua Postgres thanh thong diep nguoi dung hieu duoc.
 *
 * Nhan dang theo TEN RANG BUOC chu khong gan chung mot thong diep cho moi loi 23505: bang
 * `nguoi_dung` co nhieu khoa duy nhat, va bao "email Microsoft da duoc dung" khi that ra
 * nhan vien do da co tai khoan khac thi nguoi dung sua mai khong ra.
 */
async function ghi_bat_trung<T>(ham: () => Promise<T>, thong_diep: string): Promise<T> {
  try {
    return await ham();
  } catch (loi) {
    if ((loi as { code?: string }).code !== '23505') throw loi;
    const rb = (loi as { constraint?: string }).constraint ?? '';
    if (rb.includes('nhan_vien_id')) {
      throw new LoiXungDot('Nhân viên này đã có một tài khoản khác. Mỗi nhân viên chỉ một tài khoản.');
    }
    if (rb.includes('ten_dang_nhap')) {
      throw new LoiXungDot('Tên đăng nhập này đã tồn tại.');
    }
    throw new LoiXungDot(thong_diep);
  }
}

function doc_ca_lam(b: Record<string, unknown>): unknown[] {
  const gio_vao = gio(b, 'gio_vao', { bat_buoc: true }) as string;
  const gio_ra = gio(b, 'gio_ra', { bat_buoc: true }) as string;
  const nghi_tu = gio(b, 'nghi_tu');
  const nghi_den = gio(b, 'nghi_den');
  if ((nghi_tu === null) !== (nghi_den === null)) {
    throw new LoiDauVao('Phải khai cả hai mốc giờ nghỉ từ và nghỉ đến, hoặc để trống cả hai.');
  }
  if (nghi_tu !== null && nghi_den !== null && nghi_den <= nghi_tu) {
    throw new LoiDauVao('Giờ nghỉ đến phải lớn hơn giờ nghỉ từ.');
  }

  const qua_dem = luan_ly(b, 'qua_dem', gio_ra <= gio_vao) as boolean;
  if (!qua_dem && gio_ra <= gio_vao) {
    throw new LoiDauVao('Giờ ra phải lớn hơn giờ vào, hoặc bật "qua đêm" cho ca đêm.');
  }

  const cac_ngay_lam = doc_ngay_lam(b['cac_ngay_lam']);

  return [
    chuoi_bat_buoc(b, 'ten', { toi_da: 80 }),
    gio_vao, gio_ra, nghi_tu, nghi_den,
    so_nguyen(b, 'dung_sai_muon_phut', { min: 0, max: 240, mac_dinh: 10 }),
    so_nguyen(b, 'dung_sai_som_phut', { min: 0, max: 240, mac_dinh: 5 }),
    so_nguyen(b, 'nguong_ot_phut', { min: 0, max: 480, mac_dinh: 30 }),
    qua_dem,
    so_nguyen(b, 'phut_du_cong', { min: 60, max: 1440, mac_dinh: 420 }),
    cac_ngay_lam,
  ];
}

interface CaTheoThuVao {
  thu: number;
  gio_vao: string;
  gio_ra: string;
  nghi_tu: string | null;
  nghi_den: string | null;
  phut_du_cong: number;
}

/**
 * Doc khung gio rieng theo thu tu than yeu cau.
 *
 * Truong `theo_thu` VANG MAT khac hoan toan `theo_thu: []`: vang mat = khong doi gi
 * (nhung o PUT thi than la nguon su that nen vang mat = xoa het, dung nhu cac truong khac).
 */
function doc_ca_theo_thu(b: Record<string, unknown>): CaTheoThuVao[] {
  const v = b['theo_thu'];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new LoiDauVao('Khung giờ theo thứ phải là một danh sách.');

  const qua_dem = luan_ly(b, 'qua_dem', false) as boolean;
  if (qua_dem && v.length > 0) {
    throw new LoiDauVao('Ca qua đêm không khai được khung giờ riêng theo thứ: giờ ra thuộc ngày hôm sau.');
  }

  const ngay_lam = doc_ngay_lam(b['cac_ngay_lam']);
  const da_co = new Set<number>();

  return v.map((x) => {
    const m = than(x);
    const thu = so_nguyen(m, 'thu', { min: 0, max: 6, bat_buoc: true }) as number;
    if (da_co.has(thu)) throw new LoiDauVao(`Khai trùng khung giờ cho ${ten_thu(thu)}.`);
    da_co.add(thu);
    // Khai gio cho ngay khong di lam la vo nghia — bat loi thay vi luu roi khong ai dung.
    if (!ngay_lam.includes(thu)) {
      throw new LoiDauVao(`${ten_thu(thu)} không nằm trong các ngày đi làm của ca này.`);
    }

    const gio_vao = gio(m, 'gio_vao', { bat_buoc: true }) as string;
    const gio_ra = gio(m, 'gio_ra', { bat_buoc: true }) as string;
    if (gio_ra <= gio_vao) throw new LoiDauVao(`${ten_thu(thu)}: giờ ra phải lớn hơn giờ vào.`);

    const nghi_tu = gio(m, 'nghi_tu');
    const nghi_den = gio(m, 'nghi_den');
    if ((nghi_tu === null) !== (nghi_den === null)) {
      throw new LoiDauVao(`${ten_thu(thu)}: phải khai cả hai mốc giờ nghỉ, hoặc để trống cả hai.`);
    }
    if (nghi_tu !== null && nghi_den !== null && nghi_den <= nghi_tu) {
      throw new LoiDauVao(`${ten_thu(thu)}: giờ nghỉ đến phải lớn hơn giờ nghỉ từ.`);
    }

    // Mac dinh: dung bang so phut lam that cua khung gio do -> lam du khung la 1 cong.
    // Muon buoi sang thu Bay tinh 0,5 cong thi khai phut_du_cong gap doi (vd 480).
    const mac_dinh = phut_giua(gio_vao, gio_ra) - (nghi_tu !== null && nghi_den !== null ? phut_giua(nghi_tu, nghi_den) : 0);
    return {
      thu,
      gio_vao,
      gio_ra,
      nghi_tu,
      nghi_den,
      phut_du_cong: so_nguyen(m, 'phut_du_cong', { min: 60, max: 1440, mac_dinh }) as number,
    };
  });
}

async function ghi_ca_theo_thu(
  khach: { query: (sql: string, ts: unknown[]) => Promise<unknown> },
  ca_lam_id: string,
  ds: CaTheoThuVao[],
): Promise<void> {
  for (const t of ds) {
    await khach.query(
      `insert into ca_lam_theo_thu (ca_lam_id, thu, gio_vao, gio_ra, nghi_tu, nghi_den, phut_du_cong)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [ca_lam_id, t.thu, t.gio_vao, t.gio_ra, t.nghi_tu, t.nghi_den, t.phut_du_cong],
    );
  }
}

const TEN_THU = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
function ten_thu(thu: number): string {
  return TEN_THU[thu] ?? `Thứ ${thu}`;
}

/** So phut giua hai moc 'HH:MM' trong cung mot ngay. */
function phut_giua(tu: string, den: string): number {
  const p = (g: string): number => {
    const [h, m] = g.split(':');
    return Number(h) * 60 + Number(m);
  };
  return p(den) - p(tu);
}

/**
 * Doc email Microsoft de noi tai khoan. Chuoi rong -> null (go lien ket).
 *
 * Chi kiem dinh dang co ban: nguon su that la id_token do Microsoft ky, khong phai o nhap
 * nay. Kiem qua chat chi lam nhan su khong khai duoc dia chi hop le kieu la.
 */
function doc_email_microsoft(b: Record<string, unknown>): string | null {
  const v = chuoi(b, 'email_microsoft', { toi_da: 200 });
  if (v === null) return null;
  if (!v.includes('@') || v.includes(' ')) {
    throw new LoiDauVao('Email Microsoft không hợp lệ.');
  }
  return v;
}

function doc_ngay_lam(v: unknown): number[] {
  if (v === undefined || v === null) return [1, 2, 3, 4, 5];
  if (!Array.isArray(v)) throw new LoiDauVao('Các ngày làm phải là danh sách số từ 0 (Chủ nhật) đến 6 (Thứ 7).');
  const ds = v.map((x) => Number(x));
  if (ds.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) {
    throw new LoiDauVao('Các ngày làm chỉ nhận số từ 0 (Chủ nhật) đến 6 (Thứ 7).');
  }
  if (ds.length === 0) throw new LoiDauVao('Ca làm phải có ít nhất một ngày đi làm.');
  return [...new Set(ds)].sort((a, b) => a - b);
}

/**
 * Ghi ma dinh danh sau khi tao/sua ho so, tra ve canh bao.
 *
 * Doc DUNG cac o ma `doc_nhan_vien` doc, de hai duong khong the lech nhau.
 */
async function ghi_ma_dinh_danh(
  nhan_vien_id: string, b: Record<string, unknown>,
): Promise<string[]> {
  return gan_bo_ma_nhan_su(nhan_vien_id, {
    ma_nv: chuoi(b, 'ma_nv', { toi_da: 40 }),
    pin_may: chuoi(b, 'pin_may', { toi_da: 32 }),
    ma_erp: chuoi(b, 'ma_erp', { toi_da: 40 }),
    email: chuoi(b, 'email', { toi_da: 200 }),
    ma_erp1: chuoi(b, 'ma_erp1', { toi_da: 40 }),
  }, 'nguoi_khai');
}

/**
 * Doc danh sach id vi tri JD (danh muc To chuc & trach nhiem) tu than yeu cau.
 *
 * Khong gui khoa = null (khong gan). Gui mang rong = khong chon vi tri nao. Thu tu trong
 * mang la thu tu NGUOI DUNG CHON — phan tu dau tien thanh vi tri chinh.
 */
function doc_vi_tri_ids(b: Record<string, unknown>): string[] | null {
  if (!Object.hasOwn(b, 'vi_tri_ids')) return null;
  const tho = b['vi_tri_ids'];
  if (!Array.isArray(tho)) throw new LoiDauVao('Danh sách vị trí không hợp lệ.');
  if (tho.length > 20) throw new LoiDauVao('Chọn tối đa 20 vị trí cho một nhân sự.');
  const ds: string[] = [];
  for (const x of tho) {
    const ma = uuid({ id: x }, 'id', { bat_buoc: true }) as string;
    if (!ds.includes(ma)) ds.push(ma);
  }
  return ds;
}

/**
 * Doc cac o cua ho so nhan vien. `ma_nv_bat_buoc` tach khoi `bat_buoc` vi hai duong khac nhau:
 *
 *   POST /nhan-vien  — ma do he thong sinh, KHONG bat buoc (bat_buoc=true chi con ap cho ho ten);
 *   PUT  /nhan-vien  — nguoi dung dang sua mot ho so da co ma, nen van bat buoc.
 */
function doc_nhan_vien(
  b: Record<string, unknown>, bat_buoc: boolean, ma_nv_bat_buoc: boolean = bat_buoc,
): unknown[] {
  const pin = chuoi(b, 'pin_may', { toi_da: 32 });
  if (pin !== null && !/^[0-9]{1,20}$/.test(pin)) {
    throw new LoiDauVao('PIN máy chỉ gồm chữ số (dùng đúng PIN đã khai trên máy).');
  }
  return [
    ma_nv_bat_buoc ? chuoi_bat_buoc(b, 'ma_nv', { toi_da: 40 }) : chuoi(b, 'ma_nv', { toi_da: 40 }),
    bat_buoc ? chuoi_bat_buoc(b, 'ho_ten', { toi_da: 120 }) : chuoi(b, 'ho_ten', { toi_da: 120 }),
    pin,
    chuoi(b, 'ma_erp', { toi_da: 40 }),
    uuid(b, 'phong_ban_id'),
    uuid(b, 'ca_lam_id'),
    ngay(b, 'ngay_vao'),
    chuoi(b, 'so_dien_thoai', { toi_da: 20 }),
    chuoi(b, 'email', { toi_da: 200 }),
    luan_ly(b, 'duoc_cham_cong_dien_thoai', false),
    uuid(b, 'noi_lam_viec_id'),
    trong_tap(b, 'che_do_luong', ['vn', 'tq', 'khong'] as const, { bat_buoc: false }) ?? 'vn',
    uuid(b, 'khoi_id'),
    chuoi(b, 'chuc_danh', { toi_da: 200 }),
    trong_tap(b, 'vi_tri', MA_VI_TRI, { bat_buoc: false }),
    so_thuc(b, 'cong_chuan_thang', { min: 0, max: 31 }),
    // Mien cham cong theo TUNG NGUOI (khoi VP Lang Son bat theo khoi — xem PATCH /khoi/:id).
    luan_ly(b, 'mien_cham_cong', false),
    // So ngay nghi huong luong moi thang, tru vao cong chuan theo lich (YC 03/12/2026).
    so_thuc(b, 'so_ngay_nghi_thang', { min: 0, max: 31 }),
  ];
}

/** Đọc danh sách phòng ban KIÊM NHIỆM từ thân yêu cầu.
 *  - Khóa `phong_ban_kiem_nhiem` vắng mặt → null (PUT giữ nguyên như cũ).
 *  - Có mặt → mảng id phòng ban hợp lệ: bỏ trùng, bỏ phòng trùng phòng ban chính. */
function doc_kiem_nhiem(
  b: Record<string, unknown>, phong_chinh_id: string | null, ngon_ngu: NgonNgu,
): string[] | null {
  if (!Object.hasOwn(b, 'phong_ban_kiem_nhiem')) return null;
  const tho = b['phong_ban_kiem_nhiem'];
  if (!Array.isArray(tho)) {
    throw new LoiDauVao(tra_chuoi(ngon_ngu, 'kn_danh_sach_sai'));
  }
  const ds: string[] = [];
  for (const x of tho) {
    const ma = uuid({ id: x }, 'id', { bat_buoc: true }) as string;
    if (!ds.includes(ma) && ma !== phong_chinh_id) ds.push(ma);
  }
  return ds;
}

/** Chặn sớm phòng ban kiêm nhiệm không tồn tại — để lỗi FK khó hiểu không lọt ra người dùng. */
async function chan_ton_tai_phong(ds: string[], ngon_ngu: NgonNgu): Promise<void> {
  if (ds.length === 0) return;
  const co = await truy_van<{ id: string }>(
    'select id from phong_ban where id = any($1::uuid[])', [ds],
  );
  if (co.length !== ds.length) {
    throw new LoiDauVao(tra_chuoi(ngon_ngu, 'kn_phong_khong_ton_tai'));
  }
}

/** Ngon ngu cua nguoi dang goi — doc tu CSDL moi lan (JWT khong mang ngon_ngu). */
async function ngon_ngu_hien_tai(req: FastifyRequest): Promise<NgonNgu> {
  const nd = nguoi_dung_hien_tai(req);
  return chuan_ngon_ngu((await truy_van_mot<{ ngon_ngu: string | null }>(
    'select ngon_ngu from nguoi_dung where id = $1', [nd.sub],
  ))?.ngon_ngu);
}

/** Bo dau tieng Viet — man hinh may ZKTeco chi hien duoc ASCII. */
export function bo_dau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, '');
}
