const { Client } = require('pg');
const crypto = require('crypto');
function hashPassword(pw){ const s=crypto.randomBytes(16).toString('hex'); return `scrypt:${s}:${crypto.scryptSync(pw,s,64).toString('hex')}`; }
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL || 'postgres://postgres:gymsaas@127.0.0.1:5433/gymsaas', ssl: process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: false } : undefined });
  await c.connect();
  const existing = await c.query(`SELECT count(*)::int AS n FROM users`).catch(() => ({ rows: [{ n: 0 }] }));
  if (existing.rows[0].n > 0) { console.log('already seeded, skipping'); await c.end(); return; }
  await c.query(`TRUNCATE tenants, users, sessions, leads, support_tickets, audit_log, notifications, exercises, saas_plans CASCADE`);
  const P = hashPassword('demo1234');
  // SaaS plans (from blueprint commercial packaging)
  const sp = await c.query(`INSERT INTO saas_plans(code,name,annual_price,member_limit,features,monthly_price,staff_limit,location_limit,tagline,badge,sort) VALUES
    ('starter','Starter',9990,300,'{"member_crm": true, "renewals": true, "payments": true, "gst_invoices": true, "qr_attendance": true, "reports_basic": true, "brand_app": true, "support_standard": true}',999,3,1,'Entry plan','',1),
    ('growth','Growth',19990,1000,'{"member_crm": true, "renewals": true, "payments": true, "gst_invoices": true, "qr_attendance": true, "reports_basic": true, "brand_app": true, "support_standard": true, "brand_app_full": true, "renewal_reminders": true, "whatsapp": true, "workout_diet": true, "trainers_pt": true, "class_booking": true, "leads_crm": true, "reports_advanced": true, "progress_tracking": true, "support_priority": true}',1999,10,1,'For gyms that want to automate operations and improve retention','Most popular',2),
    ('pro','Pro',39990,NULL,'{"member_crm": true, "renewals": true, "payments": true, "gst_invoices": true, "qr_attendance": true, "reports_basic": true, "brand_app": true, "support_standard": true, "brand_app_full": true, "renewal_reminders": true, "whatsapp": true, "workout_diet": true, "trainers_pt": true, "class_booking": true, "leads_crm": true, "reports_advanced": true, "progress_tracking": true, "support_priority": true, "multi_branch": true, "branch_reports": true, "custom_roles": true, "analytics_advanced": true, "trainer_commission": true, "inventory_pos": true, "biometric": true, "api_integrations": true, "custom_domain": true, "data_migration": true, "account_manager": true}',3999,NULL,3,'For established gyms, premium centres and growing chains','Premium',3)
    RETURNING id, code`);
  const planId = Object.fromEntries(sp.rows.map(r => [r.code, r.id]));
  // Super admin
  await c.query(`INSERT INTO users(tenant_id,full_name,email,password_hash,role) VALUES(NULL,'Platform Owner','owner@fitmora.local',$1,'super_admin')`, [P]);
  // Two demo gyms
  const gyms = [
    { slug:'iron-paradise', name:'Iron Paradise Gym', city:'Bhubaneswar', color:'#E8442E', accent:'#FFB800', status:'active', plan:'pro' },
    { slug:'flexfit-studio', name:'FlexFit Studio', city:'Cuttack', color:'#0E7C66', accent:'#8BE0C9', status:'trial', plan:'starter' },
  ];
  for (const g of gyms) {
    const t = (await c.query(`INSERT INTO tenants(slug,name,legal_name,address,phone,email,status) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [g.slug, g.name, g.name + ' Pvt Ltd', g.city + ', Odisha', '+91 90000 00000', 'contact@' + g.slug + '.in', g.status])).rows[0];
    await c.query(`INSERT INTO tenant_branding(tenant_id,display_name,primary_color,accent_color,splash_text) VALUES($1,$2,$3,$4,$5)`,
      [t.id, g.name, g.color, g.accent, 'Train hard. Stay consistent.']);
    await c.query(`INSERT INTO tenant_subscriptions(tenant_id,saas_plan_id,status,starts_on,ends_on) VALUES($1,$2,'active',current_date - 60, current_date + 305)`, [t.id, planId[g.plan]]);
    const br = (await c.query(`INSERT INTO branches(tenant_id,name,address) VALUES($1,'Main Branch',$2) RETURNING id`, [t.id, g.city])).rows[0];
    if (g.plan === 'pro' || g.slug === 'iron-paradise')
      await c.query(`INSERT INTO branches(tenant_id,name,address) VALUES($1,'Branch 2',$2)`, [t.id, g.city]);
    const mk = (name, email, role) => c.query(`INSERT INTO users(tenant_id,full_name,email,password_hash,role,branch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [t.id, name, email, P, role, br.id]).then(r => r.rows[0].id);
    const owner = await mk(g.name.split(' ')[0] + ' Owner', 'owner@' + g.slug + '.in', 'gym_owner');
    await mk('Reception Desk', 'desk@' + g.slug + '.in', 'receptionist');
    await mk('Accounts', 'accounts@' + g.slug + '.in', 'accountant');
    const trainer = await mk('Ravi Trainer', 'trainer@' + g.slug + '.in', 'trainer');
    // membership plans
    const pl = {};
    for (const [name, days, price, tax] of [['Monthly',30,1500,18],['Quarterly',90,4000,18],['Half-Yearly',180,7500,18],['Annual',365,12000,18]]) {
      pl[name] = (await c.query(`INSERT INTO membership_plans(tenant_id,name,duration_days,price,tax_pct,joining_fee) VALUES($1,$2,$3,$4,$5,500) RETURNING id`, [t.id,name,days,price,tax])).rows[0].id;
    }
    // members + subscriptions + invoices + payments
    const names = ['Aarav Sahoo','Priya Das','Rohan Mohanty','Sneha Patnaik','Vikram Behera','Ananya Rout','Kunal Mishra','Divya Sahu'];
    for (let i = 0; i < names.length; i++) {
      const m = (await c.query(`INSERT INTO members(tenant_id,member_number,full_name,phone,email,branch_id,joined_on) VALUES($1,$2,$3,$4,$5,$6,current_date - ($7)::int) RETURNING id`,
        [t.id, 'M' + String(1001 + i), names[i], '+91 97770 000' + (10 + i), names[i].split(' ')[0].toLowerCase() + '@mail.in', br.id, 200 - i * 20])).rows[0].id;
      const mu = (await c.query(`INSERT INTO users(tenant_id,full_name,email,password_hash,role) VALUES($1,$2,$3,$4,'member') RETURNING id`, [t.id, names[i], 'member' + (i+1) + '@' + g.slug + '.in', P])).rows[0].id;
      await c.query(`UPDATE members SET user_id=$1 WHERE id=$2`, [mu, m]);
      const planName = ['Monthly','Quarterly','Annual'][i % 3];
      const days = {Monthly:30,Quarterly:90,Annual:365}[planName];
      const price = {Monthly:1500,Quarterly:4000,Annual:12000}[planName];
      const startOffset = -(10 + i * 5);
      const sub = (await c.query(`INSERT INTO member_subscriptions(tenant_id,member_id,plan_id,plan_snapshot,status,starts_on,ends_on)
        VALUES($1,$2,$3,$4,$5,current_date + ($6)::int, current_date + ($6)::int + ($7)::int) RETURNING id`,
        [t.id, m, pl[planName], JSON.stringify({name:planName, price, duration_days:days, tax_pct:18}),
         i === 5 ? 'frozen' : 'active', startOffset, days])).rows[0].id;
      await c.query(`INSERT INTO subscription_events(subscription_id,tenant_id,kind,actor_id) VALUES($1,$2,'activated',$3)`, [sub, t.id, owner]);
      const tax = Math.round(price * 0.18 * 100) / 100;
      const total = price + tax + 500;
      const invNum = g.slug === 'iron-paradise' ? 'IPG-2627-' + String(101 + i) : 'FFS-2627-' + String(101 + i);
      const inv = (await c.query(`INSERT INTO invoices(tenant_id,invoice_number,member_id,subscription_id,status,subtotal,discount,tax,total,amount_paid,due_on)
        VALUES($1,$2,$3,$4,$5,$6,0,$7,$8,$9,current_date + ($10)::int) RETURNING id`,
        [t.id, invNum, m, sub, i < 6 ? 'paid' : 'open', price + 500, tax, total, i < 6 ? total : 0, 10])).rows[0].id;
      await c.query(`INSERT INTO invoice_lines(invoice_id,description,qty,unit_price,tax_pct,amount) VALUES
        ($1,$2,1,$3,18,$3),($1,'Joining fee',1,500,0,500)`, [inv, planName + ' membership', price]);
      if (i < 6) {
        const pay = (await c.query(`INSERT INTO payments(tenant_id,member_id,method,amount,status,recorded_by) VALUES($1,$2,$3,$4,'succeeded',$5) RETURNING id`,
          [t.id, m, ['cash','upi','card'][i % 3], total, owner])).rows[0].id;
        await c.query(`INSERT INTO payment_allocations(payment_id,invoice_id,amount) VALUES($1,$2,$3)`, [pay, inv, total]);
      }
      await c.query(`INSERT INTO attendance_credentials(tenant_id,member_id,token) VALUES($1,$2,$3)`, [t.id, m, crypto.randomBytes(16).toString('hex')]);
      for (let k = 0; k < 6; k++)
        await c.query(`INSERT INTO attendance_events(tenant_id,member_id,branch_id,kind,source,at) VALUES($1,$2,$3,'check_in','qr', now() - interval '1 day' * $4 - interval '2 hours')`, [t.id, m, br.id, k * 2 + i]);
    }
    // workout template + assignment
    const exIds = [];
    for (const [n, mg, eq] of [['Bench Press','Chest','Barbell'],['Squat','Legs','Barbell'],['Lat Pulldown','Back','Machine'],['Shoulder Press','Shoulders','Dumbbell'],['Plank','Core','Bodyweight']]) {
      exIds.push((await c.query(`INSERT INTO exercises(tenant_id,name,muscle_group,equipment,instructions) VALUES($1,$2,$3,$4,'Standard form, controlled tempo.') RETURNING id`, [t.id, n, mg, eq])).rows[0].id);
    }
    const tpl = (await c.query(`INSERT INTO workout_templates(tenant_id,name,split) VALUES($1,'Beginner Full Body',$2) RETURNING id`,
      [t.id, JSON.stringify([{day:'Day 1', items: exIds.slice(0,3).map(id => ({exercise_id:id, sets:3, reps:10, rest_s:60}))}, {day:'Day 2', items: exIds.slice(2).map(id => ({exercise_id:id, sets:3, reps:12, rest_s:45}))}])])).rows[0].id;
    const firstMember = (await c.query(`SELECT id FROM members WHERE tenant_id=$1 ORDER BY member_number LIMIT 1`, [t.id])).rows[0].id;
    await c.query(`INSERT INTO workout_assignments(tenant_id,member_id,template_id,trainer_id) VALUES($1,$2,$3,$4)`, [t.id, firstMember, tpl, trainer]);
    // classes
    const ct = (await c.query(`INSERT INTO class_types(tenant_id,name,description,default_capacity) VALUES($1,'Zumba','High-energy dance fitness',20),($1,'Yoga','Morning yoga flow',15) RETURNING id`, [t.id])).rows;
    for (const [i, row] of ct.entries())
      await c.query(`INSERT INTO class_sessions(tenant_id,class_type_id,branch_id,instructor_id,starts_at,ends_at,capacity)
        VALUES($1,$2,$3,$4, now() + interval '1 day' + interval '${6 + i * 2} hours', now() + interval '1 day' + interval '${7 + i * 2} hours', 20)`, [t.id, row.id, br.id, trainer]);
    await c.query(`INSERT INTO announcements(tenant_id,title,body,created_by) VALUES($1,'New batch timings','Evening batches now start at 6 PM from next week.',$2)`, [t.id, owner]);
  }
  // one lead
  await c.query(`INSERT INTO leads(name,gym_name,city,size,phone,email,requirement,consent) VALUES('Suresh Panda','PowerHouse Fitness','Bhubaneswar','120 members','+91 98100 11122','suresh@phf.in','Want billing + member app',true)`);
  await c.end();
  console.log('seeded: 2 gyms, 17 users, 16 members, plans, invoices, payments, attendance, classes');
})().catch(e => { console.error(e); process.exit(1); });
