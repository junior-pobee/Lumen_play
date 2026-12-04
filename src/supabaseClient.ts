import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  "https://rzscnbieokanffsivacd.supabase.co",
  "sb_publishable_Ip0xFdbbCrmHuuMx3mJETw_7b-ZYIfE",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
