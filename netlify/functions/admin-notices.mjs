import { json, sessionAdmin, getAllNotices, saveNotices } from './_shared.mjs';

function clean(value, max=500){ return String(value ?? '').trim().slice(0,max); }
function validIso(value){ if(!value) return true; const d=new Date(value); return !Number.isNaN(d.getTime()); }

export default async (req) => {
  try {
    const admin = await sessionAdmin(req);
    if (!admin) return json({ error: 'Sesión de administrador no válida o expirada.' }, 401);
    const notices = await getAllNotices();

    if (req.method === 'GET') return json({ notices });

    if (req.method === 'POST') {
      const body = await req.json();
      const title = clean(body.title, 80);
      const message = clean(body.message, 400);
      const startsAt = clean(body.startsAt, 40) || null;
      const endsAt = clean(body.endsAt, 40) || null;
      const level = ['info','important'].includes(body.level) ? body.level : 'info';
      if (!title || !message) return json({ error: 'Título y mensaje son obligatorios.' }, 400);
      if (!validIso(startsAt) || !validIso(endsAt)) return json({ error: 'Las fechas del aviso no son válidas.' }, 400);
      if (startsAt && endsAt && new Date(startsAt) > new Date(endsAt)) return json({ error: 'La fecha de inicio no puede ser posterior al fin.' }, 400);
      const notice = { id: crypto.randomUUID(), title, message, startsAt, endsAt, level, active: true, createdAt: new Date().toISOString() };
      await saveNotices([notice, ...notices]);
      return json({ ok:true, notice }, 201);
    }

    if (req.method === 'DELETE') {
      const body = await req.json();
      const id = clean(body.id, 80);
      const updated = notices.filter(n => n.id !== id);
      if (updated.length === notices.length) return json({ error: 'Aviso no encontrado.' }, 404);
      await saveNotices(updated);
      return json({ ok:true });
    }

    if (req.method === 'PATCH') {
      const body = await req.json();
      const id = clean(body.id, 80);
      const index = notices.findIndex(n => n.id === id);
      if (index < 0) return json({ error: 'Aviso no encontrado.' }, 404);
      notices[index] = { ...notices[index], active: body.active !== false, updatedAt: new Date().toISOString() };
      await saveNotices(notices);
      return json({ ok:true, notice:notices[index] });
    }

    return json({ error: 'Método no permitido.' }, 405);
  } catch (error) {
    console.error('admin notices error', error);
    return json({ error: 'No fue posible administrar los avisos.' }, 500);
  }
};

export const config = { path: '/api/admin/notices' };
