/* eslint-disable @typescript-eslint/no-require-imports */
const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = 'https://ykgprfzfnffooqmfbeox.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!serviceRoleKey) {
  console.error('SUPABASE_SERVICE_ROLE_KEY não configurada no ambiente.');
  process.exit(1);
}
const supabase = createClient(supabaseUrl, serviceRoleKey);

async function run() {
  const { error: profileError } = await supabase.from('profiles').upsert({
    id: 'cbf38397-00d2-4c13-b8b3-8231ed50a1c9',
    name: 'Administrador Teknix',
    email: 'admin@teknix.com',
    role: 'ADMIN',
    status: 'ACTIVE'
  });
  console.log("Profile setup:", profileError || "Success");
}
run();
