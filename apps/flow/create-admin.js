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
  const { data, error } = await supabase.auth.admin.createUser({
    email: 'admin@teknix.com',
    password: 'adminteknix',
    email_confirm: true
  });
  console.log("Data:", data);
  console.log("Error:", error);
  
  if (data?.user) {
    // Insert into profiles if needed
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: data.user.id,
      role: 'ADMIN',
      status: 'ACTIVE',
      full_name: 'Administrador Teknix'
    });
    console.log("Profile setup:", profileError || "Success");
  }
}
run();
