-- 研究分组与年级字段迁移（对应 RP §4.1/§4.3：G8–G9、实验组/对照组设计）
-- 用法: Supabase SQL Editor 粘贴运行，幂等可重复。
-- 跑完后在 Table Editor → profiles 里给现有学生补 grade_level / condition 的值。

-- 1) 年级: G8 / G9。RP 将 grade level 作为 fixed-effect covariate，必须落库。
alter table public.profiles
  add column if not exists grade_level text
  check (grade_level in ('G8','G9'));

-- 2) 实验条件: experimental = 用 AI 的班；control = 不用 AI 的班。
alter table public.profiles
  add column if not exists condition text
  check (condition in ('experimental','control'));

-- 2.5) 组别: RP 设计中 3–4 人一小组（groups nested within classes），记录小组编号。
alter table public.profiles
  add column if not exists group_label text;

-- 3) 教师端可读写这两列（profiles 的 RLS 已有教师策略则无需新增；
--    若发现教师端改不了，在 SQL Editor 跑下面这段）:
-- create policy "teacher can update student profiles" on public.profiles
--   for update using (public.is_teacher()) with check (public.is_teacher());

-- 验证
select column_name, data_type
from information_schema.columns
where table_name = 'profiles'
order by ordinal_position;
