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
  const { data: users, error: fetchError } = await supabase.auth.admin.listUsers();
  if (fetchError) {
    console.error('Fetch error:', fetchError);
    return;
  }
  
  const adminUser = users.users.find(u => u.email === 'admin@teknix.com');
  
  if (adminUser) {
    const { data, error } = await supabase.auth.admin.updateUserById(
      adminUser.id,
      { password: 'Ngo5656#cotia' }
    );
    console.log("Password updated:", error || "Success");
  } else {
    console.log("Admin user not found");
  }
}
run();
