// Supabase project settings (Cihad · docs/data.md → Kurulum).
// Both values come from Supabase → Project Settings (docs/data.md says where).
// Only the publishable (anon) key belongs here. NEVER put the service_role / secret key in this file.
//
// If both are empty, sign in shows "not connected" and the protected pages open without
// protection, but their data calls fail. Nothing is read or saved without Supabase.
export const SUPABASE_URL = "https://omkjzrafzdhttkmcyody.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_rtB8K4QCyJ63GohU9Pujtg_Uzx_ViAf";
