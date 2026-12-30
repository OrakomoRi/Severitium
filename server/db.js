import { createClient } from '@supabase/supabase-js';

const projectId = process.env.SUPABASE_PROJECT_ID;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!projectId || !secretKey) {
	throw new Error('[DB] Missing SUPABASE_PROJECT_ID or SUPABASE_SECRET_KEY');
}

export const supabase = createClient(
	`https://${projectId}.supabase.co`,
	secretKey,
	{
		auth: {
			persistSession: false,
			autoRefreshToken: false,
			detectSessionInUrl: false,
		},
	}
);
