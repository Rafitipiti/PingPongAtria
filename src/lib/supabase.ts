import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://wrafwcfeungjrjwlyyuq.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_uVWQSkW4WrZTMLvlF5H6zQ_9dE07RId';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
