import { supabase } from '@/services/supabase';

// Visualized wagers (migration 0013).

// An amount the user checked in "What's the bet really worth?".
export async function logVisualizedWager(userId: string, amount: number, at?: string): Promise<void> {
  const { error } = await supabase
    .from('visualized_wagers')
    .insert({ user_id: userId, amount, ...(at ? { created_at: at } : {}) });
  if (error) throw error;
}

export async function getVisualizedWagers(): Promise<{ amount: number; createdAt: string }[]> {
  const { data, error } = await supabase
    .from('visualized_wagers')
    .select('amount, created_at')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ amount: Number(r.amount), createdAt: r.created_at }));
}
