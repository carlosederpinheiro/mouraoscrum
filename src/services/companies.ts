import { supabase } from '../lib/supabase';
import { Company } from '../types';

/** Empresas/clientes (tabela companies). */

export type CompanyFields = { name: string; cnpj?: string; industry?: string; contact_person?: string };

export async function createCompany(fields: CompanyFields): Promise<Company> {
  const { data, error } = await supabase.from('companies').insert(fields).select().single();
  if (error) throw error;
  return data as Company;
}

export async function updateCompany(companyId: string, fields: CompanyFields): Promise<void> {
  const { error } = await supabase.from('companies').update(fields).eq('id', companyId);
  if (error) throw error;
}

export async function deleteCompany(companyId: string): Promise<void> {
  const { error } = await supabase.from('companies').delete().eq('id', companyId);
  if (error) throw error;
}
