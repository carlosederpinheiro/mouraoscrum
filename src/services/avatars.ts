import { supabase } from '../lib/supabase';

const BUCKET = 'Staff';
const MAX_SIZE = 512;

/** Reduz a imagem para no máximo 512px no maior lado e converte para JPEG. */
async function resizeImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a imagem.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao converter a imagem.'))), 'image/jpeg', 0.85)
  );
}

/**
 * Envia a foto para o bucket Staff em avatars/<ownerId>/ e devolve a URL pública.
 * ownerId deve ser o id do perfil (cada pessoa só pode enviar para a própria pasta; admins para qualquer uma).
 */
export async function uploadAvatar(file: File, ownerId: string): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  if (file.size > 10 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 10 MB.');

  const blob = await resizeImage(file);
  const path = `avatars/${ownerId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) {
    if ((error as any).statusCode === '403' || /row-level security|unauthorized/i.test(error.message)) {
      throw new Error('Você não tem permissão para enviar esta foto.');
    }
    throw new Error('Erro ao enviar a foto: ' + error.message);
  }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
