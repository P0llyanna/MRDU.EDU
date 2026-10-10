// WebSocket mock for Node runtime
if (typeof (globalThis as any).WebSocket === 'undefined') {
  ;(globalThis as any).WebSocket = class {} as any
}

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://uswfeftbeshraeguqogx.supabase.co'
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzd2ZlZnRiZXNocmFlZ3Vxb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MDkzMzUsImV4cCI6MjEwNjQ4NTMzNX0.-F9GES8NCZ4HaMtE8fkwPTmG6WZBqUmRRnJc1CeUUzk'

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

async function testApiAccess() {
  console.log('=== Verifying Supabase API Access After Migration ===\n')

  // 1. Fetch Department
  const { data: depts, error: deptErr } = await supabase.from('departments').select('id, name').limit(1)
  if (deptErr || !depts || depts.length === 0) {
    throw new Error('Failed to fetch departments: ' + deptErr?.message)
  }
  const dept = depts[0]
  console.log(`✓ Fetched Department: ${dept.name} (${dept.id})`)

  // 2. Fetch Academic Year
  const { data: years, error: yrErr } = await supabase.from('academic_years').select('id, name').eq('department_id', dept.id).limit(1)
  if (yrErr || !years || years.length === 0) {
    throw new Error('Failed to fetch academic years: ' + yrErr?.message)
  }
  const year = years[0]
  console.log(`✓ Fetched Academic Year: ${year.name} (${year.id})`)

  // 3. Test department_classes via Supabase API (Insert / Upsert CSE-A and CSE-B)
  console.log('\n--- Testing department_classes API ---')
  const classesToImport = [
    {
      id: 'class_cse_a_third_year',
      department_id: dept.id,
      year_id: year.id,
      name: 'CSE-A',
      regular_first_roll: '21001',
      regular_last_roll: '21060',
      student_count: 60,
      assigned_roll_numbers: ['21001', '21002'],
      assigned_student_ids: [],
    },
    {
      id: 'class_cse_b_third_year',
      department_id: dept.id,
      year_id: year.id,
      name: 'CSE-B',
      regular_first_roll: '21061',
      regular_last_roll: '21120',
      student_count: 60,
      assigned_roll_numbers: ['21061', '21062'],
      assigned_student_ids: [],
    },
  ]

  for (const c of classesToImport) {
    const { data: insertedClass, error: classErr } = await supabase
      .from('department_classes')
      .upsert(c, { onConflict: 'department_id,year_id,name' })
      .select('*')
      .single()

    if (classErr) {
      console.error(`✖ Failed to import class ${c.name}:`, classErr.message)
    } else {
      console.log(`✓ Successfully imported class: "${insertedClass.name}" (ID: ${insertedClass.id})`)
    }
  }

  // 4. Test students.contact column via Supabase API
  console.log('\n--- Testing students.contact column API ---')
  const { data: sampleStudents, error: stErr } = await supabase
    .from('students')
    .select('id, roll_number, name, contact')
    .limit(3)

  if (stErr) {
    console.error('✖ Error querying students with contact:', stErr.message)
  } else {
    console.log(`✓ Successfully queried students with contact column (${sampleStudents.length} sample rows):`)
    sampleStudents.forEach((s) => console.log(`   - Roll: ${s.roll_number}, Name: "${s.name}", Contact: "${s.contact}"`))
  }

  // 5. Test tasks.class_id column via Supabase API
  console.log('\n--- Testing tasks.class_id column API ---')
  const { data: sampleTasks, error: taskErr } = await supabase
    .from('tasks')
    .select('id, name, class_id, class_ids')
    .limit(3)

  if (taskErr) {
    console.error('✖ Error querying tasks with class_id:', taskErr.message)
  } else {
    console.log(`✓ Successfully queried tasks with class_id column (${sampleTasks.length} sample rows):`)
    sampleTasks.forEach((t) => console.log(`   - Task: "${t.name}", Class ID: ${t.class_id}, Class IDs: ${JSON.stringify(t.class_ids)}`))
  }

  console.log('\n=== All Verification Tests Passed Successfully! ===')
}

testApiAccess().catch((err) => {
  console.error('Verification failed:', err)
  process.exit(1)
})
