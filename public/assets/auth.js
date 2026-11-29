// 登录页
// =========================================================
//  在 Vercel/Supabase 建好项目后，把下面两行替换成你自己的：
// =========================================================
const SUPABASE_URL     = 'https://nlbsaevhqowzonhkkejj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sYnNhZXZocW93em9uaGtrZWpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg2NzYzMTgsImV4cCI6MjEwNDI1MjMxOH0.YnGByKNooge2dLkS8RBW30YzGqbnyqBZ8ufWgvs7CXM';
// =========================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ==========================================================
// 多账号并存：按角色分 storage key。
// 学生会话存在 sb-pbl-auth-student，教师会话存在 sb-pbl-auth-teacher，
// 同一浏览器里两端可同时登录互不覆盖；登录页用一次性 scratch key。
// student.js / teacher.js 必须用相同 key。
// ==========================================================
const STORAGE_KEY_LOGIN   = 'sb-pbl-auth-login';
const STORAGE_KEY_STUDENT = 'sb-pbl-auth-student';
const STORAGE_KEY_TEACHER = 'sb-pbl-auth-teacher';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { storageKey: STORAGE_KEY_LOGIN }
});
console.log('[auth.js] build: multi-session (role storage keys)');

const errBox = document.getElementById('err');

// ==========================================================
// 用户要求：每次访问登录页都必须手动输入账号密码。
// 所以这里主动 signOut 清掉本 tab 的残留 session，
// 即使浏览器 localStorage 里还有 supabase 的会话，也强制显示登录表单。
// scope: 'local' 只清当前 tab，不会踢掉用户在 /teacher 或 /student 的会话。
// ==========================================================
supabase.auth.signOut({ scope: 'local' }).catch(() => { /* ignore */ });

// 清理多会话改造前的历史遗留默认 key 会话，避免旧状态干扰
try { localStorage.removeItem('sb-nlbsaevhqowzonhkkejj-auth-token'); } catch (e) { /* ignore */ }

document.getElementById('loginBtn').onclick = async () => {
  errBox.textContent = '';
  const email    = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  if (!email || !password) { errBox.textContent = '请输入账号和密码'; return; }
  // 学生账号没有真实邮箱：教师批量创建的账号是 学号@pbl.local。
  // 登录框只填学号（如 8A01），这里自动补全域名；教师用完整邮箱登录不受影响。
  if (!email.includes('@')) email = email.trim() + '@pbl.local';

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) { errBox.textContent = error.message; return; }

  // 看角色，决定跳到哪里
  const { data: profile, error: pErr } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .single();

  if (pErr || !profile) {
    errBox.textContent = '登录成功但读取 profile 失败：' + (pErr?.message || '无数据');
    return;
  }

  // ==========================================================
  // 教师身份双判断：
  //   1) profile.role === 'teacher'  （正常路径，由 trigger + signup 写入）
  //   2) email 在 TEACHER_EMAILS 白名单里  （兜底，profile.role 错时仍能正确跳转）
  // 两者满足任一即视为教师 → 跳 /teacher。
  // 之所以需要这个兜底：因为教师账号是手动建在 auth.users 里，trigger 会自动
  // 给 profile 写 role='student'，如果没有再 UPDATE 一次就一直是 student。
  //
  // 归一化：数据库存的 email 可能带隐藏空格/全角字符，导致字符串看似相同
  // 实则不相等。这里把空白字符全部剔除后再比对，避免漏匹配。
  // ==========================================================
  const TEACHER_EMAILS = ['yxyyxxdaisy@163.com']; // 改成你的教师邮箱
  const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
  const userEmail = norm(data.user.email);
  const isTeacher = profile.role === 'teacher' || TEACHER_EMAILS.some(t => norm(t) === userEmail);

  // 诊断信息打到 Console（不再用 alert 阻塞跳转）
  console.log('[auth.js]', `role=${profile.role} | email=${userEmail} | isTeacher=${isTeacher}`);

  // ==========================================================
  // 把会话写进对应角色的 storage key，实现学生端/教师端同浏览器并存。
  // 登录页 client 用的是 scratch key，setSession 后会话持久化到目标 key。
  // ==========================================================
  const target = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { storageKey: isTeacher ? STORAGE_KEY_TEACHER : STORAGE_KEY_STUDENT }
  });
  const { error: sErr } = await target.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token
  });
  if (sErr) {
    errBox.textContent = '写入会话失败：' + sErr.message;
    return;
  }

  if (isTeacher) location.href = '/teacher';
  else              location.href = '/student';
};
