-- Sua UPN Microsoft cua 2 nhan su da nghi: he thong luu thieu dau cham nen su kien
-- ms365.nghi_viec PATCH vao UPN khong ton tai (Graph 404) -> tai khoan that van mo.
--   NVVP09260002 Nguyen Minh Huyen : minhhuyenkd@ -> minhhuyen.kd@
--   NVVP09260005 Vu Hoang Viet     : hoangvietkd@ -> hoangviet.kd@
-- Idempotent: chi update khi gia tri dang la gia tri sai; chan neu UPN moi da thuoc nguoi khac.
-- Chay: docker compose exec -T postgres psql -U chamcong -d chamcong -v ON_ERROR_STOP=1 -f -
begin;

do $$
declare
  cap record;
begin
  for cap in select * from (values
      ('NVVP09260002', 'minhhuyenkd@tranhoangvietnam.com', 'minhhuyen.kd@tranhoangvietnam.com'),
      ('NVVP09260005', 'hoangvietkd@tranhoangvietnam.com',  'hoangviet.kd@tranhoangvietnam.com')
    ) as v(ma_nv, upn_cu, upn_moi)
  loop
    if exists (select 1 from nguoi_dung where lower(coalesce(email_microsoft, '')) = lower(cap.upn_moi))
       or exists (select 1 from nhan_vien where lower(coalesce(email, '')) = lower(cap.upn_moi)) then
      raise exception 'UPN % da thuoc nguoi khac - dung lai', cap.upn_moi;
    end if;

    update nguoi_dung nd
       set email_microsoft = cap.upn_moi
      from nhan_vien nv
     where nd.nhan_vien_id = nv.id
       and nv.ma_nv = cap.ma_nv
       and lower(coalesce(nd.email_microsoft, '')) = lower(cap.upn_cu);

    update nhan_vien
       set email = cap.upn_moi
     where ma_nv = cap.ma_nv
       and lower(coalesce(email, '')) = lower(cap.upn_cu);

    raise notice 'da sua UPN cho %: % -> %', cap.ma_nv, cap.upn_cu, cap.upn_moi;
  end loop;
end $$;

insert into nhat_ky_thao_tac (nguoi_dung_id, hanh_dong, thuc_the, thuc_the_id, chi_tiet)
values (null, 'danh_ba.sua_upn_entra', 'nhan_vien', null,
        jsonb_build_object(
          'ly_do', 'UPN Microsoft luu thieu dau cham; Entra that la minhhuyen.kd@ / hoangviet.kd@',
          'cap', jsonb_build_array(
            jsonb_build_object('ma_nv', 'NVVP09260002',
                               'tu', 'minhhuyenkd@tranhoangvietnam.com',
                               'thanh', 'minhhuyen.kd@tranhoangvietnam.com'),
            jsonb_build_object('ma_nv', 'NVVP09260005',
                               'tu', 'hoangvietkd@tranhoangvietnam.com',
                               'thanh', 'hoangviet.kd@tranhoangvietnam.com')),
          'boi', 'phien sua loi thu hoi giay phep Microsoft 14/12/2026'));

commit;
