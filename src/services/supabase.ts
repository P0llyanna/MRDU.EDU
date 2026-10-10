import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'

if (typeof (globalThis as any).WebSocket === 'undefined') {
  class NodeWebSocket {
    static CLOSED = 3
    static CLOSING = 2
    static CONNECTING = 0
    static OPEN = 1
    addEventListener() {}
    removeEventListener() {}
    send() {}
    close() {}
  }
  ;(globalThis as any).WebSocket = NodeWebSocket
}

const env: Record<string, string | undefined> =
  typeof import.meta !== 'undefined' && (import.meta as any).env
    ? (import.meta as any).env
    : ((globalThis as any)?.process?.env || {})

const supabaseUrl =
  env.VITE_SUPABASE_URL || 'https://uswfeftbeshraeguqogx.supabase.co'
const supabaseAnonKey =
  env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzd2ZlZnRiZXNocmFlZ3Vxb2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MDkzMzUsImV4cCI6MjEwNjQ4NTMzNX0.-F9GES8NCZ4HaMtE8fkwPTmG6WZBqUmRRnJc1CeUUzk'

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'Supabase configuration missing: ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in your .env file.'
  )
}

export const supabase = createClient<Database>(
  supabaseUrl || '',
  supabaseAnonKey || '',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 20,
      },
    },
  }
)
