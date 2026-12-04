import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://rzscnbieokanffsivacd.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ip0xFdbbCrmHuuMx3mJETw_7b-ZYIfE";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
